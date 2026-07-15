import { useMemo, useState } from 'react';
import { scaleLinear, scalePoint } from '@visx/scale';
import { LinePath, Circle } from '@visx/shape';
import { Group } from '@visx/group';
import { curveLinear } from '@visx/curve';
import { ParentSize } from '@visx/responsive';
import type { RichTask } from '@/types/api';
import type { TimeGranularity } from '@/stores';

const HEIGHT = 200;
const MARGIN = { top: 20, right: 20, bottom: 30, left: 40 };

interface PeriodData {
  period: string;
  label: string;
  created: number;
  completed: number;
}

function getPeriodKey(date: Date, granularity: TimeGranularity): { key: string; label: string } {
  const y = date.getFullYear();
  const m = date.getMonth();
  if (granularity === 'week') {
    const week = getISOWeek(date);
    return { key: `${y}-W${String(week).padStart(2, '0')}`, label: `${y} W${week}` };
  }
  if (granularity === 'month') {
    const mm = String(m + 1).padStart(2, '0');
    return { key: `${y}-${mm}`, label: `${y}-${mm}` };
  }
  if (granularity === 'quarter') {
    const q = Math.floor(m / 3) + 1;
    return { key: `${y}-Q${q}`, label: `${y} Q${q}` };
  }
  return { key: `${y}`, label: `${y}` };
}

function getISOWeek(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function aggregateByPeriod(
  tasks: RichTask[],
  granularity: TimeGranularity,
  start?: string,
  end?: string,
): PeriodData[] {
  const periods = new Map<string, PeriodData>();
  const startDate = start ? new Date(start) : null;
  const endDate = end ? new Date(end) : null;

  for (const t of tasks) {
    const createdDate = new Date(t.createdAt);
    if (startDate && createdDate < startDate) continue;
    if (endDate && createdDate > endDate) continue;

    const cKey = getPeriodKey(createdDate, granularity);
    if (!periods.has(cKey.key)) {
      periods.set(cKey.key, { period: cKey.key, label: cKey.label, created: 0, completed: 0 });
    }
    periods.get(cKey.key)!.created++;

    if (t.completedAt) {
      const completedDate = new Date(t.completedAt);
      const compKey = getPeriodKey(completedDate, granularity);
      if (!periods.has(compKey.key)) {
        periods.set(compKey.key, { period: compKey.key, label: compKey.label, created: 0, completed: 0 });
      }
      periods.get(compKey.key)!.completed++;
    }
  }
  return Array.from(periods.values()).sort((a, b) => a.period.localeCompare(b.period));
}

const GRANULARITY_LABELS: Record<TimeGranularity, string> = {
  week: '周',
  month: '月',
  quarter: '季',
  year: '年',
};

export function HealthTrendChart({
  tasks,
  projectName,
  granularity = 'month',
  startDate,
  endDate,
}: {
  tasks: RichTask[];
  projectName?: string;
  granularity?: TimeGranularity;
  startDate?: string;
  endDate?: string;
}) {
  const data = useMemo(
    () => aggregateByPeriod(tasks, granularity, startDate, endDate),
    [tasks, granularity, startDate, endDate],
  );

  if (data.length === 0) {
    return <div className="text-sm text-neutral-400">暂无趋势数据</div>;
  }

  return (
    <div data-testid="health-trend-chart" className="border rounded p-3">
      <div className="text-sm font-medium mb-2">
        {projectName ? `${projectName} 趋势（按${GRANULARITY_LABELS[granularity]}）` : `汇总趋势（按${GRANULARITY_LABELS[granularity]}）`}
      </div>
      <ParentSize>
        {({ width }) => <TrendSvg width={Math.max(width, 300)} data={data} />}
      </ParentSize>
      <div className="flex gap-4 text-xs mt-1">
        <span className="flex items-center gap-1">
          <span className="inline-block w-3 h-0.5 bg-blue-500" /> Created
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-3 h-0.5 bg-green-500 border-dashed" /> Completed
        </span>
      </div>
    </div>
  );
}

function TrendSvg({ width, data }: { width: number; data: PeriodData[] }) {
  const [hovered, setHovered] = useState<PeriodData | null>(null);
  const innerWidth = width - MARGIN.left - MARGIN.right;
  const innerHeight = HEIGHT - MARGIN.top - MARGIN.bottom;

  const xScale = scalePoint({ domain: data.map((d) => d.period), range: [0, innerWidth], padding: 0.5 });
  const maxValue = Math.max(...data.flatMap((d) => [d.created, d.completed]), 1);
  const yScale = scaleLinear({ domain: [0, maxValue], range: [innerHeight, 0] });

  return (
    <svg width={width} height={HEIGHT}>
      <Group top={MARGIN.top} left={MARGIN.left}>
        {[0, maxValue].map((tick) => (
          <Group key={tick}>
            <LinePath data={[{ x: 0, y: yScale(tick) }, { x: innerWidth, y: yScale(tick) }]} x={(d) => d.x} y={(d) => d.y} stroke="#e5e5e5" strokeWidth={1} />
            <text x={-8} y={yScale(tick)} dy="0.3em" textAnchor="end" fontSize={10} fill="#999">{tick}</text>
          </Group>
        ))}
        <LinePath data={data} x={(d) => xScale(d.period) ?? 0} y={(d) => yScale(d.created)} stroke="#3b82f6" strokeWidth={2} curve={curveLinear} />
        <LinePath data={data} x={(d) => xScale(d.period) ?? 0} y={(d) => yScale(d.completed)} stroke="#22c55e" strokeWidth={2} strokeDasharray="4 2" curve={curveLinear} />
        {data.map((d) => (
          <Group key={d.period}>
            <Circle cx={xScale(d.period) ?? 0} cy={yScale(d.created)} r={3} fill="#3b82f6" />
            <Circle cx={xScale(d.period) ?? 0} cy={yScale(d.completed)} r={3} fill="#22c55e" />
            <Circle cx={xScale(d.period) ?? 0} cy={0} r={8} fill="transparent" onMouseEnter={() => setHovered(d)} onMouseLeave={() => setHovered(null)} />
            <text x={xScale(d.period) ?? 0} y={innerHeight + 18} textAnchor="middle" fontSize={10} fill="#999">{d.label}</text>
          </Group>
        ))}
        {hovered && (
          <Group>
            <rect x={(xScale(hovered.period) ?? 0) - 50} y={-15} width={100} height={35} fill="white" stroke="#ccc" rx={4} />
            <text x={(xScale(hovered.period) ?? 0) - 40} y={0} fontSize={10} fill="#333">+{hovered.created} / done{hovered.completed}</text>
            <text x={(xScale(hovered.period) ?? 0) - 40} y={14} fontSize={9} fill="#999">{hovered.label}</text>
          </Group>
        )}
      </Group>
    </svg>
  );
}
