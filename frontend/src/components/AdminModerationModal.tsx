import { useEffect, useState } from "react";
import { Check, ExternalLink, Loader2, ShieldCheck, X } from "lucide-react";
import { ApiError, scoutApi } from "../api/client";
import type { FreeAgentSuggestion } from "../types/scout";

interface Props {
  open: boolean;
  onClose: () => void;
  onApproved: () => void;
  onNotify: (message: string) => void;
}

export function AdminModerationModal({ open, onClose, onApproved, onNotify }: Props) {
  const [items, setItems] = useState<FreeAgentSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    scoutApi
      .listPendingFreeAgentSuggestions(controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) setItems(list);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err instanceof ApiError ? err.detail : "Erro ao carregar fila de moderação.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [open]);

  if (!open) return null;

  async function handleAction(id: number, action: "approve" | "reject") {
    setBusyId(id);
    setError(null);
    try {
      if (action === "approve") {
        await scoutApi.approveFreeAgentSuggestion(id);
        onNotify("Atleta aprovado e publicado como Sem clube!");
        onApproved();
      } else {
        await scoutApi.rejectFreeAgentSuggestion(id);
        onNotify("Sugestão recusada.");
      }
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Erro ao processar moderação.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-mod-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-in sm:animate-modal-in max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-t-2xl bg-white p-5 pb-safe shadow-2xl sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#D91E2A]" aria-hidden="true" />
            <div>
              <h2 id="admin-mod-title" className="text-base font-bold text-[#0B0D10]">
                Moderação · Atletas Sem Clube
              </h2>
              <p className="text-xs text-slate-500">
                Confira o link da fonte e aprove ou recuse com 1 clique.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {error && (
          <div role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="mt-4 space-y-3">
          {loading ? (
            <div className="flex items-center justify-center py-8 text-xs text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
              Carregando sugestões pendentes...
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-xl bg-slate-50 p-6 text-center text-xs text-slate-600">
              Nenhuma sugestão pendente no momento.
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className="space-y-2.5 rounded-xl bg-slate-50 p-3.5 ring-1 ring-black/[0.06]"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-[#0B0D10]">
                      {item.playerName}{" "}
                      <span className="rounded bg-[#0B0D10] px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {item.position}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Último clube: <strong>{item.lastClubName}</strong> · Enviado por{" "}
                      {item.submittedByName}
                    </p>
                    {item.notes && (
                      <p className="mt-1 text-xs italic text-slate-500">&ldquo;{item.notes}&rdquo;</p>
                    )}
                  </div>
                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-[#D91E2A] ring-1 ring-black/[0.08] hover:bg-red-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    Abrir fonte
                  </a>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => handleAction(item.id, "approve")}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Aprovar
                  </button>
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => handleAction(item.id, "reject")}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    Recusar
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
