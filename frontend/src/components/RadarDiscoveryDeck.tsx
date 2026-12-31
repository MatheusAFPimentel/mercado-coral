import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BookmarkCheck,
  BookmarkPlus,
  GitCompare,
  Heart,
  Loader2,
  RotateCcw,
  Scale,
  SkipForward,
  Sparkles,
} from "lucide-react";
import type { RecommendedPlayer } from "../types/scout";
import { FOOT_LABELS, POSITION_LABELS, SQUAD_ROLE_LABELS } from "../types/scout";
import {
  formatDecimalPtBr,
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
} from "./UiPrimitives";

type DiscoveryLens = "all" | "starters" | "free" | "u24";

interface Props {
  players: RecommendedPlayer[];
  totalMatched: number;
  hasMore: boolean;
  loadingMore: boolean;
  savingId: number | null;
  onLoadMore: () => void;
  onOpenQuickView: (playerId: number) => void;
  onComparePlayer: (playerId: number) => void;
  onCompareHeadToHead: (playerAId: number, playerBId: number) => void;
  onSaveShortlist: (player: RecommendedPlayer) => void;
}

const DOT_TONE_CLASS: Record<PositionCardMetricTone, string> = {
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  slate: "bg-slate-400",
};

const SWIPE_THRESHOLD_PX = 90;

export function RadarDiscoveryDeck({
  players,
  totalMatched,
  hasMore,
  loadingMore,
  savingId,
  onLoadMore,
  onOpenQuickView,
  onComparePlayer,
  onCompareHeadToHead,
  onSaveShortlist,
}: Props) {
  const [lens, setLens] = useState<DiscoveryLens>("all");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [likedIds, setLikedIds] = useState<number[]>([]);
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const dragStartRef = useRef<{ x: number; y: number; locked: "h" | "v" | null } | null>(null);
  const firstPlayerId = players[0]?.playerId ?? null;

  // Reset when base filter changes
  useEffect(() => {
    setLens("all");
    setCurrentIndex(0);
    setLikedIds([]);
    setDragX(0);
  }, [firstPlayerId]);

  const lensCounts = useMemo(() => {
    const starters = players.filter((p) => p.squadRoleTag === "STARTER").length;
    const free = players.filter(
      (p) => p.availabilityStatus === "FREE_AGENT" || p.preContractEligible
    ).length;
    const u24 = players.filter((p) => p.age !== null && p.age <= 24).length;
    return { all: players.length, starters, free, u24 };
  }, [players]);

  const deckPlayers = useMemo(() => {
    if (lens === "starters") return players.filter((p) => p.squadRoleTag === "STARTER");
    if (lens === "free") {
      return players.filter(
        (p) => p.availabilityStatus === "FREE_AGENT" || p.preContractEligible
      );
    }
    if (lens === "u24") return players.filter((p) => p.age !== null && p.age <= 24);
    return players;
  }, [players, lens]);

  const likedPlayers = useMemo(
    () => players.filter((p) => likedIds.includes(p.playerId)),
    [players, likedIds]
  );

  const isCompleted = currentIndex >= deckPlayers.length && deckPlayers.length > 0;
  const player = !isCompleted ? deckPlayers[currentIndex] ?? null : null;

  function handleSelectLens(nextLens: DiscoveryLens) {
    setLens(nextLens);
    setCurrentIndex(0);
    setDragX(0);
  }

  function handleNext() {
    setDragX(0);
    setCurrentIndex((prev) => Math.min(deckPlayers.length, prev + 1));
  }

  function handleSaveAndNext(target: RecommendedPlayer) {
    setLikedIds((prev) => (prev.includes(target.playerId) ? prev : [...prev, target.playerId]));
    if (!target.shortlistStatus) {
      onSaveShortlist(target);
    }
    setDragX(0);
    setCurrentIndex((prev) => Math.min(deckPlayers.length, prev + 1));
  }

  function handlePrev() {
    setDragX(0);
    setCurrentIndex((prev) => Math.max(0, prev - 1));
  }

  function handleRestart() {
    setDragX(0);
    setCurrentIndex(0);
  }

  // Keyboard shortcuts on desktop (ArrowLeft = skip, ArrowRight = save & next)
  useEffect(() => {
    if (!player) return;
    function onKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        handleNext();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (player) handleSaveAndNext(player);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // Pointer swipe handlers
  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("button, a")) return;
    dragStartRef.current = { x: e.clientX, y: e.clientY, locked: null };
    setIsDragging(true);
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const start = dragStartRef.current;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    if (start.locked === null) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        start.locked = "h";
      } else if (Math.abs(dy) > 10) {
        start.locked = "v";
      }
    }

    if (start.locked === "h") {
      setDragX(Math.max(-180, Math.min(180, dx)));
    }
  }

  function onPointerEnd() {
    if (!dragStartRef.current) return;
    const finalDx = dragX;
    dragStartRef.current = null;
    setIsDragging(false);

    if (player && finalDx >= SWIPE_THRESHOLD_PX) {
      handleSaveAndNext(player);
    } else if (player && finalDx <= -SWIPE_THRESHOLD_PX) {
      handleNext();
    } else {
      setDragX(0);
    }
  }

  if (players.length === 0) {
    return null;
  }

  const progressPct =
    deckPlayers.length > 0
      ? Math.min(
          100,
          Math.round(
            ((isCompleted ? deckPlayers.length : currentIndex + 1) / deckPlayers.length) * 100
          )
        )
      : 0;

  const swipeIntent =
    dragX >= 45 ? "save" : dragX <= -45 ? "skip" : null;

  const lensOptions: Array<{ id: DiscoveryLens; label: string; count: number }> = [
    { id: "all", label: "Todos", count: lensCounts.all },
    ...(lensCounts.starters > 0
      ? [{ id: "starters" as const, label: "Titulares", count: lensCounts.starters }]
      : []),
    ...(lensCounts.free > 0
      ? [{ id: "free" as const, label: "Livres / Pré-contrato", count: lensCounts.free }]
      : []),
    ...(lensCounts.u24 > 0
      ? [{ id: "u24" as const, label: "Sub-24", count: lensCounts.u24 }]
      : []),
  ];

  return (
    <div className="mx-auto max-w-xl space-y-3">
      {/* Quick 1-Tap Lenses */}
      {lensOptions.length > 1 && (
        <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5">
          {lensOptions.map((opt) => {
            const active = lens === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectLens(opt.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? "bg-[#0B0D10] text-white shadow-xs"
                    : "bg-white text-slate-700 ring-1 ring-black/[0.08] hover:bg-slate-50"
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`tabular-nums text-[10px] ${
                    active ? "text-slate-300" : "text-slate-400"
                  }`}
                >
                  {opt.count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Progress & Session Counter */}
      <div className="flex items-center justify-between gap-2 rounded-2xl bg-white px-3.5 py-2.5 ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#0B0D10] tabular-nums">
          <Sparkles className="h-3.5 w-3.5 text-[#D91E2A]" aria-hidden="true" />
          <span>
            {isCompleted
              ? `Rodada concluída (${deckPlayers.length})`
              : `${currentIndex + 1} de ${deckPlayers.length}`}
          </span>
          {likedPlayers.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-bold text-[#D91E2A]">
              <Heart className="h-3 w-3 fill-[#D91E2A]" aria-hidden="true" />
              {likedPlayers.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handlePrev}
            disabled={currentIndex === 0}
            aria-label="Voltar para o atleta anterior"
            className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-[#0B0D10] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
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

      {/* End of Round Summary + 1-Tap A×B Duel */}
      {isCompleted && (
        <Card className="animate-panel-in p-5 sm:p-6">
          <div className="text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-red-50 text-[#D91E2A]">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-3 text-base font-extrabold text-[#0B0D10]">
              Fim da rodada ({deckPlayers.length} atletas)
            </h2>
            <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-600">
              {likedPlayers.length > 0
                ? `Você separou ${likedPlayers.length} ${likedPlayers.length === 1 ? "nome" : "nomes"} nesta sessão.`
                : hasMore
                  ? `Ainda há ${totalMatched} atletas no filtro atual. Carregue mais ou recomece.`
                  : "Você passou por todos os atletas desta lente."}
            </p>
          </div>

          {likedPlayers.length > 0 && (
            <div className="mt-4 space-y-2 border-t border-slate-100 pt-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Separados por você nesta rodada
              </p>
              <div className="divide-y divide-slate-100 rounded-xl bg-slate-50/80 ring-1 ring-black/[0.05]">
                {likedPlayers.map((fav) => (
                  <div
                    key={fav.playerId}
                    className="flex items-center justify-between gap-2.5 px-3 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenQuickView(fav.playerId)}
                      className="flex min-w-0 items-center gap-2.5 text-left cursor-pointer hover:text-[#D91E2A]"
                    >
                      <PlayerAvatar
                        photoUrl={fav.photoUrl}
                        name={fav.name}
                        position={fav.primaryPosition}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#0B0D10]">{fav.name}</p>
                        <p className="truncate text-[11px] text-slate-500">
                          {fav.currentClubName} · Encaixe {fav.fitScore.toFixed(1).replace(".", ",")}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onComparePlayer(fav.playerId)}
                      className="shrink-0 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0B0D10] ring-1 ring-black/[0.08] hover:bg-[#0B0D10] hover:text-white cursor-pointer"
                    >
                      Ver ficha
                    </button>
                  </div>
                ))}
              </div>

              {likedPlayers.length >= 2 && (
                <button
                  type="button"
                  onClick={() =>
                    onCompareHeadToHead(likedPlayers[0].playerId, likedPlayers[1].playerId)
                  }
                  className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#D91E2A] px-4 py-2 text-xs font-bold text-white hover:bg-[#B91C26] cursor-pointer"
                >
                  <Scale className="h-4 w-4" aria-hidden="true" />
                  Duelo A × B: {likedPlayers[0].name.split(" ")[0]} × {likedPlayers[1].name.split(" ")[0]}
                </button>
              )}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={handleRestart}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-[#0B0D10] transition hover:bg-slate-200 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Recomeçar
            </button>
            {hasMore && (
              <button
                type="button"
                disabled={loadingMore}
                onClick={onLoadMore}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#0B0D10] px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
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

      {/* Matchday Spotlight Card (Swipeable on Mobile) */}
      {player && (
        <div
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          style={{
            transform: `translate3d(${dragX}px, 0, 0) rotate(${dragX * 0.03}deg)`,
            transition: isDragging ? "none" : "transform 220ms cubic-bezier(0.23, 1, 0.32, 1)",
            touchAction: "pan-y",
          }}
          className="relative select-none"
        >
          {/* Swipe Stamps */}
          {swipeIntent === "save" && (
            <div className="pointer-events-none absolute top-4 left-4 z-20 rounded-xl border-2 border-emerald-400 bg-emerald-600/95 px-3 py-1 text-xs font-extrabold tracking-wider text-white shadow-lg">
              SALVAR NOS ALVOS
            </div>
          )}
          {swipeIntent === "skip" && (
            <div className="pointer-events-none absolute top-4 right-4 z-20 rounded-xl border-2 border-slate-300 bg-slate-800/95 px-3 py-1 text-xs font-extrabold tracking-wider text-white shadow-lg">
              PULAR
            </div>
          )}

          <Card key={player.playerId} className="animate-panel-in overflow-hidden">
            {/* Dark Grafite + Coral Matchday Header */}
            <div className="relative bg-[#0B0D10] px-4 pt-4 pb-4 text-white sm:px-6 sm:pt-5">
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-1 bg-[#D91E2A]"
              />

              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <PlayerAvatar
                    photoUrl={player.photoUrl}
                    name={player.name}
                    position={player.primaryPosition}
                    positionTitle={POSITION_LABELS[player.primaryPosition]}
                    size="lg"
                    dark
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold text-white">
                        #{currentIndex + 1} · {SQUAD_ROLE_LABELS[player.squadRoleTag]}
                      </span>
                      {player.availabilityStatus === "FREE_AGENT" ? (
                        <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300 ring-1 ring-emerald-400/30">
                          Livre no mercado
                        </span>
                      ) : player.preContractEligible ? (
                        <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300 ring-1 ring-emerald-400/30">
                          Pré-Contrato
                        </span>
                      ) : null}
                    </div>

                    <h2 className="mt-1.5 text-lg font-extrabold tracking-tight text-white sm:text-xl">
                      <button
                        type="button"
                        onClick={() => onOpenQuickView(player.playerId)}
                        className="text-left transition hover:text-red-300 hover:underline underline-offset-2 cursor-pointer"
                      >
                        {player.name}
                      </button>
                    </h2>

                    <p className="mt-0.5 text-xs text-slate-300">
                      <strong className="font-semibold text-white">
                        {player.currentClubName}
                      </strong>{" "}
                      · {player.seasonYear ? `${player.competitionName} ${player.seasonYear}` : player.competitionName}
                    </p>

                    <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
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

                <div className="shrink-0 rounded-2xl bg-white p-1">
                  <FitScoreBadge
                    score={player.fitScore}
                    label="Encaixe"
                    tooltip="Nota de 0 a 100 combinando ritmo em campo, produção na função e idade."
                  />
                </div>
              </div>
            </div>

            {/* Card Body: Real Minutes + 3 Real Metrics + Vs Setor + Context */}
            <div className="space-y-4 p-4 sm:p-6">
              {/* Alert Badges if any */}
              {((player.injuryCountRecent ?? 0) >= 2 || player.recentlyTransferred) && (
                <div className="flex flex-wrap gap-1.5">
                  <MedicalRiskBadge
                    injuryCountRecent={player.injuryCountRecent}
                    lastInjuryReason={player.lastInjuryReason}
                    lastInjuryDate={player.lastInjuryDate}
                  />
                  <RecentlyTransferredBadge
                    recentlyTransferred={player.recentlyTransferred}
                    club={player.lastTransferClub}
                    date={player.lastTransferDate}
                    note={player.lastTransferNote}
                  />
                </div>
              )}

              {/* Real Minutes Progress Bar */}
              {player.hasOfficialStats && player.minutesPct !== null && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="font-medium text-slate-600">
                      Participação na temporada (minutos)
                    </span>
                    <span className="font-bold text-[#0B0D10]">
                      {Math.round(player.minutesPct)}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-[width] duration-300 ${
                        player.minutesPct >= 60
                          ? "bg-emerald-500"
                          : player.minutesPct >= 35
                            ? "bg-amber-500"
                            : "bg-slate-400"
                      }`}
                      style={{ width: `${Math.max(4, Math.min(100, Math.round(player.minutesPct)))}%` }}
                    />
                  </div>
                </div>
              )}

              {/* 3 Real Key Metrics */}
              <div className="grid grid-cols-3 divide-x divide-slate-100 rounded-xl bg-slate-50/80 py-3 ring-1 ring-black/[0.04]">
                {getPositionCardMetrics(player)
                  .slice(0, 3)
                  .map((metric) => (
                    <div key={metric.label} className="min-w-0 px-2.5 text-center">
                      <MetricLabel
                        label={metric.label}
                        tooltip={metric.tooltip}
                        className="max-w-full justify-center text-[10px] font-semibold text-slate-500 sm:text-[11px]"
                      />
                      <div className="mt-1 text-base font-extrabold tabular-nums text-[#0B0D10] sm:text-lg">
                        {metric.value}
                      </div>
                      <div className="mt-0.5 inline-flex max-w-full items-center justify-center gap-1 text-[10px] font-medium text-slate-500">
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT_TONE_CLASS[metric.tone]}`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{metric.subtext}</span>
                      </div>
                    </div>
                  ))}
              </div>

              {/* Vs. Setor do Santa Cruz */}
              {(player.deltaMinutesPct !== null || player.deltaAge !== null) && (
                <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
                  <span className="font-semibold text-slate-500">Vs. setor do Santa:</span>
                  {player.deltaMinutesPct !== null && Math.abs(player.deltaMinutesPct) >= 1 && (
                    <span
                      className={`rounded-full px-2 py-0.5 font-semibold ${
                        player.deltaMinutesPct > 0
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {player.deltaMinutesPct > 0 ? "+" : ""}
                      {formatDecimalPtBr(player.deltaMinutesPct, 0)}% min
                    </span>
                  )}
                  {player.deltaAge !== null && Math.abs(player.deltaAge) >= 1 && (
                    <span
                      className={`rounded-full px-2 py-0.5 font-semibold ${
                        player.deltaAge < 0
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {player.deltaAge < 0
                        ? `${Math.abs(Math.round(player.deltaAge))} anos mais jovem`
                        : `+${Math.round(player.deltaAge)} anos`}
                    </span>
                  )}
                </div>
              )}

              {/* Why Watch Summary */}
              {player.breakdown.explanation && (
                <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700 ring-1 ring-black/[0.04]">
                  <span className="font-semibold text-[#0B0D10]">Por que observar: </span>
                  {player.breakdown.explanation}
                </p>
              )}

              {/* Hint for mobile swipe */}
              <p className="text-center text-[10px] text-slate-400 sm:hidden">
                Deslize para a direita para salvar ou esquerda para pular
              </p>

              {/* Thumb-Zone Action Bar */}
              <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3.5">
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
                  onClick={() => handleSaveAndNext(player)}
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
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
