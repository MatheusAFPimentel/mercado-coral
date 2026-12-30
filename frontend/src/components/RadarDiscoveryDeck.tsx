import { useEffect, useState } from "react";
import {
  ArrowLeft,
  BookmarkCheck,
  BookmarkPlus,
  GitCompare,
  Loader2,
  RotateCcw,
  SkipForward,
  Sparkles,
} from "lucide-react";
import type { RecommendedPlayer } from "../types/scout";
import { FOOT_LABELS, POSITION_LABELS } from "../types/scout";
import {
  getPositionCardMetrics,
  type PositionCardMetricTone,
} from "../utils/modernKpis";
import {
  Card,
  FitScoreBadge,
  MedicalRiskBadge,
  MetricLabel,
  PlayerAvatar,
  RecentlyTransferredBadge,
  SquadRoleBadge,
} from "./UiPrimitives";

interface Props {
  players: RecommendedPlayer[];
  totalMatched: number;
  hasMore: boolean;
  loadingMore: boolean;
  savingId: number | null;
  onLoadMore: () => void;
  onOpenQuickView: (playerId: number) => void;
  onComparePlayer: (playerId: number) => void;
  onSaveShortlist: (player: RecommendedPlayer) => void;
}

const METRIC_BAR_FILL: Record<PositionCardMetricTone, string> = {
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  slate: "bg-slate-400",
};

const METRIC_BAR_WIDTH: Record<PositionCardMetricTone, string> = {
  emerald: "88%",
  amber: "42%",
  slate: "66%",
};

export function RadarDiscoveryDeck({
  players,
  totalMatched,
  hasMore,
  loadingMore,
  savingId,
  onLoadMore,
  onOpenQuickView,
  onComparePlayer,
  onSaveShortlist,
}: Props) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const firstPlayerId = players[0]?.playerId ?? null;

  // Reset deck to first card when the search/filter result set changes
  useEffect(() => {
    setCurrentIndex(0);
  }, [firstPlayerId]);

  const isCompleted = currentIndex >= players.length && players.length > 0;
  const player = !isCompleted ? players[currentIndex] ?? null : null;

  function handleNext() {
    setCurrentIndex((prev) => Math.min(players.length, prev + 1));
  }

  function handlePrev() {
    setCurrentIndex((prev) => Math.max(0, prev - 1));
  }

  function handleRestart() {
    setCurrentIndex(0);
  }

  if (players.length === 0) {
    return null;
  }

  const progressPct = Math.min(
    100,
    Math.round(((isCompleted ? players.length : currentIndex + 1) / players.length) * 100)
  );

  return (
    <div className="mx-auto max-w-xl space-y-3.5">
      {/* Progress & Navigation Header */}
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-2.5 ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#0B0D10] tabular-nums">
          <Sparkles className="h-3.5 w-3.5 text-[#D91E2A]" aria-hidden="true" />
          <span>
            {isCompleted
              ? `Você avaliou ${players.length} de ${totalMatched} atletas`
              : `Atleta ${currentIndex + 1} de ${players.length}`}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handlePrev}
            disabled={currentIndex === 0}
            aria-label="Voltar para o atleta anterior"
            className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-[#0B0D10] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Voltar
          </button>
          {currentIndex > 0 && (
            <button
              type="button"
              onClick={handleRestart}
              aria-label="Reiniciar descoberta"
              title="Voltar ao #1"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-[#0B0D10] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Thin Coral Progress Bar */}
      <div className="h-1 w-full overflow-hidden rounded-full bg-slate-200/80">
        <div
          className="h-full rounded-full bg-[#D91E2A] transition-[width] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* End of Deck State */}
      {isCompleted && (
        <Card className="animate-panel-in p-6 sm:p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-[#D91E2A]">
            <Sparkles className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-3 text-base font-bold text-[#0B0D10]">
            Fim da rodada atual ({players.length} atletas)
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-600">
            {hasMore
              ? `Ainda há mais opções nesta busca (${totalMatched} no total). Carregue mais atletas ou volte ao início.`
              : "Você já passou por todos os atletas desta busca. Ajuste os filtros ou recomece do #1."}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={handleRestart}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-[#0B0D10] transition hover:bg-slate-200 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Recomeçar do #1
            </button>
            {hasMore && (
              <button
                type="button"
                disabled={loadingMore}
                onClick={onLoadMore}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#D91E2A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#B91C26] disabled:opacity-60 cursor-pointer"
              >
                {loadingMore ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Carregando...
                  </>
                ) : (
                  "Carregar mais (+20)"
                )}
              </button>
            )}
          </div>
        </Card>
      )}

      {/* Spotlight Player Card */}
      {player && (
        <Card key={player.playerId} className="animate-panel-in overflow-hidden p-4 sm:p-6">
          {/* Top Identity Row */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <PlayerAvatar
                photoUrl={player.photoUrl}
                name={player.name}
                position={player.primaryPosition}
                positionTitle={POSITION_LABELS[player.primaryPosition]}
                size="lg"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-bold tabular-nums text-slate-400">
                    #{currentIndex + 1}
                  </span>
                  <SquadRoleBadge role={player.squadRoleTag} />
                  {(player.injuryCountRecent ?? 0) >= 2 ? (
                    <MedicalRiskBadge
                      injuryCountRecent={player.injuryCountRecent}
                      lastInjuryReason={player.lastInjuryReason}
                      lastInjuryDate={player.lastInjuryDate}
                    />
                  ) : player.recentlyTransferred ? (
                    <RecentlyTransferredBadge
                      recentlyTransferred={player.recentlyTransferred}
                      club={player.lastTransferClub}
                      date={player.lastTransferDate}
                      note={player.lastTransferNote}
                    />
                  ) : null}
                </div>

                <h2 className="mt-1 text-lg font-extrabold tracking-tight text-[#0B0D10] sm:text-xl">
                  <button
                    type="button"
                    onClick={() => onOpenQuickView(player.playerId)}
                    className="text-left transition hover:text-[#D91E2A] hover:underline underline-offset-2 cursor-pointer"
                  >
                    {player.name}
                  </button>
                </h2>

                <p className="mt-0.5 text-xs text-slate-600">
                  <strong className="font-semibold text-[#0B0D10]">
                    {player.currentClubName}
                  </strong>{" "}
                  · {player.seasonYear ? `${player.competitionName} ${player.seasonYear}` : player.competitionName}
                </p>

                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  {player.age !== null ? `${player.age} anos` : "Idade n/d"}
                  {player.preferredFoot ? ` · ${FOOT_LABELS[player.preferredFoot]}` : ""}
                  {player.hasOfficialStats &&
                  player.matchesPlayed !== null &&
                  player.totalMinutes !== null
                    ? ` · ${player.matchesPlayed}J (${player.totalMinutes.toLocaleString("pt-BR")}')`
                    : ""}
                </p>
              </div>
            </div>

            <FitScoreBadge
              score={player.fitScore}
              label="FIT"
              tooltip="Nota de 0 a 100 combinando ritmo em campo, produção na função e idade."
            />
          </div>

          {/* 3 Clean Visual Performance Bars */}
          <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
            {getPositionCardMetrics(player)
              .slice(0, 3)
              .map((metric) => (
                <div key={metric.label} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <MetricLabel
                      label={metric.label}
                      tooltip={metric.tooltip}
                      className="font-medium text-slate-600"
                    />
                    <div className="flex items-center gap-2 tabular-nums">
                      <span className="text-[11px] font-medium text-slate-500">
                        {metric.subtext}
                      </span>
                      <span className="font-bold text-[#0B0D10]">{metric.value}</span>
                    </div>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-[width] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] ${METRIC_BAR_FILL[metric.tone]}`}
                      style={{ width: METRIC_BAR_WIDTH[metric.tone] }}
                    />
                  </div>
                </div>
              ))}
          </div>

          {/* Why Watch Summary */}
          {player.breakdown.explanation && (
            <div className="mt-4 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700 ring-1 ring-black/[0.04]">
              <span className="font-semibold text-[#0B0D10]">Por que observar: </span>
              {player.breakdown.explanation}
            </div>
          )}

          {/* Thumb-Zone Action Bar */}
          <div className="mt-5 grid grid-cols-3 gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 transition active:scale-[0.98] hover:bg-slate-200 hover:text-[#0B0D10] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
            >
              <SkipForward className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Pular</span>
            </button>

            <button
              type="button"
              disabled={savingId === player.playerId}
              onClick={() => onSaveShortlist(player)}
              className={`inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition active:scale-[0.98] disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] ${
                player.shortlistStatus
                  ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20 hover:bg-emerald-100"
                  : "bg-[#D91E2A] text-white hover:bg-[#B91C26]"
              }`}
            >
              {player.shortlistStatus ? (
                <BookmarkCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <BookmarkPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{player.shortlistStatus ? "Salvo" : "Salvar"}</span>
            </button>

            <button
              type="button"
              onClick={() => onComparePlayer(player.playerId)}
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-[#0B0D10] px-3 py-2 text-xs font-bold text-white transition active:scale-[0.98] hover:bg-slate-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
            >
              <GitCompare className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Comparar</span>
            </button>
          </div>
        </Card>
      )}
    </div>
  );
}
