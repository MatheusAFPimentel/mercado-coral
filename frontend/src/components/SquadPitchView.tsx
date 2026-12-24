import { useMemo, useState } from "react";
import { ArrowRight, Users, X } from "lucide-react";
import type {
  Position,
  Priority,
  SquadAnalysisResponse,
  SquadPlayer,
} from "../types/scout";
import { FOOT_LABELS, POSITION_LABELS } from "../types/scout";
import {
  DataConfidenceBadge,
  MedicalRiskBadge,
  PlayerAvatar,
  PriorityBadge,
  YouthPromotedBadge,
} from "./UiPrimitives";

interface Props {
  analysis: SquadAnalysisResponse;
  onExplorePosition: (position: Position) => void;
}

type FormationId = "4-3-3" | "4-2-3-1" | "4-4-2" | "3-5-2" | "3-4-3";

const FORMATION_ORDER: FormationId[] = ["4-3-3", "4-2-3-1", "4-4-2", "3-5-2", "3-4-3"];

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
  "4-4-2": [
    { id: "ata-e", label: "ATA", position: "ATA", x: 35, y: 14 },
    { id: "ata-d", label: "ATA", position: "ATA", x: 65, y: 14 },
    { id: "mei-e", label: "MEI", position: "MEI", x: 18, y: 37 },
    { id: "vol-e", label: "VOL", position: "VOL", x: 39, y: 47 },
    { id: "vol-d", label: "VOL", position: "VOL", x: 61, y: 47 },
    { id: "mei-d", label: "MEI", position: "MEI", x: 82, y: 37 },
    { id: "lat-e", label: "LE", position: "LAT", preferredSide: "LEFT", x: 14, y: 70 },
    { id: "zag-e", label: "ZAG", position: "ZAG", x: 38, y: 74 },
    { id: "zag-d", label: "ZAG", position: "ZAG", x: 62, y: 74 },
    { id: "lat-d", label: "LD", position: "LAT", preferredSide: "RIGHT", x: 86, y: 70 },
    { id: "gol-c", label: "GOL", position: "GOL", x: 50, y: 90 },
  ],
  "3-5-2": [
    { id: "ata-e", label: "ATA", position: "ATA", x: 35, y: 14 },
    { id: "ata-d", label: "ATA", position: "ATA", x: 65, y: 14 },
    { id: "mei-c", label: "MEI", position: "MEI", x: 50, y: 31 },
    { id: "lat-e", label: "AE", position: "LAT", preferredSide: "LEFT", x: 13, y: 46 },
    { id: "vol-e", label: "VOL", position: "VOL", x: 36, y: 50 },
    { id: "vol-d", label: "VOL", position: "VOL", x: 64, y: 50 },
    { id: "lat-d", label: "AD", position: "LAT", preferredSide: "RIGHT", x: 87, y: 46 },
    { id: "zag-e", label: "ZAG", position: "ZAG", x: 24, y: 73 },
    { id: "zag-c", label: "ZAG", position: "ZAG", x: 50, y: 75 },
    { id: "zag-d", label: "ZAG", position: "ZAG", x: 76, y: 73 },
    { id: "gol-c", label: "GOL", position: "GOL", x: 50, y: 90 },
  ],
  "3-4-3": [
    { id: "pon-e", label: "PE", position: "PON", preferredSide: "LEFT", x: 18, y: 16 },
    { id: "ata-c", label: "ATA", position: "ATA", x: 50, y: 12 },
    { id: "pon-d", label: "PD", position: "PON", preferredSide: "RIGHT", x: 82, y: 16 },
    { id: "lat-e", label: "AE", position: "LAT", preferredSide: "LEFT", x: 13, y: 46 },
    { id: "vol-e", label: "VOL", position: "VOL", x: 36, y: 48 },
    { id: "vol-d", label: "VOL", position: "VOL", x: 64, y: 48 },
    { id: "lat-d", label: "AD", position: "LAT", preferredSide: "RIGHT", x: 87, y: 46 },
    { id: "zag-e", label: "ZAG", position: "ZAG", x: 24, y: 73 },
    { id: "zag-c", label: "ZAG", position: "ZAG", x: 50, y: 75 },
    { id: "zag-d", label: "ZAG", position: "ZAG", x: 76, y: 73 },
    { id: "gol-c", label: "GOL", position: "GOL", x: 50, y: 90 },
  ],
};

const RECOMMENDED_DEPTH: Record<Position, number> = {
  GOL: 3,
  ZAG: 4,
  LAT: 4,
  VOL: 4,
  MEI: 3,
  PON: 4,
  ATA: 3,
};

const CENTRAL_AXIS_POSITIONS = new Set<Position>(["ZAG", "VOL", "ATA"]);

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

interface StarterScoreBreakdown {
  total: number;
  techPts: number;
  volumePts: number;
  readinessPts: number;
  sampleConfidencePct: number;
  slotSecurity: "SOLID" | "WATCH" | "FRAGILE";
  slotSecurityLabel: string;
  slotVerdict: string;
}

function computeStarterBreakdown(player: SquadPlayer): StarterScoreBreakdown {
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

  const techPts = Math.round(technicalScore * 55);
  const volumePts = Math.round(volumeScore * 35);
  const readinessPts = Math.round(readinessScore * 10);
  const total = techPts + volumePts + readinessPts;

  const minutesPct = player.minutesPct ?? 0;
  const hasRealProSample = totalMin2026 >= 450 || prevMin >= 1800;

  let slotSecurity: "SOLID" | "WATCH" | "FRAGILE";
  let slotSecurityLabel: string;
  let slotVerdict: string;

  if (player.youthPromoted && !player.hasOfficialStats) {
    slotSecurity = "FRAGILE";
    slotSecurityLabel = "Vaga provisória · Base Sub-20";
    slotVerdict =
      "Ocupa a vaga hoje por ausência de profissional consolidado na função — setor prioritário para contratação na Série B.";
  } else if (total >= 70 && hasRealProSample && (minutesPct >= 40 || prevMin >= 2000)) {
    slotSecurity = "SOLID";
    slotSecurityLabel = "Titular consolidado";
    slotVerdict =
      "Entrega combinada de nível técnico + volume real de minutos sustenta a titularidade para a Série B.";
  } else if (total >= 55 && (totalMin2026 >= 300 || prevMin >= 1200)) {
    slotSecurity = "WATCH";
    slotSecurityLabel = "Melhor opção atual · Atenção";
    slotVerdict =
      totalMin2026 < 450
        ? `Amostra curta em 2026 (${totalMin2026}') — lidera a disputa interna hoje, mas merece concorrência forte.`
        : "Vence a disputa interna no elenco atual, porém com margem para elevação de nível na Série B.";
  } else {
    slotSecurity = "FRAGILE";
    slotSecurityLabel = "Vaga frágil · Precisa reforço";
    slotVerdict =
      totalMin2026 < 300
        ? `Baixíssima minutagem recente (${totalMin2026}' em 2026) — é titular hoje apenas por carência do elenco.`
        : "Rendimento/ritmo abaixo do padrão de titular de Série B — recomendável buscar reforço no Radar.";
  }

  return {
    total,
    techPts,
    volumePts,
    readinessPts,
    sampleConfidencePct: Math.round(sampleConfidence * 100),
    slotSecurity,
    slotSecurityLabel,
    slotVerdict,
  };
}

function getPlayerPriorityScore(player: SquadPlayer): number {
  return computeStarterBreakdown(player).total;
}

function getPrimaryKpiForComparison(player: SquadPlayer): {
  label: string;
  valueText: string;
  numeric: number | null;
} {
  switch (player.primaryPosition) {
    case "GOL":
      return {
        label: "Defesas / 90",
        valueText:
          player.savesPer90 != null
            ? player.savesPer90.toFixed(1).replace(".", ",")
            : "—",
        numeric: player.savesPer90 ?? null,
      };
    case "ZAG":
    case "VOL": {
      const def = (player.tacklesPer90 ?? 0) + (player.interceptionsPer90 ?? 0);
      const has = player.tacklesPer90 != null || player.interceptionsPer90 != null;
      return {
        label: "Ações Def. / 90",
        valueText: has ? def.toFixed(1).replace(".", ",") : "—",
        numeric: has ? def : null,
      };
    }
    case "LAT":
    case "MEI":
      return {
        label: "Passes-Chave / 90",
        valueText:
          player.keyPassesPer90 != null
            ? player.keyPassesPer90.toFixed(1).replace(".", ",")
            : "—",
        numeric: player.keyPassesPer90 ?? null,
      };
    case "PON":
      return {
        label: "G + A / 90",
        valueText:
          player.goalsPer90 != null || player.assistsPer90 != null
            ? ((player.goalsPer90 ?? 0) + (player.assistsPer90 ?? 0))
                .toFixed(2)
                .replace(".", ",")
            : "—",
        numeric:
          player.goalsPer90 != null || player.assistsPer90 != null
            ? (player.goalsPer90 ?? 0) + (player.assistsPer90 ?? 0)
            : null,
      };
    case "ATA":
      return {
        label: "Gols / 90",
        valueText:
          player.goalsPer90 != null
            ? player.goalsPer90.toFixed(2).replace(".", ",")
            : "—",
        numeric: player.goalsPer90 ?? null,
      };
  }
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

function getStarterTechHighlight(player: SquadPlayer): string | null {
  if (
    player.primaryPosition === "GOL" &&
    player.savesPer90 !== null &&
    player.savesPer90 !== undefined &&
    player.savesPer90 > 0
  ) {
    return `${player.savesPer90.toFixed(1).replace(".", ",")} defesas/90`;
  }
  if (player.primaryPosition === "ATA" && (player.goals ?? 0) > 0) {
    const g = player.goals ?? 0;
    return `${g} ${g === 1 ? "gol" : "gols"} em 2026`;
  }
  if (
    (player.primaryPosition === "PON" || player.primaryPosition === "MEI") &&
    (player.goals ?? 0) + (player.assists ?? 0) > 0
  ) {
    return `${player.goals ?? 0}G ${player.assists ?? 0}A em 2026`;
  }
  if (
    player.primaryPosition === "ZAG" ||
    player.primaryPosition === "VOL" ||
    player.primaryPosition === "LAT"
  ) {
    if (player.duelsWonPct != null && player.duelsWonPct >= 50) {
      return `${Math.round(player.duelsWonPct)}% duelos ganhos`;
    }
    const defActions = (player.tacklesPer90 ?? 0) + (player.interceptionsPer90 ?? 0);
    if (defActions >= 1.5) {
      return `${defActions.toFixed(1).replace(".", ",")} ações def./90`;
    }
  }
  return null;
}

function getStarterChipBadge(
  player: SquadPlayer
): { text: string; toneClass: string } {
  if (player.youthPromoted && !player.hasOfficialStats) {
    return {
      text: "Base",
      toneClass: "bg-emerald-500/25 text-emerald-200 ring-1 ring-inset ring-emerald-400/35",
    };
  }

  const score = Math.round(getPlayerPriorityScore(player));
  const toneClass =
    score >= 70
      ? "bg-emerald-500 text-white"
      : score >= 55
        ? "bg-amber-400 text-slate-950"
        : "bg-slate-600 text-white";

  return { text: String(score), toneClass };
}

function buildStarterJustification(player: SquadPlayer): string {
  const hasValidRating = player.avgRating != null && player.avgRating >= 5.0;
  const totalMin2026 =
    player.hasOfficialStats && player.totalMinutes !== null ? player.totalMinutes : 0;
  const has2026Pct =
    player.hasOfficialStats && player.minutesPct !== null && player.minutesPct > 0;
  const prevYear = player.prevSeasonYear ?? 2025;
  const prevMatches = player.prevSeasonMatches ?? 0;
  const prevMinutes = player.prevSeasonMinutes ?? 0;
  const techHighlight = getStarterTechHighlight(player);

  if (hasValidRating) {
    const parts: string[] = [`Nota ${player.avgRating!.toFixed(1).replace(".", ",")}`];
    if (has2026Pct) {
      parts.push(`${Math.round(player.minutesPct!)}% min em 2026`);
    } else if (totalMin2026 > 0) {
      parts.push(`${totalMin2026.toLocaleString("pt-BR")}' em 2026`);
    }
    if (prevMatches >= 15 && parts.length < 3) {
      parts.push(`${prevMatches} jogos em ${prevYear}`);
    } else if (techHighlight && parts.length < 3) {
      parts.push(techHighlight);
    }
    return parts.join(" · ");
  }

  if (prevMatches > 0 || prevMinutes > 0) {
    let base = "";
    if (prevMatches > 0 && prevMinutes > 0) {
      base = `${prevMatches} ${prevMatches === 1 ? "jogo" : "jogos"} (${prevMinutes.toLocaleString("pt-BR")}') em ${prevYear}`;
    } else if (prevMatches > 0) {
      base = `${prevMatches} ${prevMatches === 1 ? "jogo" : "jogos"} em ${prevYear}`;
    } else {
      base = `${prevMinutes.toLocaleString("pt-BR")}' em ${prevYear}`;
    }

    if (totalMin2026 > 0) {
      base += ` + ${totalMin2026.toLocaleString("pt-BR")}' em 2026`;
    }
    return techHighlight ? `${base} · ${techHighlight}` : base;
  }

  if (totalMin2026 > 0) {
    const base =
      player.matchesPlayed && player.matchesPlayed > 0
        ? `${player.matchesPlayed} ${player.matchesPlayed === 1 ? "jogo" : "jogos"} (${totalMin2026.toLocaleString("pt-BR")}') em 2026`
        : `${totalMin2026.toLocaleString("pt-BR")}' em 2026`;
    return techHighlight ? `${base} · ${techHighlight}` : base;
  }

  if (player.youthPromoted) {
    return "Promovido da Base Sub-20 com melhor índice técnico da posição";
  }

  return "Melhor índice técnico da posição no elenco";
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

export function SquadPitchView({ analysis, onExplorePosition }: Props) {
  const [formation, setFormation] = useState<FormationId>("4-3-3");
  const [focusedPosition, setFocusedPosition] = useState<Position | null>(null);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);

  const allocatedSlots = useMemo(
    () => allocateSquadToFormation(analysis.players, formation),
    [analysis.players, formation]
  );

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

  const starterIds = useMemo(() => {
    const ids = new Set<number>();
    for (const item of allocatedSlots) {
      if (item.starter) {
        ids.add(item.starter.playerId);
      }
    }
    return ids;
  }, [allocatedSlots]);

  const totalRecommended = useMemo(
    () => Object.values(RECOMMENDED_DEPTH).reduce((acc, v) => acc + v, 0),
    []
  );

  const centralAxisStatus = useMemo(() => {
    const axis: Position[] = ["ZAG", "VOL", "ATA"];
    const shielded = axis.filter((pos) => {
      const gap = gapByPosition.get(pos);
      return (gap?.reliablePlayers ?? 0) >= 3;
    }).length;
    return { shielded, total: axis.length };
  }, [gapByPosition]);

  const versatilityByPosition = useMemo(() => {
    const map = new Map<Position, string[]>();
    for (const p of analysis.players) {
      if (p.secondaryPosition && p.secondaryPosition !== p.primaryPosition) {
        const list = map.get(p.secondaryPosition) ?? [];
        list.push(p.name);
        map.set(p.secondaryPosition, list);
      }
    }
    return map;
  }, [analysis.players]);

  const totalVersatilePlayers = useMemo(
    () =>
      analysis.players.filter(
        (p) => p.secondaryPosition && p.secondaryPosition !== p.primaryPosition
      ).length,
    [analysis.players]
  );

  const youthCount = useMemo(
    () => analysis.youthCount ?? analysis.players.filter((p) => p.youthPromoted).length,
    [analysis.youthCount, analysis.players]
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

  function handleSelectFormation(nextFormation: FormationId) {
    setFormation(nextFormation);
    setSelectedSlotId(null);
  }

  function handleSlotClick(slot: PitchSlotDef) {
    const isSame = selectedSlotId === slot.id;
    setSelectedSlotId(isSame ? null : slot.id);
    setFocusedPosition(isSame ? null : slot.position);
  }

  function handleDepthRowClick(pos: Position) {
    setSelectedSlotId(null);
    setFocusedPosition((prev) => (prev === pos ? null : pos));
  }

  const focusedPlayers = focusedPosition ? (playersByPosition.get(focusedPosition) ?? []) : [];

  return (
    <div className="space-y-5">
      {/* Main 12-Col Layout: Pitch (7) + Depth Matrix (5) */}
      <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
        {/* Left Column: Tactical Pitch + Master-Detail */}
        <div className="rounded-2xl bg-white p-4 ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#0B0D10]">
                Campinho Tático — {analysis.club.name}
              </h2>
              <p className="text-xs text-slate-500">
                Titular principal por índice técnico/minutagem (2026 / histórico 2025) e reservas por setor.
              </p>
            </div>

            {/* Formation Selector: 5 clean tactical formations in segmented control */}
            <div
              role="group"
              aria-label="Selecionar formação tática"
              className="inline-flex flex-wrap gap-0.5 rounded-xl bg-slate-200/60 p-1"
            >
              {FORMATION_ORDER.map((id) => {
                const active = formation === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectFormation(id)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold tabular-nums transition-[transform,background-color,color,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] ${
                      active
                        ? "bg-white text-[#0B0D10] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                        : "text-slate-600 hover:text-[#0B0D10]"
                    }`}
                  >
                    {id}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Modern Stadium Pitch (FotMob / MeuElencoFC) */}
          <div
            className="relative mt-4 aspect-[4/4.8] w-full overflow-hidden rounded-2xl ring-1 ring-emerald-950/30 shadow-inner sm:aspect-[4/4.3]"
            style={{
              backgroundImage:
                "repeating-linear-gradient(180deg, #134e34 0px, #134e34 38px, #165a3c 38px, #165a3c 76px)",
            }}
          >
            {/* Subtle stadium radial vignette */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(ellipse at center, rgba(255,255,255,0.04) 0%, rgba(11,13,16,0.22) 100%)",
              }}
            />

            {/* Clean Crisp SVG Pitch Markings (white/25) */}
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
                stroke="rgba(255,255,255,0.26)"
                strokeWidth="1.25"
              />
              <line
                x1="16"
                y1="230"
                x2="384"
                y2="230"
                stroke="rgba(255,255,255,0.26)"
                strokeWidth="1.25"
              />
              <circle
                cx="200"
                cy="230"
                r="42"
                fill="none"
                stroke="rgba(255,255,255,0.26)"
                strokeWidth="1.25"
              />
              <circle cx="200" cy="230" r="2.2" fill="rgba(255,255,255,0.4)" />
              <rect
                x="104"
                y="16"
                width="192"
                height="68"
                fill="none"
                stroke="rgba(255,255,255,0.24)"
                strokeWidth="1.25"
              />
              <rect
                x="148"
                y="16"
                width="104"
                height="26"
                fill="none"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.1"
              />
              <path
                d="M 164 84 A 40 40 0 0 0 236 84"
                fill="none"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.1"
              />
              <rect
                x="104"
                y="376"
                width="192"
                height="68"
                fill="none"
                stroke="rgba(255,255,255,0.24)"
                strokeWidth="1.25"
              />
              <rect
                x="148"
                y="418"
                width="104"
                height="26"
                fill="none"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.1"
              />
              <path
                d="M 164 376 A 40 40 0 0 1 236 376"
                fill="none"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.1"
              />
            </svg>

            {/* Tactical Slots */}
            {allocatedSlots.map(({ slot, starter, reserves }) => {
              const isSelected =
                selectedSlotId === slot.id || focusedPosition === slot.position;

              // Empty slot (always critical gap — white separator between dark fill & Coral ring)
              if (!starter) {
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => onExplorePosition(slot.position)}
                    title={`Sem ${POSITION_LABELS[slot.position]} disponível — clique para buscar no Radar`}
                    style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                    className={`group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1.5 text-center backdrop-blur-xs transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                      isSelected
                        ? "bg-[#D91E2A] ring-2 ring-white shadow-md"
                        : "bg-[#0B0D10]/85 ring-2 ring-white hover:bg-[#0B0D10]"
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

              const isHighGapSlot = gapByPosition.get(slot.position)?.gapSeverity === "HIGH";
              const hasMedicalAlert = (starter.injuryCountRecent ?? 0) >= 2;
              const chipBadge = getStarterChipBadge(starter);
              const starterJustification = buildStarterJustification(starter);

              return (
                <div
                  key={slot.id}
                  style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                >
                  <button
                    type="button"
                    onClick={() => handleSlotClick(slot)}
                    aria-expanded={isSelected}
                    title={`${starter.name} (${starter.primaryPosition}) · Titular: ${starterJustification}${hasMedicalAlert ? ` · DM: ${starter.injuryCountRecent} registros` : ""}`}
                    className={`flex flex-col items-center rounded-xl bg-[#0B0D10]/85 px-2 py-1.5 text-center backdrop-blur-xs shadow-sm transition-[transform,background-color,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                      isSelected
                        ? "bg-[#0B0D10] ring-2 ring-white shadow-md"
                        : isHighGapSlot
                          ? "ring-2 ring-white/85 hover:bg-[#0B0D10]"
                          : "ring-1 ring-white/25 hover:ring-white/60 hover:bg-[#0B0D10]"
                    }`}
                  >
                    <div className="flex items-center gap-1">
                      <PlayerAvatar
                        photoUrl={starter.photoUrl}
                        name={starter.name}
                        size="xs"
                        dark
                      />
                      <span
                        className={`rounded px-1 py-0.5 text-[9px] font-bold uppercase leading-none ${
                          isHighGapSlot
                            ? "bg-white text-[#D91E2A]"
                            : "bg-white/15 text-white"
                        }`}
                      >
                        {slot.label}
                      </span>
                      {chipBadge && (
                        <span
                          className={`rounded px-1 py-0.5 text-[9px] font-bold tabular-nums leading-none whitespace-nowrap ${chipBadge.toneClass}`}
                        >
                          {chipBadge.text}
                        </span>
                      )}
                      {hasMedicalAlert && (
                        <span
                          title={`DM: ${starter.injuryCountRecent} registros recentes`}
                          className="rounded bg-rose-100 px-1 py-0.5 text-[8px] font-extrabold uppercase leading-none text-rose-800"
                        >
                          DM
                        </span>
                      )}
                    </div>
                    <span className="mt-1 max-w-[96px] truncate text-[11px] font-semibold leading-tight text-white sm:max-w-[116px]">
                      {shortDisplayName(starter.name)}
                    </span>
                  </button>

                  {/* Reserves chip */}
                  {reserves.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleSlotClick(slot)}
                      title={`Reservas (${slot.position}): ${reserves
                        .map((r) => `${r.name} (${formatPlayerMinutesSummary(r)})`)
                        .join(" | ")}`}
                      className={`mt-1 rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums backdrop-blur-xs transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                        isSelected
                          ? "bg-white text-[#0B0D10] shadow-xs"
                          : "bg-[#0B0D10]/70 text-emerald-200 ring-1 ring-white/20 hover:bg-[#0B0D10]/90"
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
                <strong>{startersFilledCount}/11</strong> vagas preenchidas no {formation} ·{" "}
                <strong>{analysis.squadSize}</strong> atletas reais no elenco
              </span>
            </span>
            <span className="text-[11px] text-slate-500">
              Clique em uma vaga ou na Matriz para detalhar o setor
            </span>
          </div>

          {/* Master-Detail Panel */}
          {focusedPosition && (
            <div
              role="region"
              aria-label={`Atletas do elenco na posição ${POSITION_LABELS[focusedPosition]}`}
              className="mt-3.5 rounded-xl bg-slate-50/90 p-3.5 ring-1 ring-black/[0.05]"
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
                        className="py-2.5 first:pt-1 last:pb-0 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <PlayerAvatar
                              photoUrl={player.photoUrl}
                              name={player.name}
                              size="xs"
                            />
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
                        </div>
                        {isStarter && (() => {
                          const topReserve =
                            focusedPlayers.find((p) => !starterIds.has(p.playerId)) ?? null;
                          const bd = computeStarterBreakdown(player);
                          const resBd = topReserve ? computeStarterBreakdown(topReserve) : null;
                          const pKpi = getPrimaryKpiForComparison(player);
                          const rKpi = topReserve ? getPrimaryKpiForComparison(topReserve) : null;
                          const pMin26 = player.hasOfficialStats ? (player.totalMinutes ?? 0) : 0;
                          const rMin26 =
                            topReserve && topReserve.hasOfficialStats
                              ? (topReserve.totalMinutes ?? 0)
                              : 0;
                          const pMin25 = player.prevSeasonMinutes ?? 0;
                          const rMin25 = topReserve?.prevSeasonMinutes ?? 0;
                          const pRating =
                            player.avgRating != null && player.avgRating >= 5.0
                              ? player.avgRating
                              : null;
                          const rRating =
                            topReserve &&
                            topReserve.avgRating != null &&
                            topReserve.avgRating >= 5.0
                              ? topReserve.avgRating
                              : null;

                          const secBadgeClass =
                            bd.slotSecurity === "SOLID"
                              ? "bg-emerald-50 text-emerald-800 ring-emerald-600/20"
                              : bd.slotSecurity === "WATCH"
                                ? "bg-amber-50 text-amber-800 ring-amber-600/20"
                                : "bg-red-50 text-[#D91E2A] ring-red-600/20";

                          return (
                            <div className="mt-2.5 rounded-xl bg-white p-3 text-[11px] text-slate-700 ring-1 ring-black/[0.06] space-y-2.5">
                              {/* Header: Segurança da Vaga + Índice */}
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span
                                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${secBadgeClass}`}
                                >
                                  {bd.slotSecurityLabel}
                                </span>
                                <span className="font-display text-sm font-bold tabular-nums text-[#0B0D10]">
                                  Índice {bd.total}/100
                                </span>
                              </div>

                              {/* Veredito honesto da vaga */}
                              <p className="text-[11px] leading-relaxed text-slate-700">
                                {bd.slotVerdict}
                              </p>

                              {/* 3 Barras Transparentes do Índice */}
                              <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50/90 p-2 ring-1 ring-black/[0.04]">
                                {[
                                  { label: "Técnico", pts: bd.techPts, max: 55 },
                                  { label: "Lastro", pts: bd.volumePts, max: 35 },
                                  { label: "Prontidão", pts: bd.readinessPts, max: 10 },
                                ].map((axis) => (
                                  <div key={axis.label} className="space-y-1">
                                    <div className="flex items-center justify-between text-[10px]">
                                      <span className="text-slate-500">{axis.label}</span>
                                      <span className="font-semibold tabular-nums text-slate-900">
                                        {axis.pts}/{axis.max}
                                      </span>
                                    </div>
                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                                      <div
                                        className="h-full rounded-full bg-[#0B0D10]"
                                        style={{
                                          width: `${Math.round((axis.pts / axis.max) * 100)}%`,
                                        }}
                                      />
                                    </div>
                                  </div>
                                ))}
                              </div>

                              {/* Comparação Direta: Titular × Reserva Imediato */}
                              {topReserve && resBd ? (
                                <div className="overflow-hidden rounded-lg ring-1 ring-black/[0.06]">
                                  <table className="w-full text-left text-[11px]">
                                    <thead className="bg-slate-50 text-[10px] font-semibold text-slate-500">
                                      <tr>
                                        <th className="px-2 py-1.5">Disputa interna</th>
                                        <th className="px-2 py-1.5 text-right text-[#0B0D10]">
                                          {shortDisplayName(player.name)} ({bd.total})
                                        </th>
                                        <th className="px-2 py-1.5 text-right">
                                          {shortDisplayName(topReserve.name)} ({resBd.total})
                                        </th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 tabular-nums">
                                      <tr>
                                        <td className="px-2 py-1 text-slate-500">Minutos 2026</td>
                                        <td
                                          className={`px-2 py-1 text-right font-semibold ${
                                            pMin26 > rMin26 ? "text-emerald-700" : "text-slate-800"
                                          }`}
                                        >
                                          {pMin26 > 0 ? `${pMin26.toLocaleString("pt-BR")}'` : "—"}
                                        </td>
                                        <td
                                          className={`px-2 py-1 text-right ${
                                            rMin26 > pMin26
                                              ? "font-semibold text-emerald-700"
                                              : "text-slate-600"
                                          }`}
                                        >
                                          {rMin26 > 0 ? `${rMin26.toLocaleString("pt-BR")}'` : "—"}
                                        </td>
                                      </tr>
                                      <tr>
                                        <td className="px-2 py-1 text-slate-500">Lastro 2025</td>
                                        <td
                                          className={`px-2 py-1 text-right font-semibold ${
                                            pMin25 > rMin25 ? "text-emerald-700" : "text-slate-800"
                                          }`}
                                        >
                                          {pMin25 > 0 ? `${pMin25.toLocaleString("pt-BR")}'` : "—"}
                                        </td>
                                        <td
                                          className={`px-2 py-1 text-right ${
                                            rMin25 > pMin25
                                              ? "font-semibold text-emerald-700"
                                              : "text-slate-600"
                                          }`}
                                        >
                                          {rMin25 > 0 ? `${rMin25.toLocaleString("pt-BR")}'` : "—"}
                                        </td>
                                      </tr>
                                      <tr>
                                        <td className="px-2 py-1 text-slate-500">Nota Média</td>
                                        <td
                                          className={`px-2 py-1 text-right font-semibold ${
                                            pRating != null &&
                                            (rRating == null || pRating > rRating)
                                              ? "text-emerald-700"
                                              : "text-slate-800"
                                          }`}
                                        >
                                          {pRating != null
                                            ? pRating.toFixed(2).replace(".", ",")
                                            : "—"}
                                        </td>
                                        <td
                                          className={`px-2 py-1 text-right ${
                                            rRating != null &&
                                            (pRating == null || rRating > pRating)
                                              ? "font-semibold text-emerald-700"
                                              : "text-slate-600"
                                          }`}
                                        >
                                          {rRating != null
                                            ? rRating.toFixed(2).replace(".", ",")
                                            : "—"}
                                        </td>
                                      </tr>
                                      <tr>
                                        <td className="px-2 py-1 text-slate-500">{pKpi.label}</td>
                                        <td
                                          className={`px-2 py-1 text-right font-semibold ${
                                            pKpi.numeric != null &&
                                            (rKpi?.numeric == null || pKpi.numeric > rKpi.numeric)
                                              ? "text-emerald-700"
                                              : "text-slate-800"
                                          }`}
                                        >
                                          {pKpi.valueText}
                                        </td>
                                        <td
                                          className={`px-2 py-1 text-right ${
                                            rKpi?.numeric != null &&
                                            (pKpi.numeric == null || rKpi.numeric > pKpi.numeric)
                                              ? "font-semibold text-emerald-700"
                                              : "text-slate-600"
                                          }`}
                                        >
                                          {rKpi?.valueText ?? "—"}
                                        </td>
                                      </tr>
                                    </tbody>
                                  </table>
                                </div>
                              ) : (
                                <p className="text-[11px] font-medium text-amber-800">
                                  Sem reserva imediato cadastrado nesta posição no elenco atual.
                                </p>
                              )}
                            </div>
                          );
                        })()}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Positional Depth Matrix */}
        <div className="space-y-5 lg:col-span-5">
          <div className="rounded-2xl bg-white p-4 ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#0B0D10]">
                  Matriz de Profundidade
                </h2>
                <p className="text-xs text-slate-500">
                  Régua Série B ({totalRecommended} vagas · 25–29 com Base Sub-20). Clique em um setor para inspecionar.
                </p>
              </div>
              <div className="rounded-xl bg-[#0B0D10] px-2.5 py-1 text-right tabular-nums text-white shrink-0">
                <div className="text-[10px] uppercase tracking-wider text-slate-300">
                  Elenco
                </div>
                <div className="text-sm font-bold leading-tight">
                  {analysis.squadSize}/{totalRecommended}
                </div>
              </div>
            </div>

            {/* 4-Pillars Summary Strip */}
            <div className="mt-3 space-y-2 rounded-xl bg-slate-50/90 px-3 py-2.5 text-xs text-slate-700 ring-1 ring-black/[0.04]">
              <div>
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

              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span
                  title="Eixo central blindado (ZAG, VOL, ATA): exige pelo menos 3 opções confiáveis por desgaste físico e cartões."
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ring-1 ring-inset tabular-nums ${
                    centralAxisStatus.shielded === centralAxisStatus.total
                      ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
                      : "bg-amber-50 text-amber-800 ring-amber-200"
                  }`}
                >
                  Eixo ZAG/VOL/ATA: {centralAxisStatus.shielded}/{centralAxisStatus.total} blindados
                </span>
                <span
                  title="Atletas que atuam em 2 funções (posição secundária) e multiplicam a profundidade sem pesar na folha."
                  className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 font-medium text-slate-700 ring-1 ring-black/[0.08] tabular-nums"
                >
                  Polivalentes: {totalVersatilePlayers}
                </span>
                <span
                  title="Meta saudável na Série B: 4 a 6 atletas Sub-20 na 3ª linha da matriz sem comprometer a folha."
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ring-1 ring-inset tabular-nums ${
                    youthCount >= 4
                      ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
                      : "bg-slate-100 text-slate-700 ring-slate-200"
                  }`}
                >
                  Base Sub-20: {youthCount}/4–6
                </span>
              </div>
            </div>

            {/* 7 Position Rows */}
            <div className="mt-3.5 divide-y divide-slate-100">
              {POSITION_ORDER.map((pos) => {
                const gap = gapByPosition.get(pos);
                const posPlayers = analysis.players.filter((p) => p.primaryPosition === pos);
                const currentCount = gap?.totalPlayers ?? posPlayers.length;
                const posYouthCount = posPlayers.filter((p) => p.youthPromoted).length;
                const posProCount = Math.max(0, currentCount - posYouthCount);
                const versatileCover = versatilityByPosition.get(pos) ?? [];
                const isCentralAxis = CENTRAL_AXIS_POSITIONS.has(pos);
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

                const isFocused = focusedPosition === pos;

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
                        {isCentralAxis && (
                          <span
                            title="Eixo central blindado: requer pelo menos 3 opções confiáveis para aguentar desgaste e cartões na Série B."
                            className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-200"
                          >
                            Eixo
                          </span>
                        )}
                        {versatileCover.length > 0 && (
                          <span
                            title={`Cobertura por polivalência (não soma na meta de titulares): ${versatileCover.join(", ")}`}
                            className="inline-flex items-center rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800 ring-1 ring-inset ring-sky-200 tabular-nums"
                          >
                            +{versatileCover.length} poliv.
                          </span>
                        )}
                        {posYouthCount > 0 && (
                          <span
                            title={`${posProCount} profissional(is) + ${posYouthCount} da Base Sub-20 (3ª linha)`}
                            className="text-[10px] font-medium text-slate-500 tabular-nums"
                          >
                            ({posProCount} Pro + {posYouthCount} Base)
                          </span>
                        )}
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
                    </button>

                    <button
                      type="button"
                      onClick={() => onExplorePosition(pos)}
                      className={`inline-flex shrink-0 items-center justify-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] ${
                        severity === "HIGH"
                          ? "bg-[#D91E2A] text-white hover:bg-[#B91C26]"
                          : "bg-white text-[#0B0D10] ring-1 ring-black/[0.08] hover:bg-slate-50"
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
