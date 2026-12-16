import { useMemo, useState } from "react";
import { ArrowRight, Users } from "lucide-react";
import type {
  Position,
  Priority,
  SquadAnalysisResponse,
  SquadPlayer,
} from "../types/scout";
import { FOOT_LABELS, POSITION_LABELS } from "../types/scout";
import { PriorityBadge } from "./UiPrimitives";

interface Props {
  analysis: SquadAnalysisResponse;
  onExplorePosition: (position: Position) => void;
}

type FormationId = "4-3-3" | "4-2-3-1";

interface PitchSlotDef {
  id: string;
  label: string;
  position: Position;
  preferredSide?: "LEFT" | "RIGHT";
  /** Percentage from left (0..100) */
  x: number;
  /** Percentage from top (0..100), attack at top, GK at bottom */
  y: number;
}

const FORMATIONS: Record<FormationId, PitchSlotDef[]> = {
  "4-3-3": [
    { id: "pon-e", label: "PE", position: "PON", preferredSide: "LEFT", x: 18, y: 15 },
    { id: "ata-c", label: "ATA", position: "ATA", x: 50, y: 12 },
    { id: "pon-d", label: "PD", position: "PON", preferredSide: "RIGHT", x: 82, y: 15 },
    { id: "mei-e", label: "MEI", position: "MEI", x: 26, y: 39 },
    { id: "vol-c", label: "VOL", position: "VOL", x: 50, y: 48 },
    { id: "mei-d", label: "MEI", position: "MEI", x: 74, y: 39 },
    { id: "lat-e", label: "LE", position: "LAT", preferredSide: "LEFT", x: 14, y: 69 },
    { id: "zag-e", label: "ZAG", position: "ZAG", x: 38, y: 73 },
    { id: "zag-d", label: "ZAG", position: "ZAG", x: 62, y: 73 },
    { id: "lat-d", label: "LD", position: "LAT", preferredSide: "RIGHT", x: 86, y: 69 },
    { id: "gol-c", label: "GOL", position: "GOL", x: 50, y: 90 },
  ],
  "4-2-3-1": [
    { id: "ata-c", label: "ATA", position: "ATA", x: 50, y: 12 },
    { id: "pon-e", label: "PE", position: "PON", preferredSide: "LEFT", x: 18, y: 29 },
    { id: "mei-c", label: "MEI", position: "MEI", x: 50, y: 31 },
    { id: "pon-d", label: "PD", position: "PON", preferredSide: "RIGHT", x: 82, y: 29 },
    { id: "vol-e", label: "VOL", position: "VOL", x: 35, y: 50 },
    { id: "vol-d", label: "VOL", position: "VOL", x: 65, y: 50 },
    { id: "lat-e", label: "LE", position: "LAT", preferredSide: "LEFT", x: 14, y: 70 },
    { id: "zag-e", label: "ZAG", position: "ZAG", x: 38, y: 74 },
    { id: "zag-d", label: "ZAG", position: "ZAG", x: 62, y: 74 },
    { id: "lat-d", label: "LD", position: "LAT", preferredSide: "RIGHT", x: 86, y: 70 },
    { id: "gol-c", label: "GOL", position: "GOL", x: 50, y: 90 },
  ],
};

const RECOMMENDED_DEPTH: Record<Position, number> = {
  GOL: 3,
  ZAG: 4,
  LAT: 4,
  VOL: 3,
  MEI: 3,
  PON: 4,
  ATA: 3,
};

const POSITION_ORDER: Position[] = ["GOL", "ZAG", "LAT", "VOL", "MEI", "PON", "ATA"];

function getPlayerPriorityScore(player: SquadPlayer): number {
  const minutes2026 =
    player.hasOfficialStats && player.minutesPct !== null ? player.minutesPct : -1;
  const prevMin = player.prevSeasonMinutes ?? 0;
  const totalMin2026 = player.hasOfficialStats && player.totalMinutes !== null ? player.totalMinutes : 0;

  if (minutes2026 >= 0) {
    return 1_000_000 + minutes2026 * 1_000 + prevMin * 0.2 + totalMin2026 * 0.1;
  }
  return prevMin * 10 + (player.prevSeasonMatches ?? 0);
}

function shortDisplayName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return fullName;
  if (parts[0].length <= 3 && parts.length >= 2) {
    return `${parts[0]} ${parts[1]}`;
  }
  const first = parts[0];
  const last = parts[parts.length - 1];
  const combined = `${first} ${last}`;
  return combined.length <= 14 ? combined : `${first.charAt(0)}. ${last}`;
}

function formatPlayerMinutesSummary(player: SquadPlayer): string {
  const parts: string[] = [];
  if (player.hasOfficialStats && player.minutesPct !== null) {
    parts.push(`2026: ${Math.round(player.minutesPct)}% min`);
  } else {
    parts.push("2026: sem stats");
  }
  if (player.prevSeasonMinutes !== null && player.prevSeasonMinutes !== undefined && player.prevSeasonYear) {
    parts.push(
      `${player.prevSeasonYear}: ${player.prevSeasonMinutes.toLocaleString("pt-BR")}'`
    );
  }
  return parts.join(" · ");
}

interface AllocatedSlot {
  slot: PitchSlotDef;
  starter: SquadPlayer | null;
  reserves: SquadPlayer[];
}

function allocateSquadToFormation(
  players: SquadPlayer[],
  formation: FormationId
): AllocatedSlot[] {
  const slots = FORMATIONS[formation];

  // Group players by primary position and sort by starter priority
  const byPosition = new Map<Position, SquadPlayer[]>();
  for (const pos of POSITION_ORDER) {
    byPosition.set(pos, []);
  }
  for (const player of players) {
    const list = byPosition.get(player.primaryPosition) ?? [];
    list.push(player);
    byPosition.set(player.primaryPosition, list);
  }
  for (const [pos, list] of byPosition.entries()) {
    list.sort((a, b) => {
      const diff = getPlayerPriorityScore(b) - getPlayerPriorityScore(a);
      return diff !== 0 ? diff : a.name.localeCompare(b.name, "pt-BR");
    });
    byPosition.set(pos, list);
  }

  // Group slot indices by position so we can assign starters and distribute reserves cleanly
  const slotIndicesByPos = new Map<Position, number[]>();
  slots.forEach((slot, idx) => {
    const indices = slotIndicesByPos.get(slot.position) ?? [];
    indices.push(idx);
    slotIndicesByPos.set(slot.position, indices);
  });

  const result: AllocatedSlot[] = slots.map((slot) => ({
    slot,
    starter: null,
    reserves: [],
  }));

  for (const pos of POSITION_ORDER) {
    const pool = [...(byPosition.get(pos) ?? [])];
    const indices = slotIndicesByPos.get(pos) ?? [];
    if (indices.length === 0 || pool.length === 0) continue;

    // For side-specific slots (LAT / PON), try matching preferred foot first
    const assignedIds = new Set<number>();

    if (indices.length === 2 && slots[indices[0]].preferredSide) {
      const leftIdx = indices.find((i) => slots[i].preferredSide === "LEFT");
      const rightIdx = indices.find((i) => slots[i].preferredSide === "RIGHT");

      if (leftIdx !== undefined) {
        const leftFootCandidate = pool.find((p) => p.preferredFoot === "LEFT");
        if (leftFootCandidate) {
          result[leftIdx].starter = leftFootCandidate;
          assignedIds.add(leftFootCandidate.playerId);
        }
      }
      if (rightIdx !== undefined) {
        const rightFootCandidate = pool.find(
          (p) => !assignedIds.has(p.playerId) && (p.preferredFoot === "RIGHT" || p.preferredFoot === "BOTH")
        );
        if (rightFootCandidate) {
          result[rightIdx].starter = rightFootCandidate;
          assignedIds.add(rightFootCandidate.playerId);
        }
      }
    }

    // Fill any remaining starter slots in priority order
    const remaining = pool.filter((p) => !assignedIds.has(p.playerId));
    let remCursor = 0;
    for (const idx of indices) {
      if (!result[idx].starter && remCursor < remaining.length) {
        result[idx].starter = remaining[remCursor];
        remCursor += 1;
      }
    }

    // Remaining players become reserves attached to the primary slot(s) of this position
    const reserves = remaining.slice(remCursor);
    if (reserves.length > 0) {
      // Attach reserves to the first slot of this position (keeps chips clean & consolidated)
      result[indices[0]].reserves = reserves;
    }
  }

  return result;
}

export function SquadPitchView({ analysis, onExplorePosition }: Props) {
  const [formation, setFormation] = useState<FormationId>("4-3-3");
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);

  const allocatedSlots = useMemo(
    () => allocateSquadToFormation(analysis.players, formation),
    [analysis.players, formation]
  );

  const selectedSlot = useMemo(() => {
    if (!selectedSlotId) return null;
    return allocatedSlots.find((s) => s.slot.id === selectedSlotId) ?? null;
  }, [allocatedSlots, selectedSlotId]);

  const gapByPosition = useMemo(() => {
    const map = new Map<Position, (typeof analysis.positionGaps)[number]>();
    for (const g of analysis.positionGaps) {
      map.set(g.position, g);
    }
    return map;
  }, [analysis.positionGaps]);

  const totalRecommended = useMemo(
    () => Object.values(RECOMMENDED_DEPTH).reduce((acc, v) => acc + v, 0),
    []
  );

  const deficitPositionsCount = useMemo(() => {
    return POSITION_ORDER.filter((pos) => {
      const count = analysis.players.filter((p) => p.primaryPosition === pos).length;
      return count < RECOMMENDED_DEPTH[pos];
    }).length;
  }, [analysis.players]);

  const startersFilledCount = useMemo(
    () => allocatedSlots.filter((s) => s.starter !== null).length,
    [allocatedSlots]
  );

  return (
    <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
      {/* Left Column: Tactical Pitch */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Campinho Tático — {analysis.club.name}
            </h2>
            <p className="text-xs text-slate-600">
              Titular principal por minutagem (2026 / histórico 2025) e reservas por setor.
            </p>
          </div>

          <div
            role="group"
            aria-label="Selecionar formação tática"
            className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5"
          >
            {(["4-3-3", "4-2-3-1"] as FormationId[]).map((id) => {
              const active = formation === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setFormation(id);
                    setSelectedSlotId(null);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold tabular-nums transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                    active
                      ? "bg-slate-900 text-white shadow-xs"
                      : "text-slate-700 hover:text-slate-900"
                  }`}
                >
                  {id}
                </button>
              );
            })}
          </div>
        </div>

        {/* Executive Dark Emerald Pitch */}
        <div className="relative mt-4 aspect-[4/4.8] w-full overflow-hidden rounded-2xl border border-emerald-900/80 bg-emerald-950 shadow-inner sm:aspect-[4/4.3]">
          {/* Subtle grass mowing stripes */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                "repeating-linear-gradient(0deg, rgba(255,255,255,0.06) 0px, rgba(255,255,255,0.06) 36px, transparent 36px, transparent 72px)",
            }}
          />

          {/* Clean SVG Pitch Markings */}
          <svg
            viewBox="0 0 400 460"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            {/* Outer boundary */}
            <rect
              x="16"
              y="16"
              width="368"
              height="428"
              rx="4"
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="1.5"
            />
            {/* Halfway line */}
            <line
              x1="16"
              y1="230"
              x2="384"
              y2="230"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="1.5"
            />
            {/* Center circle & spot */}
            <circle
              cx="200"
              cy="230"
              r="42"
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="1.5"
            />
            <circle cx="200" cy="230" r="2.5" fill="rgba(255,255,255,0.35)" />

            {/* Top penalty area (Attack) */}
            <rect
              x="104"
              y="16"
              width="192"
              height="68"
              fill="none"
              stroke="rgba(255,255,255,0.2)"
              strokeWidth="1.5"
            />
            <rect
              x="148"
              y="16"
              width="104"
              height="26"
              fill="none"
              stroke="rgba(255,255,255,0.18)"
              strokeWidth="1.2"
            />
            <path
              d="M 164 84 A 40 40 0 0 0 236 84"
              fill="none"
              stroke="rgba(255,255,255,0.18)"
              strokeWidth="1.2"
            />

            {/* Bottom penalty area (Defense / GK) */}
            <rect
              x="104"
              y="376"
              width="192"
              height="68"
              fill="none"
              stroke="rgba(255,255,255,0.2)"
              strokeWidth="1.5"
            />
            <rect
              x="148"
              y="418"
              width="104"
              height="26"
              fill="none"
              stroke="rgba(255,255,255,0.18)"
              strokeWidth="1.2"
            />
            <path
              d="M 164 376 A 40 40 0 0 1 236 376"
              fill="none"
              stroke="rgba(255,255,255,0.18)"
              strokeWidth="1.2"
            />
          </svg>

          {/* Tactical Slots */}
          {allocatedSlots.map(({ slot, starter, reserves }) => {
            const isSelected = selectedSlotId === slot.id;

            if (!starter) {
              return (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => onExplorePosition(slot.position)}
                  title={`Sem ${POSITION_LABELS[slot.position]} disponível para esta vaga — clique para buscar no Radar`}
                  style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                  className="group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 rounded-xl border border-dashed border-red-400/70 bg-slate-950/65 px-2.5 py-1.5 text-center transition hover:border-red-400 hover:bg-red-950/75 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500"
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider text-red-300">
                    {slot.label}
                  </span>
                  <span className="text-[10px] font-medium text-white/85 whitespace-nowrap">
                    + Buscar
                  </span>
                </button>
              );
            }

            const hasMin2026 = starter.hasOfficialStats && starter.minutesPct !== null;
            const badgeText = hasMin2026
              ? `${Math.round(starter.minutesPct!)}%`
              : starter.prevSeasonMinutes != null
                ? `${starter.prevSeasonMinutes.toLocaleString("pt-BR")}'`
                : "s/ stats";

            return (
              <div
                key={slot.id}
                style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
              >
                <button
                  type="button"
                  onClick={() =>
                    setSelectedSlotId((prev) => (prev === slot.id ? null : slot.id))
                  }
                  aria-expanded={isSelected}
                  title={`${starter.name} (${starter.primaryPosition}) · ${formatPlayerMinutesSummary(starter)}`}
                  className={`flex flex-col items-center rounded-xl border px-2 py-1.5 text-center shadow-sm transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500 sm:px-2.5 ${
                    isSelected
                      ? "border-red-500 bg-slate-900 ring-2 ring-red-500/40"
                      : "border-white/20 bg-slate-950/85 hover:border-white/50 hover:bg-slate-900"
                  }`}
                >
                  <div className="flex items-center gap-1">
                    <span className="rounded bg-red-600 px-1 py-0.5 text-[9px] font-bold uppercase leading-none text-white">
                      {slot.label}
                    </span>
                    <span className="text-[10px] font-semibold tabular-nums text-emerald-300">
                      {badgeText}
                    </span>
                  </div>
                  <span className="mt-1 max-w-[92px] truncate text-[11px] font-semibold leading-tight text-white sm:max-w-[110px]">
                    {shortDisplayName(starter.name)}
                  </span>
                </button>

                {/* Reserves chip */}
                {reserves.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedSlotId((prev) => (prev === slot.id ? null : slot.id))
                    }
                    title={`Reservas (${slot.position}): ${reserves
                      .map((r) => `${r.name} (${formatPlayerMinutesSummary(r)})`)
                      .join(" | ")}`}
                    className={`mt-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold tabular-nums transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500 ${
                      isSelected
                        ? "border-red-400 bg-red-600 text-white"
                        : "border-emerald-300/35 bg-emerald-900/90 text-emerald-100 hover:bg-emerald-800"
                    }`}
                  >
                    +{reserves.length} {reserves.length === 1 ? "reserva" : "reservas"}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Pitch Footer & Selected Sector Inspector */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Users className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            <span>
              <strong>{startersFilledCount}/11</strong> vagas preenchidas no {formation} ·{" "}
              <strong>{analysis.squadSize}</strong> atletas reais no elenco
            </span>
          </span>
          <span className="text-[11px] text-slate-500">
            Clique em qualquer posição para ver titular e reservas
          </span>
        </div>

        {selectedSlot && selectedSlot.starter && (
          <div
            role="region"
            aria-label={`Detalhes do setor ${POSITION_LABELS[selectedSlot.slot.position]}`}
            className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white">
                  {selectedSlot.slot.position}
                </span>
                <span className="text-xs font-semibold text-slate-900">
                  {POSITION_LABELS[selectedSlot.slot.position]} — Titular &amp; Opções
                </span>
              </div>
              <button
                type="button"
                onClick={() => onExplorePosition(selectedSlot.slot.position)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:text-red-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
              >
                Buscar no Radar
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>

            <ul className="mt-2.5 divide-y divide-slate-200/80">
              {[selectedSlot.starter, ...selectedSlot.reserves].map((player, idx) => (
                <li
                  key={player.playerId}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                        idx === 0
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {idx === 0 ? "Titular" : "Reserva"}
                    </span>
                    <span className="font-semibold text-slate-900">{player.name}</span>
                    {player.age !== null && (
                      <span className="tabular-nums text-slate-500">{player.age} anos</span>
                    )}
                    {player.preferredFoot && (
                      <span className="text-slate-500">
                        · {FOOT_LABELS[player.preferredFoot]}
                      </span>
                    )}
                  </div>
                  <span className="tabular-nums font-medium text-slate-700">
                    {formatPlayerMinutesSummary(player)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Right Column: Positional Depth Matrix */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 lg:col-span-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Matriz de Profundidade
            </h2>
            <p className="text-xs text-slate-600">
              Mínimo recomendado para temporada completa de Série B ({totalRecommended} atletas).
            </p>
          </div>
          <div className="rounded-xl bg-slate-900 px-2.5 py-1 text-right tabular-nums text-white">
            <div className="text-[10px] uppercase tracking-wider text-slate-300">Elenco</div>
            <div className="text-sm font-bold leading-tight">
              {analysis.squadSize}/{totalRecommended}
            </div>
          </div>
        </div>

        {/* Summary strip */}
        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
          {deficitPositionsCount > 0 ? (
            <span>
              <strong className="font-semibold text-red-700 tabular-nums">
                {deficitPositionsCount}{" "}
                {deficitPositionsCount === 1 ? "setor abaixo" : "setores abaixo"}
              </strong>{" "}
              do mínimo recomendado para a Série B.
            </span>
          ) : (
            <span className="font-medium text-emerald-800">
              Todos os setores atingiram o mínimo quantitativo recomendado.
            </span>
          )}
        </div>

        {/* 7 Position Rows */}
        <div className="mt-3.5 divide-y divide-slate-100">
          {POSITION_ORDER.map((pos) => {
            const gap = gapByPosition.get(pos);
            const currentCount =
              gap?.totalPlayers ??
              analysis.players.filter((p) => p.primaryPosition === pos).length;
            const recommended = RECOMMENDED_DEPTH[pos];
            const missing = Math.max(0, recommended - currentCount);
            const extra = Math.max(0, currentCount - recommended);

            const severity: Priority =
              gap?.gapSeverity ??
              (missing >= 2 ? "HIGH" : missing === 1 ? "MEDIUM" : "LOW");

            const filledDots = Math.min(currentCount, recommended);
            const dotColorClass =
              missing >= 2
                ? "bg-red-600"
                : missing === 1
                  ? "bg-amber-500"
                  : "bg-emerald-600";

            return (
              <div
                key={pos}
                className="flex flex-col gap-2.5 py-3 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex w-10 justify-center rounded-md bg-slate-900 py-0.5 text-[11px] font-bold text-white">
                      {pos}
                    </span>
                    <span className="text-sm font-semibold text-slate-900">
                      {POSITION_LABELS[pos]}
                    </span>
                    <span className="text-xs font-bold tabular-nums text-slate-800">
                      {currentCount}/{recommended}
                    </span>
                    <PriorityBadge priority={severity} />
                  </div>

                  {/* Visual Depth Pips (● vs ○) */}
                  <div className="flex items-center gap-2">
                    <div
                      className="flex items-center gap-1"
                      role="img"
                      aria-label={`${POSITION_LABELS[pos]}: ${currentCount} de ${recommended} atletas recomendados`}
                    >
                      {Array.from({ length: recommended }).map((_, idx) => {
                        const filled = idx < filledDots;
                        return (
                          <span
                            key={idx}
                            aria-hidden="true"
                            className={`inline-block h-2.5 w-2.5 rounded-full ${
                              filled
                                ? dotColorClass
                                : "border border-slate-300 bg-white"
                            }`}
                          />
                        );
                      })}
                      {extra > 0 && (
                        <span className="ml-0.5 text-[10px] font-semibold tabular-nums text-emerald-700">
                          +{extra}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-600">
                      {missing > 0
                        ? `Faltam ${missing} ${missing === 1 ? "peça" : "peças"}`
                        : "Mínimo atendido"}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onExplorePosition(pos)}
                  className={`inline-flex shrink-0 items-center justify-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                    severity === "HIGH"
                      ? "bg-red-600 text-white hover:bg-red-700"
                      : "border border-slate-300 bg-white text-slate-800 hover:border-slate-900 hover:bg-slate-50"
                  }`}
                >
                  Buscar no Radar
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
