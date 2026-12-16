import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, scoutApi } from "./api/client";
import { AuthProvider, useAuth } from "./context/AuthContext";
import type {
  ClubSummary,
  Position,
  ScoutingProfile,
  ShortlistItem,
  ShortlistStatus,
  SquadAnalysisResponse,
} from "./types/scout";
import { SHORTLIST_STATUS_LABELS } from "./types/scout";
import {
  AppShell,
  type AppErrorState,
  type AppTab,
  type CompareOrigin,
} from "./components/AppShell";
import { AuthModal } from "./components/AuthModal";
import { SquadAnalysisPage } from "./pages/SquadAnalysisPage";
import { ScoutingRadarPage } from "./pages/ScoutingRadarPage";
import { PlayerComparePage } from "./pages/PlayerComparePage";
import { HeadToHeadComparePage } from "./pages/HeadToHeadComparePage";
import { ShortlistPage, type ShortlistPrivatePatch } from "./pages/ShortlistPage";

function toAppError(err: unknown): AppErrorState {
  if (err instanceof ApiError) {
    return { message: err.detail, isNetwork: err.isNetworkError };
  }
  return {
    message: err instanceof Error ? err.message : "Erro inesperado ao comunicar com a API.",
    isNetwork: false,
  };
}

function AppContent() {
  const { user, isAuthenticated, logout, openAuthModal } = useAuth();

  const [focusClub, setFocusClub] = useState<ClubSummary | null>(null);
  const [analysis, setAnalysis] = useState<SquadAnalysisResponse | null>(null);
  const [shortlist, setShortlist] = useState<ShortlistItem[]>([]);
  const [activeTab, setActiveTab] = useState<AppTab>("squad");
  const [radarPosition, setRadarPosition] = useState<Position | "">("");
  const [scoutingProfile, setScoutingProfile] = useState<ScoutingProfile>("BALANCED");
  const [comparePlayerId, setComparePlayerId] = useState<number | null>(null);
  const [comparePosition, setComparePosition] = useState<Position | "">("");
  const [headToHeadIds, setHeadToHeadIds] = useState<[number, number] | null>(null);
  const [compareOrigin, setCompareOrigin] = useState<CompareOrigin>("radar");
  const [error, setError] = useState<AppErrorState | null>(null);

  const [updatingShortlistId, setUpdatingShortlistId] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const squadAbortRef = useRef<AbortController | null>(null);
  const shortlistAbortRef = useRef<AbortController | null>(null);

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

  const loadSquadAnalysis = useCallback((clubId: number) => {
    squadAbortRef.current?.abort();
    const controller = new AbortController();
    squadAbortRef.current = controller;

    setError(null);
    scoutApi
      .getSquadAnalysis(clubId, controller.signal)
      .then((squadRes) => {
        if (!controller.signal.aborted) {
          setAnalysis(squadRes);
        }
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

  const loadShortlist = useCallback((clubId: number) => {
    shortlistAbortRef.current?.abort();
    const controller = new AbortController();
    shortlistAbortRef.current = controller;

    scoutApi
      .listShortlist(clubId, controller.signal)
      .then((shortlistRes) => {
        if (!controller.signal.aborted) {
          setShortlist(shortlistRes);
        }
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (err instanceof ApiError && err.status === 401) {
          setShortlist([]);
          return;
        }
        if (!controller.signal.aborted) {
          setError(toAppError(err));
        }
      });
  }, []);

  useEffect(() => {
    return () => {
      squadAbortRef.current?.abort();
      shortlistAbortRef.current?.abort();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Boot: load focus club (Santa Cruz FC)
  useEffect(() => {
    const controller = new AbortController();
    scoutApi
      .getFocusClub(controller.signal)
      .then((club) => {
        if (!controller.signal.aborted) {
          setFocusClub(club);
        }
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (!controller.signal.aborted) {
          setError(toAppError(err));
        }
      });
    return () => {
      controller.abort();
    };
  }, []);

  // Load public squad analysis when focus club is available
  useEffect(() => {
    if (focusClub) {
      loadSquadAnalysis(focusClub.id);
    }
  }, [focusClub, loadSquadAnalysis]);

  // Load private shortlist only when authenticated
  useEffect(() => {
    if (!focusClub) return;
    if (isAuthenticated) {
      loadShortlist(focusClub.id);
    } else {
      shortlistAbortRef.current?.abort();
      setShortlist([]);
    }
  }, [focusClub, isAuthenticated, loadShortlist]);

  function handleLogout() {
    logout();
    setShortlist([]);
    showToast("Você saiu da sua conta.");
  }

  function handleOpenHeadToHead(
    playerAId: number,
    playerBId: number,
    origin: CompareOrigin,
    position?: Position | ""
  ) {
    setHeadToHeadIds([playerAId, playerBId]);
    setComparePosition(position ?? "");
    setCompareOrigin(origin);
    setActiveTab("head-to-head");
  }

  async function handleInlineStatusChange(item: ShortlistItem, nextStatus: ShortlistStatus) {
    if (!isAuthenticated) {
      openAuthModal({
        message: "Entre ou crie uma conta gratuita para gerenciar sua shortlist pessoal.",
      });
      return;
    }
    setUpdatingShortlistId(item.id);
    setError(null);
    try {
      const updated = await scoutApi.upsertShortlist({
        clubNeedId: item.clubNeedId,
        playerId: item.playerId,
        status: nextStatus,
        analystNotes: item.analystNotes ?? undefined,
        consultedSalaryRange: item.consultedSalaryRange ?? null,
        negotiationStage: item.negotiationStage ?? null,
      });
      setShortlist((prev) => prev.map((row) => (row.id === item.id ? updated : row)));
      showToast(
        `Status de ${item.playerName} atualizado para ${SHORTLIST_STATUS_LABELS[nextStatus]}.`
      );
    } catch (err) {
      setError(toAppError(err));
    } finally {
      setUpdatingShortlistId(null);
    }
  }

  async function handleUpdateShortlistPrivateFields(
    item: ShortlistItem,
    patch: ShortlistPrivatePatch
  ) {
    if (!isAuthenticated) {
      openAuthModal({
        message: "Entre ou crie uma conta gratuita para gerenciar sua shortlist pessoal.",
      });
      return;
    }
    setUpdatingShortlistId(item.id);
    setError(null);
    try {
      const nextSalary =
        patch.consultedSalaryRange !== undefined
          ? patch.consultedSalaryRange
          : (item.consultedSalaryRange ?? null);
      const nextStage =
        patch.negotiationStage !== undefined
          ? patch.negotiationStage
          : (item.negotiationStage ?? null);

      const updated = await scoutApi.upsertShortlist({
        clubNeedId: item.clubNeedId,
        playerId: item.playerId,
        status: item.status,
        analystNotes: item.analystNotes ?? undefined,
        consultedSalaryRange: nextSalary,
        negotiationStage: nextStage,
      });
      setShortlist((prev) => prev.map((row) => (row.id === item.id ? updated : row)));
      showToast(`Dados privados de ${item.playerName} salvos.`);
    } catch (err) {
      setError(toAppError(err));
    } finally {
      setUpdatingShortlistId(null);
    }
  }

  async function handleRemoveShortlistItem(item: ShortlistItem) {
    if (!focusClub) return;
    if (!isAuthenticated) {
      openAuthModal({
        message: "Entre ou crie uma conta gratuita para gerenciar sua shortlist pessoal.",
      });
      return;
    }
    setUpdatingShortlistId(item.id);
    setError(null);
    try {
      await scoutApi.deleteShortlistEntry(item.id, focusClub.id);
      setShortlist((prev) => prev.filter((row) => row.id !== item.id));
      showToast(`${item.playerName} removido da shortlist.`);
    } catch (err) {
      setError(toAppError(err));
    } finally {
      setUpdatingShortlistId(null);
    }
  }

  const clubId = focusClub?.id ?? null;
  const clubName = analysis?.club.name ?? focusClub?.name ?? "Santa Cruz FC";

  const refreshClubData = useCallback(() => {
    if (!clubId) return;
    loadSquadAnalysis(clubId);
    if (isAuthenticated) {
      loadShortlist(clubId);
    }
  }, [clubId, isAuthenticated, loadSquadAnalysis, loadShortlist]);

  return (
    <>
      <AppShell
        focusClub={focusClub}
        activeTab={activeTab}
        compareOrigin={compareOrigin}
        onNavigate={(tab) => setActiveTab(tab)}
        shortlistCount={shortlist.length}
        user={user}
        onOpenAuth={() => openAuthModal({ mode: "login" })}
        onLogout={handleLogout}
        error={error}
        toast={toast}
      >
        {activeTab === "squad" && (
          analysis ? (
            <SquadAnalysisPage
              key={analysis.club.id}
              analysis={analysis}
              shortlist={shortlist}
              onExplorePosition={(pos) => {
                setRadarPosition(pos);
                setActiveTab("radar");
              }}
              onComparePlayer={(pid) => {
                setComparePlayerId(pid);
                setComparePosition("");
                setCompareOrigin("squad");
                setActiveTab("compare");
              }}
              onNeedsChanged={refreshClubData}
              onNotify={showToast}
            />
          ) : !error ? (
            <p className="text-sm text-slate-600">
              Carregando Raio-X do {clubName}...
            </p>
          ) : null
        )}

        {activeTab === "radar" && clubId !== null && (
          <ScoutingRadarPage
            clubId={clubId}
            clubBudgetTier={analysis?.club.budgetTier ?? focusClub?.budgetTier ?? 2}
            initialPosition={radarPosition}
            profile={scoutingProfile}
            onProfileChange={setScoutingProfile}
            configuredNeeds={analysis?.configuredNeeds ?? []}
            onComparePlayer={(pid, pos) => {
              setComparePlayerId(pid);
              setComparePosition(pos ?? "");
              setCompareOrigin("radar");
              setActiveTab("compare");
            }}
            onCompareHeadToHead={(aId, bId, pos) => handleOpenHeadToHead(aId, bId, "radar", pos)}
            onShortlistChanged={refreshClubData}
            onNotify={showToast}
          />
        )}

        {activeTab === "compare" && clubId !== null && comparePlayerId !== null && (
          <PlayerComparePage
            clubId={clubId}
            playerId={comparePlayerId}
            position={comparePosition}
            profile={scoutingProfile}
            onProfileChange={setScoutingProfile}
            configuredNeeds={analysis?.configuredNeeds ?? []}
            backLabel={
              compareOrigin === "shortlist"
                ? "Voltar para a Shortlist"
                : compareOrigin === "squad"
                  ? "Voltar para o Raio-X do Elenco"
                  : "Voltar para o Radar de Mercado"
            }
            onBack={() => setActiveTab(compareOrigin)}
            onShortlistChanged={refreshClubData}
            onNotify={showToast}
          />
        )}

        {activeTab === "head-to-head" && clubId !== null && headToHeadIds !== null && (
          <HeadToHeadComparePage
            clubId={clubId}
            playerAId={headToHeadIds[0]}
            playerBId={headToHeadIds[1]}
            position={comparePosition}
            profile={scoutingProfile}
            onProfileChange={setScoutingProfile}
            backLabel={
              compareOrigin === "shortlist"
                ? "Voltar para a Shortlist"
                : compareOrigin === "squad"
                  ? "Voltar para o Raio-X do Elenco"
                  : "Voltar para o Radar de Mercado"
            }
            onBack={() => setActiveTab(compareOrigin)}
            onOpenSingleCompare={(pid) => {
              setComparePlayerId(pid);
              setActiveTab("compare");
            }}
          />
        )}

        {activeTab === "shortlist" && (
          <ShortlistPage
            key={clubId ?? "santa-cruz"}
            clubName={clubName}
            items={shortlist}
            updatingId={updatingShortlistId}
            onStatusChange={handleInlineStatusChange}
            onUpdatePrivateFields={handleUpdateShortlistPrivateFields}
            onRemove={handleRemoveShortlistItem}
            onComparePlayer={(pid) => {
              setComparePlayerId(pid);
              setComparePosition("");
              setCompareOrigin("shortlist");
              setActiveTab("compare");
            }}
            onCompareHeadToHead={(aId, bId) => handleOpenHeadToHead(aId, bId, "shortlist", "")}
            onGoToRadar={() => setActiveTab("radar")}
            onNotify={showToast}
          />
        )}
      </AppShell>

      <AuthModal onSuccess={showToast} />
    </>
  );
}

export function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
