import { useCallback, useEffect, useRef, useState } from "react";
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
import {
  AppShell,
  type AppErrorState,
  type AppTab,
  type CompareOrigin,
} from "./components/AppShell";
import { SquadAnalysisPage } from "./pages/SquadAnalysisPage";
import { ScoutingRadarPage } from "./pages/ScoutingRadarPage";
import { PlayerComparePage } from "./pages/PlayerComparePage";
import { ShortlistPage } from "./pages/ShortlistPage";

export function App() {
  const [clubs, setClubs] = useState<ClubSummary[]>([]);
  const [selectedClubId, setSelectedClubId] = useState<number>(1);
  const [analysis, setAnalysis] = useState<SquadAnalysisResponse | null>(null);
  const [shortlist, setShortlist] = useState<ShortlistItem[]>([]);
  const [activeTab, setActiveTab] = useState<AppTab>("squad");
  const [radarPosition, setRadarPosition] = useState<Position | "">("LAT");
  const [scoutingProfile, setScoutingProfile] = useState<ScoutingProfile>("BALANCED");
  const [comparePlayerId, setComparePlayerId] = useState<number | null>(null);
  const [compareOrigin, setCompareOrigin] = useState<CompareOrigin>("radar");
  const [error, setError] = useState<AppErrorState | null>(null);

  const [updatingShortlistId, setUpdatingShortlistId] = useState<number | null>(null);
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
      showToast(
        `Status de ${item.playerName} atualizado para ${SHORTLIST_STATUS_LABELS[nextStatus]}.`
      );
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
      showToast(`${item.playerName} removido da shortlist.`);
    } catch (err) {
      setError(toAppError(err));
    } finally {
      setUpdatingShortlistId(null);
    }
  }

  const selectedClubName =
    analysis?.club.name ?? clubs.find((c) => c.id === selectedClubId)?.name ?? "Clube";

  return (
    <AppShell
      clubs={clubs}
      selectedClubId={selectedClubId}
      onSelectClub={(clubId) => {
        setSelectedClubId(clubId);
        setActiveTab("squad");
      }}
      activeTab={activeTab}
      compareOrigin={compareOrigin}
      onNavigate={(tab) => setActiveTab(tab)}
      shortlistCount={shortlist.length}
      error={error}
      toast={toast}
    >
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
              : "Voltar para o Radar de Mercado"
          }
          onBack={() => setActiveTab(compareOrigin)}
          onShortlistChanged={() => loadClubContext(selectedClubId)}
          onNotify={showToast}
        />
      )}

      {activeTab === "shortlist" && (
        <ShortlistPage
          key={selectedClubId}
          clubName={selectedClubName}
          items={shortlist}
          updatingId={updatingShortlistId}
          onStatusChange={handleInlineStatusChange}
          onRemove={handleRemoveShortlistItem}
          onComparePlayer={(pid) => {
            setComparePlayerId(pid);
            setCompareOrigin("shortlist");
            setActiveTab("compare");
          }}
          onGoToRadar={() => setActiveTab("radar")}
        />
      )}
    </AppShell>
  );
}

export default App;
