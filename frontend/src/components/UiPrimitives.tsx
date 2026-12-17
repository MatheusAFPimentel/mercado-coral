import React from "react";
import { HelpCircle } from "lucide-react";
import type {
  AvailabilityStatus,
  DataConfidence,
  Foot,
  MarketRealism,
  Priority,
  ShortlistStatus,
  SquadRoleTag,
} from "../types/scout";
import {
  FOOT_LABELS,
  SHORTLIST_STATUS_LABELS,
  SQUAD_ROLE_LABELS,
} from "../types/scout";

export function PriorityBadge({ priority }: { priority: Priority }) {
  const styles: Record<Priority, string> = {
    HIGH: "bg-red-50 text-red-700 border-red-200",
    MEDIUM: "bg-amber-50 text-amber-700 border-amber-200",
    LOW: "bg-emerald-50 text-emerald-700 border-emerald-200",
  };
  const labels: Record<Priority, string> = {
    HIGH: "Carência Alta",
    MEDIUM: "Atenção",
    LOW: "Equilibrado",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[priority]}`}
    >
      {labels[priority]}
    </span>
  );
}

export function AvailabilityBadge({ status }: { status: AvailabilityStatus }) {
  const styles: Record<AvailabilityStatus, string> = {
    FREE_AGENT: "bg-emerald-50 text-emerald-700 border-emerald-200",
    EXPIRING: "bg-amber-50 text-amber-700 border-amber-200",
    LOAN: "bg-sky-50 text-sky-700 border-sky-200",
    ACTIVE: "bg-slate-100 text-slate-600 border-slate-200",
  };
  const labels: Record<AvailabilityStatus, string> = {
    FREE_AGENT: "Livre",
    EXPIRING: "Fim de contrato",
    LOAN: "Empréstimo",
    ACTIVE: "Contrato vigente",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

export function SquadRoleBadge({ role }: { role: SquadRoleTag }) {
  const styles: Record<SquadRoleTag, string> = {
    STARTER: "bg-emerald-600 text-white border-emerald-700",
    CONTENDER: "bg-sky-50 text-sky-800 border-sky-200",
    DEPTH: "bg-slate-100 text-slate-700 border-slate-200",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles[role]}`}
    >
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
    ? "border-rose-200 bg-rose-50 text-rose-800"
    : "border-amber-200 bg-amber-50 text-amber-800";
  const tooltip = reason?.trim() || label;

  return (
    <span
      title={tooltip}
      aria-label={`${label}: ${tooltip}`}
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap cursor-help ${classes}`}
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
      className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-800 whitespace-nowrap cursor-help"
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
      className="inline-flex items-center rounded-full border border-orange-300 bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-900 whitespace-nowrap cursor-help"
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
          ? "inline-flex items-center rounded border border-emerald-400/40 bg-emerald-500/20 px-1 py-0.5 text-[9px] font-semibold leading-none text-emerald-200 whitespace-nowrap"
          : "inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 whitespace-nowrap"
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
  return (
    <span
      title={tooltip}
      className={`inline-flex items-center gap-1 ${
        align === "right" ? "justify-end" : ""
      } ${className}`}
    >
      <span className="truncate">{label}</span>
      <span
        tabIndex={0}
        role="img"
        aria-label={`${label}: ${tooltip}`}
        title={tooltip}
        className="no-print inline-flex shrink-0 items-center text-slate-400 transition hover:text-slate-600 focus-visible:rounded-full focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-red-600 cursor-help"
      >
        <HelpCircle className="h-3 w-3" aria-hidden="true" />
      </span>
    </span>
  );
}

export function FitScoreBadge({
  score,
  label = "Fit",
  tooltip,
}: {
  score: number;
  label?: string;
  tooltip?: string;
}) {
  const tone =
    score >= 80
      ? "bg-emerald-600 text-white"
      : score >= 65
        ? "bg-slate-900 text-white"
        : "bg-amber-600 text-white";
  return (
    <div
      title={tooltip}
      aria-label={tooltip ? `${label} ${score.toFixed(1).replace(".", ",")} — ${tooltip}` : undefined}
      className={`inline-flex flex-col items-center justify-center rounded-xl px-3 py-1.5 tabular-nums ${
        tooltip ? "cursor-help" : ""
      } ${tone}`}
    >
      <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-white/90">
        <span>{label}</span>
        {tooltip && (
          <HelpCircle className="no-print h-2.5 w-2.5 text-white/80" aria-hidden="true" />
        )}
      </span>
      <span className="font-display text-2xl font-bold leading-none">
        {score.toFixed(1).replace(".", ",")}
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
    OFFICIAL: "bg-emerald-50 text-emerald-800 border-emerald-200",
    NEWS_RUMOR: "bg-amber-50 text-amber-800 border-amber-200",
    ESTIMATE: "bg-sky-50 text-sky-800 border-sky-200",
    UNAVAILABLE: "bg-slate-100 text-slate-600 border-slate-200",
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
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${styles[confidence]}`}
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
      className={`no-print flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-xs text-slate-700 ${className}`}
    >
      <span className="inline-flex items-center gap-1.5">
        <span
          className="h-2 w-2 shrink-0 rounded-full bg-emerald-600"
          aria-hidden="true"
        />
        <span>
          <strong className="font-semibold text-slate-900">
            Oficial (API-Football):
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
        Aguardando API-Football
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

export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-2xl border border-slate-200 bg-white shadow-xs ${className}`}>
      {children}
    </div>
  );
}
