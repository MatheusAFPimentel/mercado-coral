import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Printer,
  Scale,
  Shield,
  Sparkles,
} from "lucide-react";
import { scoutApi } from "../api/client";
import type {
  HeadToHeadComparisonResponse,
  MetricPercentile,
  PlayerComparisonResponse,
  Position,
  ScoutingProfile,
  SquadPlayer,
} from "../types/scout";
import {
  FOOT_LABELS,
  POSITION_LABELS,
  SCOUTING_PROFILE_META,
} from "../types/scout";
import { formatDecimalPtBr, getDossierModernKpis } from "../utils/modernKpis";
import { exportHeadToHeadCardPng } from "../utils/cardExporter";
import { buildHeadToHeadShareText } from "../utils/shareSummary";
import { RadarPolygonChart } from "../components/RadarPolygonChart";
import {
  Card,
  CopyShareButton,
  DataConfidenceBadge,
  ExportCardPngButton,
  FitScoreBadge,
  MarketRealismBadge,
  MetricLabel,
  MinutesBar,
  PlayerAvatar,
  SquadRoleBadge,
  ViewDepthToggle,
  type ViewDepth,
} from "../components/UiPrimitives";

interface Props {
  clubId: number;
  playerAId: number;
  playerBId: number;
  position?: Position | "";
  profile: ScoutingProfile;
  onProfileChange: (profile: ScoutingProfile) => void;
  backLabel: string;
  onBack: () => void;
  onOpenSingleCompare?: (playerId: number) => void;
}

const PROFILES: ScoutingProfile[] = ["BALANCED", "WIN_NOW", "YOUTH_UPSIDE"];

function getPercentileBadgeClasses(percentile: number): string {
  if (percentile >= 70) {
    return "bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200/80";
  }
  if (percentile >= 40) {
    return "bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200/80";
  }
  return "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200/80";
}

function FinalistCard({
  tag,
  data,
  onOpenSingleCompare,
}: {
  tag: "FINALISTA A" | "FINALISTA B";
  data: PlayerComparisonResponse;
  onOpenSingleCompare?: (playerId: number) => void;
}) {
  const { candidate, metricPercentiles, tacticalArchetype } = data;
  const isA = tag === "FINALISTA A";

  return (
    <Card className="print-avoid-break flex flex-col justify-between p-4 sm:p-5">
      <div className="space-y-3.5">
        {/* Top Tag + Badges */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <PlayerAvatar
              photoUrl={candidate.photoUrl}
              name={candidate.name}
              size="md"
              className="mt-0.5"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase ${
                    isA ? "bg-red-600 text-white" : "bg-blue-600 text-white"
                  }`}
                >
                  {tag}
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-800">
                  {candidate.primaryPosition}
                </span>
                <SquadRoleBadge role={candidate.squadRoleTag} />
                <MarketRealismBadge
                  realism={candidate.marketRealism}
                  reason={candidate.realismReason}
                />
              </div>

              <h2 className="mt-2 text-lg font-bold tracking-tight text-slate-900">
                {candidate.name}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                <strong className="text-slate-800">{candidate.currentClubName}</strong> ·{" "}
                {candidate.competitionName}
                {candidate.seasonYear ? ` (${candidate.seasonYear})` : ""}
              </p>
              <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                {candidate.age !== null ? `${candidate.age} anos` : "Idade n/d"}
                {candidate.preferredFoot ? ` · ${FOOT_LABELS[candidate.preferredFoot]}` : ""}
                {candidate.heightCm ? ` · ${candidate.heightCm} cm` : ""}
                {candidate.contractUntil ? ` · Contrato até ${candidate.contractUntil}` : ""}
              </p>
            </div>
          </div>

          <FitScoreBadge
            score={candidate.fitScore}
            label="Encaixe"
            tooltip="Nota de 0 a 100 para o perfil de busca selecionado."
          />
        </div>

        {/* Confidence + Key Snapshot (Nota Média + Minutagem) */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5">
            <p className="text-[11px] font-medium text-slate-600">Nota Média</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">
              {candidate.hasOfficialStats &&
              candidate.avgRating !== null &&
              candidate.avgRating !== undefined
                ? formatDecimalPtBr(candidate.avgRating, 2)
                : "—"}
            </p>
            <div className="mt-1">
              <DataConfidenceBadge
                confidence={candidate.dataConfidence}
                source={candidate.dataSource}
                note={candidate.sourceNote}
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5">
            <p className="text-[11px] font-medium text-slate-600">Minutagem</p>
            <div className="mt-1.5">
              <MinutesBar pct={candidate.hasOfficialStats ? candidate.minutesPct : null} />
            </div>
            <p className="mt-1 text-[11px] tabular-nums text-slate-600">
              {candidate.hasOfficialStats &&
              candidate.matchesPlayed !== null &&
              candidate.totalMinutes !== null
                ? `${candidate.matchesPlayed} jogos · ${candidate.totalMinutes.toLocaleString("pt-BR")}'`
                : "Sem registro oficial"}
            </p>
          </div>
        </div>

        {/* Tactical Archetype */}
        {tacticalArchetype && (
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Estilo de Jogo
            </p>
            <div className="mt-2 space-y-2">
              {[
                {
                  label: tacticalArchetype.primaryLabel,
                  score: Math.max(0, Math.min(100, Math.round(tacticalArchetype.primaryScore))),
                  barClass: isA ? "bg-red-600" : "bg-blue-600",
                },
                {
                  label: tacticalArchetype.secondaryLabel,
                  score: Math.max(0, Math.min(100, Math.round(tacticalArchetype.secondaryScore))),
                  barClass: "bg-slate-500",
                },
              ].map((axis) => (
                <div key={axis.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">{axis.label}</span>
                    <span className="font-semibold tabular-nums text-slate-900">
                      {axis.score}/100
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label={`${axis.label}: ${axis.score} de 100`}
                    aria-valuenow={axis.score}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200"
                  >
                    <div
                      className={`h-full rounded-full ${axis.barClass}`}
                      style={{ width: `${axis.score}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            {tacticalArchetype.summary && (
              <p className="mt-2 text-[11px] leading-relaxed text-slate-600">
                {tacticalArchetype.summary}
              </p>
            )}
          </div>
        )}

        {/* Série B Percentiles */}
        {metricPercentiles && metricPercentiles.length > 0 && (
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Percentis na Série B
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {metricPercentiles.map((pct: MetricPercentile) => (
                <span
                  key={pct.key}
                  title={`${pct.label}: ${pct.summaryText}`}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${getPercentileBadgeClasses(
                    pct.percentile
                  )}`}
                >
                  <span>{pct.label}:</span>
                  <span className="tabular-nums">{pct.summaryText}</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {onOpenSingleCompare && (
        <div className="no-print mt-4 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => onOpenSingleCompare(candidate.playerId)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 transition hover:text-red-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 rounded"
          >
            Ver Raio-X completo de {candidate.name}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </Card>
  );
}

interface ComparisonRow {
  key: string;
  label: string;
  tooltip: string;
  valueA: number | null;
  formattedA: string;
  valueB: number | null;
  formattedB: string;
  formattedBenchmark?: string | null;
  higherIsBetter?: boolean;
}

function getWinner(
  valueA: number | null,
  valueB: number | null,
  higherIsBetter = true
): "A" | "B" | null {
  if (valueA === null || valueB === null) return null;
  if (Math.abs(valueA - valueB) < 0.0001) return null;
  if (higherIsBetter) {
    return valueA > valueB ? "A" : "B";
  }
  return valueA < valueB ? "A" : "B";
}

export function HeadToHeadComparePage({
  clubId,
  playerAId,
  playerBId,
  position,
  profile,
  onProfileChange,
  backLabel,
  onBack,
  onOpenSingleCompare,
}: Props) {
  const [data, setData] = useState<HeadToHeadComparisonResponse | null>(null);
  const [detailLevel, setDetailLevel] = useState<ViewDepth>("summary");
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    scoutApi
      .compareHeadToHead(
        { clubId, playerAId, playerBId, profile, position },
        controller.signal
      )
      .then((res) => {
        if (!controller.signal.aborted) {
          setData(res);
        }
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error ? err.message : "Erro ao carregar comparativo A × B."
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [clubId, playerAId, playerBId, profile, position]);

  if (error) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="no-print inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-slate-900 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 rounded"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {backLabel}
        </button>
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      </div>
    );
  }

  if (loading || !data) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-slate-600">Carregando duelo de números A × B...</p>
      </div>
    );
  }

  const { targetClub, playerA, playerB, executiveVerdict } = data;
  const candA = playerA.candidate;
  const candB = playerB.candidate;
  const samePosition = Boolean(position) || candA.primaryPosition === candB.primaryPosition;
  const evaluatedPosition: Position = position || candA.primaryPosition;
  const benchmark: SquadPlayer | null = samePosition
    ? (playerA.incumbentPlayersInPosition[0] ?? playerB.incumbentPlayersInPosition[0] ?? null)
    : null;
  const activeProfileMeta = SCOUTING_PROFILE_META[data.profile];

  // Build KPI rows
  const kpisA = getDossierModernKpis(evaluatedPosition, candA, benchmark);
  const kpisB = getDossierModernKpis(evaluatedPosition, candB, benchmark);

  const rows: ComparisonRow[] = [
    {
      key: "fitScore",
      label: "Encaixe",
      tooltip: "Nota de aderência ao perfil selecionado (0 a 100).",
      valueA: candA.fitScore,
      formattedA: formatDecimalPtBr(candA.fitScore, 1),
      valueB: candB.fitScore,
      formattedB: formatDecimalPtBr(candB.fitScore, 1),
      formattedBenchmark: benchmark ? "—" : null,
      higherIsBetter: true,
    },
    {
      key: "avgRating",
      label: "Nota Média",
      tooltip: "Nota média de desempenho por partida na competição oficial (0 a 10).",
      valueA: candA.hasOfficialStats ? (candA.avgRating ?? null) : null,
      formattedA:
        candA.hasOfficialStats && candA.avgRating !== null && candA.avgRating !== undefined
          ? formatDecimalPtBr(candA.avgRating, 2)
          : "—",
      valueB: candB.hasOfficialStats ? (candB.avgRating ?? null) : null,
      formattedB:
        candB.hasOfficialStats && candB.avgRating !== null && candB.avgRating !== undefined
          ? formatDecimalPtBr(candB.avgRating, 2)
          : "—",
      formattedBenchmark:
        benchmark && benchmark.hasOfficialStats && benchmark.avgRating !== null && benchmark.avgRating !== undefined
          ? formatDecimalPtBr(benchmark.avgRating, 2)
          : benchmark
            ? "—"
            : null,
      higherIsBetter: true,
    },
    {
      key: "minutesPct",
      label: "Minutagem (%)",
      tooltip: "Percentual dos minutos disponíveis disputados pelo atleta na temporada.",
      valueA: candA.hasOfficialStats ? candA.minutesPct : null,
      formattedA:
        candA.hasOfficialStats && candA.minutesPct !== null
          ? `${Math.round(candA.minutesPct)}%`
          : "—",
      valueB: candB.hasOfficialStats ? candB.minutesPct : null,
      formattedB:
        candB.hasOfficialStats && candB.minutesPct !== null
          ? `${Math.round(candB.minutesPct)}%`
          : "—",
      formattedBenchmark:
        benchmark && benchmark.hasOfficialStats && benchmark.minutesPct !== null
          ? `${Math.round(benchmark.minutesPct)}%`
          : benchmark
            ? "—"
            : null,
      higherIsBetter: true,
    },
    {
      key: "goalsPer90",
      label: "Gols / jogo",
      tooltip: "Média de gols marcados a cada 90 minutos jogados.",
      valueA: candA.hasOfficialStats ? candA.goalsPer90 : null,
      formattedA:
        candA.hasOfficialStats && candA.goalsPer90 !== null
          ? formatDecimalPtBr(candA.goalsPer90, 2)
          : "—",
      valueB: candB.hasOfficialStats ? candB.goalsPer90 : null,
      formattedB:
        candB.hasOfficialStats && candB.goalsPer90 !== null
          ? formatDecimalPtBr(candB.goalsPer90, 2)
          : "—",
      formattedBenchmark:
        benchmark && benchmark.hasOfficialStats && benchmark.goalsPer90 !== null
          ? formatDecimalPtBr(benchmark.goalsPer90, 2)
          : benchmark
            ? "—"
            : null,
      higherIsBetter: true,
    },
    {
      key: "assistsPer90",
      label: "Assistências / jogo",
      tooltip: "Média de assistências a cada 90 minutos jogados.",
      valueA: candA.hasOfficialStats ? candA.assistsPer90 : null,
      formattedA:
        candA.hasOfficialStats && candA.assistsPer90 !== null
          ? formatDecimalPtBr(candA.assistsPer90, 2)
          : "—",
      valueB: candB.hasOfficialStats ? candB.assistsPer90 : null,
      formattedB:
        candB.hasOfficialStats && candB.assistsPer90 !== null
          ? formatDecimalPtBr(candB.assistsPer90, 2)
          : "—",
      formattedBenchmark:
        benchmark && benchmark.hasOfficialStats && benchmark.assistsPer90 !== null
          ? formatDecimalPtBr(benchmark.assistsPer90, 2)
          : benchmark
            ? "—"
            : null,
      higherIsBetter: true,
    },
    {
      key: "consistencyScore",
      label: "Regularidade",
      tooltip: "Índice de regularidade e presença em campo na temporada (0 a 100).",
      valueA: candA.hasOfficialStats ? candA.consistencyScore : null,
      formattedA:
        candA.hasOfficialStats && candA.consistencyScore !== null
          ? `${Math.round(candA.consistencyScore)}/100`
          : "—",
      valueB: candB.hasOfficialStats ? candB.consistencyScore : null,
      formattedB:
        candB.hasOfficialStats && candB.consistencyScore !== null
          ? `${Math.round(candB.consistencyScore)}/100`
          : "—",
      formattedBenchmark:
        benchmark && benchmark.hasOfficialStats && benchmark.consistencyScore !== null
          ? `${Math.round(benchmark.consistencyScore)}/100`
          : benchmark
            ? "—"
            : null,
      higherIsBetter: true,
    },
  ];

  // Append position-specific modern KPIs (skip avgRating already included)
  kpisA.forEach((kpiA, idx) => {
    if (kpiA.key === "avgRating") return;
    const kpiB = kpisB[idx];
    rows.push({
      key: kpiA.key,
      label: kpiA.label,
      tooltip: kpiA.tooltip,
      valueA: kpiA.rawValue,
      formattedA: kpiA.formattedValue,
      valueB: kpiB?.rawValue ?? null,
      formattedB: kpiB?.formattedValue ?? "—",
      formattedBenchmark: benchmark ? (kpiA.benchmarkFormattedValue ?? "—") : null,
      higherIsBetter: true,
    });
  });

  return (
    <div className="space-y-5">
      {/* Print-only Executive Header */}
      <div className="print-only border-b-2 border-red-600 pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-600 text-white">
              <Shield className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <div className="text-base font-bold text-slate-900">
                Mercado Coral — Duelo de Números A × B
              </div>
              <div className="text-xs text-slate-600">
                Clube-alvo: <strong>{targetClub.name}</strong> ({targetClub.state}) · Perfil:{" "}
                <strong>{activeProfileMeta.label}</strong>
              </div>
            </div>
          </div>
          <div className="text-right text-xs text-slate-600">
            <div>Temporada 2027</div>
            <div>Emitido em {new Date().toLocaleDateString("pt-BR")}</div>
          </div>
        </div>
      </div>

      {/* Screen-only Top Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display flex items-center gap-2 text-2xl font-bold tracking-tight text-[#0B0D10] sm:text-3xl">
            <Scale className="h-5 w-5 text-[#D91E2A]" aria-hidden="true" />
            Comparador A × B — {candA.name} × {candB.name}
          </h1>
          <p className="mt-0.5 text-xs text-slate-600">
            {samePosition
              ? `Decisão executiva na posição ${POSITION_LABELS[evaluatedPosition]} (${evaluatedPosition})${
                  benchmark ? ` com referência do titular ${benchmark.name} (${targetClub.shortName})` : ""
                }.`
              : `Comparativo entre ${candA.primaryPosition} e ${candB.primaryPosition} para o ${targetClub.name}.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ViewDepthToggle value={detailLevel} onChange={setDetailLevel} />
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
            Perfil:
            <select
              aria-label="Perfil de avaliação"
              value={profile}
              onChange={(e) => onProfileChange(e.target.value as ScoutingProfile)}
              className="rounded-xl bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B0D10] ring-1 ring-black/[0.08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
            >
              {PROFILES.map((p) => (
                <option key={p} value={p}>
                  {SCOUTING_PROFILE_META[p].label}
                </option>
              ))}
            </select>
          </label>
          <CopyShareButton
            getText={() => buildHeadToHeadShareText(data, window.location.href)}
          />
          <ExportCardPngButton
            onExport={(fmt) => exportHeadToHeadCardPng(data, fmt)}
          />
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B0D10] px-3.5 py-2 text-xs font-semibold text-white transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] hover:bg-[#D91E2A] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Exportar Comparativo A×B (PDF)
          </button>
        </div>
      </div>

      {/* Executive Verdict Banner */}
      {executiveVerdict && (
        <Card className="print-avoid-break border-red-200 bg-red-50/50 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs font-bold uppercase tracking-wider text-red-800">
                Quem leva a melhor?
              </h2>
              <p className="mt-1 text-sm leading-relaxed font-medium text-slate-900">
                {executiveVerdict}
              </p>
            </div>
          </div>
        </Card>
      )}

      {/* Side-by-Side Finalist Cards */}
      <div className="grid gap-4 md:grid-cols-2 print:grid-cols-2">
        <FinalistCard
          tag="FINALISTA A"
          data={playerA}
          onOpenSingleCompare={onOpenSingleCompare}
        />
        <FinalistCard
          tag="FINALISTA B"
          data={playerB}
          onOpenSingleCompare={onOpenSingleCompare}
        />
      </div>

      {/* Overlaid 2-Series Radar Polygon (0–99) */}
      {(() => {
        const metricsA = playerA.metricPercentiles ?? [];
        const metricsB = playerB.metricPercentiles ?? [];
        const mapB = new Map(metricsB.map((m) => [m.key.trim().toLowerCase(), m]));
        const sharedRows = metricsA
          .map((mA) => {
            const mB = mapB.get(mA.key.trim().toLowerCase());
            if (!mB) return null;
            return {
              key: mA.key,
              label: mA.label,
              pctA: Math.max(0, Math.min(99, Math.round(mA.percentile))),
              pctB: Math.max(0, Math.min(99, Math.round(mB.percentile))),
            };
          })
          .filter(
            (item): item is { key: string; label: string; pctA: number; pctB: number } =>
              item !== null
          );

        return (
          <Card className="print-avoid-break p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Sobreposição de Perfil — Polígono de Radar (0–99)
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  Percentis na Série B 2026: Finalista A em vermelho ({candA.name}) sobreposto ao
                  Finalista B em azul ({candB.name}). Linha tracejada indica a média da liga (50).
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-5 lg:grid-cols-12 lg:items-center print:grid-cols-12">
              <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3 lg:col-span-6 print:col-span-6">
                <RadarPolygonChart
                  series={[
                    {
                      label: `A · ${candA.name}`,
                      color: "#dc2626",
                      fillColor: "rgba(220, 38, 38, 0.20)",
                      metrics: metricsA,
                    },
                    {
                      label: `B · ${candB.name}`,
                      color: "#2563eb",
                      fillColor: "rgba(37, 99, 235, 0.20)",
                      metrics: metricsB,
                    },
                  ]}
                />
              </div>

              <div className="space-y-2.5 lg:col-span-6 print:col-span-6">
                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <span>Percentis por Indicador</span>
                  <div className="flex items-center gap-3">
                    <span className="text-red-700">
                      A ({candA.name.split(" ")[0].endsWith(".") ? candA.name.split(" ").slice(0, 2).join(" ") : candA.name.split(" ")[0]})
                    </span>
                    <span className="text-blue-700">
                      B ({candB.name.split(" ")[0].endsWith(".") ? candB.name.split(" ").slice(0, 2).join(" ") : candB.name.split(" ")[0]})
                    </span>
                  </div>
                </div>

                {sharedRows.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-600">
                    Os finalistas atuam em funções com indicadores distintos; consulte os percentis
                    individuais nos cartões acima.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {sharedRows.map((row) => {
                      const diff = row.pctA - row.pctB;
                      return (
                        <div
                          key={row.key}
                          className="rounded-xl border border-slate-100 bg-slate-50/90 px-3 py-2.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-slate-800">{row.label}</span>
                            <div className="flex items-center gap-2.5 tabular-nums">
                              <span
                                className={`font-bold ${
                                  diff > 0 ? "text-red-700" : "text-slate-600"
                                }`}
                              >
                                P{row.pctA}
                              </span>
                              <span className="text-slate-300">×</span>
                              <span
                                className={`font-bold ${
                                  diff < 0 ? "text-blue-700" : "text-slate-600"
                                }`}
                              >
                                P{row.pctB}
                              </span>
                            </div>
                          </div>
                          <div className="mt-1.5 space-y-1">
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                              <div
                                className="h-full rounded-full bg-red-600"
                                style={{ width: `${row.pctA}%` }}
                              />
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                              <div
                                className="h-full rounded-full bg-blue-600"
                                style={{ width: `${row.pctB}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </Card>
        );
      })()}

      {/* Comparative KPI Table (3-Way when same position + incumbent exists) */}
      <Card
        className={
          detailLevel === "full"
            ? "print-avoid-break overflow-hidden"
            : "hidden print:block print-avoid-break overflow-hidden"
        }
      >
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Tabela Comparativa de Indicadores
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Células destacadas em verde indicam vantagem direta entre os dois finalistas em cada
            métrica.
            {benchmark
              ? ` Coluna à direita exibe ${benchmark.name} como referência atual do ${targetClub.name}.`
              : ""}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-600">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Indicador
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  <span className="text-red-700">A · {candA.name}</span>
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  <span className="text-blue-700">B · {candB.name}</span>
                </th>
                {benchmark && (
                  <th scope="col" className="px-4 py-3 text-right">
                    Ref. {targetClub.shortName} ({benchmark.name})
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => {
                const winner = getWinner(row.valueA, row.valueB, row.higherIsBetter ?? true);
                return (
                  <tr key={row.key} className="hover:bg-slate-50/60">
                    <td className="px-4 py-2.5 text-xs font-medium text-slate-700">
                      <MetricLabel label={row.label} tooltip={row.tooltip} />
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right text-xs tabular-nums ${
                        winner === "A"
                          ? "bg-emerald-50 font-semibold text-emerald-800"
                          : "text-slate-800"
                      }`}
                    >
                      {row.formattedA}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right text-xs tabular-nums ${
                        winner === "B"
                          ? "bg-emerald-50 font-semibold text-emerald-800"
                          : "text-slate-800"
                      }`}
                    >
                      {row.formattedB}
                    </td>
                    {benchmark && (
                      <td className="px-4 py-2.5 text-right text-xs tabular-nums text-slate-600">
                        {row.formattedBenchmark ?? "—"}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
