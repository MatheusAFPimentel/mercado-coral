import type {
  HeadToHeadComparisonResponse,
  PositionDiagnosisResponse,
  RecommendedPlayer,
} from "../types/scout";
import { POSITION_LABELS, POSITION_PLURAL_LABELS } from "../types/scout";
import { formatDecimalPtBr } from "./modernKpis";

export type CardFormat = "1:1" | "9:16";

const BG_LIGHT = "#F8FAFC";
const CARD_BG = "#FFFFFF";
const CORAL_BLACK = "#0B0D10";
const CORAL_RED = "#D91E2A";
const SLATE_600 = "#475569";
const SLATE_400 = "#94A3B8";
const BORDER_SUBTLE = "#E2E8F0";

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(out + "…").width > maxWidth) {
    out = out.slice(0, -1);
  }
  return out + "…";
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number
): number {
  const words = text.split(/\s+/).filter(Boolean);
  let line = "";
  let currentY = y;
  let lineCount = 0;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      lineCount++;
      if (lineCount >= maxLines) {
        ctx.fillText(fitText(ctx, line + " " + words.slice(i).join(" "), maxWidth), x, currentY);
        return currentY + lineHeight;
      }
      ctx.fillText(line, x, currentY);
      line = words[i];
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, currentY);
    currentY += lineHeight;
  }
  return currentY;
}

async function createBaseCanvas(
  format: CardFormat,
  eyebrow: string,
  title: string,
  subtitle: string
): Promise<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; contentTop: number; width: number; height: number }> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const width = 1080;
  const height = format === "1:1" ? 1080 : 1920;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context indisponível");
  }

  // Background
  ctx.fillStyle = BG_LIGHT;
  ctx.fillRect(0, 0, width, height);

  // Header Dark Band
  const headerH = format === "1:1" ? 210 : 260;
  ctx.fillStyle = CORAL_BLACK;
  ctx.fillRect(0, 0, width, headerH);

  // Statutory Tricolor Coral Stripe (Black | White | Coral Red)
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, headerH, width, 6);
  ctx.fillStyle = CORAL_RED;
  ctx.fillRect(0, headerH + 6, width, 8);

  // Crest
  const crest = await loadImage("/santa-cruz-crest.png");
  const pad = 64;
  if (crest) {
    ctx.drawImage(crest, pad, format === "1:1" ? 44 : 62, 88, 88);
  }

  const textX = crest ? pad + 112 : pad;
  const maxTextW = width - textX - pad;

  ctx.fillStyle = "#FCA5A5";
  ctx.font = "700 22px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(eyebrow.toUpperCase(), textX, format === "1:1" ? 66 : 84);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 52px 'Barlow Condensed', system-ui, sans-serif";
  ctx.fillText(fitText(ctx, title, maxTextW), textX, format === "1:1" ? 124 : 146);

  ctx.fillStyle = "#CBD5E1";
  ctx.font = "500 24px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(fitText(ctx, subtitle, maxTextW), textX, format === "1:1" ? 168 : 196);

  // Footer
  ctx.fillStyle = CORAL_BLACK;
  ctx.fillRect(0, height - 76, width, 76);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 22px 'Barlow Condensed', system-ui, sans-serif";
  ctx.fillText("MERCADO CORAL · RAIO-X INDEPENDENTE", pad, height - 30);

  ctx.fillStyle = SLATE_400;
  ctx.font = "500 20px 'Plus Jakarta Sans', system-ui, sans-serif";
  const rightFooter = "Dados públicos (não oficial)";
  const rw = ctx.measureText(rightFooter).width;
  ctx.fillText(rightFooter, width - pad - rw, height - 30);

  return { canvas, ctx, contentTop: headerH + 44, width, height };
}

function triggerDownload(canvas: HTMLCanvasElement, filename: string): Promise<void> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Falha ao gerar PNG"));
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      resolve();
    }, "image/png");
  });
}

function drawStatBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string,
  highlightColor?: string
) {
  ctx.fillStyle = CARD_BG;
  ctx.strokeStyle = BORDER_SUBTLE;
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = SLATE_600;
  ctx.font = "600 20px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(fitText(ctx, label, w - 40), x + 20, y + 40);

  ctx.fillStyle = highlightColor ?? CORAL_BLACK;
  ctx.font = "700 44px 'Barlow Condensed', system-ui, sans-serif";
  ctx.fillText(fitText(ctx, value, w - 40), x + 20, y + 96);
}

export async function exportPlayerCardPng(
  candidate: RecommendedPlayer,
  targetClubName: string,
  format: CardFormat
): Promise<void> {
  const posLabel = POSITION_LABELS[candidate.primaryPosition] ?? candidate.primaryPosition;
  const { canvas, ctx, contentTop, width, height } = await createBaseCanvas(
    format,
    `Ficha para debate · ${posLabel} (${candidate.primaryPosition})`,
    candidate.name,
    `${candidate.currentClubName} · ${candidate.competitionName}`
  );

  const pad = 64;
  const innerW = width - pad * 2;
  let y = contentTop;

  // FitScore Hero Card
  ctx.fillStyle = CARD_BG;
  ctx.strokeStyle = BORDER_SUBTLE;
  ctx.lineWidth = 2;
  roundRect(ctx, pad, y, innerW, 170, 22);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = SLATE_600;
  ctx.font = "700 22px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(`ENCAIXE NO ${targetClubName.toUpperCase()} (FITSCORE)`, pad + 32, y + 48);

  ctx.fillStyle = CORAL_RED;
  ctx.font = "700 84px 'Barlow Condensed', system-ui, sans-serif";
  ctx.fillText(formatDecimalPtBr(candidate.fitScore, 1), pad + 32, y + 134);

  ctx.fillStyle = CORAL_BLACK;
  ctx.font = "600 24px 'Plus Jakarta Sans', system-ui, sans-serif";
  const ageText = candidate.age !== null ? `${candidate.age} anos` : "Idade —";
  ctx.fillText(
    fitText(ctx, `${ageText} · ${candidate.competitionName}`, innerW - 260),
    pad + 220,
    y + 110
  );

  y += 198;

  // 4 Stat Boxes (2x2)
  const boxW = (innerW - 24) / 2;
  const boxH = 126;
  const minText =
    candidate.hasOfficialStats && candidate.totalMinutes !== null
      ? `${candidate.totalMinutes.toLocaleString("pt-BR")}' (${Math.round(candidate.minutesPct ?? 0)}%)`
      : "—";
  const ratingText =
    candidate.hasOfficialStats && candidate.avgRating != null
      ? formatDecimalPtBr(candidate.avgRating, 2)
      : "—";
  const gamesText =
    candidate.hasOfficialStats && candidate.matchesPlayed !== null
      ? `${candidate.matchesPlayed} jogos`
      : "—";
  const gaText =
    candidate.primaryPosition === "GOL"
      ? candidate.savesPer90 != null
        ? `${formatDecimalPtBr(candidate.savesPer90, 2)} def/90`
        : "—"
      : candidate.hasOfficialStats && candidate.goals !== null && candidate.assists !== null
        ? `${candidate.goals}G · ${candidate.assists}A`
        : "—";

  drawStatBox(ctx, pad, y, boxW, boxH, "Minutagem", minText);
  drawStatBox(ctx, pad + boxW + 24, y, boxW, boxH, "Nota Média", ratingText);
  drawStatBox(ctx, pad, y + boxH + 20, boxW, boxH, "Jogos na Temporada", gamesText);
  drawStatBox(
    ctx,
    pad + boxW + 24,
    y + boxH + 20,
    boxW,
    boxH,
    candidate.primaryPosition === "GOL" ? "Defesas / 90" : "Gols e Assistências",
    gaText
  );

  y += boxH * 2 + 48;

  // Summary box
  const remainingH = height - 96 - y;
  if (remainingH >= 130 && candidate.breakdown.explanation) {
    ctx.fillStyle = "#FEF2F2";
    ctx.strokeStyle = "#FECACA";
    ctx.lineWidth = 2;
    roundRect(ctx, pad, y, innerW, Math.min(remainingH - 16, format === "1:1" ? 180 : 340), 20);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = CORAL_RED;
    ctx.font = "700 20px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText("CABE NO SANTA? RESUMO DA ANÁLISE", pad + 28, y + 42);

    ctx.fillStyle = CORAL_BLACK;
    ctx.font = "500 24px 'Plus Jakarta Sans', system-ui, sans-serif";
    wrapText(
      ctx,
      candidate.breakdown.explanation,
      pad + 28,
      y + 82,
      innerW - 56,
      34,
      format === "1:1" ? 3 : 7
    );
  }

  const slug = candidate.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  await triggerDownload(canvas, `mercado-coral-${slug}-${format.replace(":", "x")}.png`);
}

export async function exportHeadToHeadCardPng(
  data: HeadToHeadComparisonResponse,
  format: CardFormat
): Promise<void> {
  const candA = data.playerA.candidate;
  const candB = data.playerB.candidate;
  const posLabel = POSITION_LABELS[candA.primaryPosition] ?? candA.primaryPosition;

  const { canvas, ctx, contentTop, width, height } = await createBaseCanvas(
    format,
    `Duelo de Números · ${posLabel}`,
    `${candA.name} × ${candB.name}`,
    `Comparativo para o ${data.targetClub.name} · ${candA.competitionName}`
  );

  const pad = 64;
  const innerW = width - pad * 2;
  const colW = (innerW - 24) / 2;
  let y = contentTop;

  const drawSide = (cand: RecommendedPlayer, tag: string, accent: string, x: number) => {
    ctx.fillStyle = CARD_BG;
    ctx.strokeStyle = BORDER_SUBTLE;
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, colW, 430, 22);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.font = "700 20px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText(tag, x + 28, y + 44);

    ctx.fillStyle = CORAL_BLACK;
    ctx.font = "700 38px 'Barlow Condensed', system-ui, sans-serif";
    ctx.fillText(fitText(ctx, cand.name, colW - 56), x + 28, y + 92);

    ctx.fillStyle = SLATE_600;
    ctx.font = "500 20px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText(fitText(ctx, cand.currentClubName, colW - 56), x + 28, y + 124);

    ctx.fillStyle = accent;
    ctx.font = "700 72px 'Barlow Condensed', system-ui, sans-serif";
    ctx.fillText(`Fit ${formatDecimalPtBr(cand.fitScore, 1)}`, x + 28, y + 210);

    ctx.fillStyle = CORAL_BLACK;
    ctx.font = "600 23px 'Plus Jakarta Sans', system-ui, sans-serif";
    const mins = cand.hasOfficialStats && cand.totalMinutes !== null ? `${cand.totalMinutes.toLocaleString("pt-BR")}'` : "—";
    const rating = cand.hasOfficialStats && cand.avgRating != null ? formatDecimalPtBr(cand.avgRating, 2) : "—";
    const age = cand.age !== null ? `${cand.age} anos` : "—";
    ctx.fillText(`Idade: ${age}`, x + 28, y + 274);
    ctx.fillText(`Minutos: ${mins}`, x + 28, y + 316);
    ctx.fillText(`Nota: ${rating}`, x + 28, y + 358);
    if (cand.primaryPosition !== "GOL" && cand.hasOfficialStats && cand.goals !== null && cand.assists !== null) {
      ctx.fillText(`G / A: ${cand.goals} / ${cand.assists}`, x + 28, y + 400);
    }
  };

  drawSide(candA, "FINALISTA A", CORAL_RED, pad);
  drawSide(candB, "FINALISTA B", "#2563EB", pad + colW + 24);

  y += 458;

  const remainingH = height - 96 - y;
  if (remainingH >= 130 && data.executiveVerdict) {
    ctx.fillStyle = "#FEF2F2";
    ctx.strokeStyle = "#FECACA";
    ctx.lineWidth = 2;
    roundRect(ctx, pad, y, innerW, Math.min(remainingH - 16, format === "1:1" ? 210 : 380), 20);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = CORAL_RED;
    ctx.font = "700 20px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText("QUEM LEVA A MELHOR?", pad + 28, y + 42);

    ctx.fillStyle = CORAL_BLACK;
    ctx.font = "500 24px 'Plus Jakarta Sans', system-ui, sans-serif";
    wrapText(
      ctx,
      data.executiveVerdict,
      pad + 28,
      y + 84,
      innerW - 56,
      34,
      format === "1:1" ? 3 : 8
    );
  }

  await triggerDownload(
    canvas,
    `mercado-coral-duelo-${candA.playerId}-vs-${candB.playerId}-${format.replace(":", "x")}.png`
  );
}

export async function exportPositionDiagnosisCardPng(
  data: PositionDiagnosisResponse,
  format: CardFormat
): Promise<void> {
  const plural = POSITION_PLURAL_LABELS[data.position] ?? data.positionLabel;
  const cov = data.quantitativeCoverage;

  const { canvas, ctx, contentTop, width, height } = await createBaseCanvas(
    format,
    `Raio-X do Setor · ${data.club.name}`,
    `${plural} (${data.position})`,
    `${cov.totalPrimaryPlayers}/${cov.idealCount} no elenco (${cov.professionalCount} pro · ${cov.youthCount} base)`
  );

  const pad = 64;
  const innerW = width - pad * 2;
  let y = contentTop;

  // Headline verdict
  ctx.fillStyle = "#FEF2F2";
  ctx.strokeStyle = "#FECACA";
  ctx.lineWidth = 2;
  roundRect(ctx, pad, y, innerW, 180, 22);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = CORAL_RED;
  ctx.font = "700 20px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText("DIAGNÓSTICO DO SETOR", pad + 28, y + 44);

  ctx.fillStyle = CORAL_BLACK;
  ctx.font = "600 25px 'Plus Jakarta Sans', system-ui, sans-serif";
  wrapText(ctx, data.headlineVerdict, pad + 28, y + 84, innerW - 56, 34, 3);

  y += 208;

  // Players list
  const maxPlayers = format === "1:1" ? 4 : 7;
  const rowH = 98;
  for (const p of data.players.slice(0, maxPlayers)) {
    if (y + rowH > height - 104) break;
    ctx.fillStyle = CARD_BG;
    ctx.strokeStyle = BORDER_SUBTLE;
    ctx.lineWidth = 2;
    roundRect(ctx, pad, y, innerW, rowH - 12, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = CORAL_BLACK;
    ctx.font = "700 28px 'Barlow Condensed', system-ui, sans-serif";
    ctx.fillText(fitText(ctx, p.name, innerW - 340), pad + 24, y + 38);

    ctx.fillStyle = SLATE_600;
    ctx.font = "500 20px 'Plus Jakarta Sans', system-ui, sans-serif";
    const minStr = p.hasOfficialStats && p.totalMinutes !== null ? `${p.totalMinutes.toLocaleString("pt-BR")}' em 2026` : "Sem minutagem 2026";
    ctx.fillText(`${p.hierarchyLabel} · ${minStr}`, pad + 24, y + 68);

    const ratingStr = p.hasOfficialStats && p.avgRating != null ? `Nota ${formatDecimalPtBr(p.avgRating, 2)}` : "Nota —";
    ctx.fillStyle = CORAL_BLACK;
    ctx.font = "700 26px 'Barlow Condensed', system-ui, sans-serif";
    const rw = ctx.measureText(ratingStr).width;
    ctx.fillText(ratingStr, pad + innerW - 24 - rw, y + 52);

    y += rowH;
  }

  await triggerDownload(
    canvas,
    `mercado-coral-setor-${data.position.toLowerCase()}-${format.replace(":", "x")}.png`
  );
}
