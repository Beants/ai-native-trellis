#!/usr/bin/env python3
"""
Per-task external reporting projection (report.json).

Maintains ``.trellis/tasks/<task-dir>/report.json`` — a self-contained,
schema-versioned projection of task.json telemetry that external consumers
(CI dashboards, glob-based git collectors) read directly without going
through any API. The file lives inside the task directory so it follows
the task into ``archive/YYYY-MM/`` on archive and travels with git.

Schema v1 (docs contract — projection layer, no network upload):

    {
      "schemaVersion": 1,
      "taskNo": "<task-dir name>",
      "projectUrl": "<normalized git origin URL or null>",
      "reporter": "<.trellis/.developer name>",
      "taskDescription": "<task.json title>",
      "taskStartTime": "<task.json startedAt>",
      "taskEndTime": "<completedAtIso or null>",  # transient: see finalize_report
      "testStats": {"totalCases": int|null, "bySuite": {...}, "runs": [...]},
      "fixEvents": [{"ts", "kind", "detail", "fixer"}],
      "extra": {fixRounds, fuseCount, review, teacherConsultations}
    }

All writes are best-effort: a failure here must never break the host
command (start / record-check / finish / archive) — it prints a warning
and returns False instead.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

from .git import run_git
from .io import read_json, write_json, iso_now
from .paths import get_developer


FILE_REPORT_JSON = "report.json"
REPORT_SCHEMA_VERSION = 1

# fixEvents.kind enum
FIX_KIND_TEST_FAILURE = "test_failure"
FIX_KIND_REVIEW_ISSUE = "review_issue"
FIX_KIND_OTHER = "other"


# =============================================================================
# projectUrl
# =============================================================================

def normalize_git_url(url: str) -> str:
    """Normalize a git remote URL to a stable https form.

    ``git@github.com:owner/repo.git``  -> ``https://github.com/owner/repo``
    ``ssh://git@host/owner/repo.git``  -> ``https://host/owner/repo``
    ``https://host/owner/repo.git``    -> ``https://host/owner/repo``
    """
    url = url.strip()
    if not url:
        return url

    m = re.match(r"^git@([^:/]+):(.+)$", url)
    if m:
        url = f"https://{m.group(1)}/{m.group(2)}"
    else:
        m = re.match(r"^ssh://git@([^/]+)/(.+)$", url)
        if m:
            url = f"https://{m.group(1)}/{m.group(2)}"

    if url.endswith(".git"):
        url = url[: -len(".git")]
    return url


def get_project_url(repo_root: Path) -> str | None:
    """Return the normalized ``origin`` remote URL, or None when unavailable."""
    rc, out, _ = run_git(["remote", "get-url", "origin"], cwd=repo_root)
    if rc != 0:
        return None
    url = normalize_git_url(out or "")
    return url or None


# =============================================================================
# Projection builders
# =============================================================================

def _empty_extra() -> dict:
    return {
        "fixRounds": 0,
        "fuseCount": 0,
        "review": {"triggered": False, "passed": None, "issuesFound": 0},
        "teacherConsultations": 0,
    }


def _skeleton() -> dict:
    return {
        "schemaVersion": REPORT_SCHEMA_VERSION,
        "taskNo": None,
        "projectUrl": None,
        "reporter": None,
        "taskDescription": None,
        "taskStartTime": None,
        "taskEndTime": None,
        "testStats": {"totalCases": None, "bySuite": {}, "runs": []},
        "fixEvents": [],
        "extra": _empty_extra(),
    }


def build_test_stats(meta: dict) -> dict:
    """Derive testStats from task.json meta.

    - ``runs``: verbatim copy of ``meta.quality_checks`` (detail layer).
    - ``bySuite``: per suite, the most recent ``scope=full`` run's
      passed+skipped sum. Suites without any full run are omitted.
    - ``totalCases``: sum of bySuite values, or null when no suite has a
      full run yet.
    """
    checks = meta.get("quality_checks")
    if not isinstance(checks, list):
        checks = []
    runs = [json.loads(json.dumps(c)) for c in checks if isinstance(c, dict)]

    latest_full: dict[str, dict] = {}
    for rec in runs:
        if rec.get("scope") == "full":
            latest_full[rec.get("suite") or ""] = rec

    by_suite: dict[str, int] = {}
    for suite, rec in latest_full.items():
        by_suite[suite] = (rec.get("passed") or 0) + (rec.get("skipped") or 0)

    total = sum(by_suite.values()) if by_suite else None
    return {"totalCases": total, "bySuite": by_suite, "runs": runs}


def build_extra(meta: dict) -> dict:
    """Mirror fix_rounds / fuse_count / review / teacher_consultations."""
    review = meta.get("review")
    if not isinstance(review, dict):
        review = {}
    return {
        "fixRounds": meta.get("fix_rounds", 0) or 0,
        "fuseCount": meta.get("fuse_count", 0) or 0,
        "review": {
            "triggered": bool(review.get("triggered", False)),
            "passed": review.get("passed"),
            "issuesFound": review.get("issues_found", 0) or 0,
        },
        "teacherConsultations": meta.get("teacher_consultations", 0) or 0,
    }


# =============================================================================
# Load / save / start-half backfill
# =============================================================================

def _load(report_path: Path) -> dict:
    data = read_json(report_path)
    if report_path.is_file() and data is None:
        # Exists but unparsable (hand-edited, truncated write, ...). Warn so
        # the silent skeleton rebuild is at least observable — the rebuild
        # drops accumulated fixEvents history.
        print(
            f"[WARN] {report_path} is not valid JSON; rebuilding from skeleton "
            "(existing fixEvents history is lost).",
            file=sys.stderr,
        )
    if not isinstance(data, dict):
        return _skeleton()
    # Rebuild in skeleton key order so the file layout stays stable while
    # preserving any unknown (forward-compat) keys at the end.
    report = _skeleton()
    for key, value in data.items():
        report[key] = value
    return report


def _apply_start_fields(
    report: dict,
    task_dir: Path,
    repo_root: Path,
    task_data: dict,
) -> None:
    """Fill missing start-half fields; never overwrite existing values.

    Idempotent re-entry safety: a null/empty field is treated as missing so
    a later write (after startedAt finally exists) backfills it, but a
    field that already carries a value is left untouched.
    """
    fills = {
        "taskNo": task_dir.name,
        "projectUrl": get_project_url(repo_root),
        "reporter": get_developer(repo_root),
        "taskDescription": task_data.get("title"),
        "taskStartTime": task_data.get("startedAt"),
    }
    for key, value in fills.items():
        if report.get(key) in (None, "") and value is not None:
            report[key] = value
    report.setdefault("schemaVersion", REPORT_SCHEMA_VERSION)


def _save(report_path: Path, report: dict) -> bool:
    return write_json(report_path, report)


def _meta_of(task_data: dict) -> dict:
    meta = task_data.get("meta")
    return meta if isinstance(meta, dict) else {}


# =============================================================================
# Public write points (called from task.py / task_store.py)
# =============================================================================

def ensure_report_started(task_dir: Path, repo_root: Path, task_data: dict) -> bool:
    """cmd_start hook: create report.json or backfill missing start fields."""
    try:
        report_path = task_dir / FILE_REPORT_JSON
        report = _load(report_path)
        _apply_start_fields(report, task_dir, repo_root, task_data)
        return _save(report_path, report)
    except Exception as e:
        print(f"[WARN] report.json start write skipped: {e}", file=sys.stderr)
        return False


def refresh_report_on_check(
    task_dir: Path,
    repo_root: Path,
    task_data: dict,
    new_check: dict | None = None,
    review_recorded: bool = False,
) -> bool:
    """record-check hook: refresh testStats/extra and append fixEvents.

    fixEvents rules:
    - ``test_failure``: the appended run has failed==0 while the previous
      run of the same suite had failed>0 (failure observed -> fixed).
    - ``review_issue``: this invocation recorded a review with
      issues_found>0.
    """
    try:
        report_path = task_dir / FILE_REPORT_JSON
        report = _load(report_path)
        _apply_start_fields(report, task_dir, repo_root, task_data)
        meta = _meta_of(task_data)

        developer = get_developer(repo_root)
        if new_check is not None:
            prev = _previous_same_suite_run(meta, new_check)
            if (
                prev is not None
                and (prev.get("failed") or 0) > 0
                and (new_check.get("failed") or 0) == 0
            ):
                report["fixEvents"].append({
                    "ts": new_check.get("ts") or iso_now(),
                    "kind": FIX_KIND_TEST_FAILURE,
                    "detail": _test_failure_detail(new_check, prev),
                    "fixer": developer,
                })

        if review_recorded:
            review = meta.get("review")
            if isinstance(review, dict) and (review.get("issues_found") or 0) > 0:
                detail = f"review issues_found={review.get('issues_found')}"
                # Dedup against the latest review_issue event: re-running the
                # same `record-check --review failed --issues N` must not
                # append a duplicate (external counters would over-count).
                # Identical detail => same review invocation replayed; skip.
                last_review = next(
                    (
                        e for e in reversed(report["fixEvents"])
                        if isinstance(e, dict) and e.get("kind") == FIX_KIND_REVIEW_ISSUE
                    ),
                    None,
                )
                if not (isinstance(last_review, dict) and last_review.get("detail") == detail):
                    report["fixEvents"].append({
                        "ts": iso_now(),
                        "kind": FIX_KIND_REVIEW_ISSUE,
                        "detail": detail,
                        "fixer": developer,
                    })

        report["testStats"] = build_test_stats(meta)
        report["extra"] = build_extra(meta)
        return _save(report_path, report)
    except Exception as e:
        print(f"[WARN] report.json check refresh skipped: {e}", file=sys.stderr)
        return False


def finalize_report(
    task_dir: Path,
    repo_root: Path,
    task_data: dict,
    end_time: str | None = None,
) -> bool:
    """finish/archive hook: set taskEndTime (when given) and refresh projections.

    ``end_time=None`` means "leave taskEndTime untouched" — the aborted
    archive path passes None so taskEndTime stays null.

    Transient semantics of taskEndTime: ``task.py finish`` records the
    moment work stopped, but a task can be re-activated later via
    ``task.py start`` — in that window taskEndTime still carries the old
    finish timestamp. It is only normalized when archive completes the
    task, overwriting it with completedAtIso (same-source). Consumers
    should treat a non-null taskEndTime on a non-completed task as
    informational, not final.
    """
    try:
        report_path = task_dir / FILE_REPORT_JSON
        report = _load(report_path)
        _apply_start_fields(report, task_dir, repo_root, task_data)
        if end_time is not None:
            report["taskEndTime"] = end_time
        meta = _meta_of(task_data)
        report["testStats"] = build_test_stats(meta)
        report["extra"] = build_extra(meta)
        return _save(report_path, report)
    except Exception as e:
        print(f"[WARN] report.json finalize skipped: {e}", file=sys.stderr)
        return False


# =============================================================================
# Internal helpers
# =============================================================================

def _previous_same_suite_run(meta: dict, new_check: dict) -> dict | None:
    """Return the last quality_checks record (before the newly appended
    one) whose suite matches the new record."""
    checks = meta.get("quality_checks")
    if not isinstance(checks, list):
        return None
    suite = new_check.get("suite")
    for rec in reversed(checks[:-1]):
        if isinstance(rec, dict) and rec.get("suite") == suite:
            return rec
    return None


def _test_failure_detail(new_check: dict, prev: dict) -> str:
    parts = [f"suite={new_check.get('suite')}"]
    runner = new_check.get("runner")
    if runner:
        parts.append(f"runner={runner}")
    parts.append(f"prev_failed={prev.get('failed') or 0}")
    return " ".join(parts)
