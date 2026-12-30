import { useEffect, useState } from "react";
import { CheckCircle2, Clock, ExternalLink, Loader2, Send, X, XCircle } from "lucide-react";
import { ApiError, scoutApi } from "../api/client";
import type { FreeAgentSuggestion, Position } from "../types/scout";
import { POSITION_LABELS } from "../types/scout";

interface Props {
  open: boolean;
  onClose: () => void;
  onNotify: (message: string) => void;
}

const POSITIONS = Object.keys(POSITION_LABELS) as Position[];

export function SuggestFreeAgentModal({ open, onClose, onNotify }: Props) {
  const [playerName, setPlayerName] = useState("");
  const [position, setPosition] = useState<Position>("VOL");
  const [lastClubName, setLastClubName] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mine, setMine] = useState<FreeAgentSuggestion[]>([]);
  const [loadingMine, setLoadingMine] = useState(false);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoadingMine(true);
    scoutApi
      .listMyFreeAgentSuggestions(controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) setMine(list);
      })
      .catch(() => {
        // Ignore silent fetch errors
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingMine(false);
      });
    return () => controller.abort();
  }, [open]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const created = await scoutApi.submitFreeAgentSuggestion({
        playerName: playerName.trim(),
        position,
        lastClubName: lastClubName.trim(),
        sourceUrl: sourceUrl.trim(),
        notes: notes.trim() || undefined,
      });
      setMine((prev) => [created, ...prev]);
      setPlayerName("");
      setLastClubName("");
      setSourceUrl("");
      setNotes("");
      onNotify("Sugestão enviada para moderação!");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail);
      } else {
        setError(err instanceof Error ? err.message : "Erro ao enviar sugestão.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="suggest-fa-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-in sm:animate-modal-in max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 pb-safe shadow-2xl sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 id="suggest-fa-title" className="text-base font-bold text-[#0B0D10]">
              Sugerir atleta sem clube
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Envie um nome livre com link oficial/notícia para revisão (máx. 3 por dia).
            </p>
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

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          {error && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Nome do atleta *
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={140}
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="Ex.: Lucas Silva"
              className="min-h-[42px] w-full rounded-xl bg-slate-50 px-3 py-2 text-xs text-[#0B0D10] ring-1 ring-black/[0.08] focus:bg-white focus:outline-2 focus:outline-[#D91E2A]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Posição *
              </label>
              <select
                value={position}
                onChange={(e) => setPosition(e.target.value as Position)}
                className="min-h-[42px] w-full rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-[#0B0D10] ring-1 ring-black/[0.08]"
              >
                {POSITIONS.map((pos) => (
                  <option key={pos} value={pos}>
                    {pos} — {POSITION_LABELS[pos]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Último clube *
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={140}
                value={lastClubName}
                onChange={(e) => setLastClubName(e.target.value)}
                placeholder="Ex.: Guarani, CRB..."
                className="min-h-[42px] w-full rounded-xl bg-slate-50 px-3 py-2 text-xs text-[#0B0D10] ring-1 ring-black/[0.08] focus:bg-white focus:outline-2 focus:outline-[#D91E2A]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Link da fonte (https://) *
            </label>
            <input
              type="url"
              required
              maxLength={500}
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://ge.globo.com/..."
              className="min-h-[42px] w-full rounded-xl bg-slate-50 px-3 py-2 text-xs text-[#0B0D10] ring-1 ring-black/[0.08] focus:bg-white focus:outline-2 focus:outline-[#D91E2A]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Observação (opcional)
            </label>
            <input
              type="text"
              maxLength={240}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: Rescindiu amigavelmente na última semana"
              className="min-h-[42px] w-full rounded-xl bg-slate-50 px-3 py-2 text-xs text-[#0B0D10] ring-1 ring-black/[0.08] focus:bg-white focus:outline-2 focus:outline-[#D91E2A]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#D91E2A] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#B91C26] disabled:opacity-60 cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Enviando...
              </>
            ) : (
              <>
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                Enviar sugestão
              </>
            )}
          </button>
        </form>

        {/* User's own submissions */}
        <div className="mt-5 border-t border-slate-100 pt-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Suas sugestões recentes
          </p>
          {loadingMine ? (
            <p className="mt-2 text-xs text-slate-500">Carregando...</p>
          ) : mine.length === 0 ? (
            <p className="mt-1.5 text-xs text-slate-500">
              Você ainda não enviou nenhuma sugestão.
            </p>
          ) : (
            <div className="mt-2 space-y-2">
              {mine.slice(0, 5).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-[#0B0D10]">
                      {item.playerName} · {item.position}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      Último clube: {item.lastClubName}
                      {item.reviewNote ? ` · ${item.reviewNote}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <a
                      href={item.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Abrir fonte"
                      className="text-slate-400 hover:text-[#D91E2A]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                    {item.status === "APPROVED" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Aprovada
                      </span>
                    ) : item.status === "REJECTED" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                        <XCircle className="h-3 w-3" aria-hidden="true" />
                        Recusada
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        Em análise
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
