import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export const ROAD_COLORS = {
  North: "#007F73",
  South: "#3B82F6",
  East: "#F59E0B",
  West: "#64748B",
};

const AXIS_TICK = {
  fontSize: 10.5,
  fill: "#98A2B3",
  fontFamily: "'IBM Plex Mono', monospace",
};

function formatValue(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return value;
  return num.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function ChartTooltip({ active, payload, label, labelFormatter, suffix = "" }) {
  if (!active || !payload?.length) return null;

  return (
    <div className="uf-tooltip">
      <div className="uf-kicker uf-kicker--xs">
        {labelFormatter ? labelFormatter(label) : label}
      </div>
      <div className="mt-1.5 space-y-1">
        {payload.map((item) => (
          <div
            key={`${item.dataKey}-${item.name}`}
            className="flex items-center justify-between gap-5"
          >
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-medium text-[var(--uf-muted)]">
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: item.color || item.fill }}
              />
              {item.name}
            </span>
            <span className="font-mono-num text-[11px] font-semibold text-[var(--uf-ink)]">
              {formatValue(item.value)}
              {suffix}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ChartLegend({ payload }) {
  if (!payload?.length) return null;
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 pt-2">
      {payload.map((entry) => (
        <span
          key={entry.value}
          className="inline-flex items-center gap-1.5 text-[10.5px] font-medium text-[var(--uf-muted)]"
        >
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: entry.color || entry.payload?.fill }}
          />
          {entry.value}
        </span>
      ))}
    </div>
  );
}

function EmptyChart({ message }) {
  return (
    <div className="h-[248px] rounded-[16px] uf-inset flex flex-col items-center justify-center gap-2 px-6 text-center">
      <span className="w-8 h-8 rounded-[10px] uf-clay flex items-center justify-center">
        <span className="w-3 h-3 rounded-full border-2 border-[var(--uf-faint)]/60" />
      </span>
      <p className="max-w-[230px] text-[11px] leading-relaxed text-[var(--uf-muted)]">{message}</p>
    </div>
  );
}

export function QueueOverTimeChart({ steps, currentT = null }) {
  if (!steps?.length) {
    return <EmptyChart message="Run a simulation to view queue length over time." />;
  }

  const stride = Math.max(1, Math.floor(steps.length / 80));
  const data = steps
    .filter((_, idx) => idx % stride === 0 || idx === steps.length - 1)
    .map((step) => ({
      t: step.t,
      North: step.road_queues.North,
      South: step.road_queues.South,
      East: step.road_queues.East,
      West: step.road_queues.West,
    }));

  return (
    <div className="h-[248px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="rgba(22,24,29,0.07)" strokeDasharray="2 6" />
          <XAxis
            dataKey="t"
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={28}
            tickFormatter={(value) => `${value}s`}
          />
          <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={34} />
          <Tooltip
            cursor={{ stroke: "rgba(22,24,29,0.2)", strokeDasharray: "4 4" }}
            content={
              <ChartTooltip
                suffix=" veh"
                labelFormatter={(value) => `Time ${value}s`}
              />
            }
          />
          <Legend content={<ChartLegend />} />
          {currentT !== null && (
            <ReferenceLine
              x={Math.floor(currentT)}
              stroke="rgba(22,24,29,0.38)"
              strokeDasharray="3 5"
            />
          )}
          {Object.keys(ROAD_COLORS).map((road) => (
            <Line
              key={road}
              type="monotone"
              dataKey={road}
              stroke={ROAD_COLORS[road]}
              strokeWidth={2.1}
              dot={false}
              activeDot={{ r: 3, strokeWidth: 2, stroke: "#fff" }}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function WaitByRoadChart({ roadMetrics }) {
  if (!roadMetrics) {
    return <EmptyChart message="Run a simulation to view waiting time by road." />;
  }

  const data = ["North", "South", "East", "West"].map((road) => ({
    road,
    "Departed avg": roadMetrics[road]?.avg_departed_wait ?? 0,
    "Queued avg": roadMetrics[road]?.avg_remaining_wait ?? 0,
  }));

  return (
    <div className="h-[248px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 6, right: 8, left: 0, bottom: 0 }} barGap={4}>
          <CartesianGrid vertical={false} stroke="rgba(22,24,29,0.07)" strokeDasharray="2 6" />
          <XAxis dataKey="road" tick={AXIS_TICK} tickLine={false} axisLine={false} tickMargin={8} />
          <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={34} />
          <Tooltip
            cursor={{ fill: "rgba(0,127,115,0.06)" }}
            content={<ChartTooltip suffix=" s" />}
          />
          <Legend content={<ChartLegend />} />
          <Bar dataKey="Departed avg" fill="#007F73" radius={[5, 5, 0, 0]} maxBarSize={18} />
          <Bar dataKey="Queued avg" fill="#F59E0B" radius={[5, 5, 0, 0]} maxBarSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ComparisonBarChart({ baselineSummary, recommendedSummary }) {
  if (!baselineSummary || !recommendedSummary) {
    return <EmptyChart message="Find better signal timings to compare two configurations." />;
  }

  const timeData = [
    {
      metric: "Avg wait (s)",
      Baseline: baselineSummary.avg_waiting_time,
      Recommended: recommendedSummary.avg_waiting_time,
    },
  ];

  const vehicleData = [
    {
      metric: "Waiting",
      Baseline: baselineSummary.remaining_vehicles,
      Recommended: recommendedSummary.remaining_vehicles,
    },
    {
      metric: "Cleared",
      Baseline: baselineSummary.total_departures,
      Recommended: recommendedSummary.total_departures,
    },
  ];

  return (
    <div className="h-[248px] w-full min-w-0 flex flex-col">
      <div className="flex-1 min-h-0 grid grid-cols-12 gap-2">
        <div className="col-span-5 h-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={timeData} margin={{ top: 6, right: 4, left: 0, bottom: 0 }} barGap={4}>
              <CartesianGrid vertical={false} stroke="rgba(22,24,29,0.07)" strokeDasharray="2 6" />
              <XAxis dataKey="metric" tick={AXIS_TICK} tickLine={false} axisLine={false} tickMargin={8} />
              <YAxis
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={false}
                width={32}
                tickFormatter={(v) => `${v}s`}
              />
              <Tooltip
                cursor={{ fill: "rgba(0,127,115,0.06)" }}
                content={<ChartTooltip suffix="s" />}
              />
              <Bar dataKey="Baseline" fill="#CBD3DD" radius={[5, 5, 0, 0]} maxBarSize={18} />
              <Bar dataKey="Recommended" fill="#007F73" radius={[5, 5, 0, 0]} maxBarSize={18} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="col-span-7 h-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={vehicleData} margin={{ top: 6, right: 6, left: 0, bottom: 0 }} barGap={4}>
              <CartesianGrid vertical={false} stroke="rgba(22,24,29,0.07)" strokeDasharray="2 6" />
              <XAxis dataKey="metric" tick={AXIS_TICK} tickLine={false} axisLine={false} tickMargin={8} />
              <YAxis
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={false}
                width={38}
                tickFormatter={(v) => `${v}`}
              />
              <Tooltip
                cursor={{ fill: "rgba(0,127,115,0.06)" }}
                content={<ChartTooltip suffix=" veh" />}
              />
              <Bar dataKey="Baseline" fill="#CBD3DD" radius={[5, 5, 0, 0]} maxBarSize={18} />
              <Bar dataKey="Recommended" fill="#007F73" radius={[5, 5, 0, 0]} maxBarSize={18} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <ChartLegend
        payload={[
          { value: "Baseline", color: "#CBD3DD" },
          { value: "Recommended", color: "#007F73" },
        ]}
      />
    </div>
  );
}
