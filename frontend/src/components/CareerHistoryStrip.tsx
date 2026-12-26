import { Calendar } from "lucide-react";
import type { CareerSeason, Position } from "../types/scout";
import { formatDecimalPtBr } from "../utils/modernKpis";

interface CareerHistoryStripProps {
  history?: CareerSeason[];
  position?: Position;
  compact?: boolean;
}

export function CareerHistoryStrip({ history, position, compact = false }: CareerHistoryStripProps) {
  const hideGoalContributions = position === "GOL";
  if (!history || history.length === 0) {
    return (
      <div className="rounded-lg bg-slate-50/80 px-2.5 py-1.5 text-[11px] text-slate-500 ring-1 ring-black/[0.04]">
        Histórico 5 temporadas (2022–2026): sem registros oficiais vinculados.
      </div>
    );
  }

  return (
    <div className="rounded-lg bg-slate-50/80 p-2.5 ring-1 ring-black/[0.05]">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          <Calendar className="h-3 w-3 text-slate-400" aria-hidden="true" />
          Histórico ({history.length} {history.length === 1 ? "temporada" : "temporadas"} · todas as competições do ano)
        </span>
        <span className="text-[10px] text-slate-400">
          Soma anual (pode incluir copa/estadual)
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className={`w-full text-left tabular-nums ${compact ? "text-[11px]" : "text-xs"}`}>
          <thead>
            <tr className="border-b border-slate-200/80 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <th className="pb-1 pr-2">Ano</th>
              <th className="pb-1 pr-2">Clube · Competição</th>
              <th className="pb-1 pr-2 text-right">Jogos</th>
              <th className="pb-1 pr-2 text-right">Min</th>
              {!hideGoalContributions && <th className="pb-1 pr-2 text-right">G / A</th>}
              <th className="pb-1 text-right">Nota</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/50">
            {history.map((row) => (
              <tr key={row.seasonYear} className="text-slate-700">
                <td className="py-1 pr-2 font-semibold text-slate-900">{row.seasonYear}</td>
                <td className="py-1 pr-2 max-w-[190px] truncate" title={`${row.clubName ?? "—"} · ${row.competitionName ?? "—"}`}>
                  <span className="font-medium text-slate-800">{row.clubName ?? "—"}</span>
                  {row.competitionName && (
                    <span className="text-slate-500"> · {row.competitionName}</span>
                  )}
                </td>
                <td className="py-1 pr-2 text-right">{row.matchesPlayed}</td>
                <td className="py-1 pr-2 text-right">{row.totalMinutes.toLocaleString("pt-BR")}&apos;</td>
                {!hideGoalContributions && (
                  <td className="py-1 pr-2 text-right">
                    {row.goals} / {row.assists}
                  </td>
                )}
                <td className="py-1 text-right font-semibold text-slate-900">
                  {row.avgRating !== null ? formatDecimalPtBr(row.avgRating, 2) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
