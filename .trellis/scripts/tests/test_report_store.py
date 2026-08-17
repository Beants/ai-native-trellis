"""Tests for the per-task external report.json projection.

Exercises the real command handlers (start / record-check / archive /
finish) against a mocked repo layout in tmp_path — no real git repository
is involved, so ``projectUrl`` resolves to null (the documented fallback).
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import pytest

from common.io import read_json
from common.task_store import cmd_archive, cmd_record_check
import task as task_mod


TASK_DIR_NAME = "08-17-demo"


# =============================================================================
# Fixtures / helpers
# =============================================================================

@pytest.fixture
def repo(tmp_path, monkeypatch):
    """A minimal .trellis repo root with developer=alice, cwd chdir'ed in.

    Session-identity env vars are scrubbed so ``cmd_start`` takes the
    degraded path deterministically (TestFinish re-sets what it needs).
    """
    for var in (
        "TRELLIS_CONTEXT_ID",
        "CLAUDE_SESSION_ID", "CLAUDE_CODE_SESSION_ID", "CLAUDE_TRANSCRIPT_PATH",
        "CODEX_SESSION_ID", "CODEX_THREAD_ID", "CODEX_TRANSCRIPT_PATH",
        "CURSOR_SESSION_ID", "CURSOR_CONVERSATION_ID", "CURSOR_CONVERSATIONID",
        "CURSOR_TRANSCRIPT_PATH",
        "OPENCODE_SESSION_ID", "OPENCODE_SESSIONID", "OPENCODE_RUN_ID",
        "GEMINI_SESSION_ID", "GEMINI_TRANSCRIPT_PATH",
        "FACTORY_SESSION_ID", "DROID_SESSION_ID",
        "FACTORY_TRANSCRIPT_PATH", "DROID_TRANSCRIPT_PATH",
        "QODER_SESSION_ID", "QODER_TRANSCRIPT_PATH",
        "CODEBUDDY_SESSION_ID", "CODEBUDDY_TRANSCRIPT_PATH",
        "KIRO_SESSION_ID", "COPILOT_SESSION_ID", "COPILOT_SESSIONID",
        "PI_SESSION_ID", "PI_SESSIONID",
    ):
        monkeypatch.delenv(var, raising=False)
    (tmp_path / ".trellis" / "tasks").mkdir(parents=True)
    (tmp_path / ".trellis" / ".developer").write_text("name=alice\n", encoding="utf-8")
    monkeypatch.chdir(tmp_path)
    return tmp_path


def make_task(repo: Path, status: str = "planning", meta: dict | None = None,
              started_at: str | None = None, name: str = TASK_DIR_NAME) -> Path:
    task_dir = repo / ".trellis" / "tasks" / name
    task_dir.mkdir(parents=True, exist_ok=True)
    data = {
        "id": "demo",
        "name": "demo",
        "title": "Demo task",
        "status": status,
        "createdAt": "2026-08-17",
        "completedAt": None,
        "children": [],
        "parent": None,
        "startedAt": started_at,
        "meta": meta if meta is not None else {},
    }
    (task_dir / "task.json").write_text(
        json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    return task_dir


def check_args(**overrides) -> argparse.Namespace:
    defaults = dict(
        dir=TASK_DIR_NAME,
        passed=None, failed=None, skipped=None,
        scope="incremental", suite="unit",
        runner=None, target=None,
        round=False, fuse=False, review=None, issues=None, teacher=False,
    )
    defaults.update(overrides)
    return argparse.Namespace(**defaults)


def load_report(task_dir: Path) -> dict:
    report = read_json(task_dir / "report.json")
    assert report is not None, "report.json was not written"
    return report


# =============================================================================
# start: create + idempotent re-entry
# =============================================================================

class TestStart:
    def test_creates_report_with_start_half(self, repo):
        task_dir = make_task(repo)
        # No session identity env -> degraded branch still writes report.
        assert task_mod.cmd_start(argparse.Namespace(dir=TASK_DIR_NAME)) == 0

        task_data = read_json(task_dir / "task.json")
        report = load_report(task_dir)
        assert report["schemaVersion"] == 1
        assert report["taskNo"] == TASK_DIR_NAME
        assert report["reporter"] == "alice"
        assert report["taskDescription"] == "Demo task"
        assert report["taskStartTime"] == task_data["startedAt"]
        assert report["taskEndTime"] is None
        assert report["testStats"] == {"totalCases": None, "bySuite": {}, "runs": []}
        assert report["fixEvents"] == []
        assert report["extra"] == {
            "fixRounds": 0,
            "fuseCount": 0,
            "review": {"triggered": False, "passed": None, "issuesFound": 0},
            "teacherConsultations": 0,
        }
        # No git remote in the mocked repo -> null, no error.
        assert report["projectUrl"] is None

    def test_reentry_is_idempotent_and_backfills_only_missing(self, repo):
        task_dir = make_task(repo)
        assert task_mod.cmd_start(argparse.Namespace(dir=TASK_DIR_NAME)) == 0

        report_path = task_dir / "report.json"
        first = load_report(task_dir)
        # Simulate a value written by an earlier projection: must survive.
        first["taskStartTime"] = "2026-01-01T00:00:00+08:00"
        first["taskDescription"] = None  # missing -> backfilled from title
        report_path.write_text(json.dumps(first, ensure_ascii=False), encoding="utf-8")

        assert task_mod.cmd_start(argparse.Namespace(dir=TASK_DIR_NAME)) == 0
        second = load_report(task_dir)
        assert second["taskStartTime"] == "2026-01-01T00:00:00+08:00"
        assert second["taskDescription"] == "Demo task"


# =============================================================================
# record-check: testStats refresh + fixEvents
# =============================================================================

class TestRecordCheck:
    def test_full_run_refreshes_total_and_by_suite(self, repo):
        task_dir = make_task(repo)
        assert cmd_record_check(check_args(
            passed=140, failed=0, skipped=7, scope="full", suite="unit", runner="pytest",
        )) == 0
        assert cmd_record_check(check_args(
            passed=20, failed=0, skipped=4, scope="full", suite="e2e", runner="playwright",
        )) == 0

        report = load_report(task_dir)
        assert report["testStats"]["totalCases"] == 171
        assert report["testStats"]["bySuite"] == {"unit": 147, "e2e": 24}
        assert len(report["testStats"]["runs"]) == 2
        assert report["testStats"]["runs"][0]["suite"] == "unit"

    def test_latest_full_run_wins_per_suite(self, repo):
        task_dir = make_task(repo)
        cmd_record_check(check_args(passed=10, failed=2, scope="full", suite="unit"))
        cmd_record_check(check_args(passed=30, failed=0, skipped=1, scope="full", suite="unit"))
        report = load_report(task_dir)
        # Most recent full run: 30 passed + 1 skipped.
        assert report["testStats"]["bySuite"] == {"unit": 31}

    def test_incremental_only_means_total_null(self, repo):
        task_dir = make_task(repo)
        cmd_record_check(check_args(passed=5, failed=0, scope="incremental", suite="unit"))
        report = load_report(task_dir)
        assert report["testStats"]["totalCases"] is None
        assert report["testStats"]["bySuite"] == {}
        # Detail layer still carries the run.
        assert len(report["testStats"]["runs"]) == 1

    def test_suite_without_full_run_excluded(self, repo):
        task_dir = make_task(repo)
        cmd_record_check(check_args(passed=5, failed=0, scope="incremental", suite="unit"))
        cmd_record_check(check_args(passed=9, skipped=1, scope="full", suite="e2e"))
        report = load_report(task_dir)
        assert report["testStats"]["bySuite"] == {"e2e": 10}
        assert report["testStats"]["totalCases"] == 10

    def test_failed_to_passed_appends_test_failure_event(self, repo):
        task_dir = make_task(repo)
        cmd_record_check(check_args(passed=8, failed=3, scope="full", suite="unit", runner="pytest"))
        report = load_report(task_dir)
        assert report["fixEvents"] == []  # failing run itself is not an event

        cmd_record_check(check_args(passed=11, failed=0, scope="full", suite="unit", runner="pytest"))
        report = load_report(task_dir)
        assert len(report["fixEvents"]) == 1
        event = report["fixEvents"][0]
        new_run = report["testStats"]["runs"][-1]
        assert event["kind"] == "test_failure"
        assert event["ts"] == new_run["ts"]
        assert event["detail"] == "suite=unit runner=pytest prev_failed=3"
        assert event["fixer"] == "alice"

    def test_failed_to_failed_appends_no_event(self, repo):
        task_dir = make_task(repo)
        cmd_record_check(check_args(passed=8, failed=1, scope="full", suite="unit"))
        cmd_record_check(check_args(passed=9, failed=2, scope="full", suite="unit"))
        report = load_report(task_dir)
        assert report["fixEvents"] == []

    def test_events_scoped_to_same_suite(self, repo):
        task_dir = make_task(repo)
        cmd_record_check(check_args(passed=8, failed=4, scope="full", suite="unit"))
        # e2e turns green while unit is still red -> no cross-suite event.
        cmd_record_check(check_args(passed=12, failed=0, scope="full", suite="e2e"))
        report = load_report(task_dir)
        assert report["fixEvents"] == []

    def test_review_issues_appends_review_event(self, repo):
        task_dir = make_task(repo)
        cmd_record_check(check_args(review="failed", issues=2))
        report = load_report(task_dir)
        assert len(report["fixEvents"]) == 1
        assert report["fixEvents"][0]["kind"] == "review_issue"
        assert "issues_found=2" in report["fixEvents"][0]["detail"]
        assert report["fixEvents"][0]["fixer"] == "alice"
        assert report["extra"]["review"] == {
            "triggered": True, "passed": False, "issuesFound": 2,
        }

    def test_review_no_issues_no_event(self, repo):
        task_dir = make_task(repo)
        cmd_record_check(check_args(review="passed"))
        report = load_report(task_dir)
        assert report["fixEvents"] == []

    def test_review_replay_does_not_duplicate_event(self, repo):
        task_dir = make_task(repo)
        cmd_record_check(check_args(review="failed", issues=2))
        cmd_record_check(check_args(review="failed", issues=2))  # identical replay
        report = load_report(task_dir)
        assert len(report["fixEvents"]) == 1

        # A different issue count is a new review invocation -> new event.
        cmd_record_check(check_args(review="failed", issues=5))
        report = load_report(task_dir)
        assert len(report["fixEvents"]) == 2
        assert "issues_found=5" in report["fixEvents"][1]["detail"]

    def test_extra_mirrors_meta_flags(self, repo):
        task_dir = make_task(repo)
        cmd_record_check(check_args(round=True, teacher=True))
        cmd_record_check(check_args(round=True, fuse=True))
        report = load_report(task_dir)
        assert report["extra"]["fixRounds"] == 2
        assert report["extra"]["fuseCount"] == 2
        assert report["extra"]["teacherConsultations"] == 1

    def test_creates_report_when_missing(self, repo):
        # Task started before the projection existed: record-check backfills.
        task_dir = make_task(repo, status="in_progress", started_at="2026-08-16T09:00:00+08:00")
        assert not (task_dir / "report.json").exists()
        cmd_record_check(check_args(passed=1, failed=0, scope="full", suite="unit"))
        report = load_report(task_dir)
        assert report["taskNo"] == TASK_DIR_NAME
        assert report["taskStartTime"] == "2026-08-16T09:00:00+08:00"
        assert report["testStats"]["totalCases"] == 1

    def test_corrupt_report_rebuilt_with_warning(self, repo, capsys):
        task_dir = make_task(repo)
        (task_dir / "report.json").write_text("{not valid json", encoding="utf-8")
        assert cmd_record_check(check_args(passed=2, failed=0, scope="full", suite="unit")) == 0

        report = load_report(task_dir)
        assert report["schemaVersion"] == 1
        assert report["taskNo"] == TASK_DIR_NAME
        assert report["fixEvents"] == []
        assert report["testStats"]["totalCases"] == 2
        assert "not valid JSON" in capsys.readouterr().err

    def test_missing_developer_reporter_null(self, repo):
        (repo / ".trellis" / ".developer").unlink()
        task_dir = make_task(repo)
        assert task_mod.cmd_start(argparse.Namespace(dir=TASK_DIR_NAME)) == 0
        report = load_report(task_dir)
        assert report["reporter"] is None


# =============================================================================
# finish: taskEndTime
# =============================================================================

class TestFinish:
    def test_finish_writes_end_time(self, repo, monkeypatch):
        monkeypatch.setenv("TRELLIS_CONTEXT_ID", "test-session-1")
        task_dir = make_task(repo)
        assert task_mod.cmd_start(argparse.Namespace(dir=TASK_DIR_NAME)) == 0
        assert task_mod.cmd_finish(argparse.Namespace()) == 0

        report = load_report(task_dir)
        assert report["taskEndTime"] is not None
        assert report["taskStartTime"] is not None
        assert report["taskEndTime"] >= report["taskStartTime"]


# =============================================================================
# archive: completed vs aborted
# =============================================================================

class TestArchive:
    def test_completed_archive_writes_completed_at_iso(self, repo):
        task_dir = make_task(repo, status="in_progress", started_at="2026-08-16T09:00:00+08:00",
                             meta={"quality_checks": [
                                 {"ts": "2026-08-16T10:00:00+08:00", "scope": "full",
                                  "suite": "unit", "passed": 10, "failed": 0, "skipped": 2},
                             ]})
        rc = cmd_archive(argparse.Namespace(
            name=TASK_DIR_NAME, no_commit=True, status="completed", reason=None))
        assert rc == 0

        archived = repo / ".trellis" / "tasks" / "archive" / "2026-08" / TASK_DIR_NAME
        task_data = read_json(archived / "task.json")
        report = load_report(archived)  # report.json followed the directory
        assert report["taskEndTime"] == task_data["completedAtIso"]
        assert report["taskNo"] == TASK_DIR_NAME
        assert report["testStats"]["totalCases"] == 12

    def test_aborted_archive_keeps_end_time_null(self, repo):
        task_dir = make_task(repo, status="in_progress", started_at="2026-08-16T09:00:00+08:00",
                             meta={"quality_checks": [
                                 {"ts": "2026-08-16T10:00:00+08:00", "scope": "full",
                                  "suite": "unit", "passed": 10, "failed": 0, "skipped": 0},
                             ]})
        rc = cmd_archive(argparse.Namespace(
            name=TASK_DIR_NAME, no_commit=True, status="aborted", reason="fuse_exhausted"))
        assert rc == 0

        archived = repo / ".trellis" / "tasks" / "archive" / "2026-08" / TASK_DIR_NAME
        report = load_report(archived)
        assert report["taskEndTime"] is None
        # Projections are still refreshed on the aborted path.
        assert report["testStats"]["totalCases"] == 10


# =============================================================================
# projectUrl normalization (pure functions)
# =============================================================================

class TestNormalizeGitUrl:
    @pytest.mark.parametrize("raw,expected", [
        ("git@github.com:owner/repo.git", "https://github.com/owner/repo"),
        ("ssh://git@gitlab.com/owner/repo.git", "https://gitlab.com/owner/repo"),
        ("https://github.com/owner/repo.git", "https://github.com/owner/repo"),
        ("https://github.com/owner/repo", "https://github.com/owner/repo"),
        ("  git@github.com:owner/repo.git  ", "https://github.com/owner/repo"),
    ])
    def test_normalization(self, raw, expected):
        from common.report_store import normalize_git_url
        assert normalize_git_url(raw) == expected

    def test_project_url_none_outside_git_repo(self, repo):
        from common.report_store import get_project_url
        assert get_project_url(repo) is None


# =============================================================================
# Template parity guard: instance and shipped template must stay identical
# =============================================================================

class TestTemplateParity:
    REPO_ROOT = Path(__file__).resolve().parents[3]
    INSTANCE = REPO_ROOT / ".trellis" / "scripts" / "common" / "report_store.py"
    TEMPLATE = REPO_ROOT / "packages" / "cli" / "src" / "templates" / "trellis" / "scripts" / "common" / "report_store.py"

    def test_report_store_identical_in_template(self):
        assert self.TEMPLATE.is_file(), "template copy of report_store.py is missing"
        assert self.INSTANCE.read_text(encoding="utf-8") == self.TEMPLATE.read_text(encoding="utf-8")

    def test_template_wires_report_hooks(self):
        task_py = (self.REPO_ROOT / "packages" / "cli" / "src" / "templates"
                   / "trellis" / "scripts" / "task.py").read_text(encoding="utf-8")
        task_store_py = (self.REPO_ROOT / "packages" / "cli" / "src" / "templates"
                         / "trellis" / "scripts" / "common" / "task_store.py").read_text(encoding="utf-8")
        assert "ensure_report_started" in task_py
        assert "finalize_report" in task_py
        assert "refresh_report_on_check" in task_store_py
        assert "finalize_report" in task_store_py
