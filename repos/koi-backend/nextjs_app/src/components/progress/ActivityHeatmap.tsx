'use client';
import { useI18n } from '@/lib/i18n/I18n';

import { useState } from 'react';
import { heatmapWeeks, type HeatmapCell } from '@/lib/progress/dashboardModel';

/** Sequential ramp on the KOI blue (--neo-blue at step 3); --neo-gray means no saved activity that day. */
const STEPS = ['#F4F4F4', '#C7D6FA', '#86A6F3', '#2D63EB', '#16399A'];
const LEGEND = ['0', '1', '2', '3', '4+'];
const step = (count: number) => Math.min(STEPS.length - 1, count);
const ROWS = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'];
const describe = (cell: HeatmapCell) => `${cell.day}: ${cell.count} saved ${cell.count === 1 ? 'activity' : 'activities'}`;

/** Calendar of saved activity records (check-ins, breathing, completed conversations) per Asia/Karachi day. */
export default function ActivityHeatmap({ days, weeks = 13, now = Date.now() }: { days: ReadonlyMap<string, number>; weeks?: number; now?: number }) {
  const { t } = useI18n();
  const [focus, setFocus] = useState<HeatmapCell | null>(null);
  const columns = heatmapWeeks(days, weeks, now);
  const total = [...days.values()].reduce((sum, count) => sum + count, 0);
  if (!total) return <p>{t("No data yet.")}</p>;
  const size = 14, gap = 2, left = 26;
  return <figure className="my-3">
    <figcaption className="font-bold">{t("Saved activity by day (last ")}{weeks} {t("weeks, Asia/Karachi)")}</figcaption>
    <svg role="img" aria-label={`Saved activity calendar for the last ${weeks} weeks. Days with activity are also listed below.`} viewBox={`0 0 ${left + columns.length * (size + gap)} ${7 * (size + gap)}`} className="w-full max-w-md" onMouseLeave={() => setFocus(null)}>
      {ROWS.map((label, row) => label && <text key={label} x={0} y={row * (size + gap) + 11} fontSize="9" fill="#52514e">{t(label)}</text>)}
      {columns.map((column, w) => column.map((cell, d) => !cell.future && <rect key={cell.day} x={left + w * (size + gap)} y={d * (size + gap)} width={size} height={size} rx={3}
        fill={STEPS[step(cell.count)]} stroke={focus?.day === cell.day ? '#000' : '#d6d6d6'} strokeWidth={focus?.day === cell.day ? 1.5 : 0.75} onMouseEnter={() => setFocus(cell)}><title>{describe(cell)}</title></rect>))}
    </svg>
    <p className="text-sm" aria-live="off">{t(focus ? describe(focus) : 'Hover a day to see its count.')}</p>
    <div className="flex items-center gap-1 text-xs mt-1" aria-label={t("Legend: saved activities per day")}>
      <span>{t("Fewer")}</span>{STEPS.map((color, index) => <span key={color} className="inline-flex items-center gap-1"><svg width="12" height="12" aria-hidden="true"><rect width="12" height="12" rx="3" fill={color} /></svg>{LEGEND[index]}</span>)}<span>{t("More")}</span>
    </div>
    <details className="mt-2"><summary className="cursor-pointer text-sm">{t("Days with saved activity")}</summary>
      <ul className="flex flex-wrap gap-2 mt-2">{[...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, count]) => <li className="border-2 border-black rounded-lg p-1 text-sm" key={day}>{day}: {count}</li>)}</ul>
    </details>
  </figure>;
}
