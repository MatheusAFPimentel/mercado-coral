import { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  FileWarning,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  ShieldAlert,
  Users,
  X,
} from "lucide-react";
import { scoutApi } from "../api/client";
import type {
  ClubNeed,
  DiagnosedPlayer,
  DiagnosisHierarchyRole,
  DiagnosisIssue,
  DiagnosisMetricTier,
  Position,
  PositionDiagnosisResponse,
  Priority,
  RadarSearchPreset,
  SuggestedNeedPreset,
} from "../types/scout";
import {
  FOOT_LABELS,
  POSITION_LABELS,
  POSITION_PLURAL_LABELS,
} from "../types/scout";
import { formatDecimalPtBr } from "../utils/modernKpis";
import { exportPositionDiagnosisCardPng } from "../utils/cardExporter";
import { buildPositionDiagnosisShareText } from "../utils/shareSummary";
import { CareerHistoryStrip } from "./CareerHistoryStrip";
import {
  CopyShareButton,
  DataConfidenceBadge,
  ExportCardPngButton,
  MedicalRiskBadge,
  PlayerAvatar,
  PriorityBadge,
  YouthPromotedBadge,
} from "./UiPrimitives";

interface Props {
  clubId: number;
  position: Position;
  sectorSeverity?: Priority;
  isAdmin: boolean;
  onClose: () => void;
  onOpenNeedPreset: (preset: SuggestedNeedPreset, existingNeed: ClubNeed | null) => void;
  onSearchRadarWithPreset: (preset: RadarSearchPreset) => void;
}

const HIERARCHY_BADGE_STYLES: Record<DiagnosisHierarchyRole, string> = {
  STARTER: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
  STARTER_CANDIDATE_PREV_SEASON: "bg-sky-50 text-sky-800 ring-sky-600/20",
  ROTATION: "bg-amber-50 text-amber-800 ring-amber-600/20",
  RESERVE_OR_YOUTH: "bg-slate-100 text-slate-700 ring-slate-500/15",
};

const METRIC_TIER_STYLES: Record<
  DiagnosisMetricTier,
  { dot: string; text: string; hint: string }
> = {
  SOLID: {
    dot: "bg-emerald-500",
    text: "text-slate-900 font-semibold",
    hint: "Faixa sólida",
  },
  REGULAR: {
    dot: "bg-amber-500",
    text: "text-slate-900 font-semibold",
    hint: "Faixa regular",
  },
  BELOW: {
    dot: "bg-rose-500",
    text: "text-rose-700 font-semibold",
    hint: "Abaixo da referência",
  },
  INSUFFICIENT_SAMPLE: {
    dot: "bg-slate-400",
    text: "text-slate-600 font-medium",
    hint: "Amostra curta (< 450 min em 2026)",
  },
  UNAVAILABLE: {
    dot: "bg-slate-300",
    text: "text-slate-400 font-normal",
    hint: "Dado não disponível na fonte oficial",
  },
};

function formatNullableMetric(
  value: number | null | undefined,
  decimals: number,
  suffix = ""
): string {
  if (value === null || value === undefined) {
    return "—";
  }
  return `${formatDecimalPtBr(value, decimals)}${suffix}`;
}

function IssueChip({ issue }: { issue: DiagnosisIssue }) {
  const isHigh = issue.severity === "HIGH";
  const isData = issue.code === "INSUFFICIENT_DATA";
  const boxClass = isData
    ? "bg-slate-100/90 text-slate-800 ring-slate-400/25"
    : isHigh
      ? "bg-red-50/90 text-[#B91C26] ring-red-600/20"
      : "bg-amber-50/90 text-amber-900 ring-amber-600/20";

  return (
    <div className={`rounded-xl p-2.5 ring-1 ring-inset ${boxClass}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
          {isData ? (
            <Database className="h-3.5 w-3.5 shrink-0 text-slate-600" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          {issue.label}
        </span>
      </div>
      <p className="mt-1 text-[11px] leading-relaxed opacity-90">{issue.detail}</p>
    </div>
  );
}

function MetricCell({
  label,
  valueText,
  tier,
}: {
  label: string;
  valueText: string;
  tier: DiagnosisMetricTier;
}) {
  const style = METRIC_TIER_STYLES[tier];
  return (
    <div
      title={`${label}: ${valueText} (${style.hint})`}
      className="rounded-lg bg-slate-50/90 px-2.5 py-1.5 ring-1 ring-black/[0.04]"
    >
      <div className="text-[10px] font-medium text-slate-500 truncate">{label}</div>
      <div className="mt-0.5 flex items-center gap-1.5 tabular-nums">
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`} aria-hidden="true" />
        <span className={`text-xs ${style.text}`}>{valueText}</span>
        {tier === "INSUFFICIENT_SAMPLE" && valueText !== "—" && (
          <span className="text-[9px] font-medium text-slate-500" title="Amostra < 450 min">
            (&lt;450&apos;)
          </span>
        )}
      </div>
    </div>
  );
}

function DiagnosedPlayerRow({
  player,
  position,
  minimumMinutesThreshold,
}: {
  player: DiagnosedPlayer;
  position: Position;
  minimumMinutesThreshold: number;
}) {
  const hierarchyClass = HIERARCHY_BADGE_STYLES[player.hierarchyRole];
  const statsSeasonYear =
    player.statsSeasonYear ??
    (player.seasonYear === 2027 ? 2026 : (player.seasonYear ?? 2026));
  const statsCompName = player.statsCompetitionName || player.competitionName;
  const min2026Text =
    player.hasOfficialStats && player.totalMinutes !== null
      ? `${player.totalMinutes.toLocaleString("pt-BR")}'${
          player.minutesPct !== null ? ` (${Math.round(player.minutesPct)}%)` : ""
        }`
      : "—";

  const min2025Text =
    player.prevSeasonMinutes !== null
      ? `${player.prevSeasonMinutes.toLocaleString("pt-BR")}'${
          player.prevSeasonMatches !== null ? ` (${player.prevSeasonMatches}J)` : ""
        }`
      : "—";

  const isShortSample =
    statsSeasonYear === 2026 &&
    player.hasOfficialStats &&
    (player.totalMinutes === null || player.totalMinutes < minimumMinutesThreshold);

  const isMissingModernMetricsWithMinutes =
    player.hasOfficialStats &&
    !isShortSample &&
    !player.hasValidTechnicalSample;

  return (
    <li className="rounded-xl bg-white p-3 ring-1 ring-black/[0.06] space-y-2.5">
      {/* Top Row: Identity + Hierarchy + Provenance */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <PlayerAvatar photoUrl={player.photoUrl} name={player.name} size="sm" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {player.shirtNumber !== null && (
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-700">
                  #{player.shirtNumber}
                </span>
              )}
              <span className="text-xs font-semibold text-[#0B0D10]">{player.name}</span>
              <span
                title={player.hierarchyReason}
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${hierarchyClass}`}
              >
                {player.hierarchyLabel}
              </span>
              <YouthPromotedBadge youthPromoted={player.youthPromoted} note={player.sourceNote} />
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 tabular-nums">
              <span>{player.age !== null ? `${player.age} anos` : "Idade —"}</span>
              {player.preferredFoot && <span>· {FOOT_LABELS[player.preferredFoot]}</span>}
              {player.heightCm !== null && <span>· {player.heightCm} cm</span>}
              {player.secondaryPosition && (
                <span>· Poliv. {player.secondaryPosition}</span>
              )}
            </div>
          </div>
        </div>

        <DataConfidenceBadge
          confidence={player.dataConfidence}
          source={player.dataSource}
          note={player.sourceNote}
          labelOverride={
            player.dataConfidence === "OFFICIAL"
              ? "Anunciado"
              : player.dataConfidence === "NEWS_RUMOR"
                ? "Imprensa"
                : undefined
          }
        />
      </div>

      {/* Minutes Row (Stats Season + Competitive Context + 2025 History) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50/70 px-2.5 py-1.5 text-[11px] text-slate-700 tabular-nums">
        <span className="flex flex-wrap items-center gap-1.5">
          <span>
            <strong className="font-semibold text-slate-900">
              {player.hasOfficialStats ? `Minutagem ${statsSeasonYear}:` : "Minutagem 2026:"}
            </strong>{" "}
            {min2026Text}
            {player.hasOfficialStats && player.matchesPlayed !== null ? ` · ${player.matchesPlayed}J` : ""}
          </span>
          {player.competitionName && (
            <span
              title="Competição e temporada do vínculo atual no elenco"
              className="inline-flex items-center rounded-md bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600 ring-1 ring-inset ring-black/[0.06]"
            >
              {player.competitionName}
              {player.seasonYear !== null ? ` (Elenco ${player.seasonYear})` : ""}
            </span>
          )}
        </span>
        <span className="text-slate-600">
          <strong className="font-medium text-slate-800">
            Em {player.prevSeasonYear ?? 2025}:
          </strong>{" "}
          {min2025Text}
        </span>
      </div>

      {/* Short-Sample Honest Warning (< 450 min) */}
      {isShortSample && (
        <div className="flex items-center gap-1.5 rounded-lg bg-amber-50/80 px-2.5 py-1.5 text-[11px] font-medium text-amber-900 ring-1 ring-inset ring-amber-600/20">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
          <span>
            Poucos minutos ({player.totalMinutes ?? 0}&apos; &lt; {minimumMinutesThreshold}&apos; em {statsSeasonYear}) — avalie com cautela, pois ainda não equivale a titular de temporada cheia.
          </span>
        </div>
      )}

      {/* Missing Modern Metrics Note when minutes >= 450' */}
      {isMissingModernMetricsWithMinutes && (
        <div className="flex items-center gap-1.5 rounded-lg bg-slate-100/80 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 ring-1 ring-inset ring-slate-400/20">
          <Database className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
          <span>
            Minutagem oficial registrada ({(player.totalMinutes ?? 0).toLocaleString("pt-BR")}&apos; em {statsSeasonYear}), mas a fonte não disponibiliza números detalhados desta competição.
          </span>
        </div>
      )}

      {/* 4 Position-Specific Technical Metrics from Backend (null -> —; attenuated when sample < 450') */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          <span>
            {statsCompName ? `${statsCompName} ${statsSeasonYear}` : `Desempenho em ${statsSeasonYear}`}
            {player.hasOfficialStats && player.matchesPlayed !== null
              ? ` (por 90' · ${player.matchesPlayed} ${player.matchesPlayed === 1 ? "jogo" : "jogos"})`
              : " (por 90')"}
          </span>
          <span className="font-normal normal-case text-slate-400">
            Recorte apenas desta competição
          </span>
        </div>
        <div
          className={`grid grid-cols-2 gap-2 sm:grid-cols-4 ${
            isShortSample ? "opacity-65" : ""
          }`}
        >
          {player.metrics.map((metric) => (
            <MetricCell
              key={metric.key}
              label={
                metric.key === "avgRating"
                  ? `${metric.label} ('${String(statsSeasonYear).slice(-2)})`
                  : metric.label
              }
              valueText={formatNullableMetric(metric.value, metric.decimals, metric.suffix)}
              tier={metric.tier}
            />
          ))}
        </div>
      </div>

      {/* 5-Season Career History (2022–2026) */}
      <CareerHistoryStrip history={player.careerHistory} position={position} compact />

      {/* Separated Availability & Risk Strip (Contract + DM + Physical Load) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 font-medium ring-1 ring-inset ${
              player.contractUntil === null
                ? "bg-slate-100 text-slate-600 ring-slate-500/15"
                : player.availabilityStatus === "EXPIRING"
                  ? "bg-amber-50 text-amber-800 ring-amber-600/20"
                  : "bg-emerald-50 text-emerald-800 ring-emerald-600/20"
            }`}
          >
            {player.contractDisplayLabel}
          </span>

          {player.medicalAlert && (
            <MedicalRiskBadge
              injuryCountRecent={player.injuryCountRecent}
              lastInjuryReason={player.lastInjuryReason}
              lastInjuryDate={player.lastInjuryDate}
            />
          )}

          {player.ageLoadMonitor && (
            <span
              title="Nota discreta de monitoramento físico/reposição (atleta com 34+ anos), sem penalizar a nota técnica."
              className="inline-flex items-center gap-1 rounded-full bg-amber-50/80 px-2 py-0.5 font-medium text-amber-800 ring-1 ring-inset ring-amber-600/15"
            >
              <Activity className="h-3 w-3 shrink-0" aria-hidden="true" />
              34+ · atenção ao fôlego
            </span>
          )}
        </div>
      </div>
    </li>
  );
}

export function PositionDiagnosisPanel({
  clubId,
  position,
  isAdmin,
  onClose,
  onOpenNeedPreset,
  onSearchRadarWithPreset,
}: Props) {
  const [data, setData] = useState<PositionDiagnosisResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState<number>(0);

  const singularLabel = POSITION_LABELS[position];
  const pluralLabel = POSITION_PLURAL_LABELS[position];

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    scoutApi
      .getPositionDiagnosis(clubId, position, controller.signal)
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
            err instanceof Error
              ? err.message
              : `Erro ao carregar diagnóstico de ${pluralLabel.toLowerCase()}.`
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
  }, [clubId, position, pluralLabel, reloadToken]);

  return (
    <section
      role="region"
      aria-label={`Diagnóstico detalhado da posição ${singularLabel} (${position})`}
      className="mt-4 rounded-2xl bg-slate-50/95 p-4 ring-1 ring-black/[0.07] space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-[#0B0D10] px-2.5 py-0.5 text-xs font-bold text-white">
              {position}
            </span>
            <h3 className="font-display text-lg font-bold tracking-tight text-[#0B0D10]">
              Diagnóstico de {pluralLabel} ({position})
            </h3>
            {data && !loading && <PriorityBadge priority={data.overallSeverity} />}
          </div>
          {data && !loading && (
            <p className="text-xs font-medium leading-relaxed text-slate-700">
              {data.headlineVerdict}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label={`Fechar diagnóstico de ${pluralLabel}`}
          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-200/80 hover:text-slate-900 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Loading Skeleton */}
      {loading && (
        <div
          role="status"
          aria-live="polite"
          className="space-y-3 animate-pulse py-2"
        >
          <div className="h-14 rounded-xl bg-slate-200/70" />
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="h-20 rounded-xl bg-slate-200/70" />
            <div className="h-20 rounded-xl bg-slate-200/70" />
          </div>
          <div className="h-28 rounded-xl bg-slate-200/70" />
          <span className="sr-only">
            Carregando diagnóstico de {pluralLabel.toLowerCase()}...
          </span>
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs text-red-800"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setReloadToken((n) => n + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 font-semibold text-red-700 ring-1 ring-red-300 hover:bg-red-100 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Tentar novamente
          </button>
        </div>
      )}

      {/* Main Content */}
      {!loading && !error && data && (() => {
        const visibleIssues = data.issues.filter((i) => i.code !== "INSUFFICIENT_DATA");
        return (
        <>
          {/* Multi-Problem Final Diagnosis Block (No artificial score) */}
          {visibleIssues.length > 0 ? (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Diagnóstico Final ({visibleIssues.length}{" "}
                {visibleIssues.length === 1 ? "ponto detectado" : "pontos detectados"})
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {visibleIssues.map((issue) => (
                  <IssueChip key={issue.code} issue={issue} />
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50/90 px-3 py-2.5 text-xs font-medium text-emerald-800 ring-1 ring-inset ring-emerald-600/20">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>
                Nenhuma carência crítica detectada para {pluralLabel.toLowerCase()}.
              </span>
            </div>
          )}

          {/* 5 Dimensions Grid */}
          <div className="grid gap-2.5 sm:grid-cols-2">
            {/* 1. Quantitative Coverage */}
            <div className="rounded-xl bg-white p-3 ring-1 ring-black/[0.06]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <Users className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  1. Quantidade no Elenco
                </span>
                <span className="font-display text-base font-bold tabular-nums text-[#0B0D10]">
                  {data.quantitativeCoverage.totalPrimaryPlayers}/
                  {data.quantitativeCoverage.idealCount}
                </span>
              </div>
              <p className="mt-1 text-xs font-medium text-slate-800 tabular-nums">
                {data.quantitativeCoverage.professionalCount} Profissionais ·{" "}
                {data.quantitativeCoverage.youthCount} da Base Sub-20
                {data.quantitativeCoverage.versatileCoverCount > 0 && (
                  <span className="text-slate-500">
                    {" "}
                    (+{data.quantitativeCoverage.versatileCoverCount} de outra posição)
                  </span>
                )}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                {data.quantitativeCoverage.summary}
              </p>
            </div>

            {/* 2. Sport Quality (Dynamic 4 Position Metrics) */}
            <div className="rounded-xl bg-white p-3 ring-1 ring-black/[0.06]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <ShieldAlert className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  {data.sportQuality.evaluablePlayersCount > 0
                    ? "2. Desempenho em Campo (2026)"
                    : "2. Desempenho em Campo (2026 + histórico)"}
                </span>
                <span className="text-xs font-bold tabular-nums text-[#0B0D10]">
                  {data.sportQuality.evaluablePlayersCount > 0
                    ? <>{data.sportQuality.minimumMinutesThreshold}+ min em 2026</>
                    : <>Poucos minutos em 2026 (&lt; {data.sportQuality.minimumMinutesThreshold}&apos;)</>}
                </span>
              </div>
              {data.sportQuality.evaluablePlayersCount > 0 ? (
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-800 tabular-nums">
                  {data.sportQuality.metrics.map((metric) => (
                    <span key={metric.key}>
                      {metric.label}:{" "}
                      <strong>
                        {formatNullableMetric(metric.value, metric.decimals, metric.suffix)}
                      </strong>
                    </span>
                  ))}
                </div>
              ) : (
                <div className="mt-1 text-xs text-slate-700 tabular-nums">
                  {data.sportQuality.weightedAvgRating !== null ? (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span>
                        Nota Média (2022–2025):{" "}
                        <strong>{formatDecimalPtBr(data.sportQuality.weightedAvgRating, 2)}</strong>
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Números de 2026 ainda sem {data.sportQuality.minimumMinutesThreshold} min em campo
                      </span>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Ainda sem jogos suficientes em 2026 (menos de {data.sportQuality.minimumMinutesThreshold} min) — veja o histórico 2022–2025 abaixo.
                    </p>
                  )}
                </div>
              )}
              <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                {data.sportQuality.summary}
              </p>
            </div>

            {/* 3. Depth & Hierarchy */}
            <div className="rounded-xl bg-white p-3 ring-1 ring-black/[0.06]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <Layers className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  3. Titulares e Reservas
                </span>
                <span className="text-xs font-bold tabular-nums text-[#0B0D10]">
                  {data.depthHierarchy.starterCount}/{data.depthHierarchy.requiredStarters}{" "}
                  {data.depthHierarchy.requiredStarters === 1 ? "titular" : "titulares"}
                </span>
              </div>
              <p className="mt-1 text-xs font-medium text-slate-800 tabular-nums">
                {data.depthHierarchy.starterCount}{" "}
                {data.depthHierarchy.starterCount === 1 ? "Titular" : "Titulares"} ·{" "}
                {data.depthHierarchy.starterCandidatePrevSeasonCount > 0
                  ? `${data.depthHierarchy.starterCandidatePrevSeasonCount} ${
                      data.depthHierarchy.starterCandidatePrevSeasonCount === 1
                        ? "Briga por vaga (2025)"
                        : "Brigam por vaga (2025)"
                    } · `
                  : ""}
                {data.depthHierarchy.rotationCount} Banco útil ·{" "}
                {data.depthHierarchy.reserveOrYouthCount} Reserva/Base
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                {data.depthHierarchy.summary}
              </p>
            </div>

            {/* 4. Availability & Risk */}
            <div className="rounded-xl bg-white p-3 ring-1 ring-black/[0.06]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <Activity className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  4. Condição Física e Contrato
                </span>
                <span className="text-xs font-bold tabular-nums text-[#0B0D10]">
                  {data.availabilityRisk.averageAge !== null
                    ? `Média ${formatDecimalPtBr(data.availabilityRisk.averageAge, 1)} anos`
                    : "Idade —"}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                {data.availabilityRisk.summary}
              </p>
              {data.availabilityRisk.alerts.length > 0 && (
                <ul className="mt-1.5 space-y-0.5 text-[11px] text-slate-700">
                  {data.availabilityRisk.alerts.slice(0, 3).map((alertText) => (
                    <li key={alertText} className="flex items-start gap-1.5">
                      <span
                        className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                        aria-hidden="true"
                      />
                      <span>{alertText}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* 5. Data Reliability & Explicit Missing Items */}
          <div className="rounded-xl bg-white p-3 ring-1 ring-black/[0.06] space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <FileWarning className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                5. O que já sabemos ({data.dataReliability.currentSeasonYear} + histórico{" "}
                {data.dataReliability.prevSeasonYear})
              </span>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
                <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  Minutos em {data.dataReliability.currentSeasonYear}: {data.dataReliability.officialStatsCount}/
                  {data.dataReliability.totalPlayers}
                </span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  Dados completos (450+ min): {data.dataReliability.validTechnicalSampleCount}/
                  {data.dataReliability.totalPlayers}
                </span>
                {data.dataReliability.newsRumorRosterSourceCount > 0 && (
                  <span
                    title="Jogador listado com base em apuração da imprensa esportiva."
                    className="rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-800 ring-1 ring-inset ring-amber-600/15"
                  >
                    Via imprensa: {data.dataReliability.newsRumorRosterSourceCount}
                  </span>
                )}
              </div>
            </div>
            {data.dataReliability.missingDataItems.length > 0 && (
              <ul className="space-y-0.5 text-[11px] text-slate-600">
                {data.dataReliability.missingDataItems.map((item) => (
                  <li key={item} className="flex items-start gap-1.5">
                    <span
                      className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-slate-400"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Real Squad Position Players List */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                {pluralLabel} do Elenco ({data.players.length})
              </h4>
              <span className="text-[11px] text-slate-500">
                Métricas ausentes exibidas como &ldquo;—&rdquo; (zero dado inventado)
              </span>
            </div>

            {data.players.length === 0 ? (
              <p className="rounded-xl bg-white p-4 text-center text-xs text-slate-600 ring-1 ring-black/[0.05]">
                Nenhum {singularLabel.toLowerCase()} de ofício cadastrado neste clube.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {data.players.map((player) => (
                  <DiagnosedPlayerRow
                    key={player.playerId}
                    player={player}
                    position={position}
                    minimumMinutesThreshold={data.sportQuality.minimumMinutesThreshold}
                  />
                ))}
              </ul>
            )}

            {/* Auxiliary Versatile Cover (Does NOT sum into idealCount) */}
            {data.versatileCoverPlayers.length > 0 && (
              <div className="rounded-xl bg-white/80 px-3 py-2 text-[11px] text-slate-600 ring-1 ring-black/[0.05]">
                <strong className="font-semibold text-slate-800">
                  Cobertura polivalente auxiliar (fora da meta de{" "}
                  {data.quantitativeCoverage.idealCount}):
                </strong>{" "}
                {data.versatileCoverPlayers
                  .map(
                    (vp) =>
                      `${vp.name} (${vp.primaryPosition}${
                        vp.age !== null ? `, ${vp.age}a` : ""
                      })`
                  )
                  .join(" · ")}
              </div>
            )}
          </div>

          {/* Action Footer: Create/Edit Position Need (ADMIN) + Search Radar with Preset */}
          <div className="flex flex-col gap-2.5 border-t border-slate-200/90 pt-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-[11px] text-slate-600 tabular-nums">
              <strong className="font-semibold text-slate-800">Perfil sugerido p/ Série B:</strong>{" "}
              {data.position} · Idade &le; {data.suggestedNeed.maxAge} anos · Minutagem &ge;{" "}
              {Math.round(data.suggestedNeed.minMinutesPct)}% · Teto Faixa{" "}
              {data.suggestedNeed.maxSalaryTier}/5
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <CopyShareButton
                getText={() =>
                  buildPositionDiagnosisShareText(data, window.location.href)
                }
              />
              <ExportCardPngButton
                onExport={(fmt) => exportPositionDiagnosisCardPng(data, fmt)}
              />
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onOpenNeedPreset(data.suggestedNeed, data.existingNeed)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-[#0B0D10] ring-1 ring-black/[0.12] transition hover:bg-slate-100 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
                >
                  {data.existingNeed ? (
                    <>
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Editar Meta de {data.position}
                    </>
                  ) : (
                    <>
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Criar Meta de {data.position}
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  onSearchRadarWithPreset({
                    position: data.position,
                    maxAge: data.suggestedNeed.maxAge,
                    minMinutesPct: Math.round(data.suggestedNeed.minMinutesPct),
                  })
                }
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#D91E2A] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#B91C26] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
              >
                <span>Buscar {pluralLabel} no Radar</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </>
        );
      })()}
    </section>
  );
}
