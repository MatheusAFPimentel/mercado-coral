import { useState } from "react";
import { Bookmark, Compass, GitCompare, Lock, LogIn, Trash2 } from "lucide-react";
import type { ShortlistItem, ShortlistStatus } from "../types/scout";
import { SHORTLIST_STATUS_LABELS } from "../types/scout";
import { Card, MetricLabel } from "../components/UiPrimitives";
import { formatDecimalPtBr } from "../utils/modernKpis";
import { useAuth } from "../context/AuthContext";

interface Props {
  clubName: string;
  items: ShortlistItem[];
  updatingId: number | null;
  onStatusChange: (item: ShortlistItem, nextStatus: ShortlistStatus) => Promise<void>;
  onRemove: (item: ShortlistItem) => Promise<void>;
  onComparePlayer: (playerId: number) => void;
  onGoToRadar: () => void;
}

const FILTER_OPTIONS: Array<ShortlistStatus | "ALL"> = [
  "ALL",
  "SUGGESTED",
  "WATCHING",
  "CONTACTED",
  "DISCARDED",
];

const FILTER_LABELS: Record<ShortlistStatus | "ALL", string> = {
  ALL: "Todos",
  SUGGESTED: "Sugerido",
  WATCHING: "Observando",
  CONTACTED: "Contato",
  DISCARDED: "Descartado",
};

export function ShortlistPage({
  clubName,
  items,
  updatingId,
  onStatusChange,
  onRemove,
  onComparePlayer,
  onGoToRadar,
}: Props) {
  const { isAuthenticated, authLoading, openAuthModal } = useAuth();
  const [statusFilter, setStatusFilter] = useState<ShortlistStatus | "ALL">("ALL");
  const [confirmRemoveId, setConfirmRemoveId] = useState<number | null>(null);

  if (!authLoading && !isAuthenticated) {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Shortlist de Mercado — {clubName}
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Sua lista privada de alvos monitorados para o {clubName}.
          </p>
        </div>

        <Card className="p-8 sm:p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-base font-bold text-slate-900">
            Crie sua shortlist pessoal do {clubName}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            No modo <strong>Building in Public</strong>, cada torcedor ou analista tem sua própria
            shortlist privada com status e pareceres salvos. Entre ou crie uma conta gratuita para
            começar.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                openAuthModal({
                  mode: "login",
                  message: "Entre ou crie uma conta gratuita para acessar sua shortlist pessoal.",
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-red-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              Entrar / Criar conta
            </button>
            <button
              type="button"
              onClick={onGoToRadar}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              Explorar Radar de Mercado
            </button>
          </div>
        </Card>
      </div>
    );
  }

  const filteredItems =
    statusFilter === "ALL"
      ? items
      : items.filter((item) => item.status === statusFilter);

  const countByStatus = (st: ShortlistStatus | "ALL") =>
    st === "ALL" ? items.length : items.filter((item) => item.status === st).length;

  async function handleConfirmRemove(item: ShortlistItem) {
    await onRemove(item);
    setConfirmRemoveId(null);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Shortlist de Mercado — {clubName}
        </h1>
        <p className="mt-0.5 text-sm text-slate-600">
          Alvos monitorados e avaliados pelo departamento de futebol.
        </p>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <p className="text-xs font-medium text-slate-600">
            Filtrar por estágio ({filteredItems.length} de {items.length})
          </p>

          <div
            role="group"
            aria-label="Filtrar shortlist por status"
            className="flex flex-wrap items-center gap-1.5"
          >
            {FILTER_OPTIONS.map((st) => {
              const active = statusFilter === st;
              const count = countByStatus(st);
              return (
                <button
                  key={st}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                    active
                      ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  {FILTER_LABELS[st]}{" "}
                  <span className={active ? "text-slate-200" : "text-slate-600"}>
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {items.length === 0 ? (
          <div className="p-10 text-center">
            <Bookmark className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              Nenhum atleta salvo na shortlist
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Explore o Radar de Mercado e salve os candidatos mais aderentes para acompanhar aqui.
            </p>
            <button
              type="button"
              onClick={onGoToRadar}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              Ir para o Radar de Mercado
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm text-slate-600">
              Nenhum atleta na shortlist com o status selecionado.
            </p>
            <button
              type="button"
              onClick={() => setStatusFilter("ALL")}
              className="mt-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              Mostrar todos ({items.length})
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Atleta</th>
                  <th className="px-4 py-3">Posição</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">
                    <MetricLabel
                      label="FitScore"
                      tooltip="Nota de 0 a 100 de aderência ao clube considerando ritmo, desempenho na função e faixa etária."
                      align="right"
                    />
                  </th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Parecer</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {item.playerName}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-800">
                        {item.position}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-900">
                      {formatDecimalPtBr(item.fitScore, 1)}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Status de ${item.playerName}`}
                        disabled={updatingId === item.id}
                        value={item.status}
                        onChange={(e) =>
                          onStatusChange(item, e.target.value as ShortlistStatus)
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:opacity-50"
                      >
                        {(Object.keys(SHORTLIST_STATUS_LABELS) as ShortlistStatus[]).map(
                          (st) => (
                            <option key={st} value={st}>
                              {SHORTLIST_STATUS_LABELS[st]}
                            </option>
                          )
                        )}
                      </select>
                    </td>
                    <td className="max-w-xs px-4 py-3 text-xs text-slate-600">
                      {item.analystNotes || "—"}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onComparePlayer(item.playerId)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:border-slate-900 hover:text-slate-900 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                        >
                          <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
                          Comparar
                        </button>

                        {confirmRemoveId === item.id ? (
                          <>
                            <button
                              type="button"
                              disabled={updatingId === item.id}
                              onClick={() => handleConfirmRemove(item)}
                              className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              disabled={updatingId === item.id}
                              onClick={() => setConfirmRemoveId(null)}
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                            >
                              Cancelar
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            aria-label={`Remover ${item.playerName} da shortlist`}
                            onClick={() => setConfirmRemoveId(item.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                            title="Remover da shortlist"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
