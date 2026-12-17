import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Bookmark,
  Check,
  FileText,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
  UserMinus,
  Users,
  X,
} from "lucide-react";
import { scoutApi } from "../api/client";
import type {
  Position,
  Priority,
  RecommendedPlayer,
  ShortlistItem,
  ShortlistStatus,
  SquadAnalysisResponse,
  SquadPlayer,
} from "../types/scout";
import {
  FOOT_LABELS,
  POSITION_LABELS,
  SHORTLIST_STATUS_LABELS,
} from "../types/scout";
import {
  DataConfidenceBadge,
  MedicalRiskBadge,
  PriorityBadge,
  YouthPromotedBadge,
} from "./UiPrimitives";
import { formatDecimalPtBr } from "../utils/modernKpis";

interface Props {
  analysis: SquadAnalysisResponse;
  shortlist: ShortlistItem[];
  onExplorePosition: (position: Position) => void;
  onComparePlayer: (playerId: number) => void;
}

type FormationId = "4-3-3" | "4-2-3-1";
type PitchMode = "current" | "projected";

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

interface SimulatedReinforcement {
  playerId: number;
  name: string;
  position: Position;
  clubName: string;
  age: number | null;
  minutesPct: number | null;
  avgRating: number | null;
  fitScore: number | null;
  source: "shortlist" | "radar";
  shortlistStatus?: ShortlistStatus | null;
}

interface XiMetricsSummary {
  filledCount: number;
  avgAge: number | null;
  avgMinutesPct: number | null;
  avgRating: number | null;
  ratingSampleSize: number;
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

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function computePositionalTechnicalScore(player: SquadPlayer): number | null {
  const parts: number[] = [];
  // Ignora anomalias de rating < 5.0 (ex.: média suja por jogo sem nota na API)
  if (player.avgRating !== null && player.avgRating !== undefined && player.avgRating >= 5.0) {
    parts.push(clamp01((player.avgRating - 6.0) / 1.4));
  }
  const defActions =
    (player.tacklesPer90 ?? 0) + (player.interceptionsPer90 ?? 0);
  const hasDefActions =
    player.tacklesPer90 !== null || player.interceptionsPer90 !== null;

  switch (player.primaryPosition) {
    case "GOL":
      if (player.savesPer90 !== null && player.savesPer90 !== undefined) {
        parts.push(clamp01(player.savesPer90 / 3.5));
      }
      if (player.passAccuracy !== null && player.passAccuracy !== undefined) {
        parts.push(clamp01((player.passAccuracy - 50) / 40));
      }
      break;
    case "ZAG":
      if (player.duelsWonPct !== null && player.duelsWonPct !== undefined) {
        parts.push(clamp01((player.duelsWonPct - 35) / 35));
      }
      if (hasDefActions) parts.push(clamp01(defActions / 3.2));
      if (player.passAccuracy !== null && player.passAccuracy !== undefined) {
        parts.push(clamp01((player.passAccuracy - 65) / 25));
      }
      break;
    case "LAT":
      if (hasDefActions) parts.push(clamp01(defActions / 3.2));
      if (player.keyPassesPer90 !== null && player.keyPassesPer90 !== undefined) {
        parts.push(clamp01(player.keyPassesPer90 / 1.4));
      }
      if (player.assistsPer90 !== null && player.assistsPer90 !== undefined) {
        parts.push(clamp01(player.assistsPer90 / 0.25));
      }
      break;
    case "VOL":
      if (hasDefActions) parts.push(clamp01(defActions / 3.8));
      if (player.duelsWonPct !== null && player.duelsWonPct !== undefined) {
        parts.push(clamp01((player.duelsWonPct - 40) / 25));
      }
      if (player.passAccuracy !== null && player.passAccuracy !== undefined) {
        parts.push(clamp01((player.passAccuracy - 70) / 20));
      }
      break;
    case "MEI":
      if (player.keyPassesPer90 !== null && player.keyPassesPer90 !== undefined) {
        parts.push(clamp01(player.keyPassesPer90 / 1.8));
      }
      if (player.goalsPer90 !== null || player.assistsPer90 !== null) {
        parts.push(clamp01(((player.goalsPer90 ?? 0) + (player.assistsPer90 ?? 0)) / 0.45));
      }
      if (player.passAccuracy !== null && player.passAccuracy !== undefined) {
        parts.push(clamp01((player.passAccuracy - 70) / 20));
      }
      break;
    case "PON":
      if (player.goalsPer90 !== null || player.assistsPer90 !== null) {
        parts.push(clamp01(((player.goalsPer90 ?? 0) + (player.assistsPer90 ?? 0)) / 0.5));
      }
      if (player.dribblesPer90 !== null && player.dribblesPer90 !== undefined) {
        parts.push(clamp01(player.dribblesPer90 / 2.0));
      }
      if (player.keyPassesPer90 !== null && player.keyPassesPer90 !== undefined) {
        parts.push(clamp01(player.keyPassesPer90 / 1.5));
      }
      break;
    case "ATA":
      if (player.goalsPer90 !== null && player.goalsPer90 !== undefined) {
        parts.push(clamp01(player.goalsPer90 / 0.45));
      }
      if (player.shotsOnTargetPer90 !== null && player.shotsOnTargetPer90 !== undefined) {
        parts.push(clamp01(player.shotsOnTargetPer90 / 1.3));
      }
      if (player.assistsPer90 !== null && player.assistsPer90 !== undefined) {
        parts.push(clamp01(player.assistsPer90 / 0.2));
      }
      break;
  }

  if (parts.length === 0) return null;
  return parts.reduce((acc, v) => acc + v, 0) / parts.length;
}

/**
 * Índice técnico de titularidade no Campinho (0–100):
 * 55% Critérios técnicos da função (com trava de amostra curta < 450 min)
 * + 35% Volume real de minutos acumulados (2026 + 50% de 2025)
 * + 10% Prontidão profissional (Base Sub-20 sem stats entra como rotação)
 */
function getPlayerPriorityScore(player: SquadPlayer): number {
  const totalMin2026 =
    player.hasOfficialStats && player.totalMinutes !== null ? player.totalMinutes : 0;
  const prevMin = player.prevSeasonMinutes ?? 0;

  // 1. Volume real de minutos acumulados (evita distorção de 4 jogos = 75%)
  const combinedMinutes = totalMin2026 + prevMin * 0.5;
  const volumeScore = clamp01(combinedMinutes / 2600);

  // 2. Qualidade técnica na posição com Bayesian shrinkage em amostras curtas (< 450 min)
  const rawTech = computePositionalTechnicalScore(player);
  const sampleConfidence = clamp01(totalMin2026 / 450);
  const technicalScore =
    rawTech !== null ? rawTech * sampleConfidence + 0.5 * (1 - sampleConfidence) : 0.35;

  // 3. Prontidão profissional vs. Base Sub-20
  const readinessScore = player.youthPromoted
    ? 0.0
    : player.hasOfficialStats || prevMin >= 900
      ? 1.0
      : 0.45;

  return technicalScore * 55 + volumeScore * 35 + readinessScore * 10;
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
  } else if (player.youthPromoted) {
    parts.push("Base Sub-20 (rotação)");
  } else {
    parts.push("2026: sem stats");
  }
  if (
    player.prevSeasonMinutes !== null &&
    player.prevSeasonMinutes !== undefined &&
    player.prevSeasonYear
  ) {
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
          (p) =>
            !assignedIds.has(p.playerId) &&
            (p.preferredFoot === "RIGHT" || p.preferredFoot === "BOTH")
        );
        if (rightFootCandidate) {
          result[rightIdx].starter = rightFootCandidate;
          assignedIds.add(rightFootCandidate.playerId);
        }
      }
    }

    const remaining = pool.filter((p) => !assignedIds.has(p.playerId));
    let remCursor = 0;
    for (const idx of indices) {
      if (!result[idx].starter && remCursor < remaining.length) {
        result[idx].starter = remaining[remCursor];
        remCursor += 1;
      }
    }

    const reserves = remaining.slice(remCursor);
    if (reserves.length > 0) {
      result[indices[0]].reserves = reserves;
    }
  }

  return result;
}

function computeXiMetrics(
  entries: Array<{
    age: number | null;
    minutesPct: number | null;
    avgRating: number | null;
  } | null>
): XiMetricsSummary {
  let filledCount = 0;
  let ageSum = 0;
  let ageCount = 0;
  let minSum = 0;
  let minCount = 0;
  let ratingSum = 0;
  let ratingCount = 0;

  for (const entry of entries) {
    if (!entry) continue;
    filledCount += 1;
    if (entry.age !== null && entry.age > 0) {
      ageSum += entry.age;
      ageCount += 1;
    }
    if (entry.minutesPct !== null && Number.isFinite(entry.minutesPct)) {
      minSum += entry.minutesPct;
      minCount += 1;
    }
    if (entry.avgRating !== null && entry.avgRating > 0) {
      ratingSum += entry.avgRating;
      ratingCount += 1;
    }
  }

  return {
    filledCount,
    avgAge: ageCount > 0 ? ageSum / ageCount : null,
    avgMinutesPct: minCount > 0 ? minSum / minCount : null,
    avgRating: ratingCount > 0 ? ratingSum / ratingCount : null,
    ratingSampleSize: ratingCount,
  };
}

function formatSignedDelta(
  before: number | null,
  after: number | null,
  decimals: number,
  suffix = ""
): { text: string; diff: number } | null {
  if (before === null || after === null) return null;
  const diff = after - before;
  if (Math.abs(diff) < 0.01) {
    return { text: `0${suffix}`, diff: 0 };
  }
  const sign = diff > 0 ? "+" : "-";
  return {
    text: `${sign}${formatDecimalPtBr(Math.abs(diff), decimals)}${suffix}`,
    diff,
  };
}

export function SquadPitchView({
  analysis,
  shortlist,
  onExplorePosition,
  onComparePlayer,
}: Props) {
  const [formation, setFormation] = useState<FormationId>("4-3-3");
  const [pitchMode, setPitchMode] = useState<PitchMode>("current");

  // Master-Detail state (current mode & Depth Matrix click)
  const [focusedPosition, setFocusedPosition] = useState<Position | null>(null);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);

  // Simulator state (projected mode — 100% local, never mutates DB)
  const [simulatedBySlot, setSimulatedBySlot] = useState<
    Record<string, SimulatedReinforcement>
  >({});
  const [simulatedDepartures, setSimulatedDepartures] = useState<Set<number>>(
    () => new Set()
  );
  const [activeSimSlotId, setActiveSimSlotId] = useState<string | null>(null);

  // On-demand Top 3 Radar cache per position
  const radarCacheRef = useRef<Partial<Record<Position, RecommendedPlayer[]>>>({});
  const [radarByPos, setRadarByPos] = useState<
    Partial<Record<Position, RecommendedPlayer[]>>
  >({});
  const [loadingRadarPos, setLoadingRadarPos] = useState<Position | null>(null);
  const [radarError, setRadarError] = useState<string | null>(null);

  const baseAllocatedSlots = useMemo(
    () => allocateSquadToFormation(analysis.players, formation),
    [analysis.players, formation]
  );

  const remainingSquadPlayers = useMemo(() => {
    if (simulatedDepartures.size === 0) return analysis.players;
    return analysis.players.filter((p) => !simulatedDepartures.has(p.playerId));
  }, [analysis.players, simulatedDepartures]);

  const projectedAllocatedSlots = useMemo(
    () => allocateSquadToFormation(remainingSquadPlayers, formation),
    [remainingSquadPlayers, formation]
  );

  const allocatedSlots =
    pitchMode === "projected" ? projectedAllocatedSlots : baseAllocatedSlots;

  const departedPlayers = useMemo(() => {
    if (simulatedDepartures.size === 0) return [] as SquadPlayer[];
    return analysis.players.filter((p) => simulatedDepartures.has(p.playerId));
  }, [analysis.players, simulatedDepartures]);

  const departuresCountByPos = useMemo(() => {
    const map = new Map<Position, number>();
    for (const p of departedPlayers) {
      map.set(p.primaryPosition, (map.get(p.primaryPosition) ?? 0) + 1);
    }
    return map;
  }, [departedPlayers]);

  const activeSimSlot = useMemo(() => {
    if (!activeSimSlotId) return null;
    return projectedAllocatedSlots.find((s) => s.slot.id === activeSimSlotId) ?? null;
  }, [projectedAllocatedSlots, activeSimSlotId]);

  const gapByPosition = useMemo(() => {
    const map = new Map<Position, (typeof analysis.positionGaps)[number]>();
    for (const g of analysis.positionGaps) {
      map.set(g.position, g);
    }
    return map;
  }, [analysis.positionGaps]);

  const playersByPosition = useMemo(() => {
    const map = new Map<Position, SquadPlayer[]>();
    for (const pos of POSITION_ORDER) {
      map.set(pos, []);
    }
    for (const player of analysis.players) {
      const list = map.get(player.primaryPosition) ?? [];
      list.push(player);
      map.set(player.primaryPosition, list);
    }
    for (const [pos, list] of map.entries()) {
      list.sort((a, b) => {
        const diff = getPlayerPriorityScore(b) - getPlayerPriorityScore(a);
        return diff !== 0 ? diff : a.name.localeCompare(b.name, "pt-BR");
      });
      map.set(pos, list);
    }
    return map;
  }, [analysis.players]);

  // Starter IDs in current formation to identify Starters vs Reserves in Master-Detail
  const starterIds = useMemo(() => {
    const ids = new Set<number>();
    for (const item of allocatedSlots) {
      if (item.starter) {
        ids.add(item.starter.playerId);
      }
    }
    return ids;
  }, [allocatedSlots]);

  // Load Top 3 Radar recommendations on demand when a slot is opened in XI Projetado mode
  useEffect(() => {
    if (pitchMode !== "projected" || !activeSimSlot) return;
    const targetPos = activeSimSlot.slot.position;

    if (radarCacheRef.current[targetPos]) {
      setRadarError(null);
      return;
    }

    const controller = new AbortController();
    setLoadingRadarPos(targetPos);
    setRadarError(null);

    scoutApi
      .getRecommendations(
        {
          clubId: analysis.club.id,
          position: targetPos,
          limit: 3,
        },
        controller.signal
      )
      .then((res) => {
        if (controller.signal.aborted) return;
        radarCacheRef.current[targetPos] = res.recommendations;
        setRadarByPos((prev) => ({
          ...prev,
          [targetPos]: res.recommendations,
        }));
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (!controller.signal.aborted) {
          setRadarError(
            err instanceof Error
              ? err.message
              : "Não foi possível carregar sugestões do Radar."
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingRadarPos((curr) => (curr === targetPos ? null : curr));
        }
      });

    return () => {
      controller.abort();
    };
  }, [pitchMode, activeSimSlot, analysis.club.id]);

  const totalRecommended = useMemo(
    () => Object.values(RECOMMENDED_DEPTH).reduce((acc, v) => acc + v, 0),
    []
  );

  const effectiveSquadSize =
    pitchMode === "projected"
      ? Math.max(0, analysis.squadSize - departedPlayers.length)
      : analysis.squadSize;

  const deficitPositionsCount = useMemo(() => {
    return POSITION_ORDER.filter((pos) => {
      const baseCount = analysis.players.filter((p) => p.primaryPosition === pos).length;
      const depCount = pitchMode === "projected" ? (departuresCountByPos.get(pos) ?? 0) : 0;
      const effectiveCount = Math.max(0, baseCount - depCount);
      return effectiveCount < RECOMMENDED_DEPTH[pos];
    }).length;
  }, [analysis.players, pitchMode, departuresCountByPos]);

  const startersFilledCount = useMemo(
    () => baseAllocatedSlots.filter((s) => s.starter !== null).length,
    [baseAllocatedSlots]
  );

  // Active simulations valid for the current formation
  const activeSimulations = useMemo(() => {
    return projectedAllocatedSlots
      .map((item) => ({
        slot: item.slot,
        starter: item.starter,
        sim: simulatedBySlot[item.slot.id] ?? null,
      }))
      .filter((entry): entry is { slot: PitchSlotDef; starter: SquadPlayer | null; sim: SimulatedReinforcement } => entry.sim !== null);
  }, [projectedAllocatedSlots, simulatedBySlot]);

  const simulatedCount = activeSimulations.length;
  const departuresCount = departedPlayers.length;
  const totalSimActions = simulatedCount + departuresCount;
  const hasAnySimulation = totalSimActions > 0;

  // Before × After XI metrics
  const xiBeforeMetrics = useMemo(() => {
    return computeXiMetrics(
      baseAllocatedSlots.map(({ starter }) =>
        starter
          ? {
              age: starter.age,
              minutesPct:
                starter.hasOfficialStats && starter.minutesPct !== null
                  ? starter.minutesPct
                  : null,
              avgRating:
                starter.hasOfficialStats && starter.avgRating != null
                  ? starter.avgRating
                  : null,
            }
          : null
      )
    );
  }, [baseAllocatedSlots]);

  const xiAfterMetrics = useMemo(() => {
    return computeXiMetrics(
      projectedAllocatedSlots.map(({ slot, starter }) => {
        const sim = simulatedBySlot[slot.id];
        if (sim) {
          return {
            age: sim.age,
            minutesPct: sim.minutesPct,
            avgRating: sim.avgRating,
          };
        }
        return starter
          ? {
              age: starter.age,
              minutesPct:
                starter.hasOfficialStats && starter.minutesPct !== null
                  ? starter.minutesPct
                  : null,
              avgRating:
                starter.hasOfficialStats && starter.avgRating != null
                  ? starter.avgRating
                  : null,
            }
          : null;
      })
    );
  }, [projectedAllocatedSlots, simulatedBySlot]);

  const ageDelta = formatSignedDelta(xiBeforeMetrics.avgAge, xiAfterMetrics.avgAge, 1, " a");
  const minutesDelta = formatSignedDelta(
    xiBeforeMetrics.avgMinutesPct,
    xiAfterMetrics.avgMinutesPct,
    0,
    " p.p."
  );
  const ratingDelta = formatSignedDelta(
    xiBeforeMetrics.avgRating,
    xiAfterMetrics.avgRating,
    2
  );

  function handleSelectFormation(nextFormation: FormationId) {
    setFormation(nextFormation);
    setSelectedSlotId(null);
    const validIds = new Set(FORMATIONS[nextFormation].map((s) => s.id));
    setActiveSimSlotId((prev) => (prev && validIds.has(prev) ? prev : null));
  }

  function handleSwitchMode(nextMode: PitchMode) {
    setPitchMode(nextMode);
    if (nextMode === "current") {
      setActiveSimSlotId(null);
    } else {
      setFocusedPosition(null);
      setSelectedSlotId(null);
    }
  }

  function handleSlotClick(slot: PitchSlotDef) {
    if (pitchMode === "projected") {
      setActiveSimSlotId((prev) => (prev === slot.id ? null : slot.id));
      return;
    }
    const isSame = selectedSlotId === slot.id;
    setSelectedSlotId(isSame ? null : slot.id);
    setFocusedPosition(isSame ? null : slot.position);
  }

  function handleDepthRowClick(pos: Position) {
    if (pitchMode === "projected") {
      // In projected mode, open the first slot of that position for simulation
      const matchingSlot = allocatedSlots.find((s) => s.slot.position === pos);
      if (matchingSlot) {
        setActiveSimSlotId(matchingSlot.slot.id);
      }
      return;
    }
    setSelectedSlotId(null);
    setFocusedPosition((prev) => (prev === pos ? null : pos));
  }

  function handleApplySimulation(slotId: string, candidate: SimulatedReinforcement) {
    setSimulatedBySlot((prev) => ({
      ...prev,
      [slotId]: candidate,
    }));
  }

  function handleClearSlotSimulation(slotId: string) {
    setSimulatedBySlot((prev) => {
      const next = { ...prev };
      delete next[slotId];
      return next;
    });
  }

  function handleToggleDeparture(playerId: number) {
    setSimulatedDepartures((prev) => {
      const next = new Set(prev);
      if (next.has(playerId)) {
        next.delete(playerId);
      } else {
        next.add(playerId);
      }
      return next;
    });
  }

  function handleResetSimulations() {
    setSimulatedBySlot({});
    setSimulatedDepartures(new Set());
    setActiveSimSlotId(null);
  }

  const focusedPlayers = focusedPosition ? (playersByPosition.get(focusedPosition) ?? []) : [];

  // Candidates for active simulation slot
  const activeSimRadarCandidates = activeSimSlot
    ? (radarByPos[activeSimSlot.slot.position] ?? [])
    : [];

  const activeSimShortlistItems = useMemo(() => {
    if (!activeSimSlot) return [];
    return shortlist.filter((item) => item.position === activeSimSlot.slot.position);
  }, [activeSimSlot, shortlist]);

  const radarByPlayerId = useMemo(() => {
    const map = new Map<number, RecommendedPlayer>();
    for (const rec of activeSimRadarCandidates) {
      map.set(rec.playerId, rec);
    }
    return map;
  }, [activeSimRadarCandidates]);

  return (
    <div className="space-y-5">
      {/* Executive Before × After Impact Strip (visible in Simular Reforços mode) */}
      {pitchMode === "projected" && (
        <section
          aria-label="Como o time titular muda (Antes × Depois)"
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-red-600 text-white">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Como o time titular muda (Antes × Depois)
                </h3>
                <p className="text-xs text-slate-600">
                  {hasAnySimulation
                    ? [
                        simulatedCount > 0
                          ? `${simulatedCount} ${simulatedCount === 1 ? "reforço" : "reforços"}`
                          : null,
                        departuresCount > 0
                          ? `${departuresCount} ${departuresCount === 1 ? "saída simulada" : "saídas simuladas"}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" e ") + ` no esquema ${formation}.`
                    : "Escolha uma posição no campinho abaixo para testar reforços ou simular saídas."}
                </p>
              </div>
            </div>

            {hasAnySimulation && (
              <button
                type="button"
                onClick={handleResetSimulations}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-red-600 hover:text-red-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Limpar simulação
              </button>
            )}
          </div>

          {/* 4 KPI Comparison Tiles */}
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {/* Idade Média */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                Idade Média do Time
              </p>
              <div className="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
                <span className="text-xs text-slate-500">
                  {xiBeforeMetrics.avgAge !== null
                    ? formatDecimalPtBr(xiBeforeMetrics.avgAge, 1)
                    : "—"}
                </span>
                <span className="text-xs text-slate-400" aria-hidden="true">
                  →
                </span>
                <span className="text-base font-bold text-slate-900">
                  {xiAfterMetrics.avgAge !== null
                    ? `${formatDecimalPtBr(xiAfterMetrics.avgAge, 1)} a`
                    : "—"}
                </span>
              </div>
              {hasAnySimulation && ageDelta && (
                <p
                  className={`mt-1 text-[11px] font-semibold tabular-nums ${
                    ageDelta.diff < 0
                      ? "text-emerald-700"
                      : ageDelta.diff > 0
                        ? "text-amber-700"
                        : "text-slate-500"
                  }`}
                >
                  {ageDelta.text}
                </p>
              )}
            </div>

            {/* Minutagem Média 2026 */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                Minutagem Média (2026)
              </p>
              <div className="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
                <span className="text-xs text-slate-500">
                  {xiBeforeMetrics.avgMinutesPct !== null
                    ? `${Math.round(xiBeforeMetrics.avgMinutesPct)}%`
                    : "—"}
                </span>
                <span className="text-xs text-slate-400" aria-hidden="true">
                  →
                </span>
                <span className="text-base font-bold text-slate-900">
                  {xiAfterMetrics.avgMinutesPct !== null
                    ? `${Math.round(xiAfterMetrics.avgMinutesPct)}%`
                    : "—"}
                </span>
              </div>
              {hasAnySimulation && minutesDelta && (
                <p
                  className={`mt-1 text-[11px] font-semibold tabular-nums ${
                    minutesDelta.diff > 0
                      ? "text-emerald-700"
                      : minutesDelta.diff < 0
                        ? "text-amber-700"
                        : "text-slate-500"
                  }`}
                >
                  {minutesDelta.text}
                </p>
              )}
            </div>

            {/* Nota Média */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                Nota Média (com stats)
              </p>
              <div className="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
                <span className="text-xs text-slate-500">
                  {xiBeforeMetrics.avgRating !== null
                    ? formatDecimalPtBr(xiBeforeMetrics.avgRating, 2)
                    : "—"}
                </span>
                <span className="text-xs text-slate-400" aria-hidden="true">
                  →
                </span>
                <span className="text-base font-bold text-slate-900">
                  {xiAfterMetrics.avgRating !== null
                    ? formatDecimalPtBr(xiAfterMetrics.avgRating, 2)
                    : "—"}
                </span>
              </div>
              {hasAnySimulation && ratingDelta ? (
                <p
                  className={`mt-1 text-[11px] font-semibold tabular-nums ${
                    ratingDelta.diff > 0
                      ? "text-emerald-700"
                      : ratingDelta.diff < 0
                        ? "text-amber-700"
                        : "text-slate-500"
                  }`}
                >
                  {ratingDelta.text}
                </p>
              ) : (
                <p className="mt-1 text-[11px] tabular-nums text-slate-500">
                  {xiAfterMetrics.ratingSampleSize} atletas com nota
                </p>
              )}
            </div>

            {/* Cenário Simulado */}
            <div className="rounded-xl border border-red-200 bg-red-50/50 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-red-800">
                Cenário Simulado
              </p>
              <div className="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
                <span className="text-base font-bold text-red-700">
                  {simulatedCount} ref.
                  {departuresCount > 0 ? ` · ${departuresCount} saí.` : ""}
                </span>
                <span className="text-xs text-slate-600">
                  · XI {xiAfterMetrics.filledCount}/11
                </span>
              </div>
              <p className="mt-1 text-[11px] text-red-700">
                {!hasAnySimulation
                  ? "Selecione uma vaga abaixo"
                  : `${xiBeforeMetrics.filledCount}/11 → ${xiAfterMetrics.filledCount}/11 vagas preenchidas`}
              </p>
            </div>
          </div>

          {/* Active Simulated Departures & Reinforcements Summary Bar */}
          {hasAnySimulation && (
            <div className="mt-3.5 flex flex-wrap gap-2 border-t border-slate-100 pt-3.5">
              {departedPlayers.map((dep) => (
                <div
                  key={`dep-${dep.playerId}`}
                  className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50/80 px-3 py-1.5 text-xs"
                >
                  <UserMinus className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                  <span className="rounded bg-amber-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                    {dep.primaryPosition}
                  </span>
                  <span className="font-semibold text-amber-950 line-through">{dep.name}</span>
                  <span className="text-[11px] font-medium text-amber-800">(saída)</span>
                  <button
                    type="button"
                    onClick={() => handleToggleDeparture(dep.playerId)}
                    aria-label={`Restaurar ${dep.name} ao elenco`}
                    title="Restaurar atleta ao elenco"
                    className="rounded-md p-0.5 text-amber-700 transition hover:bg-amber-200/70 hover:text-amber-950 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
              {activeSimulations.map(({ slot, sim }) => (
                <div
                  key={slot.id}
                  className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-red-200 bg-red-50/70 px-3 py-1.5 text-xs"
                >
                  <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                    {slot.label}
                  </span>
                  <span className="font-semibold text-slate-900">{sim.name}</span>
                  <span className="text-slate-600">({sim.clubName})</span>
                  <button
                    type="button"
                    onClick={() => onComparePlayer(sim.playerId)}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-white transition hover:bg-red-600 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                  >
                    <FileText className="h-3 w-3" aria-hidden="true" />
                    Abrir Dossiê
                  </button>
                  <button
                    type="button"
                    onClick={() => handleClearSlotSimulation(slot.id)}
                    aria-label={`Remover simulação de ${sim.name} na vaga ${slot.label}`}
                    className="rounded-md p-0.5 text-slate-500 transition hover:bg-red-100 hover:text-red-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Main 12-Col Layout: Pitch (7) + Selector / Depth Matrix (5) */}
      <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
        {/* Left Column: Tactical Pitch + Master-Detail */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Campinho Tático — {analysis.club.name}
              </h2>
              <p className="text-xs text-slate-600">
                {pitchMode === "projected"
                  ? "Clique em qualquer vaga para simular reforços no XI titular."
                  : "Titular principal por minutagem (2026 / histórico 2025) e reservas por setor."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Mode Toggle: Time Atual | Simular Reforços */}
              <div
                role="group"
                aria-label="Modo do campinho"
                className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={pitchMode === "current"}
                  onClick={() => handleSwitchMode("current")}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                    pitchMode === "current"
                      ? "bg-slate-900 text-white shadow-xs"
                      : "text-slate-700 hover:text-slate-900"
                  }`}
                >
                  Time Atual
                </button>
                <button
                  type="button"
                  aria-pressed={pitchMode === "projected"}
                  onClick={() => handleSwitchMode("projected")}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                    pitchMode === "projected"
                      ? "bg-red-600 text-white shadow-xs"
                      : "text-slate-700 hover:text-slate-900"
                  }`}
                >
                  <span>Simular Reforços</span>
                  {totalSimActions > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none ${
                        pitchMode === "projected"
                          ? "bg-white/20 text-white"
                          : "bg-red-100 text-red-700"
                      }`}
                    >
                      {totalSimActions}
                    </span>
                  )}
                </button>
              </div>

              {/* Formation Toggle: 4-3-3 | 4-2-3-1 */}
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
                      onClick={() => handleSelectFormation(id)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold tabular-nums transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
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
          </div>

          {/* Friendly Guide Banner in Simular Reforços mode */}
          {pitchMode === "projected" && (
            <div
              role="note"
              className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-xs text-slate-800"
            >
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
              <p>
                Clique em qualquer jogador no campinho para testar reforços do Radar/Shortlist ou
                use o botão de <strong>saída</strong> para simular baixas e ver o impacto ao vivo na
                Matriz de Profundidade.
              </p>
            </div>
          )}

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
              <line
                x1="16"
                y1="230"
                x2="384"
                y2="230"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.5"
              />
              <circle
                cx="200"
                cy="230"
                r="42"
                fill="none"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.5"
              />
              <circle cx="200" cy="230" r="2.5" fill="rgba(255,255,255,0.35)" />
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
              const simulated =
                pitchMode === "projected" ? (simulatedBySlot[slot.id] ?? null) : null;
              const isSelected =
                pitchMode === "projected"
                  ? activeSimSlotId === slot.id
                  : selectedSlotId === slot.id || focusedPosition === slot.position;

              // Simulated slot card (Coral badge SIMULADO + inline undo button)
              if (simulated) {
                const simMetricText =
                  simulated.minutesPct !== null
                    ? `${Math.round(simulated.minutesPct)}%`
                    : simulated.fitScore !== null
                      ? `Fit ${Math.round(simulated.fitScore)}`
                      : "Alvo";

                return (
                  <div
                    key={slot.id}
                    style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                  >
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => handleSlotClick(slot)}
                        aria-expanded={isSelected}
                        title={`Simulado: ${simulated.name} (${simulated.clubName}) — clique para trocar`}
                        className={`flex flex-col items-center rounded-xl border-2 px-2 py-1.5 text-center shadow-md transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500 sm:px-2.5 ${
                          isSelected
                            ? "border-white bg-red-950/95 ring-2 ring-red-500/70"
                            : "border-red-500 bg-slate-950/95 hover:border-red-400 hover:bg-slate-900"
                        }`}
                      >
                        <div className="flex items-center gap-1">
                          <span className="rounded bg-red-600 px-1 py-0.5 text-[8px] font-extrabold uppercase tracking-wider leading-none text-white">
                            SIMULADO
                          </span>
                          <span className="text-[10px] font-semibold tabular-nums text-emerald-300">
                            {simMetricText}
                          </span>
                        </div>
                        <span className="mt-1 max-w-[96px] truncate text-[11px] font-semibold leading-tight text-white sm:max-w-[116px]">
                          {shortDisplayName(simulated.name)}
                        </span>
                        <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-wide text-red-300">
                          Trocar
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleClearSlotSimulation(slot.id);
                        }}
                        aria-label={`Desfazer simulação de ${simulated.name}`}
                        title="Desfazer simulação nesta vaga"
                        className="absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center rounded-full border border-white/40 bg-slate-900 text-white shadow transition hover:bg-red-600 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              }

              // Empty slot (always critical gap — Coral border separated from dark fill by ring-2 ring-white)
              if (!starter) {
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() =>
                      pitchMode === "projected"
                        ? handleSlotClick(slot)
                        : onExplorePosition(slot.position)
                    }
                    title={
                      pitchMode === "projected"
                        ? `Simular reforço para ${POSITION_LABELS[slot.position]}`
                        : `Sem ${POSITION_LABELS[slot.position]} disponível — clique para buscar no Radar`
                    }
                    style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                    className={`group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 rounded-xl border-2 px-2.5 py-1.5 text-center transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                      isSelected
                        ? "border-white bg-[#D91E2A] ring-2 ring-white shadow-md"
                        : "border-[#D91E2A] bg-[#0B0D10]/90 ring-2 ring-white hover:bg-[#0B0D10]"
                    }`}
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wider text-red-200">
                      {slot.label}
                    </span>
                    <span className="text-[10px] font-semibold text-white whitespace-nowrap">
                      + Buscar
                    </span>
                  </button>
                );
              }

              const hasMin2026 = starter.hasOfficialStats && starter.minutesPct !== null;
              const isHighGapSlot = gapByPosition.get(slot.position)?.gapSeverity === "HIGH";
              const hasMedicalAlert = (starter.injuryCountRecent ?? 0) >= 2;
              const badgeText = hasMin2026
                ? `${Math.round(starter.minutesPct!)}%`
                : starter.prevSeasonMinutes != null
                  ? `${starter.prevSeasonMinutes.toLocaleString("pt-BR")}'`
                  : starter.youthPromoted
                    ? "Sub-20"
                    : "s/ stats";

              return (
                <div
                  key={slot.id}
                  style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                >
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => handleSlotClick(slot)}
                      aria-expanded={isSelected}
                      title={
                        pitchMode === "projected"
                          ? `${starter.name} (${starter.primaryPosition}) — clique para simular reforço nesta vaga`
                          : `${starter.name} (${starter.primaryPosition}) · ${formatPlayerMinutesSummary(starter)}${hasMedicalAlert ? ` · DM: ${starter.injuryCountRecent} registros` : ""}`
                      }
                      className={`flex flex-col items-center rounded-xl px-2 py-1.5 text-center shadow-sm transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:px-2.5 ${
                        isSelected
                          ? "border-2 border-white bg-[#0B0D10] ring-2 ring-[#D91E2A]"
                          : isHighGapSlot
                            ? "border-2 border-[#D91E2A] bg-[#0B0D10]/90 ring-2 ring-white hover:bg-[#0B0D10]"
                            : pitchMode === "projected"
                              ? "border border-white/35 bg-[#0B0D10]/85 hover:border-white hover:bg-[#0B0D10]"
                              : "border border-white/25 bg-[#0B0D10]/85 hover:border-white/60 hover:bg-[#0B0D10]"
                      }`}
                    >
                      <div className="flex items-center gap-1">
                        <span className="rounded border border-white/80 bg-[#D91E2A] px-1 py-0.5 text-[9px] font-bold uppercase leading-none text-white">
                          {slot.label}
                        </span>
                        <span className="text-[10px] font-semibold tabular-nums text-emerald-300">
                          {badgeText}
                        </span>
                        {hasMedicalAlert && (
                          <span
                            title={`DM: ${starter.injuryCountRecent} registros recentes`}
                            className="rounded bg-rose-100 px-1 py-0.5 text-[8px] font-extrabold uppercase leading-none text-rose-800"
                          >
                            DM
                          </span>
                        )}
                      </div>
                      <span className="mt-1 max-w-[92px] truncate text-[11px] font-semibold leading-tight text-white sm:max-w-[110px]">
                        {shortDisplayName(starter.name)}
                      </span>
                      {starter.youthPromoted && (
                        <span className="mt-0.5">
                          <YouthPromotedBadge
                            youthPromoted={starter.youthPromoted}
                            note={starter.sourceNote}
                            dark
                          />
                        </span>
                      )}
                      {pitchMode === "projected" && (
                        <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-wide text-red-200">
                          Trocar
                        </span>
                      )}
                    </button>

                    {pitchMode === "projected" && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleDeparture(starter.playerId);
                        }}
                        aria-label={`Simular saída de ${starter.name}`}
                        title={`Simular saída de ${starter.name}`}
                        className="absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center rounded-full border border-amber-300/80 bg-amber-600 text-white shadow transition hover:bg-red-600 hover:border-white cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500"
                      >
                        <UserMinus className="h-3 w-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  {/* Reserves chip (current mode) */}
                  {pitchMode === "current" && reserves.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleSlotClick(slot)}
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

          {/* Pitch Footer */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Users className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>
                <strong>
                  {pitchMode === "projected" ? xiAfterMetrics.filledCount : startersFilledCount}/11
                </strong>{" "}
                vagas preenchidas no {formation} ·{" "}
                <strong>{effectiveSquadSize}</strong>{" "}
                {pitchMode === "projected" && departuresCount > 0
                  ? `atletas ativos (${departuresCount} ${departuresCount === 1 ? "saída simulada" : "saídas simuladas"})`
                  : "atletas reais no elenco"}
              </span>
            </span>
            <span className="text-[11px] text-slate-500">
              {pitchMode === "projected"
                ? "Clique em qualquer vaga para simular reforço"
                : "Clique em uma vaga ou na Matriz para detalhar o setor"}
            </span>
          </div>

          {/* Master-Detail Panel (current mode: shows all Santa Cruz players in selected position) */}
          {pitchMode === "current" && focusedPosition && (
            <div
              role="region"
              aria-label={`Atletas do elenco na posição ${POSITION_LABELS[focusedPosition]}`}
              className="mt-3.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white">
                    {focusedPosition}
                  </span>
                  <span className="text-xs font-semibold text-slate-900">
                    {POSITION_LABELS[focusedPosition]} — Elenco Atual ({focusedPlayers.length})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onExplorePosition(focusedPosition)}
                    className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-red-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                  >
                    Buscar no Radar
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFocusedPosition(null);
                      setSelectedSlotId(null);
                    }}
                    aria-label="Fechar detalhe da posição"
                    className="rounded-lg p-1 text-slate-500 transition hover:bg-slate-200 hover:text-slate-900 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {focusedPlayers.length === 0 ? (
                <p className="mt-2.5 text-xs text-slate-600">
                  Nenhum atleta cadastrado nesta posição no elenco atual.
                </p>
              ) : (
                <ul className="mt-2.5 divide-y divide-slate-200/80">
                  {focusedPlayers.map((player) => {
                    const isStarter = starterIds.has(player.playerId);
                    return (
                      <li
                        key={player.playerId}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-1 last:pb-0 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                              isStarter
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-200 text-slate-700"
                            }`}
                          >
                            {isStarter ? "Titular" : "Reserva"}
                          </span>
                          <span className="font-semibold text-slate-900">{player.name}</span>
                          <YouthPromotedBadge
                            youthPromoted={player.youthPromoted}
                            note={player.sourceNote}
                          />
                          <MedicalRiskBadge
                            injuryCountRecent={player.injuryCountRecent}
                            lastInjuryReason={player.lastInjuryReason}
                            lastInjuryDate={player.lastInjuryDate}
                          />
                          {player.age !== null && (
                            <span className="tabular-nums text-slate-500">
                              {player.age} anos
                            </span>
                          )}
                          {player.preferredFoot && (
                            <span className="text-slate-500">
                              · {FOOT_LABELS[player.preferredFoot]}
                            </span>
                          )}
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
                        <span className="tabular-nums font-medium text-slate-700">
                          {formatPlayerMinutesSummary(player)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Reinforcement Selector (when projected + slot active) & Depth Matrix */}
        <div className="space-y-5 lg:col-span-5">
          {/* Slot Reinforcement Selector Panel */}
          {pitchMode === "projected" && activeSimSlot && (
            <div
              role="region"
              aria-label={`Selecionar reforço para ${activeSimSlot.slot.label}`}
              className="rounded-2xl border-2 border-red-200 bg-white p-4 shadow-xs sm:p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white">
                      {activeSimSlot.slot.label}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900">
                      Simular reforço — {POSITION_LABELS[activeSimSlot.slot.position]}
                    </h3>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {activeSimSlot.starter
                      ? `Titular atual na vaga: ${activeSimSlot.starter.name}`
                      : "Vaga aberta no elenco atual."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSimSlotId(null)}
                  aria-label="Fechar seletor de reforço"
                  className="rounded-lg p-1 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Section (0): Current Club Players in Position (Simulate Departures) */}
              {(() => {
                const sectorPlayers = playersByPosition.get(activeSimSlot.slot.position) ?? [];
                if (sectorPlayers.length === 0) return null;
                return (
                  <div className="mt-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                        <UserMinus className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                        <span>
                          Elenco do {analysis.club.shortName} no setor ({sectorPlayers.length})
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-500">Simulação local</span>
                    </div>

                    <ul className="mt-2 space-y-1.5">
                      {sectorPlayers.map((player) => {
                        const isDeparted = simulatedDepartures.has(player.playerId);
                        const isCurrentStarter = projectedAllocatedSlots.some(
                          (s) => s.starter?.playerId === player.playerId
                        );
                        return (
                          <li
                            key={player.playerId}
                            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs ${
                              isDeparted
                                ? "border-amber-300 bg-amber-50/80"
                                : "border-slate-200 bg-slate-50/70"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                    isDeparted
                                      ? "bg-amber-600 text-white"
                                      : isCurrentStarter
                                        ? "bg-emerald-100 text-emerald-800"
                                        : "bg-slate-200 text-slate-700"
                                  }`}
                                >
                                  {isDeparted
                                    ? "Saída"
                                    : isCurrentStarter
                                      ? "Titular"
                                      : "Reserva"}
                                </span>
                                <span
                                  className={`truncate font-semibold ${
                                    isDeparted
                                      ? "text-amber-950 line-through"
                                      : "text-slate-900"
                                  }`}
                                >
                                  {player.name}
                                </span>
                                <YouthPromotedBadge
                                  youthPromoted={player.youthPromoted}
                                  note={player.sourceNote}
                                />
                                <MedicalRiskBadge
                                  injuryCountRecent={player.injuryCountRecent}
                                  lastInjuryReason={player.lastInjuryReason}
                                  lastInjuryDate={player.lastInjuryDate}
                                />
                              </div>
                              <p className="mt-0.5 text-[11px] tabular-nums text-slate-600">
                                {player.age !== null ? `${player.age}a · ` : ""}
                                {formatPlayerMinutesSummary(player)}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleToggleDeparture(player.playerId)}
                              aria-pressed={isDeparted}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                                isDeparted
                                  ? "border-amber-400 bg-white text-amber-900 hover:border-slate-900 hover:text-slate-900"
                                  : "border-slate-300 bg-white text-slate-700 hover:border-amber-500 hover:bg-amber-50 hover:text-amber-900"
                              }`}
                            >
                              {isDeparted ? (
                                <>
                                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                  Restaurar
                                </>
                              ) : (
                                <>
                                  <UserMinus className="h-3 w-3" aria-hidden="true" />
                                  Simular saída
                                </>
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })()}

              {/* Section (a): User Shortlist for this Position */}
              <div className="mt-4">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                  <Bookmark className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
                  <span>Shortlist na posição ({activeSimShortlistItems.length})</span>
                </div>

                {activeSimShortlistItems.length === 0 ? (
                  <p className="mt-1.5 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                    Nenhum alvo salvo na sua Shortlist para{" "}
                    {POSITION_LABELS[activeSimSlot.slot.position]}.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {activeSimShortlistItems.map((item) => {
                      const radarMatch = radarByPlayerId.get(item.playerId);
                      const isApplied =
                        simulatedBySlot[activeSimSlot.slot.id]?.playerId === item.playerId;

                      const candidate: SimulatedReinforcement = {
                        playerId: item.playerId,
                        name: item.playerName,
                        position: item.position,
                        clubName: radarMatch?.currentClubName ?? "Shortlist",
                        age: radarMatch?.age ?? null,
                        minutesPct: radarMatch?.minutesPct ?? null,
                        avgRating: radarMatch?.avgRating ?? null,
                        fitScore: item.fitScore,
                        source: "shortlist",
                        shortlistStatus: item.status,
                      };

                      return (
                        <li
                          key={item.id}
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2.5 text-xs ${
                            isApplied
                              ? "border-red-300 bg-red-50/70"
                              : "border-slate-200 bg-slate-50/60"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900">
                              {item.playerName}
                            </p>
                            <p className="mt-0.5 text-[11px] tabular-nums text-slate-600">
                              Fit {Math.round(item.fitScore)} ·{" "}
                              {SHORTLIST_STATUS_LABELS[item.status]}
                              {radarMatch ? ` · ${radarMatch.currentClubShortName}` : ""}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onComparePlayer(item.playerId)}
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-slate-900 hover:text-slate-900 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                            >
                              Dossiê
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                isApplied
                                  ? handleClearSlotSimulation(activeSimSlot.slot.id)
                                  : handleApplySimulation(activeSimSlot.slot.id, candidate)
                              }
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                                isApplied
                                  ? "bg-slate-900 text-white hover:bg-slate-800"
                                  : "bg-red-600 text-white hover:bg-red-700"
                              }`}
                            >
                              {isApplied ? (
                                <>
                                  <Check className="h-3 w-3" aria-hidden="true" />
                                  Escalado
                                </>
                              ) : (
                                <>
                                  <Plus className="h-3 w-3" aria-hidden="true" />
                                  Escalar
                                </>
                              )}
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Section (b): Top 3 from Radar for this Position */}
              <div className="mt-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                    Top 3 do Radar ({activeSimSlot.slot.position})
                  </span>
                  <button
                    type="button"
                    onClick={() => onExplorePosition(activeSimSlot.slot.position)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 hover:text-red-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 rounded"
                  >
                    Ver todos no Radar
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>

                {loadingRadarPos === activeSimSlot.slot.position ? (
                  <div className="mt-2 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-xs text-slate-600">
                    <Loader2 className="h-4 w-4 animate-spin text-red-600" aria-hidden="true" />
                    <span>Buscando Top 3 recomendações no Radar...</span>
                  </div>
                ) : radarError ? (
                  <div
                    role="alert"
                    className="mt-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                  >
                    {radarError}
                  </div>
                ) : activeSimRadarCandidates.length === 0 ? (
                  <p className="mt-2 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                    Nenhum candidato retornado pelo Radar para esta posição.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {activeSimRadarCandidates.map((rec) => {
                      const isApplied =
                        simulatedBySlot[activeSimSlot.slot.id]?.playerId === rec.playerId;

                      const candidate: SimulatedReinforcement = {
                        playerId: rec.playerId,
                        name: rec.name,
                        position: activeSimSlot.slot.position,
                        clubName: rec.currentClubName,
                        age: rec.age,
                        minutesPct: rec.minutesPct,
                        avgRating: rec.avgRating ?? null,
                        fitScore: rec.fitScore,
                        source: "radar",
                        shortlistStatus: rec.shortlistStatus,
                      };

                      return (
                        <li
                          key={rec.playerId}
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2.5 text-xs ${
                            isApplied
                              ? "border-red-300 bg-red-50/70"
                              : "border-slate-200 bg-white"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-semibold text-slate-900">
                                {rec.name}
                              </span>
                              <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white">
                                Fit {Math.round(rec.fitScore)}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] tabular-nums text-slate-600">
                              {rec.currentClubName}
                              {rec.age !== null ? ` · ${rec.age}a` : ""}
                              {rec.minutesPct !== null
                                ? ` · ${Math.round(rec.minutesPct)}% min`
                                : ""}
                              {rec.avgRating != null
                                ? ` · Nota ${formatDecimalPtBr(rec.avgRating, 2)}`
                                : ""}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onComparePlayer(rec.playerId)}
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-slate-900 hover:text-slate-900 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                            >
                              Dossiê
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                isApplied
                                  ? handleClearSlotSimulation(activeSimSlot.slot.id)
                                  : handleApplySimulation(activeSimSlot.slot.id, candidate)
                              }
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                                isApplied
                                  ? "bg-slate-900 text-white hover:bg-slate-800"
                                  : "bg-red-600 text-white hover:bg-red-700"
                              }`}
                            >
                              {isApplied ? (
                                <>
                                  <Check className="h-3 w-3" aria-hidden="true" />
                                  Escalado
                                </>
                              ) : (
                                <>
                                  <Plus className="h-3 w-3" aria-hidden="true" />
                                  Escalar
                                </>
                              )}
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* Positional Depth Matrix */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Matriz de Profundidade
                </h2>
                <p className="text-xs text-slate-600">
                  Mínimo recomendado para temporada completa de Série B ({totalRecommended}{" "}
                  atletas). Clique em um setor para inspecionar.
                </p>
              </div>
              <div className="rounded-xl bg-slate-900 px-2.5 py-1 text-right tabular-nums text-white">
                <div className="text-[10px] uppercase tracking-wider text-slate-300">
                  {pitchMode === "projected" && departuresCount > 0 ? "Simulado" : "Elenco"}
                </div>
                <div className="text-sm font-bold leading-tight">
                  {effectiveSquadSize}/{totalRecommended}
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
                  do mínimo recomendado para a Série B
                  {pitchMode === "projected" && departuresCount > 0
                    ? ` (com ${departuresCount} ${departuresCount === 1 ? "saída simulada" : "saídas simuladas"}).`
                    : "."}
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
                const baseCount =
                  gap?.totalPlayers ??
                  analysis.players.filter((p) => p.primaryPosition === pos).length;
                const posDepartures =
                  pitchMode === "projected" ? (departuresCountByPos.get(pos) ?? 0) : 0;
                const currentCount = Math.max(0, baseCount - posDepartures);
                const recommended = RECOMMENDED_DEPTH[pos];
                const missing = Math.max(0, recommended - currentCount);
                const extra = Math.max(0, currentCount - recommended);

                const severity: Priority =
                  posDepartures > 0
                    ? missing >= 2
                      ? "HIGH"
                      : missing === 1
                        ? "MEDIUM"
                        : "LOW"
                    : (gap?.gapSeverity ??
                      (missing >= 2 ? "HIGH" : missing === 1 ? "MEDIUM" : "LOW"));

                const filledDots = Math.min(currentCount, recommended);
                const dotColorClass =
                  missing >= 2
                    ? "bg-red-600"
                    : missing === 1
                      ? "bg-amber-500"
                      : "bg-emerald-600";

                const isFocused =
                  pitchMode === "current"
                    ? focusedPosition === pos
                    : activeSimSlot?.slot.position === pos;

                return (
                  <div
                    key={pos}
                    className={`flex flex-col gap-2.5 rounded-xl px-2 py-3 transition first:pt-2 last:pb-2 sm:flex-row sm:items-center sm:justify-between ${
                      isFocused
                        ? "bg-red-50/60 ring-1 ring-inset ring-red-200"
                        : "hover:bg-slate-50/80"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleDepthRowClick(pos)}
                      aria-pressed={isFocused}
                      className="min-w-0 flex-1 space-y-1.5 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 rounded-lg"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex w-10 justify-center rounded-md py-0.5 text-[11px] font-bold text-white ${
                            isFocused ? "bg-red-600" : "bg-slate-900"
                          }`}
                        >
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

                      {/* Visual Depth Pips */}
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
                            ? missing === 1
                              ? "Falta 1 peça"
                              : `Faltam ${missing} peças`
                            : "Mínimo atendido"}
                        </span>
                      </div>

                      {posDepartures > 0 && (
                        <p className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-900 tabular-nums">
                          Simulando {posDepartures}{" "}
                          {posDepartures === 1 ? "saída" : "saídas"}: {pos} cai de{" "}
                          {baseCount}/{recommended} para {currentCount}/{recommended}
                          {missing > 0
                            ? ` — ${missing === 1 ? "Falta 1 peça" : `Faltam ${missing} peças`}`
                            : ""}
                        </p>
                      )}
                    </button>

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
      </div>
    </div>
  );
}
