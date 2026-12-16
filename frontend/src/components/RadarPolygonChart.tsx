import { useMemo } from "react";
import type { MetricPercentile } from "../types/scout";

export interface RadarPolygonSeries {
  label: string;
  color: string;
  fillColor: string;
  metrics: MetricPercentile[];
}

interface RadarPolygonChartProps {
  series: RadarPolygonSeries[];
  title?: string;
  subtitle?: string;
  compact?: boolean;
  className?: string;
}

interface NormalizedAxis {
  key: string;
  shortLabel: string;
  fullLabel: string;
}

const GRID_LEVELS = [25, 50, 75, 100] as const;

const SHORT_LABEL_BY_KEY: Record<string, string> = {
  avgrating: "Nota",
  rating: "Nota",
  duelswonpct: "Duelos",
  duels: "Duelos",
  defensiveactionsper90: "Ações Def.",
  defensiveactions: "Ações Def.",
  tacklesper90: "Ações Def.",
  interceptionsper90: "Ações Def.",
  passaccuracy: "Passe",
  passaccuracypct: "Passe",
  keypassesper90: "Passes-Chave",
  keypasses: "Passes-Chave",
  dribblesper90: "Dribles",
  dribbles: "Dribles",
  shotsontargetper90: "Chutes Alvo",
  shotsontarget: "Chutes Alvo",
  goalsper90: "Gols/90",
  goals: "Gols/90",
  assistsper90: "Assist./90",
  assists: "Assist./90",
  savesper90: "Defesas",
  saves: "Defesas",
  minutespct: "Minutagem",
};

function shortenAxisLabel(metric: MetricPercentile): string {
  const normKey = metric.key.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  if (SHORT_LABEL_BY_KEY[normKey]) {
    return SHORT_LABEL_BY_KEY[normKey];
  }

  const lower = metric.label.trim().toLowerCase();
  if (lower.includes("nota")) return "Nota";
  if (lower.includes("duelo")) return "Duelos";
  if (lower.includes("defensiv") || lower.includes("desarme") || lower.includes("intercep")) {
    return "Ações Def.";
  }
  if (lower.includes("passes-chave") || lower.includes("passe-chave") || lower.includes("passes chave")) {
    return "Passes-Chave";
  }
  if (lower.includes("passe")) return "Passe";
  if (lower.includes("drible")) return "Dribles";
  if (lower.includes("chute") && lower.includes("alvo")) return "Chutes Alvo";
  if (lower.includes("gol")) return "Gols/90";
  if (lower.includes("assist")) return "Assist./90";
  if (lower.includes("defesa")) return "Defesas";
  if (lower.includes("minut")) return "Minutagem";

  const trimmed = metric.label.trim();
  return trimmed.length <= 13 ? trimmed : `${trimmed.slice(0, 12)}…`;
}

function clampPercentile(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(99, Math.round(value)));
}

function polarToCartesian(
  cx: number,
  cy: number,
  radius: number,
  angleRad: number
): { x: number; y: number } {
  return {
    x: cx + radius * Math.cos(angleRad),
    y: cy + radius * Math.sin(angleRad),
  };
}

function getPercentileTextColor(percentile: number): string {
  if (percentile >= 70) return "#047857"; // emerald-700
  if (percentile >= 40) return "#475569"; // slate-600
  return "#b45309"; // amber-700
}

export function RadarPolygonChart({
  series,
  title,
  subtitle,
  compact = false,
  className = "",
}: RadarPolygonChartProps) {
  const { axes, preparedSeries, usedUnionFallback } = useMemo(() => {
    const validSeries = series.filter((s) => s.metrics && s.metrics.length > 0);
    if (validSeries.length === 0) {
      return {
        axes: [] as NormalizedAxis[],
        preparedSeries: [] as Array<{
          series: RadarPolygonSeries;
          byKey: Map<string, MetricPercentile>;
        }>,
        usedUnionFallback: false,
      };
    }

    const mapped = validSeries.map((s) => {
      const byKey = new Map<string, MetricPercentile>();
      for (const m of s.metrics) {
        if (Number.isFinite(m.percentile)) {
          byKey.set(m.key.trim().toLowerCase(), m);
        }
      }
      return { series: s, byKey };
    });

    const primaryKeys = Array.from(mapped[0].byKey.keys());

    // Prefer intersection when comparing multiple series and >= 3 shared axes exist
    let chosenKeys = primaryKeys;
    let unionFallback = false;

    if (mapped.length > 1) {
      const sharedKeys = primaryKeys.filter((k) =>
        mapped.every((entry) => entry.byKey.has(k))
      );
      if (sharedKeys.length >= 3) {
        chosenKeys = sharedKeys;
      } else {
        // Union fallback (e.g. players from different positions in H2H)
        const union = new Set<string>(primaryKeys);
        for (let i = 1; i < mapped.length; i += 1) {
          for (const k of mapped[i].byKey.keys()) {
            union.add(k);
          }
        }
        chosenKeys = Array.from(union).slice(0, 8);
        unionFallback = true;
      }
    }

    const builtAxes: NormalizedAxis[] = chosenKeys.map((k) => {
      const sample =
        mapped.find((entry) => entry.byKey.has(k))?.byKey.get(k) ??
        mapped[0].series.metrics[0];
      return {
        key: k,
        shortLabel: shortenAxisLabel(sample),
        fullLabel: sample.label,
      };
    });

    return {
      axes: builtAxes,
      preparedSeries: mapped,
      usedUnionFallback: unionFallback,
    };
  }, [series]);

  if (axes.length < 3 || preparedSeries.length === 0) {
    return (
      <div
        className={`flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/80 px-4 py-6 text-center ${className}`}
      >
        <p className="text-xs font-semibold text-slate-700">
          Polígono de Radar indisponível
        </p>
        <p className="mt-1 max-w-xs text-[11px] leading-relaxed text-slate-500">
          São necessários pelo menos 3 indicadores com percentil calculado na Série B para traçar o
          perfil visual do atleta.
        </p>
      </div>
    );
  }

  const width = 360;
  const height = compact ? 290 : 308;
  const cx = width / 2;
  const cy = height / 2 + 2;
  const maxRadius = compact ? 86 : 94;
  const labelRadius = maxRadius + 22;
  const axisCount = axes.length;
  const isSingleSeries = preparedSeries.length === 1;

  const angleForIndex = (idx: number) =>
    -Math.PI / 2 + (idx * 2 * Math.PI) / axisCount;

  const ariaSummary = preparedSeries
    .map(({ series: s, byKey }) => {
      const parts = axes
        .map((axis) => {
          const metric = byKey.get(axis.key);
          if (!metric) return `${axis.shortLabel} sem dado`;
          return `${axis.shortLabel} percentil ${clampPercentile(metric.percentile)}`;
        })
        .join(", ");
      return `${s.label}: ${parts}`;
    })
    .join(" | ");

  const svgAriaLabel = `Gráfico de radar de percentis 0 a 99 na Série B. ${ariaSummary}`;

  return (
    <div className={`flex flex-col items-center ${className}`}>
      {(title || subtitle) && (
        <div className="mb-2 w-full text-center sm:text-left">
          {title && (
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
              {title}
            </h4>
          )}
          {subtitle && (
            <p className="mt-0.5 text-[11px] text-slate-500">{subtitle}</p>
          )}
        </div>
      )}

      <div className="w-full max-w-[360px]">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={svgAriaLabel}
          className="h-auto w-full select-none overflow-visible"
        >
          {/* Concentric polygonal grid (25, 50 dashed = Série B avg, 75, 100) */}
          {GRID_LEVELS.map((level) => {
            const r = (maxRadius * level) / 100;
            const points = axes
              .map((_, idx) => {
                const pt = polarToCartesian(cx, cy, r, angleForIndex(idx));
                return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
              })
              .join(" ");

            const isMedian = level === 50;
            const isOuter = level === 100;

            return (
              <polygon
                key={level}
                points={points}
                fill={isOuter ? "#f8fafc" : "none"}
                stroke={isMedian ? "#64748b" : "#cbd5e1"}
                strokeWidth={isMedian ? 1.25 : 1}
                strokeDasharray={isMedian ? "4 3" : undefined}
                opacity={isMedian ? 0.85 : 0.8}
              />
            );
          })}

          {/* Radial axes */}
          {axes.map((axis, idx) => {
            const outer = polarToCartesian(cx, cy, maxRadius, angleForIndex(idx));
            return (
              <line
                key={`axis-${axis.key}`}
                x1={cx}
                y1={cy}
                x2={outer.x}
                y2={outer.y}
                stroke="#cbd5e1"
                strokeWidth={1}
                opacity={0.75}
              />
            );
          })}

          {/* Scale ticks along top vertical axis */}
          {GRID_LEVELS.map((level) => {
            const y = cy - (maxRadius * level) / 100;
            return (
              <text
                key={`tick-${level}`}
                x={cx + 4}
                y={y + 3}
                fontSize={9}
                fontWeight={level === 50 ? 700 : 500}
                fill={level === 50 ? "#475569" : "#94a3b8"}
                className="tabular-nums"
              >
                {level === 100 ? "99" : level}
              </text>
            );
          })}

          {/* Data polygons */}
          {preparedSeries.map(({ series: s, byKey }) => {
            const points = axes
              .map((axis, idx) => {
                const metric = byKey.get(axis.key);
                const pct = metric ? clampPercentile(metric.percentile) : 0;
                const r = (maxRadius * pct) / 100;
                const pt = polarToCartesian(cx, cy, r, angleForIndex(idx));
                return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
              })
              .join(" ");

            return (
              <g key={s.label}>
                <polygon
                  points={points}
                  fill={s.fillColor}
                  stroke={s.color}
                  strokeWidth={2.2}
                  strokeLinejoin="round"
                />
                {axes.map((axis, idx) => {
                  const metric = byKey.get(axis.key);
                  if (!metric) return null;
                  const pct = clampPercentile(metric.percentile);
                  const r = (maxRadius * pct) / 100;
                  const pt = polarToCartesian(cx, cy, r, angleForIndex(idx));
                  return (
                    <circle
                      key={`${s.label}-${axis.key}`}
                      cx={pt.x}
                      cy={pt.y}
                      r={3.8}
                      fill={s.color}
                      stroke="#ffffff"
                      strokeWidth={1.5}
                    >
                      <title>{`${s.label} — ${axis.fullLabel}: P${pct} (${metric.summaryText})`}</title>
                    </circle>
                  );
                })}
              </g>
            );
          })}

          {/* Axis labels */}
          {axes.map((axis, idx) => {
            const angle = angleForIndex(idx);
            const pt = polarToCartesian(cx, cy, labelRadius, angle);
            const cos = Math.cos(angle);
            const sin = Math.sin(angle);

            const textAnchor: "start" | "middle" | "end" =
              Math.abs(cos) < 0.2 ? "middle" : cos > 0 ? "start" : "end";

            const yOffset =
              sin < -0.7 ? -6 : sin > 0.7 ? 8 : 0;

            const singleMetric = isSingleSeries
              ? preparedSeries[0].byKey.get(axis.key)
              : undefined;
            const singlePct = singleMetric
              ? clampPercentile(singleMetric.percentile)
              : null;

            return (
              <g key={`label-${axis.key}`}>
                <text
                  x={pt.x}
                  y={pt.y + yOffset}
                  textAnchor={textAnchor}
                  dominantBaseline="central"
                  fontSize={11}
                  fontWeight={600}
                  fill="#1e293b"
                >
                  {axis.shortLabel}
                </text>
                {singlePct !== null && (
                  <text
                    x={pt.x}
                    y={pt.y + yOffset + 13}
                    textAnchor={textAnchor}
                    dominantBaseline="central"
                    fontSize={10}
                    fontWeight={700}
                    fill={getPercentileTextColor(singlePct)}
                    className="tabular-nums"
                  >
                    P{singlePct}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Clean Legend */}
      <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600">
        {preparedSeries.map(({ series: s }) => (
          <span key={s.label} className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
            <span
              className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: s.color }}
              aria-hidden="true"
            />
            <span className="max-w-[160px] truncate">{s.label}</span>
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5 text-slate-500">
          <span
            className="inline-block w-4 border-t border-dashed border-slate-500"
            aria-hidden="true"
          />
          <span>Média Série B (50)</span>
        </span>
      </div>

      {usedUnionFallback && (
        <p className="mt-1.5 text-center text-[10px] text-slate-500">
          Posições distintas — eixos combinados entre os dois perfis.
        </p>
      )}
    </div>
  );
}
