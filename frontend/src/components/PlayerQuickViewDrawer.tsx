import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  Loader2,
  Scale,
  ThumbsUp,
  UserCheck,
  X,
} from "lucide-react";
import { scoutApi } from "../api/client";
import type {
  PlayerComparisonResponse,
  Position,
  RecommendedPlayer,
  ScoutingProfile,
} from "../types/scout";
import { FOOT_LABELS, POSITION_LABELS } from "../types/scout";
import { CareerHistoryStrip } from "./CareerHistoryStrip";
import {
  formatDecimalPtBr,
  getPositionCardMetrics,
  type PositionCardMetricTone,
} from "../utils/modernKpis";
import {
  DataConfidenceBadge,
  DeltaPill,
  FitScoreBadge,
  MarketRealismBadge,
  MedicalRiskBadge,
  MetricLabel,
  MinutesBar,
  PlayerAvatar,
  RecentlyTransferredBadge,
  ShortlistBadge,
  SquadRoleBadge,
} from "./UiPrimitives";
import { RadarPolygonChart } from "./RadarPolygonChart";

interface PlayerQuickViewDrawerProps {
  player: RecommendedPlayer | null;
  clubId: number;
  profile: ScoutingProfile;
  evaluatedPosition?: Position | "";
  isSelectedForH2H: boolean;
  isSavingShortlist: boolean;
  onClose: () => void;
  onOpenFullDossier: (playerId: number) => void;
  onSaveShortlist: (player: RecommendedPlayer) => void;
  onToggleH2H: (player: RecommendedPlayer) => void;
}

const TILE_SUBTEXT_TONE_CLASSES: Record<PositionCardMetricTone, string> = {
  emerald: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200/80",
  slate: "bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200/80",
  amber: "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200/80",
};

export function PlayerQuickViewDrawer({
  player,
  clubId,
  profile,
  evaluatedPosition,
  isSelectedForH2H,
  isSavingShortlist,
  onClose,
  onOpenFullDossier,
  onSaveShortlist,
  onToggleH2H,
}: PlayerQuickViewDrawerProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const [comparison, setComparison] = useState<PlayerComparisonResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Close on Escape & lock background body scroll without losing scroll position
  useEffect(() => {
    if (!player) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    closeBtnRef.current?.focus();

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [player, onClose]);

  // Background fetch for RadarPolygonChart (0–99) + Santa Cruz incumbent benchmark
  const playerId = player?.playerId ?? null;
  useEffect(() => {
    if (playerId === null) {
      setComparison(null);
      setLoadingDetail(false);
      setDetailError(null);
      return;
    }

    const controller = new AbortController();
    setComparison(null);
    setLoadingDetail(true);
    setDetailError(null);

    scoutApi
      .comparePlayer(playerId, clubId, profile, evaluatedPosition || undefined, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setComparison(res);
        }
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (!controller.signal.aborted) {
          setDetailError(
            err instanceof Error
              ? err.message
              : "Não foi possível carregar os percentis detalhados agora."
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingDetail(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [playerId, clubId, profile, evaluatedPosition]);

  if (!player) return null;

  const positionMetrics = getPositionCardMetrics(player);
  const strengths = player.breakdown.strengths ?? [];
  const riskAlerts = player.breakdown.riskAlerts ?? [];
  const fitHeadline = player.breakdown.fitHeadline?.trim() || null;
  const isPositiveHeadline = fitHeadline
    ? fitHeadline.toLowerCase().startsWith("puxou") || player.fitScore >= 80
    : player.fitScore >= 80;

  const activePos: Position = (evaluatedPosition || player.primaryPosition) as Position;
  const benchmark = comparison?.incumbentPlayersInPosition?.[0] ?? null;
  const metricPercentiles = comparison?.metricPercentiles ?? [];
  const tacticalArchetype = comparison?.tacticalArchetype ?? null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end justify-end sm:items-stretch"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-view-player-title"
    >
      {/* Subtle Backdrop (click outside closes) */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="animate-fade-in fixed inset-0 bg-slate-900/45 backdrop-blur-[1px]"
      />

      {/* Bottom Sheet on Mobile / Slide-over Panel on Desktop */}
      <aside className="animate-sheet-in sm:animate-drawer-in relative z-10 flex max-h-[90vh] w-full flex-col rounded-t-2xl border-t border-slate-200 bg-white shadow-2xl sm:h-full sm:max-h-full sm:max-w-xl sm:rounded-none sm:border-t-0 sm:border-l">
        {/* Sticky Header */}
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <PlayerAvatar
              photoUrl={player.photoUrl}
              name={player.name}
              size="md"
              className="mt-0.5"
            />
            <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white">
                {player.primaryPosition}
              </span>
              <SquadRoleBadge role={player.squadRoleTag} />
              <MarketRealismBadge
                realism={player.marketRealism}
                reason={player.realismReason}
              />
              <RecentlyTransferredBadge
                recentlyTransferred={player.recentlyTransferred}
                club={player.lastTransferClub}
                date={player.lastTransferDate}
                note={player.lastTransferNote}
              />
              <MedicalRiskBadge
                injuryCountRecent={player.injuryCountRecent}
                lastInjuryReason={player.lastInjuryReason}
                lastInjuryDate={player.lastInjuryDate}
              />
              <ShortlistBadge status={player.shortlistStatus} />
            </div>

            <h2
              id="quick-view-player-title"
              className="mt-1.5 truncate text-lg font-bold tracking-tight text-slate-900"
            >
              {player.name}
            </h2>

            <p className="mt-0.5 text-xs text-slate-600">
              <strong className="text-slate-900">{player.currentClubName}</strong> ·{" "}
              {player.seasonYear
                ? `${player.competitionName} (${player.seasonYear})`
                : player.competitionName}{" "}
              ·{" "}
              <span className="tabular-nums">
                {player.age !== null ? `${player.age} anos` : "Idade n/d"}
              </span>
              {player.preferredFoot ? ` · ${FOOT_LABELS[player.preferredFoot]}` : ""}
              {player.hasOfficialStats &&
              player.matchesPlayed !== null &&
              player.totalMinutes !== null
                ? ` · ${player.matchesPlayed}j (${player.totalMinutes.toLocaleString("pt-BR")}')`
                : ""}
            </p>
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Fechar resumo rápido"
            className="shrink-0 rounded-xl border border-slate-200 p-2 text-slate-500 transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Immediate Encaixe + Reason */}
          <section aria-label="Resumo do Encaixe" className="space-y-3">
            <div className="flex items-start gap-3.5 rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5">
              <FitScoreBadge
                score={player.fitScore}
                label="Encaixe"
                tooltip="Nota de 0 a 100 que combina ritmo em campo, produção na função e faixa etária para o perfil escolhido."
              />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <DataConfidenceBadge
                    confidence={player.dataConfidence}
                    source={player.dataSource}
                    note={player.sourceNote}
                  />
                  {player.contractUntil && (
                    <span className="text-[11px] font-medium text-slate-600">
                      Contrato até {player.contractUntil}
                    </span>
                  )}
                </div>
                {player.breakdown.explanation && (
                  <p className="text-xs leading-relaxed text-slate-700">
                    {player.breakdown.explanation}
                  </p>
                )}
                {fitHeadline && (
                  <p
                    className={`inline-flex rounded-lg border px-2 py-0.5 text-[11px] font-semibold leading-snug ${
                      isPositiveHeadline
                        ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                        : "border-amber-200 bg-amber-50 text-amber-900"
                    }`}
                  >
                    {fitHeadline}
                  </p>
                )}
              </div>
            </div>

            {/* 4 Position KPIs */}
            <div className="grid grid-cols-2 gap-2.5">
              {positionMetrics.map((metric) => (
                <div
                  key={metric.label}
                  title={metric.tooltip}
                  className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white px-3 py-2.5"
                >
                  <MetricLabel
                    label={metric.label}
                    tooltip={metric.tooltip}
                    className="max-w-full text-[11px] font-medium text-slate-600"
                  />
                  <span className="mt-1 text-base font-bold tabular-nums tracking-tight text-slate-900">
                    {metric.value}
                  </span>
                  <span
                    className={`mt-1.5 inline-flex w-fit items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold leading-tight ${TILE_SUBTEXT_TONE_CLASSES[metric.tone]}`}
                  >
                    {metric.subtext}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Background-Loaded Radar Polygon (0–99) + Incumbent Reference */}
          <section
            aria-label="Polígono de percentis e referência do elenco"
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                  Polígono de Perfil (0–99 · Série B)
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Comparado aos atletas de {POSITION_LABELS[activePos]} ({activePos})
                </p>
              </div>
              {loadingDetail && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-red-600" aria-hidden="true" />
                  Carregando...
                </span>
              )}
            </div>

            {loadingDetail ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-slate-100 bg-slate-50 py-10 text-xs text-slate-500">
                <Loader2 className="h-5 w-5 animate-spin text-red-600" aria-hidden="true" />
                <span className="mt-2">Carregando percentis 0–99 e referência do Santa Cruz...</span>
              </div>
            ) : detailError ? (
              <div
                role="alert"
                className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800"
              >
                {detailError}
              </div>
            ) : (
              <>
                <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-2">
                  <RadarPolygonChart
                    compact
                    series={[
                      {
                        label: player.name,
                        color: "#dc2626",
                        fillColor: "rgba(220, 38, 38, 0.20)",
                        metrics: metricPercentiles,
                      },
                    ]}
                  />
                </div>

                {tacticalArchetype && (
                  <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800">
                        Estilo de jogo: {tacticalArchetype.primaryLabel}
                      </span>
                      <span className="font-bold tabular-nums text-red-700">
                        {Math.round(tacticalArchetype.primaryScore)}/100
                      </span>
                    </div>
                    {tacticalArchetype.summary && (
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                        {tacticalArchetype.summary}
                      </p>
                    )}
                  </div>
                )}

                {/* Santa Cruz Incumbent Benchmark */}
                {benchmark ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                        <UserCheck className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
                        <span>
                          Titular de referência ({comparison?.targetClub.shortName ?? "Santa Cruz"}):{" "}
                          {benchmark.name}
                        </span>
                      </div>
                      <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {benchmark.primaryPosition}
                      </span>
                    </div>

                    <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                      <div className="rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5">
                        <span className="text-slate-500">Idade</span>
                        <div className="mt-0.5 font-bold tabular-nums text-slate-900">
                          {benchmark.age !== null ? `${benchmark.age}a` : "—"}
                        </div>
                        {player.age !== null && benchmark.age !== null && (
                          <div className="mt-0.5">
                            <DeltaPill value={player.age - benchmark.age} suffix="a" invertGood />
                          </div>
                        )}
                      </div>
                      <div className="rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5">
                        <span className="text-slate-500">Minutagem</span>
                        <div className="mt-1">
                          <MinutesBar
                            pct={benchmark.hasOfficialStats ? benchmark.minutesPct : null}
                          />
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5">
                        <span className="text-slate-500">Nota Média</span>
                        <div className="mt-0.5 font-bold tabular-nums text-slate-900">
                          {benchmark.hasOfficialStats && benchmark.avgRating != null
                            ? formatDecimalPtBr(benchmark.avgRating, 2)
                            : "—"}
                        </div>
                        {player.hasOfficialStats &&
                          benchmark.hasOfficialStats &&
                          player.avgRating != null &&
                          benchmark.avgRating != null && (
                            <div className="mt-0.5">
                              <DeltaPill
                                value={player.avgRating - benchmark.avgRating}
                                suffix=""
                                decimals={2}
                              />
                            </div>
                          )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                    Sem titular de referência cadastrado na posição {activePos} no elenco atual.
                  </p>
                )}
              </>
            )}
          </section>

          {/* Strengths & Risk Alerts */}
          <CareerHistoryStrip history={player.careerHistory} position={player.primaryPosition} compact />

          {(strengths.length > 0 || riskAlerts.length > 0) && (
            <section
              aria-label="Pontos fortes e alertas"
              className="grid gap-3 sm:grid-cols-2"
            >
              {strengths.length > 0 && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
                    <ThumbsUp className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    <span>Pontos fortes</span>
                  </div>
                  <ul className="mt-2 space-y-1 text-[11px] leading-relaxed text-emerald-950">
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
                </div>
              )}

              {riskAlerts.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                    <span>Alertas / Checar</span>
                  </div>
                  <ul className="mt-2 space-y-1 text-[11px] leading-relaxed text-amber-950">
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
                </div>
              )}
            </section>
          )}
        </div>

        {/* Sticky Footer with Direct Actions */}
        <footer className="border-t border-slate-200 bg-slate-50/95 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFullDossier(player.playerId);
              }}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-red-600 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              <span>Ver Raio-X Completo</span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={isSavingShortlist}
              onClick={() => onSaveShortlist(player)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-800 transition hover:border-slate-900 hover:bg-slate-50 disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              {player.shortlistStatus ? (
                <>
                  <BookmarkCheck className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
                  <span>Atualizar em Meus Alvos</span>
                </>
              ) : (
                <>
                  <BookmarkPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Salvar em Meus Alvos</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onToggleH2H(player)}
              aria-pressed={isSelectedForH2H}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                isSelectedForH2H
                  ? "border-red-600 bg-red-50 text-red-800"
                  : "border-slate-300 bg-white text-slate-800 hover:border-slate-900 hover:bg-slate-50"
              }`}
            >
              {isSelectedForH2H ? (
                <>
                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Selecionado A×B</span>
                </>
              ) : (
                <>
                  <Scale className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Comparar A × B</span>
                </>
              )}
            </button>
          </div>
        </footer>
      </aside>
    </div>
  );
}
