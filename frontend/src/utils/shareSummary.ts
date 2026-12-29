import type {
  HeadToHeadComparisonResponse,
  PositionDiagnosisResponse,
  RecommendedPlayer,
} from "../types/scout";
import { POSITION_LABELS, POSITION_PLURAL_LABELS } from "../types/scout";
import { formatDecimalPtBr } from "./modernKpis";

const SIGNATURE = "Mercado Coral · dados públicos (não oficial)";

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    if (typeof document === "undefined") return false;
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "true");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    window.getSelection()?.removeAllRanges();
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}

function formatPlayerStatsLine(p: RecommendedPlayer): string {
  const parts: string[] = [];
  if (p.age !== null) parts.push(`${p.age}a`);
  if (p.hasOfficialStats && p.totalMinutes !== null) {
    parts.push(`${p.totalMinutes.toLocaleString("pt-BR")}'`);
  }
  if (p.hasOfficialStats && p.avgRating !== null && p.avgRating !== undefined) {
    parts.push(`Nota ${formatDecimalPtBr(p.avgRating, 2)}`);
  }
  if (p.hasOfficialStats && p.goals !== null && p.assists !== null && p.primaryPosition !== "GOL") {
    parts.push(`${p.goals}G ${p.assists}A`);
  }
  return parts.join(" · ");
}

export function buildHeadToHeadShareText(
  data: HeadToHeadComparisonResponse,
  shareUrl: string
): string {
  const candA = data.playerA.candidate;
  const candB = data.playerB.candidate;
  const posLabel = POSITION_LABELS[candA.primaryPosition] ?? candA.primaryPosition;

  const lines: string[] = [
    `Duelo ${posLabel} pro ${data.targetClub.name}: ${candA.name} x ${candB.name}`,
    "",
    `A: ${candA.name} (${candA.currentClubName}) — Fit ${formatDecimalPtBr(candA.fitScore, 1)}`,
  ];

  const statsA = formatPlayerStatsLine(candA);
  if (statsA) lines.push(`   ${statsA}`);

  lines.push(
    `B: ${candB.name} (${candB.currentClubName}) — Fit ${formatDecimalPtBr(candB.fitScore, 1)}`
  );
  const statsB = formatPlayerStatsLine(candB);
  if (statsB) lines.push(`   ${statsB}`);

  if (data.executiveVerdict) {
    lines.push("", `Leitura: ${data.executiveVerdict}`);
  }
  lines.push("", shareUrl, SIGNATURE);
  return lines.join("\n");
}

export function buildPlayerShareText(
  candidate: RecommendedPlayer,
  targetClubName: string,
  shareUrl: string
): string {
  const posLabel = POSITION_LABELS[candidate.primaryPosition] ?? candidate.primaryPosition;
  const lines: string[] = [
    `${candidate.name} (${posLabel} · ${candidate.currentClubName}) cabe no ${targetClubName}?`,
    `Fit ${formatDecimalPtBr(candidate.fitScore, 1)} (${candidate.competitionName})`,
  ];

  const stats = formatPlayerStatsLine(candidate);
  if (stats) lines.push(`Números: ${stats}`);

  if (candidate.breakdown.explanation) {
    lines.push(`Resumo: ${candidate.breakdown.explanation}`);
  }
  lines.push("", shareUrl, SIGNATURE);
  return lines.join("\n");
}

export function buildPositionDiagnosisShareText(
  data: PositionDiagnosisResponse,
  shareUrl: string
): string {
  const plural = POSITION_PLURAL_LABELS[data.position] ?? data.positionLabel;
  const cov = data.quantitativeCoverage;
  const lines: string[] = [
    `Raio-X ${plural} (${data.position}) — ${data.club.name}`,
    `Elenco atual: ${cov.totalPrimaryPlayers}/${cov.idealCount} (${cov.professionalCount} pro · ${cov.youthCount} base)`,
  ];

  if (data.headlineVerdict) {
    lines.push(`Diagnóstico: ${data.headlineVerdict}`);
  }
  if (data.players.length > 0) {
    const names = data.players
      .slice(0, 4)
      .map((p) => `${p.name} (${p.hierarchyLabel})`)
      .join(", ");
    lines.push(`Nomes no setor: ${names}`);
  }
  lines.push("", shareUrl, SIGNATURE);
  return lines.join("\n");
}
