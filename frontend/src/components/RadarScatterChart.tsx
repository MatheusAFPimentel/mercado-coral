import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  Info,
} from "lucide-react";
import type { RecommendedPlayer, SquadRoleTag } from "../types/scout";
import { SQUAD_ROLE_LABELS } from "../types/scout";
import {
  formatDecimalPtBr,
  getPositionCardMetrics,
  type PositionCardMetricTone,
} from "../utils/modernKpis";
import { Card, FitScoreBadge, SquadRoleBadge } from "./UiPrimitives";

export type ScatterLensId = "play_and_perform" | "young_and_ready" | "serie_a_opportunity";

interface Props {
  players: RecommendedPlayer[];
  savingId: number | null;
  onComparePlayer: (playerId: number) => void;
  onSaveShortlist: (player: RecommendedPlayer) => void;
}

interface LensMeta {
  id: ScatterLensId;
  label: string;
  description: string;
}

const LENSES: LensMeta[] = [
  {
    id: "play_and_perform",
    label: "Joga sempre e joga bem",
    description: "Cruza minutagem na temporada com nota média (ou FitScore) para identificar titulares prontos.",
  },
  {
    id: "young_and_ready",
    label: "Jovem e já pronto",
    description: "Cruza idade (mais jovem à direita) com FitScore para encontrar joias Sub-24 com retorno esportivo.",
  },
  {
    id: "serie_a_opportunity",
    label: "Oportunidade Série A",
    description: "Foca em atletas da Série A com alta nota e menos minutos — alvo ideal para empréstimo de impacto.",
  },
];

const ROLE_COLORS: Record<SquadRoleTag, { fill: string; stroke: string; dotClass: string }> = {
  STARTER: { fill: "#059669", stroke: "#065f46", dotClass: "bg-emerald-600" },
  CONTENDER: { fill: "#0284c7", stroke: "#075985", dotClass: "bg-sky-600" },
  DEPTH: { fill: "#64748b", stroke: "#334155", dotClass: "bg-slate-500" },
};

const TILE_TONE_CLASSES: Record<PositionCardMetricTone, string> = {
  emerald: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200/80",
  slate: "bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200/80",
  amber: "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200/80",
};

interface PlotPoint {
  player: RecommendedPlayer;
  rawX: number;
  rawY: number;
  cx: number;
  cy: number;
  quadrantLabel: string;
  isTargetQuadrant: boolean;
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function isSerieAPlayer(player: RecommendedPlayer): boolean {
  const comp = player.competitionName.toLowerCase();
  return (
    player.competitionTier === 1 ||
    comp.includes("série a") ||
    comp.includes("serie a")
  );
}

function shortSurname(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 1) return name;
  return parts[parts.length - 1];
}

// SVG layout constants
const SVG_W = 720;
const SVG_H = 440;
const PAD_LEFT = 58;
const PAD_RIGHT = 24;
const PAD_TOP = 30;
const PAD_BOTTOM = 48;
const PLOT_W = SVG_W - PAD_LEFT - PAD_RIGHT;
const PLOT_H = SVG_H - PAD_TOP - PAD_BOTTOM;

export function RadarScatterChart({
  players,
  savingId,
  onComparePlayer,
  onSaveShortlist,
}: Props) {
  const [lens, setLens] = useState<ScatterLensId>("play_and_perform");
  const [selectedPlayerId, setSelectedPlayerId] = useState<number | null>(
    players[0]?.playerId ?? null
  );

  const chartModel = useMemo(() => {
    let scopedPlayers = players;
    let serieAFallbackNote: string | null = null;

    if (lens === "serie_a_opportunity") {
      const serieAOnly = players.filter(isSerieAPlayer);
      if (serieAOnly.length > 0) {
        scopedPlayers = serieAOnly;
      } else {
        serieAFallbackNote =
          "Nenhum atleta da Série A no filtro atual — exibindo todos os resultados ranqueados. Dica: selecione \"Oportunidades Série A (2026)\" no topo.";
      }
    }

    // Decide Y axis metric for play_and_perform and serie_a_opportunity
    const ratingAvailable = scopedPlayers.filter(
      (p) => p.hasOfficialStats && p.avgRating !== null && p.avgRating !== undefined && !Number.isNaN(p.avgRating)
    );
    const useAvgRating =
      lens !== "young_and_ready" &&
      ratingAvailable.length > 0 &&
      ratingAvailable.length >= Math.ceil(scopedPlayers.length * 0.6);

    let missingAxisNote: string | null = null;

    const validEntries: Array<{ player: RecommendedPlayer; rawX: number; rawY: number }> = [];
    for (const p of scopedPlayers) {
      if (lens === "young_and_ready") {
        if (p.age === null || p.age === undefined) continue;
        validEntries.push({ player: p, rawX: p.age, rawY: p.fitScore });
      } else {
        const xVal = p.hasOfficialStats && p.minutesPct !== null ? p.minutesPct : 0;
        if (useAvgRating) {
          if (!p.hasOfficialStats || p.avgRating === null || p.avgRating === undefined || Number.isNaN(p.avgRating)) {
            continue;
          }
          validEntries.push({ player: p, rawX: xVal, rawY: p.avgRating });
        } else {
          validEntries.push({ player: p, rawX: xVal, rawY: p.fitScore });
        }
      }
    }

    const omittedCount = scopedPlayers.length - validEntries.length;
    if (omittedCount > 0) {
      missingAxisNote =
        lens === "young_and_ready"
          ? `${omittedCount} ${omittedCount === 1 ? "atleta sem idade informada oculto" : "atletas sem idade informada ocultos"} neste eixo.`
          : `${omittedCount} ${omittedCount === 1 ? "atleta sem nota oficial oculto" : "atletas sem nota oficial ocultos"} neste eixo.`;
    }

    const xValues = validEntries.map((e) => e.rawX);
    const yValues = validEntries.map((e) => e.rawY);

    const invertX = lens === "young_and_ready";

    // Compute clean domains with padding
    let xMin: number;
    let xMax: number;
    if (lens === "young_and_ready") {
      const minAge = xValues.length > 0 ? Math.min(...xValues) : 18;
      const maxAge = xValues.length > 0 ? Math.max(...xValues) : 34;
      xMin = Math.max(16, Math.floor(minAge - 1));
      xMax = Math.min(40, Math.ceil(maxAge + 1));
      if (xMax - xMin < 4) {
        xMin = Math.max(16, xMin - 2);
        xMax = Math.min(40, xMax + 2);
      }
    } else {
      xMin = 0;
      xMax = 100;
    }

    let yMin: number;
    let yMax: number;
    if (useAvgRating) {
      const minR = yValues.length > 0 ? Math.min(...yValues) : 6.2;
      const maxR = yValues.length > 0 ? Math.max(...yValues) : 7.6;
      yMin = Math.max(5.5, Math.floor((minR - 0.15) * 10) / 10);
      yMax = Math.min(9.0, Math.ceil((maxR + 0.15) * 10) / 10);
      if (yMax - yMin < 0.6) {
        yMin = Math.max(5.5, Number((yMin - 0.3).toFixed(1)));
        yMax = Math.min(9.0, Number((yMax + 0.3).toFixed(1)));
      }
    } else {
      const minF = yValues.length > 0 ? Math.min(...yValues) : 45;
      const maxF = yValues.length > 0 ? Math.max(...yValues) : 95;
      yMin = Math.max(0, Math.floor((minF - 5) / 5) * 5);
      yMax = Math.min(100, Math.ceil((maxF + 5) / 5) * 5);
      if (yMax - yMin < 20) {
        yMin = Math.max(0, yMin - 10);
        yMax = Math.min(100, yMax + 10);
      }
    }

    const medianX = computeMedian(xValues);
    const medianY = computeMedian(yValues);

    const scaleX = (val: number) => {
      const ratio = xMax === xMin ? 0.5 : (val - xMin) / (xMax - xMin);
      const clamped = Math.max(0, Math.min(1, ratio));
      const directed = invertX ? 1 - clamped : clamped;
      return PAD_LEFT + directed * PLOT_W;
    };

    const scaleY = (val: number) => {
      const ratio = yMax === yMin ? 0.5 : (val - yMin) / (yMax - yMin);
      const clamped = Math.max(0, Math.min(1, ratio));
      return PAD_TOP + (1 - clamped) * PLOT_H;
    };

    const medPxX = scaleX(medianX);
    const medPxY = scaleY(medianY);

    // Quadrant labels and target corner
    let qTopRight = "TITULAR PRONTO";
    let qTopLeft = "ALTA QUALIDADE / POUCO TEMPO";
    let qBottomRight = "REGULAR";
    let qBottomLeft = "AVALIAR";
    let targetCorner: "top-right" | "top-left" = "top-right";

    if (lens === "young_and_ready") {
      qTopRight = "JOIA SUB-24";
      qTopLeft = "PRONTO / EXPERIENTE";
      qBottomRight = "APOSTA JOVEM";
      qBottomLeft = "EVITAR";
      targetCorner = "top-right";
    } else if (lens === "serie_a_opportunity") {
      qTopLeft = "EMPRÉSTIMO DE ELITE";
      qTopRight = "TITULAR SÉRIE A";
      qBottomLeft = "APOSTA DE BANCO";
      qBottomRight = "REGULAR";
      targetCorner = "top-left";
    }

    const points: PlotPoint[] = validEntries.map((entry) => {
      const cx = scaleX(entry.rawX);
      const cy = scaleY(entry.rawY);
      const isRight = invertX ? entry.rawX <= medianX : entry.rawX >= medianX;
      const isTop = entry.rawY >= medianY;

      let quadrantLabel: string;
      let isTargetQuadrant = false;
      if (isTop && isRight) {
        quadrantLabel = qTopRight;
        isTargetQuadrant = targetCorner === "top-right";
      } else if (isTop && !isRight) {
        quadrantLabel = qTopLeft;
        isTargetQuadrant = targetCorner === "top-left";
      } else if (!isTop && isRight) {
        quadrantLabel = qBottomRight;
      } else {
        quadrantLabel = qBottomLeft;
      }

      return {
        player: entry.player,
        rawX: entry.rawX,
        rawY: entry.rawY,
        cx,
        cy,
        quadrantLabel,
        isTargetQuadrant,
      };
    });

    // Generate clean ticks
    const xTicks: Array<{ val: number; px: number; label: string }> = [];
    const xStepCount = 4;
    for (let i = 0; i <= xStepCount; i++) {
      const val = xMin + ((xMax - xMin) * i) / xStepCount;
      xTicks.push({
        val,
        px: scaleX(val),
        label: lens === "young_and_ready" ? `${Math.round(val)}a` : `${Math.round(val)}%`,
      });
    }

    const yTicks: Array<{ val: number; px: number; label: string }> = [];
    const yStepCount = 4;
    for (let i = 0; i <= yStepCount; i++) {
      const val = yMin + ((yMax - yMin) * i) / yStepCount;
      yTicks.push({
        val,
        px: scaleY(val),
        label: useAvgRating ? formatDecimalPtBr(val, 2) : `${Math.round(val)}`,
      });
    }

    return {
      points,
      useAvgRating,
      invertX,
      medianX,
      medianY,
      medPxX,
      medPxY,
      qTopRight,
      qTopLeft,
      qBottomRight,
      qBottomLeft,
      targetCorner,
      xTicks,
      yTicks,
      xAxisLabel:
        lens === "young_and_ready"
          ? "Idade (mais jovem à direita →)"
          : "Minutagem na Temporada (%)",
      yAxisLabel: useAvgRating ? "Nota Média" : "FitScore (0–100)",
      medianXLabel:
        lens === "young_and_ready"
          ? `${formatDecimalPtBr(medianX, 1)} anos`
          : `${Math.round(medianX)}%`,
      medianYLabel: useAvgRating
        ? formatDecimalPtBr(medianY, 2)
        : formatDecimalPtBr(medianY, 1),
      serieAFallbackNote,
      missingAxisNote,
    };
  }, [players, lens]);

  // Keep a valid selected player whenever lens or filtered players change
  useEffect(() => {
    if (chartModel.points.length === 0) {
      setSelectedPlayerId(null);
      return;
    }
    const stillExists = chartModel.points.some(
      (pt) => pt.player.playerId === selectedPlayerId
    );
    if (!stillExists) {
      const bestTarget = chartModel.points.find((pt) => pt.isTargetQuadrant);
      setSelectedPlayerId((bestTarget ?? chartModel.points[0]).player.playerId);
    }
  }, [chartModel.points, selectedPlayerId]);

  const selectedPoint = useMemo(() => {
    if (chartModel.points.length === 0) return null;
    return (
      chartModel.points.find((pt) => pt.player.playerId === selectedPlayerId) ??
      chartModel.points[0]
    );
  }, [chartModel.points, selectedPlayerId]);

  const selectedPlayer = selectedPoint?.player ?? null;
  const selectedKpis = useMemo(() => {
    if (!selectedPlayer) return [];
    return getPositionCardMetrics(selectedPlayer).slice(0, 2);
  }, [selectedPlayer]);

  const activeLensMeta = LENSES.find((l) => l.id === lens) ?? LENSES[0];

  // Target highlight rect coordinates
  const highlightRect =
    chartModel.targetCorner === "top-right"
      ? {
          x: chartModel.medPxX,
          y: PAD_TOP,
          width: Math.max(0, PAD_LEFT + PLOT_W - chartModel.medPxX),
          height: Math.max(0, chartModel.medPxY - PAD_TOP),
        }
      : {
          x: PAD_LEFT,
          y: PAD_TOP,
          width: Math.max(0, chartModel.medPxX - PAD_LEFT),
          height: Math.max(0, chartModel.medPxY - PAD_TOP),
        };

  return (
    <div className="space-y-4">
      {/* Executive Lens Selector */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Lentes executivas do gráfico de quadrantes"
            className="flex flex-wrap items-center gap-2"
          >
            {LENSES.map((item) => {
              const active = lens === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setLens(item.id)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                    active
                      ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                      : "border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:text-slate-900"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
          <span className="text-xs font-medium tabular-nums text-slate-500">
            {chartModel.points.length} atletas no gráfico
          </span>
        </div>

        <p className="mt-2 text-xs text-slate-600">{activeLensMeta.description}</p>

        {(chartModel.serieAFallbackNote || chartModel.missingAxisNote) && (
          <div className="mt-2.5 flex flex-col gap-1.5">
            {chartModel.serieAFallbackNote && (
              <div
                role="note"
                className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900"
              >
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
                <span>{chartModel.serieAFallbackNote}</span>
              </div>
            )}
            {chartModel.missingAxisNote && (
              <p className="text-[11px] text-slate-500">{chartModel.missingAxisNote}</p>
            )}
          </div>
        )}
      </Card>

      {/* Chart + Fixed Executive Preview Card */}
      <div className="grid gap-4 lg:grid-cols-12 lg:items-start">
        {/* Left: Responsive Pure SVG Scatter Plot */}
        <Card className="p-4 sm:p-5 lg:col-span-8">
          {chartModel.points.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-600">
              Sem dados suficientes para plotar esta lente nos filtros atuais.
            </div>
          ) : (
            <>
              <div className="w-full overflow-x-auto">
                <svg
                  viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                  role="img"
                  aria-label={`Gráfico de quadrantes: ${activeLensMeta.label}. Eixo horizontal ${chartModel.xAxisLabel}, eixo vertical ${chartModel.yAxisLabel}.`}
                  className="h-auto w-full min-w-[460px] select-none"
                >
                  {/* Plot Background */}
                  <rect
                    x={PAD_LEFT}
                    y={PAD_TOP}
                    width={PLOT_W}
                    height={PLOT_H}
                    rx="6"
                    fill="#f8fafc"
                    stroke="#e2e8f0"
                    strokeWidth="1"
                  />

                  {/* Target Quadrant Emerald/Gold Subtle Highlight */}
                  <rect
                    x={highlightRect.x}
                    y={highlightRect.y}
                    width={highlightRect.width}
                    height={highlightRect.height}
                    fill="#ecfdf5"
                    opacity="0.85"
                  />

                  {/* Light Gridlines */}
                  {chartModel.xTicks.map((tick, idx) => (
                    <g key={`x-${idx}`}>
                      <line
                        x1={tick.px}
                        y1={PAD_TOP}
                        x2={tick.px}
                        y2={PAD_TOP + PLOT_H}
                        stroke="#e2e8f0"
                        strokeWidth="1"
                      />
                      <text
                        x={tick.px}
                        y={PAD_TOP + PLOT_H + 18}
                        textAnchor="middle"
                        className="fill-slate-500 text-[11px] tabular-nums"
                      >
                        {tick.label}
                      </text>
                    </g>
                  ))}

                  {chartModel.yTicks.map((tick, idx) => (
                    <g key={`y-${idx}`}>
                      <line
                        x1={PAD_LEFT}
                        y1={tick.px}
                        x2={PAD_LEFT + PLOT_W}
                        y2={tick.px}
                        stroke="#e2e8f0"
                        strokeWidth="1"
                      />
                      <text
                        x={PAD_LEFT - 10}
                        y={tick.px + 4}
                        textAnchor="end"
                        className="fill-slate-500 text-[11px] tabular-nums"
                      >
                        {tick.label}
                      </text>
                    </g>
                  ))}

                  {/* Dashed Median Reference Lines */}
                  <line
                    x1={chartModel.medPxX}
                    y1={PAD_TOP}
                    x2={chartModel.medPxX}
                    y2={PAD_TOP + PLOT_H}
                    stroke="#64748b"
                    strokeWidth="1.25"
                    strokeDasharray="5 5"
                  />
                  <line
                    x1={PAD_LEFT}
                    y1={chartModel.medPxY}
                    x2={PAD_LEFT + PLOT_W}
                    y2={chartModel.medPxY}
                    stroke="#64748b"
                    strokeWidth="1.25"
                    strokeDasharray="5 5"
                  />

                  {/* Median Value Labels */}
                  <text
                    x={chartModel.medPxX + 4}
                    y={PAD_TOP + PLOT_H - 6}
                    textAnchor="start"
                    className="fill-slate-500 text-[10px] font-medium tabular-nums"
                  >
                    Med. {chartModel.medianXLabel}
                  </text>
                  <text
                    x={PAD_LEFT + PLOT_W - 6}
                    y={chartModel.medPxY - 5}
                    textAnchor="end"
                    className="fill-slate-500 text-[10px] font-medium tabular-nums"
                  >
                    Med. {chartModel.medianYLabel}
                  </text>

                  {/* 4 Quadrant Labels */}
                  <text
                    x={PAD_LEFT + 10}
                    y={PAD_TOP + 18}
                    textAnchor="start"
                    className={`text-[10px] font-bold tracking-wider uppercase ${
                      chartModel.targetCorner === "top-left"
                        ? "fill-emerald-800"
                        : "fill-slate-500"
                    }`}
                  >
                    {chartModel.qTopLeft}
                  </text>
                  <text
                    x={PAD_LEFT + PLOT_W - 10}
                    y={PAD_TOP + 18}
                    textAnchor="end"
                    className={`text-[10px] font-bold tracking-wider uppercase ${
                      chartModel.targetCorner === "top-right"
                        ? "fill-emerald-800"
                        : "fill-slate-500"
                    }`}
                  >
                    {chartModel.qTopRight}
                  </text>
                  <text
                    x={PAD_LEFT + 10}
                    y={PAD_TOP + PLOT_H - 10}
                    textAnchor="start"
                    className="fill-slate-400 text-[10px] font-bold tracking-wider uppercase"
                  >
                    {chartModel.qBottomLeft}
                  </text>
                  <text
                    x={PAD_LEFT + PLOT_W - 10}
                    y={PAD_TOP + PLOT_H - 10}
                    textAnchor="end"
                    className="fill-slate-400 text-[10px] font-bold tracking-wider uppercase"
                  >
                    {chartModel.qBottomRight}
                  </text>

                  {/* Axis Titles */}
                  <text
                    x={PAD_LEFT + PLOT_W / 2}
                    y={SVG_H - 8}
                    textAnchor="middle"
                    className="fill-slate-700 text-[11px] font-semibold"
                  >
                    {chartModel.xAxisLabel}
                  </text>
                  <text
                    x={16}
                    y={PAD_TOP + PLOT_H / 2}
                    textAnchor="middle"
                    transform={`rotate(-90 16 ${PAD_TOP + PLOT_H / 2})`}
                    className="fill-slate-700 text-[11px] font-semibold"
                  >
                    {chartModel.yAxisLabel}
                  </text>

                  {/* Non-selected Data Points first, then Selected Point on top */}
                  {chartModel.points
                    .filter((pt) => pt.player.playerId !== selectedPlayer?.playerId)
                    .map((pt) => {
                      const colors = ROLE_COLORS[pt.player.squadRoleTag];
                      const xFormatted =
                        lens === "young_and_ready"
                          ? `${pt.rawX} anos`
                          : `${Math.round(pt.rawX)}%`;
                      const yFormatted = chartModel.useAvgRating
                        ? formatDecimalPtBr(pt.rawY, 2)
                        : formatDecimalPtBr(pt.rawY, 1);

                      return (
                        <g
                          key={pt.player.playerId}
                          role="button"
                          tabIndex={0}
                          aria-label={`${pt.player.name} (${pt.player.currentClubShortName}): ${chartModel.xAxisLabel} ${xFormatted}, ${chartModel.yAxisLabel} ${yFormatted}, quadrante ${pt.quadrantLabel}`}
                          onClick={() => setSelectedPlayerId(pt.player.playerId)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelectedPlayerId(pt.player.playerId);
                            }
                          }}
                          className="cursor-pointer focus:outline-none"
                        >
                          <circle
                            cx={pt.cx}
                            cy={pt.cy}
                            r={6.5}
                            fill={colors.fill}
                            fillOpacity={0.85}
                            stroke="#ffffff"
                            strokeWidth={1.5}
                          />
                          <title>
                            {`${pt.player.name} (${pt.player.currentClubName}) · ${xFormatted} · ${yFormatted}`}
                          </title>
                        </g>
                      );
                    })}

                  {/* Selected Data Point on top with Coral Ring & Name Tag */}
                  {selectedPoint && (
                    <g
                      key={`selected-${selectedPoint.player.playerId}`}
                      role="button"
                      tabIndex={0}
                      aria-label={`Selecionado: ${selectedPoint.player.name} (${selectedPoint.player.currentClubName})`}
                      onClick={() => setSelectedPlayerId(selectedPoint.player.playerId)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedPlayerId(selectedPoint.player.playerId);
                        }
                      }}
                      className="cursor-pointer focus:outline-none"
                    >
                      <circle
                        cx={selectedPoint.cx}
                        cy={selectedPoint.cy}
                        r={12}
                        fill="#dc2626"
                        fillOpacity={0.18}
                      />
                      <circle
                        cx={selectedPoint.cx}
                        cy={selectedPoint.cy}
                        r={8}
                        fill={ROLE_COLORS[selectedPoint.player.squadRoleTag].fill}
                        stroke="#dc2626"
                        strokeWidth={2.5}
                      />
                      <text
                        x={selectedPoint.cx}
                        y={selectedPoint.cy - 14}
                        textAnchor={
                          selectedPoint.cx > PAD_LEFT + PLOT_W - 70
                            ? "end"
                            : selectedPoint.cx < PAD_LEFT + 70
                              ? "start"
                              : "middle"
                        }
                        className="fill-slate-900 text-[11px] font-bold"
                      >
                        {shortSurname(selectedPoint.player.name)}
                      </text>
                    </g>
                  )}
                </svg>
              </div>

              {/* Clean Role Legend */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-600">
                <div className="flex flex-wrap items-center gap-3.5">
                  {(["STARTER", "CONTENDER", "DEPTH"] as SquadRoleTag[]).map((role) => (
                    <span key={role} className="inline-flex items-center gap-1.5">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${ROLE_COLORS[role].dotClass}`}
                        aria-hidden="true"
                      />
                      <span>{SQUAD_ROLE_LABELS[role]}</span>
                    </span>
                  ))}
                </div>
                <span className="text-slate-500">
                  Clique em qualquer ponto para inspecionar o atleta
                </span>
              </div>
            </>
          )}
        </Card>

        {/* Right: Fixed Executive Preview Card */}
        <Card className="p-4 sm:p-5 lg:col-span-4">
          {selectedPlayer && selectedPoint ? (
            <div className="space-y-4">
              {/* Quadrant Tag + FitScore */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                      selectedPoint.isTargetQuadrant
                        ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                        : "border-slate-200 bg-slate-100 text-slate-700"
                    }`}
                  >
                    {selectedPoint.quadrantLabel}
                  </span>
                  <h3 className="mt-1.5 text-base font-bold tracking-tight text-slate-900">
                    {selectedPlayer.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    <span className="font-semibold text-slate-800">
                      {selectedPlayer.primaryPosition}
                    </span>{" "}
                    · {selectedPlayer.currentClubName} ·{" "}
                    <span className="tabular-nums">
                      {selectedPlayer.age !== null ? `${selectedPlayer.age} anos` : "Idade n/d"}
                    </span>
                  </p>
                  <p className="mt-0.5 text-[11px] tabular-nums text-slate-500">
                    {selectedPlayer.seasonYear
                      ? `${selectedPlayer.competitionName} · ${selectedPlayer.seasonYear}`
                      : selectedPlayer.competitionName}
                  </p>
                </div>

                <FitScoreBadge score={selectedPlayer.fitScore} label="FIT" />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <SquadRoleBadge role={selectedPlayer.squadRoleTag} />
                {selectedPlayer.opportunityTag && (
                  <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-800">
                    {selectedPlayer.opportunityTag}
                  </span>
                )}
              </div>

              {/* Lens Coordinates Strip */}
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-2.5 text-xs tabular-nums">
                <div>
                  <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                    {lens === "young_and_ready" ? "Idade" : "Minutagem"}
                  </span>
                  <div className="mt-0.5 font-bold text-slate-900">
                    {lens === "young_and_ready"
                      ? `${selectedPoint.rawX} anos`
                      : `${Math.round(selectedPoint.rawX)}%`}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                    {chartModel.useAvgRating ? "Nota Média" : "FitScore"}
                  </span>
                  <div className="mt-0.5 font-bold text-slate-900">
                    {chartModel.useAvgRating
                      ? formatDecimalPtBr(selectedPoint.rawY, 2)
                      : formatDecimalPtBr(selectedPoint.rawY, 1)}
                  </div>
                </div>
              </div>

              {/* Fit Headline or Explanation */}
              {(selectedPlayer.breakdown.fitHeadline || selectedPlayer.breakdown.explanation) && (
                <p className="rounded-r-lg border-l-2 border-red-500/70 bg-slate-50/80 px-3 py-2 text-xs leading-relaxed text-slate-700">
                  {selectedPlayer.breakdown.fitHeadline?.trim() ||
                    selectedPlayer.breakdown.explanation}
                </p>
              )}

              {/* 2 Position KPIs */}
              <div className="grid grid-cols-2 gap-2">
                {selectedKpis.map((metric) => (
                  <div
                    key={metric.label}
                    title={metric.tooltip}
                    className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white px-2.5 py-2"
                  >
                    <span className="truncate text-[11px] font-medium text-slate-600">
                      {metric.label}
                    </span>
                    <span className="mt-1 text-sm font-bold tabular-nums text-slate-900">
                      {metric.value}
                    </span>
                    <span
                      className={`mt-1 inline-flex w-fit rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${TILE_TONE_CLASSES[metric.tone]}`}
                    >
                      {metric.subtext}
                    </span>
                  </div>
                ))}
              </div>

              {/* Direct Actions */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onComparePlayer(selectedPlayer.playerId)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-600 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                >
                  Abrir Dossiê
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={savingId === selectedPlayer.playerId}
                  onClick={() => onSaveShortlist(selectedPlayer)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                >
                  {selectedPlayer.shortlistStatus ? (
                    <>
                      <BookmarkCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Atualizar
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Salvar
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="py-10 text-center text-xs text-slate-500">
              Selecione um ponto no gráfico para visualizar o resumo executivo do atleta.
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
