import React, { useEffect, useRef, useState } from "react";
import { Check, HelpCircle, ImageDown, Share2 } from "lucide-react";
import { copyTextToClipboard } from "../utils/shareSummary";
import type { CardFormat } from "../utils/cardExporter";
import type {
  AvailabilityStatus,
  DataConfidence,
  Foot,
  MarketRealism,
  Position,
  Priority,
  ShortlistStatus,
  SquadRoleTag,
} from "../types/scout";
import {
  FOOT_LABELS,
  POSITION_LABELS,
  SHORTLIST_STATUS_LABELS,
  SQUAD_ROLE_LABELS,
} from "../types/scout";

export function PriorityBadge({ priority }: { priority: Priority }) {
  const styles: Record<Priority, string> = {
    HIGH: "bg-red-50/90 text-[#B91C26] ring-red-600/15",
    MEDIUM: "bg-amber-50/90 text-amber-800 ring-amber-600/15",
    LOW: "bg-emerald-50/90 text-emerald-700 ring-emerald-600/15",
  };
  const labels: Record<Priority, string> = {
    HIGH: "Carência Alta",
    MEDIUM: "Atenção",
    LOW: "Equilibrado",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${styles[priority]}`}
    >
      {labels[priority]}
    </span>
  );
}

export function AvailabilityBadge({ status }: { status: AvailabilityStatus }) {
  const styles: Record<AvailabilityStatus, string> = {
    FREE_AGENT: "bg-emerald-50/90 text-emerald-700 ring-emerald-600/15",
    EXPIRING: "bg-amber-50/90 text-amber-800 ring-amber-600/15",
    LOAN: "bg-sky-50/90 text-sky-700 ring-sky-600/15",
    ACTIVE: "bg-slate-100/90 text-slate-600 ring-slate-500/15",
  };
  const labels: Record<AvailabilityStatus, string> = {
    FREE_AGENT: "Livre",
    EXPIRING: "Fim de contrato",
    LOAN: "Empréstimo",
    ACTIVE: "Contrato vigente",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

export function SquadRoleBadge({ role }: { role: SquadRoleTag }) {
  const styles: Record<SquadRoleTag, string> = {
    STARTER: "bg-emerald-50/90 text-emerald-700 ring-emerald-600/20",
    CONTENDER: "bg-sky-50/90 text-sky-700 ring-sky-600/20",
    DEPTH: "bg-slate-100/90 text-slate-600 ring-slate-500/15",
  };
  const dotColors: Record<SquadRoleTag, string> = {
    STARTER: "bg-emerald-500",
    CONTENDER: "bg-sky-500",
    DEPTH: "bg-slate-400",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${styles[role]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotColors[role]}`} aria-hidden="true" />
      {SQUAD_ROLE_LABELS[role]}
    </span>
  );
}

export function MarketRealismBadge({
  realism,
  reason,
}: {
  realism?: MarketRealism;
  reason?: string | null;
}) {
  if (!realism || realism === "REALISTIC") {
    return null;
  }

  const isUnrealistic = realism === "UNREALISTIC";
  const label = isUnrealistic ? "Perfil elite Série A" : "Negociação complexa";
  const classes = isUnrealistic
    ? "bg-rose-50/90 text-rose-700 ring-rose-600/15"
    : "bg-amber-50/90 text-amber-800 ring-amber-600/15";
  const tooltip = reason?.trim() || label;

  return (
    <span
      title={tooltip}
      aria-label={`${label}: ${tooltip}`}
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap cursor-help ring-1 ring-inset ${classes}`}
    >
      {label}
    </span>
  );
}

function formatMonthYearPtBr(isoDate?: string | null): string | null {
  if (!isoDate) return null;
  const match = /^(\d{4})-(\d{2})/.exec(isoDate.trim());
  if (!match) return null;
  return `${match[2]}/${match[1]}`;
}

export function formatIsoDatePtBr(isoDate?: string | null): string | null {
  if (!isoDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return null;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function isValidVideoUrl(url?: string | null): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  return /^https:\/\/[^\s<>"']{4,490}$/.test(trimmed);
}

export function MedicalRiskBadge({
  injuryCountRecent,
  lastInjuryReason,
  lastInjuryDate,
}: {
  injuryCountRecent?: number;
  lastInjuryReason?: string | null;
  lastInjuryDate?: string | null;
}) {
  if (!injuryCountRecent || injuryCountRecent < 2) {
    return null;
  }

  const formattedDate = formatIsoDatePtBr(lastInjuryDate);
  const reasonText = lastInjuryReason?.trim();

  let detail = "";
  if (reasonText && formattedDate) {
    detail = `Último: ${reasonText} em ${formattedDate}`;
  } else if (reasonText) {
    detail = `Último: ${reasonText}`;
  } else if (formattedDate) {
    detail = `Último registro em ${formattedDate}`;
  }

  const label = `DM: ${injuryCountRecent} registros`;
  const tooltip = detail ? `${label} — ${detail}` : label;

  return (
    <span
      title={tooltip}
      aria-label={tooltip}
      className="inline-flex items-center rounded-full bg-rose-50/90 px-2 py-0.5 text-[11px] font-medium text-rose-700 ring-1 ring-inset ring-rose-600/15 whitespace-nowrap cursor-help"
    >
      {label}
    </span>
  );
}

export function RecentlyTransferredBadge({
  recentlyTransferred,
  club,
  date,
  note,
}: {
  recentlyTransferred?: boolean;
  club?: string | null;
  date?: string | null;
  note?: string | null;
}) {
  if (!recentlyTransferred) {
    return null;
  }

  const formattedDate = formatMonthYearPtBr(date);
  const clubText = club?.trim();

  let label = "Recém-contratado";
  if (clubText && formattedDate) {
    label = `Recém-contratado · ${clubText} (${formattedDate})`;
  } else if (clubText) {
    label = `Recém-contratado · ${clubText}`;
  } else if (formattedDate) {
    label = `Recém-contratado (${formattedDate})`;
  }

  const tooltip = note?.trim() || label;

  return (
    <span
      title={tooltip}
      aria-label={note?.trim() ? `${label}: ${tooltip}` : label}
      className="inline-flex items-center rounded-full bg-orange-50/90 px-2 py-0.5 text-[11px] font-medium text-orange-800 ring-1 ring-inset ring-orange-600/15 whitespace-nowrap cursor-help"
    >
      {label}
    </span>
  );
}

export function YouthPromotedBadge({
  youthPromoted,
  note,
  dark = false,
}: {
  youthPromoted?: boolean;
  note?: string | null;
  dark?: boolean;
}) {
  if (!youthPromoted) {
    return null;
  }

  const tooltip = note?.trim() || "Promovido da Base Sub-20 ao elenco profissional";

  return (
    <span
      title={tooltip}
      className={
        dark
          ? "inline-flex items-center rounded bg-emerald-500/20 px-1 py-0.5 text-[9px] font-semibold leading-none text-emerald-200 ring-1 ring-inset ring-emerald-400/35 whitespace-nowrap"
          : "inline-flex items-center rounded-full bg-emerald-50/90 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/15 whitespace-nowrap"
      }
    >
      Base Sub-20
    </span>
  );
}

export function PreContractBadge({
  monthsRemaining,
  availabilityStatus,
  preContractEligible,
}: {
  monthsRemaining: number | null;
  availabilityStatus: AvailabilityStatus;
  preContractEligible: boolean;
}) {
  if (!preContractEligible || availabilityStatus === "FREE_AGENT") {
    return null;
  }
  const label =
    monthsRemaining !== null ? `Pré-Contrato (${monthsRemaining}m)` : "Pré-Contrato";
  return (
    <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
      {label}
    </span>
  );
}

export function ContractExpiryBadge({
  monthsRemaining,
}: {
  monthsRemaining: number | null;
}) {
  if (monthsRemaining === null || monthsRemaining > 6) {
    return null;
  }
  return (
    <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 tabular-nums">
      Vence em {monthsRemaining}m
    </span>
  );
}

export function ShortlistBadge({ status }: { status: ShortlistStatus | null }) {
  if (!status) return null;
  const styles: Record<ShortlistStatus, string> = {
    SUGGESTED: "bg-slate-100 text-slate-700",
    WATCHING: "bg-blue-50 text-blue-700",
    CONTACTED: "bg-purple-50 text-purple-700",
    DISCARDED: "bg-rose-50 text-rose-700",
  };
  return (
    <span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-semibold ${styles[status]}`}>
      {SHORTLIST_STATUS_LABELS[status]}
    </span>
  );
}

export function FootBadge({ foot }: { foot: Foot | null }) {
  if (!foot) return null;
  const styles: Record<Foot, string> = {
    LEFT: "bg-indigo-50 text-indigo-700 border-indigo-200",
    RIGHT: "bg-slate-50 text-slate-600 border-slate-200",
    BOTH: "bg-teal-50 text-teal-700 border-teal-200",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${styles[foot]}`}
    >
      {FOOT_LABELS[foot]}
    </span>
  );
}

export type ViewDepth = "summary" | "full";

export function ViewDepthToggle({
  value,
  onChange,
}: {
  value: ViewDepth;
  onChange: (next: ViewDepth) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Nível de detalhamento"
      className="inline-flex rounded-xl bg-slate-100 p-0.5 ring-1 ring-black/[0.06]"
    >
      <button
        type="button"
        aria-pressed={value === "summary"}
        onClick={() => onChange("summary")}
        className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] ${
          value === "summary"
            ? "bg-white text-[#0B0D10] shadow-sm"
            : "text-slate-600 hover:text-slate-900"
        }`}
      >
        Resumo Rápido
      </button>
      <button
        type="button"
        aria-pressed={value === "full"}
        onClick={() => onChange("full")}
        className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] ${
          value === "full"
            ? "bg-white text-[#0B0D10] shadow-sm"
            : "text-slate-600 hover:text-slate-900"
        }`}
      >
        Dados Completos
      </button>
    </div>
  );
}

export function CopyShareButton({
  getText,
  label = "Copiar para X / WhatsApp",
}: {
  getText: () => string;
  label?: string;
}) {
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  async function handleCopy() {
    const ok = await copyTextToClipboard(getText());
    setStatus(ok ? "copied" : "error");
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => setStatus("idle"), 2000);
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-live="polite"
      className="no-print inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-[#0B0D10] ring-1 ring-black/[0.12] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] hover:bg-slate-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
    >
      {status === "copied" ? (
        <>
          <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
          <span className="text-emerald-700">Copiado!</span>
        </>
      ) : status === "error" ? (
        <>
          <Share2 className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
          <span className="text-rose-700">Não foi possível copiar</span>
        </>
      ) : (
        <>
          <Share2 className="h-3.5 w-3.5 text-[#D91E2A]" aria-hidden="true" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}

export function ExportCardPngButton({
  onExport,
}: {
  onExport: (format: CardFormat) => Promise<void>;
}) {
  const [busyFormat, setBusyFormat] = useState<CardFormat | null>(null);

  async function handleExport(format: CardFormat) {
    if (busyFormat) return;
    setBusyFormat(format);
    try {
      await onExport(format);
    } finally {
      setBusyFormat(null);
    }
  }

  return (
    <div
      role="group"
      aria-label="Baixar card para redes sociais"
      className="no-print inline-flex items-center rounded-xl bg-white ring-1 ring-black/[0.12] overflow-hidden"
    >
      <button
        type="button"
        disabled={busyFormat !== null}
        onClick={() => handleExport("1:1")}
        title="Baixar Card 1:1 (X / Feed Instagram)"
        className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-[#0B0D10] transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
      >
        <ImageDown className="h-3.5 w-3.5 text-[#D91E2A]" aria-hidden="true" />
        <span>{busyFormat === "1:1" ? "Gerando..." : "Card 1:1"}</span>
      </button>
      <span aria-hidden="true" className="h-4 w-px bg-slate-200" />
      <button
        type="button"
        disabled={busyFormat !== null}
        onClick={() => handleExport("9:16")}
        title="Baixar Card 9:16 (Stories / Reels / TikTok)"
        className="px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-[#0B0D10] disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
      >
        {busyFormat === "9:16" ? "..." : "9:16"}
      </button>
    </div>
  );
}

export function MetricLabel({
  label,
  tooltip,
  className = "",
  align = "left",
}: {
  label: string;
  tooltip: string;
  className?: string;
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent | TouchEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  return (
    <span
      ref={rootRef}
      title={tooltip}
      className={`relative inline-flex items-center gap-1 ${
        align === "right" ? "justify-end" : ""
      } ${className}`}
    >
      <span className="truncate">{label}</span>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        aria-label={`Explicação de ${label}`}
        aria-expanded={open}
        title={tooltip}
        className="no-print inline-flex shrink-0 items-center justify-center rounded-full p-0.5 text-slate-400 transition hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#D91E2A] cursor-pointer"
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {open && (
        <span
          role="tooltip"
          className={`no-print fixed inset-x-4 top-16 z-50 mx-auto max-w-sm rounded-xl bg-[#0B0D10] px-3.5 py-2.5 text-left text-xs font-normal normal-case leading-relaxed text-slate-100 shadow-xl ring-1 ring-white/15 sm:absolute sm:inset-x-auto sm:top-full sm:z-40 sm:mx-0 sm:mt-1.5 sm:w-64 sm:px-3 sm:py-2 sm:text-[11px] ${
            align === "right" ? "sm:right-0" : "sm:left-0"
          }`}
        >
          <span className="mb-0.5 block font-bold text-white sm:hidden">{label}</span>
          {tooltip}
        </span>
      )}
    </span>
  );
}

export function FitScoreBadge({
  score,
  label = "Encaixe",
  tooltip,
}: {
  score: number;
  label?: string;
  tooltip?: string;
}) {
  const clamped = Math.max(0, Math.min(100, score));
  const radius = 23;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  const tone =
    score >= 78
      ? {
          stroke: "#059669",
          track: "rgba(5, 150, 105, 0.14)",
          text: "text-emerald-700",
          bg: "bg-emerald-50/50",
        }
      : score >= 65
        ? {
            stroke: "#D97706",
            track: "rgba(217, 119, 6, 0.15)",
            text: "text-amber-700",
            bg: "bg-amber-50/50",
          }
        : {
            stroke: "#64748B",
            track: "rgba(100, 116, 139, 0.16)",
            text: "text-slate-700",
            bg: "bg-slate-100/70",
          };

  return (
    <div
      title={tooltip}
      aria-label={
        tooltip
          ? `${label} ${score.toFixed(1).replace(".", ",")} — ${tooltip}`
          : `${label} ${score.toFixed(1).replace(".", ",")}`
      }
      className={`relative inline-flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-full tabular-nums ${tone.bg} ${
        tooltip ? "cursor-help" : ""
      }`}
    >
      <svg
        viewBox="0 0 56 56"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
      >
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          stroke={tone.track}
          strokeWidth="3.5"
        />
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          stroke={tone.stroke}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
        />
      </svg>
      <span className={`font-display text-xl font-bold leading-none ${tone.text}`}>
        {score.toFixed(1).replace(".", ",")}
      </span>
      <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-wider text-slate-500 leading-none">
        {label}
      </span>
    </div>
  );
}

export function DataConfidenceBadge({
  confidence,
  source,
  note,
  labelOverride,
}: {
  confidence: DataConfidence;
  source?: string | null;
  note?: string | null;
  labelOverride?: string;
}) {
  const styles: Record<DataConfidence, string> = {
    OFFICIAL: "bg-emerald-50/90 text-emerald-700 ring-emerald-600/15",
    NEWS_RUMOR: "bg-amber-50/90 text-amber-800 ring-amber-600/15",
    ESTIMATE: "bg-sky-50/90 text-sky-700 ring-sky-600/15",
    UNAVAILABLE: "bg-slate-100/90 text-slate-600 ring-slate-500/15",
  };
  const labels: Record<DataConfidence, string> = {
    OFFICIAL: "Oficial",
    NEWS_RUMOR: "Notícia / Imprensa",
    ESTIMATE: "Estimativa",
    UNAVAILABLE: "Não divulgado",
  };
  const label = labelOverride ?? labels[confidence];
  const tooltip = [source, note].filter(Boolean).join(" — ") || label;
  return (
    <span
      title={tooltip}
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ring-1 ring-inset ${styles[confidence]}`}
    >
      {label}
    </span>
  );
}

export function DataSourceLegend({
  className = "",
  officialSeasonText = "números reais da temporada 2026",
}: {
  className?: string;
  officialSeasonText?: string;
}) {
  return (
    <div
      role="note"
      aria-label="Legenda de origem dos dados"
      className={`no-print flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl bg-white/80 px-3.5 py-2.5 text-xs text-slate-600 ring-1 ring-black/[0.05] ${className}`}
    >
      <span className="inline-flex items-center gap-1.5">
        <span
          className="h-2 w-2 shrink-0 rounded-full bg-emerald-600"
          aria-hidden="true"
        />
        <span>
          <strong className="font-semibold text-slate-900">
            Oficial (base oficial):
          </strong>{" "}
          {officialSeasonText}
        </span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span
          className="h-2 w-2 shrink-0 rounded-full bg-amber-500"
          aria-hidden="true"
        />
        <span>
          <strong className="font-semibold text-slate-900">
            Imprensa / Notícia:
          </strong>{" "}
          vínculo apurado em jornais esportivos (ainda sem registro oficial na API)
        </span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span
          className="h-2 w-2 shrink-0 rounded-full bg-slate-400"
          aria-hidden="true"
        />
        <span>
          <strong className="font-semibold text-slate-900">
            Não divulgado:
          </strong>{" "}
          dado privado (salário ou contrato não público)
        </span>
      </span>
    </div>
  );
}

export function MinutesBar({ pct }: { pct: number | null }) {
  if (pct === null) {
    return (
      <span
        title="Estatísticas oficiais ainda não sincronizadas para este atleta"
        className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 whitespace-nowrap"
      >
        Aguardando base oficial
      </span>
    );
  }
  const color =
    pct >= 65 ? "bg-emerald-500" : pct >= 40 ? "bg-amber-500" : "bg-rose-500";
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full rounded-full ${color}`}
          style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
        />
      </div>
      <span className="tabular-nums text-xs font-medium text-slate-700">
        {pct.toFixed(0)}%
      </span>
    </div>
  );
}

export function ScoreBarRow({
  label,
  score,
  maxWeight,
}: {
  label: string;
  score: number;
  maxWeight: number;
}) {
  const ratio = maxWeight > 0 ? Math.min(100, Math.max(0, (score / maxWeight) * 100)) : 0;
  const barColor =
    ratio >= 75 ? "bg-emerald-500" : ratio >= 50 ? "bg-sky-500" : "bg-amber-500";
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-700">{label}</span>
        <span className="font-semibold tabular-nums text-slate-900">
          {score.toFixed(1)}
          <span className="font-normal text-slate-400">/{maxWeight.toFixed(0)}</span>
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${ratio}%` }} />
      </div>
    </div>
  );
}

export function DeltaPill({
  value,
  suffix,
  invertGood = false,
  decimals = 0,
}: {
  value: number | null;
  suffix: string;
  invertGood?: boolean;
  decimals?: number;
}) {
  if (value === null || Math.abs(value) < 0.05) {
    return null;
  }
  const isPositive = value > 0;
  const isGood = invertGood ? !isPositive : isPositive;
  const tone = isGood
    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
    : "bg-rose-50 text-rose-700 border-rose-200";
  const sign = isPositive ? "+" : "";
  return (
    <span
      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${tone}`}
    >
      {sign}
      {value.toFixed(decimals)}
      {suffix}
    </span>
  );
}

export function SalaryTierPips({ tier }: { tier: number | null }) {
  if (tier === null) {
    return (
      <span className="text-xs text-slate-500 whitespace-nowrap">Não divulgado</span>
    );
  }
  return (
    <div className="inline-flex items-center gap-0.5" title={`Prateleira salarial ${tier}/5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span
          key={i}
          className={`h-2.5 w-1.5 rounded-sm ${
            i <= tier ? "bg-red-600" : "bg-slate-200"
          }`}
        />
      ))}
    </div>
  );
}

function getAvatarInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function normalizePhotoUrl(photoUrl?: string | null): string | null {
  if (!photoUrl) return null;
  const trimmed = photoUrl.trim();
  if (/^(https?:\/\/|\/)/i.test(trimmed)) {
    return trimmed;
  }
  return null;
}

const PLAYER_AVATAR_SIZES: Record<"xs" | "sm" | "md" | "lg", string> = {
  xs: "h-6 w-6 text-[9px]",
  sm: "h-9 w-9 text-[11px]",
  md: "h-11 w-11 text-xs",
  lg: "h-14 w-14 text-sm",
};

export function PlayerAvatar({
  photoUrl,
  name,
  position,
  positionTitle,
  size = "md",
  dark = false,
  className = "",
}: {
  photoUrl?: string | null;
  name: string;
  position?: Position;
  positionTitle?: string;
  size?: "xs" | "sm" | "md" | "lg";
  dark?: boolean;
  className?: string;
}) {
  const normalizedUrl = normalizePhotoUrl(photoUrl);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showPhoto = normalizedUrl !== null && failedUrl !== normalizedUrl;
  const sizeClass = PLAYER_AVATAR_SIZES[size];

  const surfaceClass = showPhoto
    ? dark
      ? "bg-slate-800 ring-1 ring-white/25"
      : "bg-slate-100 ring-1 ring-black/10"
    : dark
      ? "bg-white/15 text-white ring-1 ring-white/25"
      : "bg-[#0B0D10] text-white ring-1 ring-black/10";

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full font-bold tracking-tight select-none ${sizeClass} ${surfaceClass} ${className}`}
    >
      {showPhoto ? (
        <img
          src={normalizedUrl}
          alt={name}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(normalizedUrl)}
          className="h-full w-full rounded-full object-cover"
        />
      ) : (
        <span aria-label={name}>{getAvatarInitials(name)}</span>
      )}

      {position && (
        <span
          title={positionTitle ?? POSITION_LABELS[position]}
          className="absolute -right-1 -bottom-1 rounded-full bg-white px-1.5 py-0.5 text-[9px] font-extrabold leading-none text-[#0B0D10] ring-1 ring-black/[0.12]"
        >
          {position}
        </span>
      )}
    </div>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl bg-white ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.03)] ${className}`}
    >
      {children}
    </div>
  );
}
