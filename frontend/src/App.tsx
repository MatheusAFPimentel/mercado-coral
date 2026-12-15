import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bookmark,
  CheckCircle2,
  Compass,
  GitCompare,
  Shield,
  Trash2,
  Users,
} from "lucide-react";
import { ApiError, scoutApi } from "./api/client";
import type {
  ClubSummary,
  Position,
  ScoutingProfile,
  ShortlistItem,
  ShortlistStatus,
  SquadAnalysisResponse,
} from "./types/scout";
import { SHORTLIST_STATUS_LABELS } from "./types/scout";
import { SquadAnalysisPage } from "./pages/SquadAnalysisPage";
import { ScoutingRadarPage } from "./pages/ScoutingRadarPage";
import { PlayerComparePage } from "./pages/PlayerComparePage";
import { Card } from "./components/UiPrimitives";

type Tab = "squad" | "radar" | "compare" | "shortlist";
type CompareOrigin = "radar" | "shortlist";

interface AppErrorState {
  message: string;
  isNetwork: boolean;
}

export function App() {
  const [clubs, setClubs] = useState<ClubSummary[]>([]);
  const [selectedClubId, setSelectedClubId] = useState<number>(1);
  const [analysis, setAnalysis] = useState<SquadAnalysisResponse | null>(null);
  const [shortlist, setShortlist] = useState<ShortlistItem[]>([]);
  const [activeTab, setActiveTab] = useState<Tab>("squad");
  const [radarPosition, setRadarPosition] = useState<Position | "">("LAT");
  const [scoutingProfile, setScoutingProfile] = useState<ScoutingProfile>("BALANCED");
  const [comparePlayerId, setComparePlayerId] = useState<number | null>(null);
  const [compareOrigin, setCompareOrigin] = useState<CompareOrigin>("radar");
  const [error, setError] = useState<AppErrorState | null>(null);

  const [statusFilter, setStatusFilter] = useState<ShortlistStatus | "ALL">("ALL");
  const [updatingShortlistId, setUpdatingShortlistId] = useState<number | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const clubContextAbortRef = useRef<AbortController | null>(null);

  const showToast = useCallback((message: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast(message);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3000);
  }, []);

  const toAppError = (err: unknown): AppErrorState => {
    if (err instanceof ApiError) {
      return { message: err.detail, isNetwork: err.isNetworkError };
    }
    return {
      message: err instanceof Error ? err.message : "Erro inesperado ao comunicar com a API.",
      isNetwork: false,
    };
  };

  const loadClubContext = useCallback((clubId: number) => {
    clubContextAbortRef.current?.abort();
    const controller = new AbortController();
    clubContextAbortRef.current = controller;

    setError(null);
    Promise.all([
      scoutApi.getSquadAnalysis(clubId, controller.signal),
      scoutApi.listShortlist(clubId, controller.signal),
    ])
      .then(([squadRes, shortlistRes]) => {
        if (controller.signal.aborted) return;
        setAnalysis(squadRes);
        setShortlist(shortlistRes);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (!controller.signal.aborted) {
          setError(toAppError(err));
        }
      });
  }, []);

  useEffect(() => {
    return () => {
      clubContextAbortRef.current?.abort();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    scoutApi
      .listClubs()
      .then((list) => {
        setClubs(list);
        const santa = list.find((c) => c.shortName === "STA") ?? list[0];
        if (santa) {
          setSelectedClubId(santa.id);
        }
      })
      .catch((err: unknown) => setError(toAppError(err)));
  }, []);

  useEffect(() => {
    if (selectedClubId) {
      loadClubContext(selectedClubId);
    }
  }, [selectedClubId, loadClubContext]);

  async function handleInlineStatusChange(item: ShortlistItem, nextStatus: ShortlistStatus) {
    setUpdatingShortlistId(item.id);
    setError(null);
    try {
      const updated = await scoutApi.upsertShortlist({
        clubNeedId: item.clubNeedId,
        playerId: item.playerId,
        status: nextStatus,
        analystNotes: item.analystNotes ?? undefined,
      });
      setShortlist((prev) => prev.map((row) => (row.id === item.id ? updated : row)));
      showToast(`Status de ${item.playerName} atualizado para ${SHORTLIST_STATUS_LABELS[nextStatus]}.`);
    } catch (err) {
      setError(toAppError(err));
    } finally {
      setUpdatingShortlistId(null);
    }
  }

  async function handleRemoveShortlistItem(item: ShortlistItem) {
    setUpdatingShortlistId(item.id);
    setError(null);
    try {
      await scoutApi.deleteShortlistEntry(item.id, selectedClubId);
      setShortlist((prev) => prev.filter((row) => row.id !== item.id));
      setConfirmRemoveId(null);
      showToast(`${item.playerName} removido da shortlist.`);
    } catch (err) {
      setError(toAppError(err));
    } finally {
      setUpdatingShortlistId(null);
    }
  }

  const filteredShortlist =
    statusFilter === "ALL"
      ? shortlist
      : shortlist.filter((item) => item.status === statusFilter);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navigation (compact on mobile <= 15% viewport height) */}
      <header className="no-print sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-3 py-2 sm:gap-4 sm:px-6 sm:py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-600 text-white shadow-xs sm:h-9 sm:w-9">
              <Shield className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold tracking-tight text-slate-900 sm:text-base">
                  ScoutCoral
                </h1>
                <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                  MVP 2027
                </span>
              </div>
              <p className="hidden text-xs text-slate-500 sm:block">
                Recrutamento por dados · Pernambucano &amp; Série B
              </p>
            </div>
          </div>

          <div className="order-2 flex items-center gap-2 sm:order-3">
            <span className="hidden text-xs font-medium text-slate-500 md:inline">
              Clube-alvo:
            </span>
            <select
              aria-label="Clube-alvo"
              value={selectedClubId}
              onChange={(e) => {
                setSelectedClubId(Number(e.target.value));
                setConfirmRemoveId(null);
                setActiveTab("squad");
              }}
              className="max-w-[165px] truncate rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-red-600 focus:outline-none sm:max-w-none sm:px-3"
            >
              {clubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.state})
                </option>
              ))}
            </select>
          </div>

          <nav className="order-3 flex w-full items-center justify-between gap-1 rounded-xl bg-slate-100 p-1 sm:order-2 sm:w-auto">
            <button
              type="button"
              onClick={() => setActiveTab("squad")}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer sm:flex-none sm:px-3 ${
                activeTab === "squad"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Users className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">Elenco</span>
              <span className="hidden sm:inline">Raio-X do Elenco</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("radar")}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer sm:flex-none sm:px-3 ${
                activeTab === "radar" || (activeTab === "compare" && compareOrigin === "radar")
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Compass className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">Radar</span>
              <span className="hidden sm:inline">Radar de Contratações</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("shortlist")}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer sm:flex-none sm:px-3 ${
                activeTab === "shortlist" ||
                (activeTab === "compare" && compareOrigin === "shortlist")
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Bookmark className="h-3.5 w-3.5 shrink-0" />
              <span>Shortlist ({shortlist.length})</span>
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error.isNetwork
              ? "Não foi possível conectar ao servidor. Verifique se a API está rodando e tente novamente."
              : error.message}
          </div>
        )}

        {activeTab === "squad" && analysis && (
          <SquadAnalysisPage
            key={analysis.club.id}
            analysis={analysis}
            onExplorePosition={(pos) => {
              setRadarPosition(pos);
              setActiveTab("radar");
            }}
            onNeedsChanged={() => loadClubContext(selectedClubId)}
            onNotify={showToast}
          />
        )}

        {activeTab === "radar" && (
          <ScoutingRadarPage
            clubId={selectedClubId}
            clubBudgetTier={analysis?.club.budgetTier ?? 2}
            initialPosition={radarPosition}
            profile={scoutingProfile}
            onProfileChange={setScoutingProfile}
            configuredNeeds={analysis?.configuredNeeds ?? []}
            onComparePlayer={(pid) => {
              setComparePlayerId(pid);
              setCompareOrigin("radar");
              setActiveTab("compare");
            }}
            onShortlistChanged={() => loadClubContext(selectedClubId)}
            onNotify={showToast}
          />
        )}

        {activeTab === "compare" && comparePlayerId !== null && (
          <PlayerComparePage
            clubId={selectedClubId}
            playerId={comparePlayerId}
            profile={scoutingProfile}
            onProfileChange={setScoutingProfile}
            configuredNeeds={analysis?.configuredNeeds ?? []}
            backLabel={
              compareOrigin === "shortlist"
                ? "Voltar para a Shortlist"
                : "Voltar para o Radar de Contratações"
            }
            onBack={() => setActiveTab(compareOrigin)}
            onShortlistChanged={() => loadClubContext(selectedClubId)}
            onNotify={showToast}
          />
        )}

        {activeTab === "shortlist" && (
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Shortlist de Mercado — {analysis?.club.name}
                </h2>
                <p className="text-xs text-slate-500">
                  Alvos monitorados e avaliados pelo departamento de futebol.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(["ALL", "SUGGESTED", "WATCHING", "CONTACTED", "DISCARDED"] as const).map(
                  (st) => {
                    const label =
                      st === "ALL" ? "Todos" : SHORTLIST_STATUS_LABELS[st];
                    const active = statusFilter === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusFilter(st)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                          active
                            ? "bg-slate-900 text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            {filteredShortlist.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                {shortlist.length === 0
                  ? 'Nenhum atleta salvo ainda. Vá até o Radar de Contratações e clique em "Salvar na Shortlist".'
                  : "Nenhum atleta na shortlist com o status selecionado."}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Atleta</th>
                      <th className="px-4 py-3">Posição</th>
                      <th className="px-4 py-3 text-right">FitScore</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Parecer</th>
                      <th className="px-4 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredShortlist.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {item.playerName}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold">
                            {item.position}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-900">
                          {item.fitScore.toFixed(1)}
                        </td>
                        <td className="px-4 py-3">
                          <select
                            aria-label={`Status de ${item.playerName}`}
                            disabled={updatingShortlistId === item.id}
                            value={item.status}
                            onChange={(e) =>
                              handleInlineStatusChange(item, e.target.value as ShortlistStatus)
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 focus:border-red-600 focus:outline-none disabled:opacity-50"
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
                              onClick={() => {
                                setComparePlayerId(item.playerId);
                                setCompareOrigin("shortlist");
                                setActiveTab("compare");
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:border-slate-900 hover:text-slate-900 cursor-pointer"
                            >
                              <GitCompare className="h-3.5 w-3.5" />
                              Comparar
                            </button>

                            {confirmRemoveId === item.id ? (
                              <>
                                <button
                                  type="button"
                                  disabled={updatingShortlistId === item.id}
                                  onClick={() => handleRemoveShortlistItem(item)}
                                  className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveId(null)}
                                  className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                                >
                                  Cancelar
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveId(item.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                                title="Remover da shortlist"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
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
        )}
      </main>

      {/* Discreet Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export default App;
