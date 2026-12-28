import { useId, useState } from 'react';
import { Shimmer } from '../../../../frontend/src/components/common/LoadingSkeleton';
import { usePortal } from '../../portalContext';
import {
  ANALYTICS_SKILL_COLORS,
  formatMinutesSeconds,
} from '../analyticsConstants';
import './analyticsCharts.css';

const CHART_LAYOUTS = {
  progress: { width: 1080, height: 310, minWidth: 780, padL: 42, padR: 24, padT: 20, padB: 64 },
  tasks: { width: 760, height: 310, minWidth: 600, padL: 48, padR: 16, padT: 24, padB: 56, labelOffset: 14, barRadius: 7 },
  community: { width: 1220, height: 270, minWidth: 820, padL: 56, padR: 24, padT: 18, padB: 56, labelOffset: 16, barRadius: 6 },
};
const BAR_WIDTH = 14;
const BAR_SHIMMER_PROFILES = {
  score: [
    0.18, 0.64, 0.43, 0.12, 0.95, 0.33, 0.14, 0.29, 0.68, 0.52, 0.31,
    0.35, 0.45, 0.56, 0.67, 0.31, 0.26, 0.56, 0.57, 0.12, 0.28, 0.7,
  ],
  time: [
    0.035, 0.04, 0.08, 0.035, 0.035, 0.035, 0.035, 0, 0, 0.085, 0.06,
    0.79, 0.55, 0.04, 0, 0.17, 0.07, 0.07, 0.035, 0.05, 0.38, 0.94,
  ],
  community: [
    0.05, 0.28, 0.11, 0, 0.05, 0, 0, 0.17, 0, 0.06, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.62,
  ],
};
const GAUGE_PATH = 'M 16 70 A 54 54 0 0 1 124 70';

function ChartFrame({ layout, decorative, children }) {
  return (
    <div className={`w-full overflow-x-auto${decorative ? ' invisible' : ''}`} aria-hidden={decorative}>
      <div style={{ minWidth: layout.minWidth }}>
        <svg viewBox={`0 0 ${layout.width} ${layout.height}`} className="w-full h-auto overflow-visible">
          {children}
        </svg>
      </div>
    </div>
  );
}

export function AnalyticsChartPlaceholder({ type, loading, children }) {
  return <div className="relative">
    <ChartFrame layout={CHART_LAYOUTS[type]} decorative />
    {loading ? <Shimmer className="analytics-shimmer absolute inset-0 rounded-xl" /> : (
      <div className="absolute inset-0 grid place-items-center px-4 text-center text-sm text-slate-600 dark:text-zinc-300">
        {children}
      </div>
    )}
  </div>;
}

function PlotShimmer({ width, height, children }) {
  const id = useId();
  return <>
    <defs>
      <mask id={`${id}-shape`}>
        <g fill="white">{children}</g>
      </mask>
      <linearGradient id={`${id}-highlight`} className="text-white dark:text-zinc-500">
        <stop offset="25%" stopColor="currentColor" stopOpacity="0" />
        <stop offset="50%" stopColor="currentColor" stopOpacity="0.8" />
        <stop offset="75%" stopColor="currentColor" stopOpacity="0" />
      </linearGradient>
    </defs>
    <g mask={`url(#${id}-shape)`}>
      <rect width={width} height={height} className="analytics-plot-base" />
      <rect width={width} height={height} fill={`url(#${id}-highlight)`} className="analytics-plot-sweep motion-reduce:hidden" />
    </g>
  </>;
}

function TaskAxisLabel({ task, layout, x }) {
  const y = layout.height - layout.padB + layout.labelOffset;
  return <text x={x} y={y} transform={`rotate(-35 ${x} ${y})`} textAnchor="end"
    className={`fill-slate-500 ${layout === CHART_LAYOUTS.community ? 'text-[10.5px]' : 'text-[10px]'}`}>
    {task.code}
  </text>;
}

export function AnalyticsBarChartSkeleton({ tasks, mode }) {
  const { portalDarkMode: darkMode } = usePortal();
  const community = mode === 'community';
  const layout = community ? CHART_LAYOUTS.community : CHART_LAYOUTS.tasks;
  const { width, height, padL, padR, padT, padB, barRadius } = layout;
  const baseline = height - padB;
  const plotHeight = baseline - padT;
  const colWidth = (width - padL - padR) / Math.max(1, tasks.length);
  const ticks = Array.from({ length: 10 }, (_, index) => baseline - plotHeight * index / 9);
  const tickLabelWidth = mode === 'time' ? 26 : 12;
  const valueWidth = mode === 'time' ? 22 : 12;
  const profile = BAR_SHIMMER_PROFILES[mode];
  const bars = tasks.map((task, index) => {
    const profileIndex = Math.round(index * (profile.length - 1) / Math.max(1, tasks.length - 1));
    const portion = profile[profileIndex];
    const barHeight = portion ? Math.max(community ? 6 : 8, portion * plotHeight) : 0;
    return { task, x: padL + (index + 0.5) * colWidth, barHeight, y: baseline - barHeight };
  });
  const gridColor = darkMode ? '#262c38' : community ? '#eef2f6' : '#e2e8f0';
  const baselineColor = darkMode ? '#475569' : '#94a3b8';

  return <ChartFrame layout={layout}>
    <g aria-hidden="true">
      {ticks.map((y, index) => <line key={y} x1={padL} x2={width - padR} y1={y} y2={y}
        stroke={index === 0 ? baselineColor : gridColor} strokeDasharray={!community && index > 0 ? '3 3' : undefined} />)}
      {bars.map(({ task, x }) => <TaskAxisLabel key={task.code} task={task} layout={layout} x={x} />)}
      <PlotShimmer width={width} height={height}>
        {ticks.map((y) => <rect key={y} x={padL - 8 - tickLabelWidth} y={y - 2.5} width={tickLabelWidth} height={5} rx={2.5} />)}
        {bars.filter(({ barHeight }) => barHeight > 0).map(({ task, x, y, barHeight }) => <g key={task.code}>
          <rect x={x - BAR_WIDTH / 2} y={y} width={BAR_WIDTH} height={barHeight} rx={barRadius} />
          {!community && <rect x={x - valueWidth / 2} y={y - 13} width={valueWidth} height={5} rx={2.5} />}
        </g>)}
      </PlotShimmer>
    </g>
  </ChartFrame>;
}

export function SkillLegend({ pending = false }) {
  const { portalDarkMode: darkMode } = usePortal();
  return (
    <div aria-hidden={pending || undefined}
      className={`flex flex-wrap items-center justify-center gap-5 text-xs sm:text-sm font-medium ${
        darkMode ? 'text-zinc-300' : 'text-slate-600'
      }`}
    >
      {Object.entries(ANALYTICS_SKILL_COLORS).map(([skill, color]) => (
        <span key={skill} className="inline-flex items-center gap-2">
          {pending ? <Shimmer className="analytics-shimmer size-2.5 rounded-full" /> : (
            <span className="size-2.5 rounded-full" style={{ backgroundColor: color }} />
          )}
          <span className="relative">
            <span className={pending ? 'invisible' : undefined}>{skill}</span>
            {pending && <Shimmer className="analytics-shimmer absolute inset-x-0 top-1/2 h-2.5 -translate-y-1/2" />}
          </span>
        </span>
      ))}
    </div>
  );
}

/**
 * Multi-series smooth SVG area/line timeline chart supporting 1 or all 4 skills
 * simultaneously across dates and scores 0–90.
 */
export function ProgressAreaChart({ dates, seriesBySkill }) {
  const { portalDarkMode: darkMode } = usePortal();
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const layout = CHART_LAYOUTS.progress;
  const { width, height, padL, padR, padT, padB } = layout;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const yTicks = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90];
  const gridLineColor = darkMode ? '#262c38' : '#e2e8f0';
  const baseLineColor = darkMode ? '#475569' : '#94a3b8';
  const dotStroke = darkMode ? '#14171c' : '#ffffff';

  const getX = (idx) =>
    dates.length <= 1 ? padL + innerW / 2 : padL + (idx / (dates.length - 1)) * innerW;
  const getY = (val) => padT + innerH - (val / 90) * innerH;
  const baselineY = getY(0);

  const skillKeys = Object.keys(seriesBySkill);

  return (
    <ChartFrame layout={layout}>
      <defs>
        {skillKeys.map((skill) => (
          <linearGradient
            key={skill}
            id={`progressFill-${skill}`}
            x1="0"
            y1="0"
            x2="0"
            y2="1"
          >
            <stop offset="0%" stopColor={ANALYTICS_SKILL_COLORS[skill]} stopOpacity="0.32" />
            <stop offset="100%" stopColor={ANALYTICS_SKILL_COLORS[skill]} stopOpacity="0.03" />
          </linearGradient>
        ))}
      </defs>

      {yTicks.map((tick) => {
        const y = getY(tick);
        return (
          <g key={tick}>
            <line
              x1={padL}
              y1={y}
              x2={width - padR}
              y2={y}
              stroke={tick === 0 ? baseLineColor : gridLineColor}
              strokeDasharray={tick === 0 ? undefined : '4 4'}
              strokeWidth={1}
            />
            <text x={padL - 8} y={y + 4} textAnchor="end" className="fill-slate-400 text-[11px]">
              {tick}
            </text>
          </g>
        );
      })}

      {skillKeys.map((skill) => {
        const values = seriesBySkill[skill] || [];
        const coords = dates.flatMap((d, idx) => values[idx] == null ? [] : [{
          date: d,
          idx,
          x: getX(idx),
          y: getY(values[idx]),
        }]);

        let linePath = '';
        coords.forEach((pt, idx) => {
          if (idx === 0) {
            linePath += `M ${pt.x} ${pt.y}`;
            return;
          }
          const prev = coords[idx - 1];
          const cx = (prev.x + pt.x) / 2;
          linePath += ` C ${cx} ${prev.y}, ${cx} ${pt.y}, ${pt.x} ${pt.y}`;
        });

        const areaPath =
          coords.length > 0
            ? `${linePath} L ${coords[coords.length - 1].x} ${baselineY} L ${coords[0].x} ${baselineY} Z`
            : '';

        return (
          <g key={skill}>
            {areaPath && <path d={areaPath} fill={`url(#progressFill-${skill})`} />}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke={ANALYTICS_SKILL_COLORS[skill]}
                strokeWidth={2}
                strokeLinecap="round"
              />
            )}
            {coords.map((pt) => (
              <circle
                key={`${skill}-${pt.date}`}
                cx={pt.x}
                cy={pt.y}
                r={hoveredIdx === pt.idx ? 5 : 3.5}
                fill={ANALYTICS_SKILL_COLORS[skill]}
                stroke={dotStroke}
                strokeWidth={1.2}
              />
            ))}
          </g>
        );
      })}

      {/* Interactive X-axis ticks + shared multi-skill hover tooltip */}
      {dates.map((dateLabel, idx) => {
        const x = getX(idx);
        const isHovered = hoveredIdx === idx;
        const entries = skillKeys.map((s) => ({
          skill: s,
          val: seriesBySkill[s]?.[idx],
        })).filter(({ val }) => val != null);
        const maxVal = Math.max(0, ...entries.map((e) => e.val));

        return (
          <g
            key={dateLabel}
            onMouseEnter={() => setHoveredIdx(idx)}
            onMouseLeave={() => setHoveredIdx(null)}
            className="cursor-pointer"
          >
            <rect x={x - 12} y={padT} width={24} height={innerH + 10} fill="transparent" />
            <text
              x={x}
              y={baselineY + 14}
              transform={`rotate(-35 ${x} ${baselineY + 14})`}
              textAnchor="end"
              className="fill-slate-500 text-[10px]"
            >
              {dateLabel}
            </text>

            {isHovered && entries.length > 0 && (
              <g
                transform={`translate(${Math.min(x - 65, width - 175)}, ${Math.max(getY(maxVal) - 46, 4)})`}
              >
                <rect width="165" height="36" rx="6" fill="#0f172a" />
                <text x="82.5" y="14" textAnchor="middle" className="fill-cyan-300 text-[10px] font-bold">
                  {dateLabel}
                </text>
                <text x="82.5" y="28" textAnchor="middle" className="fill-white text-[9.5px] font-medium">
                  {entries.map((e) => `${e.skill[0]}:${e.val}`).join(' · ')}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </ChartFrame>
  );
}

/**
 * Vertical pill bar chart for both Score Graph (0-90) and Time Graph (MM:SS)
 * parameterized by track tasks and selected timeframe/question filters.
 */
export function TaskVerticalBarChart({
  tasks,
  mode,
  scoresByCode,
  timesByCode,
}) {
  const { portalDarkMode: darkMode } = usePortal();
  const [hoveredCode, setHoveredCode] = useState(null);
  const layout = CHART_LAYOUTS.tasks;
  const { width, height, padL, padR, padT, padB } = layout;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const gridLineColor = darkMode ? '#262c38' : '#e2e8f0';
  const baseLineColor = darkMode ? '#475569' : '#94a3b8';

  const maxTimeSec = Math.max(60, ...tasks.map((t) => timesByCode[t.code] || 0));
  const maxVal = mode === 'time' ? maxTimeSec : 90;

  const yTicks =
    mode === 'time'
      ? Array.from({ length: 10 }, (_, i) => Math.round((maxTimeSec / 9) * i))
      : [0, 10, 20, 30, 40, 50, 60, 70, 80, 90];

  const colW = innerW / tasks.length;

  return (
    <ChartFrame layout={layout}>
      {yTicks.map((tick) => {
        const y = padT + innerH - (tick / maxVal) * innerH;
        return (
          <g key={tick}>
            <line
              x1={padL}
              y1={y}
              x2={width - padR}
              y2={y}
              stroke={tick === 0 ? baseLineColor : gridLineColor}
              strokeDasharray={tick === 0 ? undefined : '3 3'}
              strokeWidth={1}
            />
            <text x={padL - 8} y={y + 4} textAnchor="end" className="fill-slate-400 text-[10px]">
              {mode === 'time' ? formatMinutesSeconds(tick) : tick}
            </text>
          </g>
        );
      })}

      {tasks.map((task, idx) => {
        const recorded = mode === 'time' ? timesByCode[task.code] : scoresByCode[task.code];
        const value = Math.round(recorded ?? 0);
        const barH = value > 0 ? Math.max(8, (value / maxVal) * innerH) : 0;
        const cx = padL + idx * colW + colW / 2;
        const barY = padT + innerH - barH;
        const displayValue = recorded == null ? '—' : mode === 'time' ? formatMinutesSeconds(value) : String(value);

        return (
          <g
            key={task.code}
            onMouseEnter={() => setHoveredCode(task.code)}
            onMouseLeave={() => setHoveredCode(null)}
            className="cursor-pointer"
          >
            {barH > 0 && (
              <>
                <text x={cx} y={barY - 6} textAnchor="middle" className="fill-slate-500 text-[10.5px] font-semibold">
                  {displayValue}
                </text>
                <rect
                  x={cx - BAR_WIDTH / 2}
                  y={barY}
                  width={BAR_WIDTH}
                  height={barH}
                  rx={layout.barRadius}
                  fill={ANALYTICS_SKILL_COLORS[task.skill]}
                />
              </>
            )}

            <TaskAxisLabel task={task} layout={layout} x={cx} />

            {hoveredCode === task.code && (
              <g transform={`translate(${Math.min(cx - 55, width - 175)}, 2)`}>
                <rect width="165" height="22" rx="5" fill="#0f172a" />
                <text x="82.5" y="14.5" textAnchor="middle" className="fill-white text-[10px] font-semibold">
                  {task.label.slice(0, 20)}: {displayValue}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </ChartFrame>
  );
}

/**
 * Semi-circular SVG gauge supporting skill-matched arc color and progress ratio.
 */
export function HalfCircleGauge({
  centerText,
  subText,
  progressRatio = 0,
  arcColor = '#eb8c44',
  pending = false,
}) {
  const { portalDarkMode: darkMode } = usePortal();
  const clamped = Math.max(0, Math.min(1, progressRatio));
  const arcLen = Math.PI * 54;
  const dashOffset = arcLen * (1 - clamped);

  return (
    <div className="flex flex-col items-center">
      <svg className="h-24 w-40" viewBox="0 0 140 80" aria-hidden="true">
        {pending ? <PlotShimmer width={140} height={80}>
          <path d={GAUGE_PATH} fill="none" stroke="white" strokeWidth={7} strokeLinecap="round" />
        </PlotShimmer> : <path
          d={GAUGE_PATH}
          fill="none"
          stroke={darkMode ? '#262c38' : '#eef2f6'}
          strokeWidth="7"
          strokeLinecap="round"
        />}
        {!pending && clamped > 0 && (
          <path
            d={GAUGE_PATH}
            fill="none"
            stroke={arcColor}
            strokeWidth="7"
            strokeDasharray={arcLen}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
          />
        )}
      </svg>
      <div className="-mt-8 flex h-7 items-baseline justify-center">
        {pending ? <div className="flex items-end gap-1 self-center">
          <Shimmer className="analytics-shimmer h-3 w-6 rounded-full" />
          {subText && <Shimmer className="analytics-shimmer h-2.5 w-9 rounded-full" />}
        </div> : <>
          <span className={`text-xl font-extrabold ${darkMode ? 'text-white' : 'text-slate-800'}`}>{centerText}</span>
          {subText && <span className="text-xs font-medium text-slate-400 ml-1">/ {subText}</span>}
        </>}
      </div>
    </div>
  );
}

function formatCompactCount(val) {
  if (val >= 1000) return `${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}K`;
  return String(val);
}

/**
 * Community 24-hour task volume bar chart rendered at the bottom of analytics pages.
 */
export function Last24HoursCommunityChart({ tasks }) {
  const { portalDarkMode: darkMode } = usePortal();
  const [hoveredCode, setHoveredCode] = useState(null);
  const layout = CHART_LAYOUTS.community;
  const { width, height, padL, padR, padT, padB } = layout;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const peak = Math.max(0, ...tasks.map((t) => Number(t.communityCount) || 0));
  const maxVal = Math.max(9, Math.ceil(peak / 9) * 9);
  const gridLineColor = darkMode ? '#262c38' : '#eef2f6';
  const baseLineColor = darkMode ? '#475569' : '#94a3b8';
  const yTicks = Array.from({ length: 10 }, (_, idx) => {
    const val = Math.round((maxVal / 9) * idx);
    return { val, label: formatCompactCount(val) };
  });

  const colW = innerW / Math.max(1, tasks.length);

  return (
    <ChartFrame layout={layout}>
      {yTicks.map((t, tIdx) => {
        const y = padT + innerH - (t.val / maxVal) * innerH;
        return (
          <g key={`${tIdx}-${t.val}`}>
            <line
              x1={padL}
              y1={y}
              x2={width - padR}
              y2={y}
              stroke={t.val === 0 ? baseLineColor : gridLineColor}
              strokeWidth={1}
            />
            <text x={padL - 8} y={y + 4} textAnchor="end" className="fill-slate-400 text-[11px]">
              {t.label}
            </text>
          </g>
        );
      })}

      {tasks.map((task, idx) => {
        const count = Number(task.communityCount) || 0;
        const barH = count > 0 ? Math.max(6, (count / maxVal) * innerH) : 0;
        const cx = padL + idx * colW + colW / 2;
        const barY = padT + innerH - barH;

        return (
          <g
            key={task.code}
            onMouseEnter={() => setHoveredCode(task.code)}
            onMouseLeave={() => setHoveredCode(null)}
            className="cursor-pointer"
          >
            {barH > 0 && (
              <rect
                x={cx - BAR_WIDTH / 2}
                y={barY}
                width={BAR_WIDTH}
                height={barH}
                rx={layout.barRadius}
                fill={ANALYTICS_SKILL_COLORS[task.skill]}
              />
            )}

            <TaskAxisLabel task={task} layout={layout} x={cx} />

            {hoveredCode === task.code && (
              <g transform={`translate(${Math.min(cx - 70, width - 180)}, ${Math.max(barY - 30, 4)})`}>
                <rect width="170" height="24" rx="6" fill="#0f172a" />
                <text x="85" y="15.5" textAnchor="middle" className="fill-white text-[10.5px] font-semibold">
                  {task.code}: {count.toLocaleString()} attempts
                </text>
              </g>
            )}
          </g>
        );
      })}
    </ChartFrame>
  );
}
