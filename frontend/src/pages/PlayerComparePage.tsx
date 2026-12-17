import { useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Info,
  Play,
  Printer,
  Shield,
  ShieldCheck,
  ThumbsUp,
} from "lucide-react";
import { scoutApi } from "../api/client";
import { useAuth } from "../context/AuthContext";
import type {
  ClubNeed,
  MetricPercentile,
  PlayerComparisonResponse,
  Position,
  ScoutingProfile,
  ShortlistStatus,
} from "../types/scout";
import {
  FOOT_LABELS,
  POSITION_LABELS,
  SCOUTING_PROFILE_META,
  SHORTLIST_STATUS_LABELS,
} from "../types/scout";
import { formatDecimalPtBr, getDossierModernKpis } from "../utils/modernKpis";
import { RadarPolygonChart } from "../components/RadarPolygonChart";
import { ShareButtons } from "../components/ShareButtons";
import {
  AvailabilityBadge,
  Card,
  DataConfidenceBadge,
  DeltaPill,
  FitScoreBadge,
  formatIsoDatePtBr,
  isValidVideoUrl,
  MedicalRiskBadge,
  MetricLabel,
  MinutesBar,
  PlayerAvatar,
  PreContractBadge,
  RecentlyTransferredBadge,
  SalaryTierPips,
  ScoreBarRow,
  SquadRoleBadge,
} from "../components/UiPrimitives";

interface Props {
  clubId: number;
  playerId: number;
  position?: Position | "";
  profile: ScoutingProfile;
  onProfileChange: (profile: ScoutingProfile) => void;
  configuredNeeds: ClubNeed[];
  backLabel: string;
  onBack: () => void;
  onShortlistChanged: () => void;
  onNotify: (message: string) => void;
}

const PROFILES: ScoutingProfile[] = ["BALANCED", "WIN_NOW", "YOUTH_UPSIDE"];

function findMetricPercentile(
  percentiles: MetricPercentile[] | undefined,
  key: string,
  label: string
): MetricPercentile | undefined {
  if (!percentiles || percentiles.length === 0) return undefined;
  const normalizedKey = key.trim().toLowerCase();
  const normalizedLabel = label.trim().toLowerCase();
  return percentiles.find(
    (item) =>
      item.key.trim().toLowerCase() === normalizedKey ||
      item.label.trim().toLowerCase() === normalizedLabel
  );
}

function getPercentileBadgeClasses(percentile: number): string {
  if (percentile >= 70) {
    return "bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200/80";
  }
  if (percentile >= 40) {
    return "bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200/80";
  }
  return "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200/80";
}

function getPercentileBarClass(percentile: number): string {
  if (percentile >= 70) return "bg-emerald-500";
  if (percentile >= 40) return "bg-slate-600";
  return "bg-amber-500";
}

export function PlayerComparePage({
  clubId,
  playerId,
  position,
  profile,
  onProfileChange,
  configuredNeeds,
  backLabel,
  onBack,
  onShortlistChanged,
  onNotify,
}: Props) {
  const { isAuthenticated, openAuthModal } = useAuth();
  const [comparison, setComparison] = useState<PlayerComparisonResponse | null>(null);
  const [status, setStatus] = useState<ShortlistStatus>("WATCHING");
  const [notes, setNotes] = useState<string>("");
  const [savedFeedback, setSavedFeedback] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const feedbackTimerRef = useRef<number | null>(null);
  const hydratedTargetRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    const targetKey = `${clubId}::${playerId}::${position || ""}`;
    setError(null);
    scoutApi
      .comparePlayer(playerId, clubId, profile, position)
      .then((res) => {
        if (!active) return;
        setComparison(res);
        if (hydratedTargetRef.current !== targetKey) {
          hydratedTargetRef.current = targetKey;
          setStatus(res.candidate.shortlistStatus ?? "WATCHING");
          setNotes(res.existingAnalystNotes ?? "");
        }
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [playerId, clubId, profile, position]);

  async function handleSave() {
    if (!comparison) return;
    if (!isAuthenticated) {
      openAuthModal({
        message: "Entre ou crie uma conta gratuita para salvar pareceres na sua shortlist pessoal.",
      });
      return;
    }
    setSaving(true);
    setError(null);
    try {
      let need =
        configuredNeeds.find((n) => n.position === comparison.candidate.primaryPosition) ??
        configuredNeeds[0];

      if (!need) {
        need = await scoutApi.createClubNeed(clubId, {
          position: comparison.candidate.primaryPosition,
          priority: "MEDIUM",
          minMinutesPct: 40,
          maxAge: 30,
          maxSalaryTier: Math.max(1, Math.min(5, comparison.targetClub.budgetTier)),
          notes: `Carência criada automaticamente ao avaliar ${comparison.candidate.name}.`,
        });
      }

      await scoutApi.upsertShortlist({
        clubNeedId: need.id,
        playerId: comparison.candidate.playerId,
        status,
        analystNotes: notes.trim() || comparison.candidate.breakdown.explanation,
        videoUrl: comparison.existingVideoUrl ?? undefined,
      });
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
      setSavedFeedback(true);
      onShortlistChanged();
      onNotify(`Parecer de ${comparison.candidate.name} salvo na shortlist.`);
      feedbackTimerRef.current = window.setTimeout(() => {
        setSavedFeedback(false);
        feedbackTimerRef.current = null;
      }, 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar decisão");
    } finally {
      setSaving(false);
    }
  }

  if (error) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="no-print inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-slate-900 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 rounded"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {backLabel}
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

  if (!comparison) {
    return <p className="text-sm text-slate-600">Carregando comparativo...</p>;
  }

  const { candidate, incumbentPlayersInPosition, targetClub, metricPercentiles, tacticalArchetype } =
    comparison;
  const benchmark = incumbentPlayersInPosition[0] ?? null;
  const adj = candidate.breakdown.squadFitAdjustment;
  const activeProfileMeta = SCOUTING_PROFILE_META[candidate.breakdown.profile];

  const rawFitScorePillars: Array<{ label: string; score: number | null; maxWeight: number }> = [
    {
      label: "Minutagem em Campo",
      score: candidate.breakdown.minutesScore,
      maxWeight: candidate.breakdown.minutesMaxWeight,
    },
    {
      label: "Produção na Função",
      score: candidate.breakdown.productionScore,
      maxWeight: candidate.breakdown.productionMaxWeight,
    },
    {
      label: "Faixa Etária",
      score: candidate.breakdown.ageScore,
      maxWeight: candidate.breakdown.ageMaxWeight,
    },
    {
      label: "Situação Contratual",
      score: candidate.breakdown.availabilityScore,
      maxWeight: candidate.breakdown.availabilityMaxWeight,
    },
    {
      label: "Encaixe no Orçamento",
      score: candidate.breakdown.budgetFitScore,
      maxWeight: candidate.breakdown.budgetMaxWeight,
    },
  ];

  const fitScorePillars = rawFitScorePillars.filter(
    (pillar): pillar is { label: string; score: number; maxWeight: number } =>
      pillar.maxWeight > 0 && pillar.score !== null
  );

  const hasRedistributedWeights =
    candidate.breakdown.availabilityScore === null ||
    candidate.breakdown.budgetFitScore === null;

  const evaluatedPosition: Position = position || candidate.primaryPosition;

  const modernKpis = getDossierModernKpis(
    evaluatedPosition,
    candidate,
    benchmark
  );

  const strengths = candidate.breakdown.strengths ?? [];
  const riskAlerts = candidate.breakdown.riskAlerts ?? [];
  const missingDataNotes = candidate.breakdown.missingDataNotes ?? [];
  const fitHeadline = candidate.breakdown.fitHeadline?.trim() || null;
  const isPositiveHeadline = fitHeadline
    ? fitHeadline.toLowerCase().startsWith("puxou") || candidate.fitScore >= 80
    : candidate.fitScore >= 80;
  const validVideoUrl = isValidVideoUrl(comparison.existingVideoUrl)
    ? comparison.existingVideoUrl.trim()
    : null;
  const injuryCount = candidate.injuryCountRecent ?? 0;
  const formattedLastInjuryDate = formatIsoDatePtBr(candidate.lastInjuryDate);

  return (
    <div className="space-y-5">
      {/* Print-only Executive Dossier Header */}
      <div className="print-only border-b-2 border-red-600 pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-600 text-white">
              <Shield className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <div className="text-base font-bold text-slate-900">
                ScoutCoral — Dossiê Executivo de Contratação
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

      {/* Screen-only Top Bar (no duplicate back button; AppShell renders clickable breadcrumb) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B0D10] sm:text-3xl">
            Comparativo &amp; Dossiê — {candidate.name}
          </h1>
          <p className="mt-0.5 text-xs text-slate-600">
            Avaliação frente ao elenco do {targetClub.name} ({evaluatedPosition})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
          {validVideoUrl && (
            <a
              href={validVideoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-50/90 px-3.5 py-2 text-xs font-semibold text-[#B91C26] ring-1 ring-inset ring-red-600/20 transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] hover:bg-[#D91E2A] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
            >
              <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Assistir vídeo ↗
            </a>
          )}
          <ShareButtons
            tweetText={`Dossiê de ${candidate.name} (${evaluatedPosition}) avaliado para o ${targetClub.name} no ScoutCoral:`}
            onCopied={onNotify}
          />
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B0D10] px-3.5 py-2 text-xs font-semibold text-white transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] hover:bg-[#D91E2A] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Exportar Dossiê (PDF)
          </button>
        </div>
      </div>

      {/* Candidate Header + Proportional FitScore Bars */}
      <Card className="print-avoid-break p-5 sm:p-6">
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="flex items-start gap-4 lg:col-span-7">
            <div className="flex shrink-0 flex-col items-center gap-2 sm:flex-row sm:items-start sm:gap-3">
              <PlayerAvatar
                photoUrl={candidate.photoUrl}
                name={candidate.name}
                size="lg"
              />
              <FitScoreBadge
                score={candidate.fitScore}
                tooltip="Nota de 0 a 100 que combina ritmo em campo, produção na função e faixa etária para o perfil escolhido."
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900">{candidate.name}</h2>
                <SquadRoleBadge role={candidate.squadRoleTag} />
                <DataConfidenceBadge
                  confidence={candidate.dataConfidence}
                  source={candidate.dataSource}
                  note={candidate.sourceNote}
                />
                <RecentlyTransferredBadge
                  recentlyTransferred={candidate.recentlyTransferred}
                  club={candidate.lastTransferClub}
                  date={candidate.lastTransferDate}
                  note={candidate.lastTransferNote}
                />
                <MedicalRiskBadge
                  injuryCountRecent={candidate.injuryCountRecent}
                  lastInjuryReason={candidate.lastInjuryReason}
                  lastInjuryDate={candidate.lastInjuryDate}
                />
                <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-bold text-white">
                  {candidate.primaryPosition}
                </span>
                {candidate.availabilityStatus === "FREE_AGENT" ? (
                  <AvailabilityBadge status={candidate.availabilityStatus} />
                ) : candidate.preContractEligible ? (
                  <PreContractBadge
                    monthsRemaining={candidate.contractMonthsRemaining}
                    availabilityStatus={candidate.availabilityStatus}
                    preContractEligible={candidate.preContractEligible}
                  />
                ) : (
                  <AvailabilityBadge status={candidate.availabilityStatus} />
                )}
              </div>

              <p className="mt-1.5 text-sm text-slate-600">
                <strong className="text-slate-900">{candidate.currentClubName}</strong> (
                {candidate.competitionName}) ·{" "}
                <span className="tabular-nums">
                  {candidate.age !== null ? `${candidate.age} anos` : "Idade não divulgada"}
                </span>
                {candidate.preferredFoot ? ` · ${FOOT_LABELS[candidate.preferredFoot]}` : ""}
                {candidate.secondaryPosition ? ` · Também atua como ${candidate.secondaryPosition}` : ""}
                {candidate.heightCm ? ` · ${candidate.heightCm} cm` : ""}
                {candidate.contractUntil
                  ? ` · Contrato até ${candidate.contractUntil}`
                  : " · Contrato não divulgado"}
              </p>

              {/* Scout Reading Strip + Fit Headline (Screen & Print) */}
              {(candidate.breakdown.explanation || fitHeadline) && (
                <div className="mt-3 space-y-2 rounded-r-xl border-l-2 border-red-600 bg-slate-50/90 px-3.5 py-2.5">
                  {candidate.breakdown.explanation && (
                    <p className="text-xs leading-relaxed text-slate-700">
                      <span className="font-semibold text-slate-900">Leitura do Scout:</span>{" "}
                      {candidate.breakdown.explanation}
                    </p>
                  )}
                  {fitHeadline && (
                    <p
                      className={`inline-flex rounded-lg border px-2.5 py-1 text-[11px] font-semibold leading-snug ${
                        isPositiveHeadline
                          ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                          : "border-amber-200 bg-amber-50 text-amber-900"
                      }`}
                    >
                      {fitHeadline}
                    </p>
                  )}
                </div>
              )}

              {/* Profile & Squad Fit Adjustment */}
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                  Perfil: {activeProfileMeta.label}
                </span>
                {adj !== 0 && (
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                      adj > 0
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-rose-200 bg-rose-50 text-rose-800"
                    }`}
                  >
                    {adj > 0
                      ? `+${formatDecimalPtBr(adj, 1)} pts encaixe no elenco`
                      : `${formatDecimalPtBr(adj, 1)} pts ajuste de posição`}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Proportional FitScore Bars (Honest — only axes with real data) */}
          <div className="space-y-2.5 rounded-2xl bg-slate-50 p-4 lg:col-span-5">
            {fitScorePillars.map((pillar) => (
              <ScoreBarRow
                key={pillar.label}
                label={pillar.label}
                score={pillar.score}
                maxWeight={pillar.maxWeight}
              />
            ))}
            {hasRedistributedWeights && (
              <div
                role="note"
                className="flex items-start gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-medium leading-snug text-slate-600"
              >
                <Info
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500"
                  aria-hidden="true"
                />
                <span>
                  Orçamento / Contrato não divulgados — peso redistribuído para desempenho em campo
                </span>
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* Compact Medical History Block (DM — API-Football) */}
      <Card className="print-avoid-break px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Activity
              className={`h-4 w-4 shrink-0 ${
                injuryCount >= 2
                  ? "text-rose-600"
                  : injuryCount > 0
                    ? "text-amber-600"
                    : "text-slate-500"
              }`}
              aria-hidden="true"
            />
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-800">
              Histórico Médico (DM — API-Football)
            </h3>
          </div>

          {injuryCount > 0 ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-semibold tabular-nums ${
                  injuryCount >= 2
                    ? "border-rose-200 bg-rose-50 text-rose-800"
                    : "border-amber-200 bg-amber-50 text-amber-800"
                }`}
              >
                {injuryCount === 1
                  ? "1 registro recente"
                  : `${injuryCount} registros recentes`}
              </span>
              {(candidate.lastInjuryReason?.trim() || formattedLastInjuryDate) && (
                <span className="text-slate-700">
                  Última ocorrência:{" "}
                  <strong className="font-semibold text-slate-900">
                    {candidate.lastInjuryReason?.trim() || "Motivo não informado"}
                  </strong>
                  {formattedLastInjuryDate ? (
                    <span className="tabular-nums text-slate-600">
                      {" "}
                      em {formattedLastInjuryDate}
                    </span>
                  ) : null}
                </span>
              )}
            </div>
          ) : (
            <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              Sem lesões registradas na API-Football
            </span>
          )}
        </div>
      </Card>

      {/* Modern Position KPIs (Série B 2026) + Radar Polygon (0–99) */}
      <Card className="print-avoid-break p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              KPIs Modernos na Função (Série B 2026)
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Indicadores-chave e percentis (0–99) para {POSITION_LABELS[evaluatedPosition]} (
              {evaluatedPosition}) · médias a cada 90 minutos jogados
            </p>
          </div>
        </div>

        <div
          className={
            metricPercentiles && metricPercentiles.length > 0
              ? "mt-4 grid gap-5 lg:grid-cols-12 lg:items-center print:grid-cols-12"
              : "mt-3"
          }
        >
          {metricPercentiles && metricPercentiles.length > 0 && (
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3 lg:col-span-5 print:col-span-5">
              <RadarPolygonChart
                series={[
                  {
                    label: candidate.name,
                    color: "#dc2626",
                    fillColor: "rgba(220, 38, 38, 0.20)",
                    metrics: metricPercentiles,
                  },
                ]}
              />
            </div>
          )}

          <div
            className={
              metricPercentiles && metricPercentiles.length > 0
                ? "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-7 print:col-span-7 print:grid-cols-2"
                : `grid grid-cols-2 gap-3 sm:grid-cols-3 ${
                    modernKpis.length === 4
                      ? "lg:grid-cols-4 print:grid-cols-4"
                      : "lg:grid-cols-5 print:grid-cols-5"
                  }`
            }
          >
            {modernKpis.map((kpi) => {
              const percentileMatch = findMetricPercentile(metricPercentiles, kpi.key, kpi.label);
              const clampedPct = percentileMatch
                ? Math.max(0, Math.min(99, Math.round(percentileMatch.percentile)))
                : null;
              return (
                <div
                  key={kpi.key}
                  title={kpi.tooltip}
                  className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <MetricLabel
                      label={kpi.label}
                      tooltip={kpi.tooltip}
                      className="max-w-full text-[11px] font-medium text-slate-600"
                    />
                    {clampedPct !== null && (
                      <span className="shrink-0 text-[11px] font-bold tabular-nums text-slate-700">
                        P{clampedPct}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-lg font-bold tabular-nums text-slate-900">
                    {kpi.formattedValue}
                  </div>
                  {percentileMatch && clampedPct !== null && (
                    <div className="mt-2 space-y-1.5">
                      <div
                        role="progressbar"
                        aria-label={`${kpi.label}: percentil ${clampedPct} de 99`}
                        aria-valuenow={clampedPct}
                        aria-valuemin={0}
                        aria-valuemax={99}
                        className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80"
                      >
                        <div
                          className={`h-full rounded-full ${getPercentileBarClass(clampedPct)}`}
                          style={{ width: `${clampedPct}%` }}
                        />
                      </div>
                      <span
                        className={`inline-block rounded-md px-1.5 py-0.5 text-[11px] font-semibold leading-snug ${getPercentileBadgeClasses(
                          percentileMatch.percentile
                        )}`}
                      >
                        {percentileMatch.summaryText}
                      </span>
                    </div>
                  )}
                  {benchmark && kpi.benchmarkFormattedValue && (
                    <div className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
                      Ref. {benchmark.name}: {kpi.benchmarkFormattedValue}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Tactical Archetype Card (Screen & Print — Proposta D) */}
      {tacticalArchetype && (
        <Card className="print-avoid-break p-4 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Perfil Tático (Arquétipo na Função)
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Tendência estilística entre atletas de {POSITION_LABELS[evaluatedPosition]} (
                {evaluatedPosition}) na Série B 2026
              </p>
            </div>
          </div>

          <div className="mt-3.5 grid gap-4 sm:grid-cols-2 print:grid-cols-2">
            {[
              {
                label: tacticalArchetype.primaryLabel,
                score: Math.max(0, Math.min(100, Math.round(tacticalArchetype.primaryScore))),
                barClass: "bg-red-600",
              },
              {
                label: tacticalArchetype.secondaryLabel,
                score: Math.max(0, Math.min(100, Math.round(tacticalArchetype.secondaryScore))),
                barClass: "bg-slate-700",
              },
            ].map((axis) => (
              <div
                key={axis.label}
                className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-3"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900">{axis.label}</span>
                  <span className="font-bold tabular-nums text-slate-900">
                    {axis.score}
                    <span className="font-normal text-slate-500">/100</span>
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label={`${axis.label}: ${axis.score} de 100`}
                  aria-valuenow={axis.score}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200"
                >
                  <div
                    className={`h-full rounded-full transition-all ${axis.barClass}`}
                    style={{ width: `${axis.score}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {tacticalArchetype.summary && (
            <p className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700">
              {tacticalArchetype.summary}
            </p>
          )}
        </Card>
      )}

      {/* Executive Verdict for the Board (3 Columns — Screen & Print) */}
      <Card className="print-avoid-break p-4 sm:p-5">
        <h3 className="text-sm font-semibold text-slate-900">
          Veredito Executivo para a Diretoria
        </h3>
        <div className="mt-3 grid gap-3 md:grid-cols-3 print:grid-cols-3">
          {/* Column 1: Por que contratar */}
          <section
            aria-label="Por que contratar"
            className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5"
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
              <ThumbsUp className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
              <h4>Por que contratar</h4>
            </div>
            {strengths.length === 0 ? (
              <p className="mt-2 text-xs leading-relaxed text-emerald-900/80">
                Sem destaques quantitativos registrados nos dados atuais.
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-emerald-950">
                {strengths.map((item) => (
                  <li key={item} className="flex items-start gap-1.5">
                    <span
                      className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Column 2: Riscos / Checar em vídeo */}
          <section
            aria-label="Riscos e pontos para checar em vídeo"
            className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5"
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
              {riskAlerts.length === 0 ? (
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
              )}
              <h4>Riscos / Checar em vídeo</h4>
            </div>
            {riskAlerts.length === 0 ? (
              <p className="mt-2 text-xs leading-relaxed text-amber-900/80">
                Sem alertas críticos identificados nos dados atuais.
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-amber-950">
                {riskAlerts.map((alert) => (
                  <li key={alert} className="flex items-start gap-1.5">
                    <span
                      className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-600"
                      aria-hidden="true"
                    />
                    <span>{alert}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Column 3: O que falta apurar */}
          <section
            aria-label="O que falta apurar"
            className="rounded-xl border border-slate-200 bg-slate-50/90 p-3.5"
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <ClipboardList className="h-3.5 w-3.5 shrink-0 text-slate-600" aria-hidden="true" />
              <h4>O que falta apurar</h4>
            </div>
            {missingDataNotes.length === 0 ? (
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                Base completa — sem pendências de apuração apontadas.
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-800">
                {missingDataNotes.map((note) => (
                  <li key={note} className="flex items-start gap-1.5">
                    <span
                      className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-500"
                      aria-hidden="true"
                    />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </Card>

      {/* Side-by-Side Comparison Table */}
      <Card className="print-avoid-break overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h3 className="text-base font-semibold text-slate-900">
            Comparativo Direto — {candidate.name} vs. Elenco do {targetClub.name} (
            {evaluatedPosition})
          </h3>
          <p className="text-xs text-slate-600">
            Médias a cada 90 minutos jogados na temporada 2027
            {benchmark
              ? ` · Diferenças na linha do alvo comparadas com ${benchmark.name} (titular de referência).`
              : "."}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-3 py-3">Atleta</th>
                <th className="px-3 py-3">Posição</th>
                <th className="px-3 py-3">Clube</th>
                <th className="px-3 py-3 text-right">Idade</th>
                <th className="px-3 py-3">Minutagem</th>
                <th className="px-3 py-3 text-right whitespace-nowrap">
                  <MetricLabel
                    label="Gols / jogo"
                    tooltip="Média de gols marcados a cada 90 minutos em campo."
                    align="right"
                  />
                </th>
                <th className="px-3 py-3 text-right whitespace-nowrap">
                  <MetricLabel
                    label="Assist. / jogo"
                    tooltip="Média de assistências a cada 90 minutos em campo."
                    align="right"
                  />
                </th>
                <th className="px-3 py-3 text-right whitespace-nowrap">
                  <MetricLabel
                    label="Cartões / jogo"
                    tooltip="Média de cartões recebidos a cada 90 minutos em campo."
                    align="right"
                  />
                </th>
                <th className="px-3 py-3 text-right whitespace-nowrap">
                  <MetricLabel
                    label="Regularidade"
                    tooltip="Índice de regularidade e presença constante em campo na temporada (0 a 100)."
                    align="right"
                  />
                </th>
                <th className="px-3 py-3 whitespace-nowrap">Prateleira</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr className="bg-red-50/50 font-medium">
                <td className="px-3 py-3 text-slate-900">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span>{candidate.name}</span>
                    <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      ALVO
                    </span>
                    <DataConfidenceBadge
                      confidence={candidate.dataConfidence}
                      source={candidate.dataSource}
                      note={candidate.sourceNote}
                    />
                  </div>
                </td>
                <td className="px-3 py-3">
                  <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                    {candidate.primaryPosition}
                  </span>
                </td>
                <td className="px-3 py-3 text-slate-700">{candidate.currentClubShortName}</td>
                <td className="px-3 py-3 text-right tabular-nums">
                  <div>{candidate.age !== null ? candidate.age : "—"}</div>
                  {benchmark && candidate.age !== null && benchmark.age !== null && (
                    <div className="mt-0.5">
                      <DeltaPill
                        value={candidate.age - benchmark.age}
                        suffix="a"
                        invertGood
                      />
                    </div>
                  )}
                </td>
                <td className="px-3 py-3">
                  <MinutesBar
                    pct={candidate.hasOfficialStats ? candidate.minutesPct : null}
                  />
                  {benchmark &&
                    candidate.hasOfficialStats &&
                    benchmark.hasOfficialStats &&
                    candidate.minutesPct !== null &&
                    benchmark.minutesPct !== null && (
                      <div className="mt-1">
                        <DeltaPill
                          value={candidate.minutesPct - benchmark.minutesPct}
                          suffix="%"
                        />
                      </div>
                    )}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">
                  <div>
                    {candidate.hasOfficialStats && candidate.goalsPer90 !== null
                      ? formatDecimalPtBr(candidate.goalsPer90, 2)
                      : "—"}
                  </div>
                  {benchmark &&
                    candidate.hasOfficialStats &&
                    benchmark.hasOfficialStats &&
                    candidate.goalsPer90 !== null &&
                    benchmark.goalsPer90 !== null && (
                      <div className="mt-0.5">
                        <DeltaPill
                          value={candidate.goalsPer90 - benchmark.goalsPer90}
                          suffix=""
                          decimals={2}
                        />
                      </div>
                    )}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">
                  <div>
                    {candidate.hasOfficialStats && candidate.assistsPer90 !== null
                      ? formatDecimalPtBr(candidate.assistsPer90, 2)
                      : "—"}
                  </div>
                  {benchmark &&
                    candidate.hasOfficialStats &&
                    benchmark.hasOfficialStats &&
                    candidate.assistsPer90 !== null &&
                    benchmark.assistsPer90 !== null && (
                      <div className="mt-0.5">
                        <DeltaPill
                          value={candidate.assistsPer90 - benchmark.assistsPer90}
                          suffix=""
                          decimals={2}
                        />
                      </div>
                    )}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">
                  <div>
                    {candidate.hasOfficialStats && candidate.cardsPer90 !== null
                      ? formatDecimalPtBr(candidate.cardsPer90, 2)
                      : "—"}
                  </div>
                  {benchmark &&
                    candidate.hasOfficialStats &&
                    benchmark.hasOfficialStats &&
                    candidate.cardsPer90 !== null &&
                    benchmark.cardsPer90 !== null && (
                      <div className="mt-0.5">
                        <DeltaPill
                          value={candidate.cardsPer90 - benchmark.cardsPer90}
                          suffix=""
                          decimals={2}
                          invertGood
                        />
                      </div>
                    )}
                </td>
                <td className="px-3 py-3 text-right font-bold tabular-nums text-slate-900">
                  <div>
                    {candidate.hasOfficialStats && candidate.consistencyScore !== null
                      ? formatDecimalPtBr(candidate.consistencyScore, 1)
                      : "—"}
                  </div>
                  {benchmark &&
                    candidate.hasOfficialStats &&
                    benchmark.hasOfficialStats &&
                    candidate.consistencyScore !== null &&
                    benchmark.consistencyScore !== null && (
                      <div className="mt-0.5">
                        <DeltaPill
                          value={candidate.consistencyScore - benchmark.consistencyScore}
                          suffix=""
                          decimals={1}
                        />
                      </div>
                    )}
                </td>
                <td className="px-3 py-3">
                  <SalaryTierPips tier={candidate.salaryTierEstimate} />
                </td>
              </tr>

              {incumbentPlayersInPosition.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-6 text-center text-xs text-slate-600">
                    Nenhum atleta da posição {candidate.primaryPosition} encontrado no elenco atual
                    de {targetClub.name}.
                  </td>
                </tr>
              ) : (
                incumbentPlayersInPosition.map((inc, idx) => {
                  const isSecondary =
                    inc.primaryPosition !== candidate.primaryPosition &&
                    inc.secondaryPosition === candidate.primaryPosition;
                  return (
                    <tr key={inc.playerId}>
                      <td className="px-3 py-3 font-medium text-slate-900">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span>{inc.name}</span>
                          <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                            {idx === 0 ? "TITULAR REF." : "ELENCO"}
                          </span>
                          <DataConfidenceBadge
                            confidence={inc.dataConfidence}
                            source={inc.dataSource}
                            note={inc.sourceNote}
                          />
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-800">
                          {inc.primaryPosition}
                        </span>
                        {isSecondary && (
                          <span className="ml-1 text-[10px] text-amber-800">
                            (atua {inc.secondaryPosition})
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-slate-700">{targetClub.shortName}</td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {inc.age !== null ? inc.age : "—"}
                      </td>
                      <td className="px-3 py-3">
                        <MinutesBar pct={inc.hasOfficialStats ? inc.minutesPct : null} />
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {inc.hasOfficialStats && inc.goalsPer90 !== null
                          ? formatDecimalPtBr(inc.goalsPer90, 2)
                          : "—"}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {inc.hasOfficialStats && inc.assistsPer90 !== null
                          ? formatDecimalPtBr(inc.assistsPer90, 2)
                          : "—"}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {inc.hasOfficialStats && inc.cardsPer90 !== null
                          ? formatDecimalPtBr(inc.cardsPer90, 2)
                          : "—"}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold tabular-nums text-slate-700">
                        {inc.hasOfficialStats && inc.consistencyScore !== null
                          ? formatDecimalPtBr(inc.consistencyScore, 1)
                          : "—"}
                      </td>
                      <td className="px-3 py-3">
                        <SalaryTierPips tier={inc.salaryTierEstimate} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Print-only Analyst Verdict Summary */}
      <Card className="print-only print-avoid-break p-4">
        <h3 className="text-sm font-semibold text-slate-900">
          Parecer do Departamento de Futebol
        </h3>
        <p className="mt-1 text-xs text-slate-700">
          <strong>Status:</strong> {SHORTLIST_STATUS_LABELS[status]}
        </p>
        <p className="mt-1 text-xs text-slate-700">
          <strong>Observações:</strong>{" "}
          {notes.trim() || candidate.breakdown.explanation || "Sem observações registradas."}
        </p>
      </Card>

      {/* Screen-only Shortlist Action Panel */}
      <Card className="no-print p-5">
        <h3 className="text-base font-semibold text-slate-900">
          Decisão do Departamento de Futebol
        </h3>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <label className="block text-xs font-medium text-slate-700">
            Status na Shortlist
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as ShortlistStatus)}
              className="mt-1.5 w-full rounded-xl bg-slate-50/80 px-3 py-2 text-sm text-[#0B0D10] ring-1 ring-black/[0.08] focus-visible:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
            >
              <option value="WATCHING">Observando</option>
              <option value="CONTACTED">Contato com empresário</option>
              <option value="SUGGESTED">Sugerido para diretoria</option>
              <option value="DISCARDED">Descartado</option>
            </select>
          </label>

          <label className="block text-xs font-medium text-slate-700 md:col-span-2">
            Parecer / Notas do Analista
            <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex.: Boa regularidade na Série B; contrato acaba em junho."
                className="w-full rounded-xl bg-slate-50/80 px-3 py-2 text-sm text-[#0B0D10] ring-1 ring-black/[0.08] focus-visible:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
              />
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="shrink-0 rounded-xl bg-[#D91E2A] px-4 py-2 text-sm font-semibold text-white transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] hover:bg-[#B91C26] disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
              >
                {saving ? "Salvando..." : "Salvar Parecer"}
              </button>
            </div>
          </label>
        </div>

        {savedFeedback && (
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Parecer salvo na shortlist do{" "}
            {targetClub.name}.
          </p>
        )}
      </Card>
    </div>
  );
}
