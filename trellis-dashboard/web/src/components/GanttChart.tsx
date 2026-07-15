import { useMemo, useState } from 'react';
import { scaleTime } from '@visx/scale';
import { Bar } from '@visx/shape';
import { Group } from '@visx/group';
import { AxisBottom } from '@visx/axis';
import type { RichTask, TaskStatus } from '@/types/api';

const TASK_BAR_HEIGHT = 14;
const TASK_ROW_HEIGHT = 24;
const LABEL_WIDTH = 160;
const MARGIN = { top: 8, right: 16, bottom: 28, left: LABEL_WIDTH };
const MIN_CHART_WIDTH = 800;
const INITIAL_TASKS = 30;
const LOAD_STEP = 30;

const STATUS_STYLE: Record<TaskStatus, { fill: string; stroke: string; opacity: number }> = {
  planning: { fill: '#fbbf24', stroke: '#d97706', opacity: 0.8 },
  in_progress: { fill: '#60a5fa', stroke: '#2563eb', opacity: 0.8 },
  completed: { fill: '#d1d5db', stroke: '#9ca3af', opacity: 0.6 },
};

const STATUS_LABEL: Record<TaskStatus, string> = {
  planning: '规划',
  in_progress: '进行',
  completed: '完成',
};

interface ProjectGroup {
  projectId: string;
  projectName: string;
  tasks: RichTask[];
}

function fmtDate(d: Date): string {
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

function fmtDuration(task: RichTask): string {
  const start = new Date(task.createdAt);
  const end = task.completedAt ? new Date(task.completedAt) : new Date();
  const days = Math.round((end.getTime() - start.getTime()) / 86400000);
  if (days === 0) return '当天';
  return `${days}天`;
}

function ProjectGantt({ group }: { group: ProjectGroup }) {
  const [visibleCount, setVisibleCount] = useState(INITIAL_TASKS);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [containerWidth, setContainerWidth] = useState(MIN_CHART_WIDTH);

  const sortedTasks = useMemo(
    () => [...group.tasks].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()),
    [group.tasks],
  );

  const visibleTasks = sortedTasks.slice(0, visibleCount);
  const hasMore = sortedTasks.length > visibleCount;

  if (visibleTasks.length === 0) return null;

  const allDates = visibleTasks.flatMap((t) => {
    const c = new Date(t.createdAt);
    const comp = t.completedAt ? new Date(t.completedAt) : new Date();
    return [c, comp];
  });

  const minDate = new Date(Math.min(...allDates.map((d) => d.getTime())));
  const maxDate = new Date(Math.max(...allDates.map((d) => d.getTime())));
  minDate.setHours(0, 0, 0, 0);
  maxDate.setHours(23, 59, 59, 999);

  const chartWidth = Math.max(containerWidth, MIN_CHART_WIDTH);
  const daySpan = Math.ceil((maxDate.getTime() - minDate.getTime()) / 86400000);
  const tickCount = Math.min(Math.max(daySpan, 2), 12);

  const innerWidth = chartWidth - MARGIN.left - MARGIN.right;
  const xScale = scaleTime({ domain: [minDate, maxDate], range: [0, innerWidth] });
  const chartHeight = visibleTasks.length * TASK_ROW_HEIGHT + MARGIN.top + MARGIN.bottom;
  const statusCounts = group.tasks.reduce((acc, t) => {
    acc[t.status] = (acc[t.status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const tickValues = Array.from({ length: tickCount }, (_, i) => {
    const t = minDate.getTime() + ((maxDate.getTime() - minDate.getTime()) * i) / (tickCount - 1);
    return new Date(t);
  });

  return (
    <div
      className="rounded-lg border border-neutral-200 bg-white shadow-sm mb-4 overflow-hidden"
      data-testid={`project-gantt-${group.projectId}`}
    >
      <div className="flex items-center justify-between px-4 py-2.5 border-b bg-neutral-50">
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold text-neutral-800">{group.projectName}</span>
          <span className="text-xs text-neutral-400">{group.tasks.length} tasks</span>
          <div className="flex gap-2 ml-2">
            {(['planning', 'in_progress', 'completed'] as TaskStatus[]).map((s) =>
              statusCounts[s] ? (
                <span key={s} className="inline-flex items-center gap-1 text-xs text-neutral-500">
                  <span
                    className="inline-block w-2 h-2 rounded-sm"
                    style={{ background: STATUS_STYLE[s].fill }}
                  />
                  {STATUS_LABEL[s]} {statusCounts[s]}
                </span>
              ) : null,
            )}
          </div>
        </div>
        {hasMore && (
          <button
            onClick={() => setVisibleCount((c) => c + LOAD_STEP)}
            className="text-xs px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors"
          >
            +{sortedTasks.length - visibleCount} 更多
          </button>
        )}
      </div>

      <div
        className="overflow-x-auto relative"
        ref={(el) => {
          if (el && el.clientWidth > containerWidth) setContainerWidth(el.clientWidth);
        }}
      >
        <svg width={chartWidth} height={chartHeight} style={{ display: 'block' }}>
          <Group top={MARGIN.top} left={MARGIN.left}>
            {tickValues.map((date, i) => {
              const x = xScale(date);
              return (
                <Group key={i}>
                  <line x1={x} x2={x} y1={0} y2={visibleTasks.length * TASK_ROW_HEIGHT} stroke="#f0f0f0" strokeWidth={1} />
                  <text x={x} y={visibleTasks.length * TASK_ROW_HEIGHT + 14} textAnchor="middle" fontSize={10} fill="#aaa">
                    {fmtDate(date)}
                  </text>
                </Group>
              );
            })}

            {visibleTasks.map((task, idx) => {
              const y = idx * TASK_ROW_HEIGHT;
              const barY = y + (TASK_ROW_HEIGHT - TASK_BAR_HEIGHT) / 2;
              const taskStart = new Date(task.createdAt);
              taskStart.setHours(0, 0, 0, 0);
              let taskEnd = task.completedAt ? new Date(task.completedAt) : new Date();
              if (taskEnd.getTime() - taskStart.getTime() < 86400000) {
                taskEnd = new Date(taskStart);
                taskEnd.setHours(23, 59, 59, 999);
              }
              const x = xScale(taskStart);
              const rawWidth = xScale(taskEnd) - x;
              const barWidth = Math.max(rawWidth, xScale(new Date(taskStart.getTime() + 86400000)) - xScale(taskStart));
              const style = STATUS_STYLE[task.status] ?? STATUS_STYLE.completed;
              const isHovered = hoveredIdx === idx;
              return (
                <Group key={`${group.projectId}-${task.id}-${idx}`}>
                  {idx % 2 === 1 && (
                    <rect x={-MARGIN.left + LABEL_WIDTH} y={y} width={chartWidth} height={TASK_ROW_HEIGHT} fill="#fafafa" />
                  )}
                  <text
                    x={-8}
                    y={y + TASK_ROW_HEIGHT / 2}
                    dy="0.3em"
                    textAnchor="end"
                    fontSize={10}
                    fill={isHovered ? '#333' : '#888'}
                    fontWeight={isHovered ? 500 : 400}
                  >
                    {task.title.length > 22 ? task.title.slice(0, 22) + '…' : task.title}
                  </text>
                  <Bar
                    x={x}
                    y={barY}
                    width={barWidth}
                    height={TASK_BAR_HEIGHT}
                    fill={style.fill}
                    stroke={style.stroke}
                    strokeWidth={isHovered ? 1.5 : 0.5}
                    fillOpacity={isHovered ? 1 : style.opacity}
                    rx={3}
                    style={{ cursor: 'pointer', transition: 'fill-opacity 0.15s' }}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  />
                  {barWidth > 40 && (
                    <text
                      x={x + barWidth / 2}
                      y={barY + TASK_BAR_HEIGHT / 2}
                      dy="0.3em"
                      textAnchor="middle"
                      fontSize={9}
                      fill="#fff"
                      fontWeight={500}
                      style={{ pointerEvents: 'none' }}
                    >
                      {fmtDuration(task)}
                    </text>
                  )}
                </Group>
              );
            })}

            {hoveredIdx !== null && visibleTasks[hoveredIdx] && (
              <Group>
                {(() => {
                  const task = visibleTasks[hoveredIdx];
                  const y = hoveredIdx * TASK_ROW_HEIGHT;
                  const start = new Date(task.createdAt);
                  const end = task.completedAt ? new Date(task.completedAt) : new Date();
                  const tooltipW = 200;
                  const tooltipX = Math.min(xScale(start) + 10, innerWidth - tooltipW - 10);
                  const tooltipY = Math.max(y - 36, -4);
                  return (
                    <>
                      <rect x={tooltipX} y={tooltipY} width={tooltipW} height={32} fill="#1f2937" rx={6} />
                      <text x={tooltipX + 8} y={tooltipY + 13} fontSize={10} fill="#fff" fontWeight={500}>
                        {task.title.slice(0, 24)}
                      </text>
                      <text x={tooltipX + 8} y={tooltipY + 25} fontSize={9} fill="#9ca3af">
                        {fmtDate(start)} → {fmtDate(end)} · {fmtDuration(task)}
                      </text>
                    </>
                  );
                })()}
              </Group>
            )}
          </Group>
        </svg>
      </div>
    </div>
  );
}

export function GanttChart({
  tasks,
  startDate,
  endDate,
}: {
  tasks: RichTask[];
  startDate?: string;
  endDate?: string;
}) {
  const groups = useMemo(() => {
    const grouped = new Map<string, ProjectGroup>();
    const filtered = tasks.filter((t) => {
      if (startDate && new Date(t.createdAt) < new Date(startDate)) return false;
      if (endDate && new Date(t.createdAt) > new Date(endDate)) return false;
      return true;
    });
    for (const t of filtered) {
      if (!grouped.has(t.projectId)) {
        grouped.set(t.projectId, { projectId: t.projectId, projectName: t.projectId, tasks: [] });
      }
      grouped.get(t.projectId)!.tasks.push(t);
    }
    return Array.from(grouped.values()).sort((a, b) => b.tasks.length - a.tasks.length);
  }, [tasks, startDate, endDate]);

  if (groups.length === 0) {
    return <div className="text-neutral-500 text-sm">暂无甘特图数据</div>;
  }

  return (
    <div data-testid="gantt-chart" className="space-y-2">
      {groups.map((group) => (
        <ProjectGantt key={group.projectId} group={group} />
      ))}
    </div>
  );
}
