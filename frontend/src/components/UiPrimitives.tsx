import React from "react";
import type { AvailabilityStatus, Foot, Priority, ShortlistStatus } from "../types/scout";
import { FOOT_LABELS, SHORTLIST_STATUS_LABELS } from "../types/scout";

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

export function FitScoreBadge({ score }: { score: number }) {
  const tone =
    score >= 80
      ? "bg-emerald-600 text-white"
      : score >= 65
        ? "bg-slate-900 text-white"
        : "bg-amber-500 text-white";
  return (
    <div
      className={`inline-flex flex-col items-center justify-center rounded-xl px-3 py-1.5 tabular-nums ${tone}`}
    >
      <span className="text-[10px] uppercase tracking-wider opacity-80">Fit</span>
      <span className="text-lg font-bold leading-none">{score.toFixed(1)}</span>
    </div>
  );
}

export function MinutesBar({ pct }: { pct: number }) {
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

export function SalaryTierPips({ tier }: { tier: number }) {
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
