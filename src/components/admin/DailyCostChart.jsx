import React, { useState } from 'react';
import { axisTicks, formatCount, formatDay, formatUsd } from '@/lib/usageReport';

const HEIGHT = 200;

/** One stacked column per day: AI cost, then storage cost on top. */
const DailyCostChart = ({ days }) => {
  const [active, setActive] = useState(null);
  const total = (day) => Number(day.aiCostUsd) + Number(day.storageCostUsd);
  const ticks = axisTicks(Math.max(0, ...days.map(total)));
  const max = ticks[ticks.length - 1];
  const px = (value) => (Number(value) > 0 ? Math.max(1, (Number(value) / max) * HEIGHT) : 0);
  const labelEvery = Math.ceil(days.length / 6);
  const shown = active === null ? null : days[active];
  const gap = days.length <= 90;

  return (
    <div data-testid="daily-cost-chart">
      <div className="mb-4 flex gap-5 text-small text-muted-foreground">
        <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm bg-[var(--usage-ai)]" />AI</span>
        <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm bg-[var(--usage-storage)]" />Storage</span>
      </div>
      <div className="flex">
        <div className="relative w-14 shrink-0 text-tiny tabular-nums text-muted-foreground" style={{ height: HEIGHT }} aria-hidden="true">
          {ticks.map((tick) => (
            <span key={tick} className="absolute right-2 translate-y-1/2" style={{ bottom: (tick / max) * HEIGHT }}>{formatUsd(tick)}</span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative" style={{ height: HEIGHT }} onMouseLeave={() => setActive(null)}>
            {ticks.map((tick) => (
              <div key={tick} className="absolute inset-x-0 border-t border-border" style={{ bottom: (tick / max) * HEIGHT }} />
            ))}
            <div className="absolute inset-0 flex">
              {days.map((day, index) => (
                <button
                  key={day.day}
                  type="button"
                  aria-label={`${formatDay(day.day)}: AI ${formatUsd(day.aiCostUsd)}, storage ${formatUsd(day.storageCostUsd)}`}
                  className={`flex h-full min-w-0 flex-1 flex-col items-center justify-end focus-visible:outline-none ${gap ? 'px-px' : ''} ${active === index ? 'bg-muted/60' : ''}`}
                  onMouseEnter={() => setActive(index)}
                  onFocus={() => setActive(index)}
                  onBlur={() => setActive(null)}
                >
                  <span className="w-full max-w-[24px] shrink-0 rounded-t bg-[var(--usage-storage)]" style={{ height: px(day.storageCostUsd) }} />
                  <span
                    className={`w-full max-w-[24px] bg-[var(--usage-ai)] ${Number(day.storageCostUsd) > 0 ? 'mt-0.5' : 'rounded-t'}`}
                    style={{ height: px(day.aiCostUsd) }}
                  />
                </button>
              ))}
            </div>
            {shown && (
              <div
                role="status"
                className="pointer-events-none absolute top-0 z-10 w-44 rounded-menu border border-border bg-popover p-3 text-small text-popover-foreground shadow-appFloating"
                style={active < days.length / 2
                  ? { left: `calc(${((active + 1) / days.length) * 100}% + 8px)` }
                  : { right: `calc(${((days.length - active) / days.length) * 100}% + 8px)` }}
              >
                <p className="mb-1 font-medium">{formatDay(shown.day)}</p>
                <p className="flex justify-between"><span className="text-muted-foreground">AI</span><span className="tabular-nums">{formatUsd(shown.aiCostUsd)}</span></p>
                <p className="flex justify-between"><span className="text-muted-foreground">Storage</span><span className="tabular-nums">{formatUsd(shown.storageCostUsd)}</span></p>
                <p className="flex justify-between"><span className="text-muted-foreground">AI actions</span><span className="tabular-nums">{formatCount(shown.actions)}</span></p>
              </div>
            )}
          </div>
          <div className="mt-2 flex overflow-hidden text-tiny text-muted-foreground" aria-hidden="true">
            {days.map((day, index) => (
              <span key={day.day} className="relative h-4 min-w-0 flex-1">
                {index % labelEvery === 0 && <span className="absolute left-0 whitespace-nowrap">{formatDay(day.day)}</span>}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DailyCostChart;
