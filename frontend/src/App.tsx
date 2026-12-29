import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { ApiError, scoutApi } from "./api/client";
import { AuthProvider, useAuth } from "./context/AuthContext";
import type {
  ClubSummary,
  Position,
  RadarSearchPreset,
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
import { NotFoundPage } from "./components/NotFoundPage";
import { OnboardingGuideModal } from "./components/OnboardingGuideModal";
import { PrivacyPolicyModal } from "./components/PrivacyPolicyModal";
import { CookieConsentBanner } from "./components/CookieConsentBanner";
import { SquadAnalysisPage } from "./pages/SquadAnalysisPage";
import type { ShortlistPrivatePatch } from "./pages/ShortlistPage";
import {
  getCookieConsent,
  initAnalyticsIfConsented,
  setCookieConsent,
  trackPageView,
  type CookieConsentStatus,
} from "./utils/analytics";

const ScoutingRadarPage = lazy(() =>
  import("./pages/ScoutingRadarPage").then((m) => ({ default: m.ScoutingRadarPage }))
);
const PlayerComparePage = lazy(() =>
  import("./pages/PlayerComparePage").then((m) => ({ default: m.PlayerComparePage }))
);
const HeadToHeadComparePage = lazy(() =>
  import("./pages/HeadToHeadComparePage").then((m) => ({ default: m.HeadToHeadComparePage }))
);
const ShortlistPage = lazy(() =>
  import("./pages/ShortlistPage").then((m) => ({ default: m.ShortlistPage }))
);

function PageLoadingSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="space-y-4 animate-pulse"
    >
      <div className="h-8 w-56 rounded-xl bg-slate-200/80" />
      <div className="h-4 w-80 max-w-full rounded-lg bg-slate-200/60" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="h-36 rounded-2xl bg-white ring-1 ring-black/[0.05]" />
        <div className="h-36 rounded-2xl bg-white ring-1 ring-black/[0.05]" />
        <div className="hidden h-36 rounded-2xl bg-white ring-1 ring-black/[0.05] lg:block" />
      </div>
      <span className="sr-only">Carregando seção...</span>
    </div>
  );
}

const VALID_TAB_PARAMS = new Set([
  "squad",
  "radar",
  "shortlist",
  "compare",
  "h2h",
  "head-to-head",
]);

function detectNotFoundRoute(): { isNotFound: boolean; invalidPath: string } {
  try {
    const pathname = window.location.pathname || "/";
    if (pathname !== "/" && pathname !== "/index.html") {
      return {
        isNotFound: true,
        invalidPath: `${pathname}${window.location.search}`,
      };
    }

    const params = new URLSearchParams(window.location.search);
    if (params.has("tab")) {
      const rawTab = params.get("tab")?.trim().toLowerCase() ?? "";
      if (!rawTab || !VALID_TAB_PARAMS.has(rawTab)) {
        return {
          isNotFound: true,
          invalidPath: `/?tab=${params.get("tab") ?? ""}`,
        };
      }
    }

    return { isNotFound: false, invalidPath: "" };
  } catch {
    return { isNotFound: false, invalidPath: "" };
  }
}

function toAppError(err: unknown): AppErrorState {
  if (err instanceof ApiError) {
    return { message: err.detail, isNetwork: err.isNetworkError };
  }
  return {
    message: err instanceof Error ? err.message : "Erro inesperado ao comunicar com a API.",
    isNetwork: false,
  };
}

const VALID_POSITIONS = new Set<Position>(["GOL", "ZAG", "LAT", "VOL", "MEI", "PON", "ATA"]);
const PAGE_GUIDE_STORAGE_PREFIX = "scoutcoral:page-guide-seen:v1:";

function hasSeenPageGuide(tab: AppTab): boolean {
  try {
    return window.localStorage.getItem(`${PAGE_GUIDE_STORAGE_PREFIX}${tab}`) === "1";
  } catch {
    return false;
  }
}

function markPageGuideSeen(tab: AppTab): void {
  try {
    window.localStorage.setItem(`${PAGE_GUIDE_STORAGE_PREFIX}${tab}`, "1");
  } catch {
    // Ignore storage errors in restricted contexts
  }
}
const VALID_PROFILES = new Set<ScoutingProfile>([
  "BALANCED",
  "WIN_NOW",
  "VALUE_MARKET",
  "YOUTH_UPSIDE",
]);

function parsePositiveInt(value: string | null): number | null {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function parsePositionParam(value: string | null): Position | "" {
  if (!value) return "";
  const upper = value.trim().toUpperCase() as Position;
  return VALID_POSITIONS.has(upper) ? upper : "";
}

function parseProfileParam(value: string | null): ScoutingProfile {
  if (!value) return "BALANCED";
  const upper = value.trim().toUpperCase() as ScoutingProfile;
  return VALID_PROFILES.has(upper) ? upper : "BALANCED";
}

function readInitialUrlState(): {
  tab: AppTab;
  compareId: number | null;
  comparePos: Position | "";
  h2hIds: [number, number] | null;
  profile: ScoutingProfile;
  radarPos: Position | "";
} {
  try {
    const params = new URLSearchParams(window.location.search);
    const rawTab = params.get("tab")?.trim().toLowerCase() ?? "";
    const compareId = parsePositiveInt(params.get("compareId"));
    const comparePos = parsePositionParam(params.get("comparePos"));
    const h2hA = parsePositiveInt(params.get("h2hA"));
    const h2hB = parsePositiveInt(params.get("h2hB"));
    const h2hIds: [number, number] | null = h2hA && h2hB ? [h2hA, h2hB] : null;
    const profile = parseProfileParam(params.get("profile"));
    const radarPos = parsePositionParam(params.get("pos"));

    let tab: AppTab = "squad";
    if (rawTab === "radar") {
      tab = "radar";
    } else if (rawTab === "shortlist") {
      tab = "shortlist";
    } else if (rawTab === "compare") {
      tab = compareId !== null ? "compare" : "radar";
    } else if (rawTab === "h2h" || rawTab === "head-to-head") {
      tab = h2hIds !== null ? "head-to-head" : "radar";
    } else if (rawTab === "squad") {
      tab = "squad";
    } else if (compareId !== null) {
      tab = "compare";
    } else if (
      params.has("scope") ||
      params.has("pos") ||
      params.has("q") ||
      params.has("sort") ||
      params.has("age") ||
      params.has("min") ||
      params.has("rating") ||
      params.has("realistic")
    ) {
      tab = "radar";
    }

    return { tab, compareId, comparePos, h2hIds, profile, radarPos };
  } catch {
    return {
      tab: "squad",
      compareId: null,
      comparePos: "",
      h2hIds: null,
      profile: "BALANCED",
      radarPos: "",
    };
  }
}

function AppContent() {
  const { user, isAuthenticated, logout, openAuthModal } = useAuth();
  const initialUrlStateRef = useRef<ReturnType<typeof readInitialUrlState> | null>(null);
  if (initialUrlStateRef.current === null) {
    initialUrlStateRef.current = readInitialUrlState();
  }
  const initialUrl = initialUrlStateRef.current;

  const [notFoundState, setNotFoundState] = useState<{
    isNotFound: boolean;
    invalidPath: string;
  }>(() => detectNotFoundRoute());
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState<boolean>(
    () => !detectNotFoundRoute().isNotFound && !hasSeenPageGuide(initialUrl.tab)
  );
  const [guideWelcomeName, setGuideWelcomeName] = useState<string | null>(null);
  const [cookieConsent, setCookieConsentState] = useState<CookieConsentStatus | null>(() =>
    getCookieConsent()
  );

  const [focusClub, setFocusClub] = useState<ClubSummary | null>(null);
  const [analysis, setAnalysis] = useState<SquadAnalysisResponse | null>(null);
  const [shortlist, setShortlist] = useState<ShortlistItem[]>([]);
  const [activeTab, setActiveTab] = useState<AppTab>(initialUrl.tab);
  const [radarPosition, setRadarPosition] = useState<Position | "">(initialUrl.radarPos);
  const [radarPreset, setRadarPreset] = useState<RadarSearchPreset | null>(null);
  const [scoutingProfile, setScoutingProfile] = useState<ScoutingProfile>(initialUrl.profile);
  const [comparePlayerId, setComparePlayerId] = useState<number | null>(initialUrl.compareId);
  const [comparePosition, setComparePosition] = useState<Position | "">(initialUrl.comparePos);
  const [headToHeadIds, setHeadToHeadIds] = useState<[number, number] | null>(initialUrl.h2hIds);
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

  // Initialize GA4 only if previously consented
  useEffect(() => {
    initAnalyticsIfConsented();
  }, []);

  // Track page view on tab change (no-op if not consented or GA ID not set)
  useEffect(() => {
    if (!notFoundState.isNotFound) {
      trackPageView(activeTab);
    }
  }, [activeTab, notFoundState.isNotFound]);

  // Keep 404 state in sync with browser back/forward navigation
  useEffect(() => {
    function handlePopState() {
      const next = detectNotFoundRoute();
      setNotFoundState(next);
      if (!next.isNotFound) {
        const parsed = readInitialUrlState();
        setActiveTab(parsed.tab);
      }
    }
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const handleConsentChange = useCallback(
    (status: CookieConsentStatus) => {
      setCookieConsent(status);
      setCookieConsentState(status);
      if (status === "accepted") {
        initAnalyticsIfConsented();
        trackPageView(activeTab);
      }
    },
    [activeTab]
  );

  const handleGoHomeFromNotFound = useCallback(() => {
    try {
      window.history.pushState(null, "", "/");
    } catch {
      // Ignore history API failures in restricted contexts
    }
    setNotFoundState({ isNotFound: false, invalidPath: "" });
    setActiveTab("squad");
  }, []);

  // Open page-specific guide on the first visit to each page
  useEffect(() => {
    if (notFoundState.isNotFound) return;
    if (!hasSeenPageGuide(activeTab)) {
      setGuideWelcomeName(null);
      setGuideOpen(true);
    }
  }, [activeTab, notFoundState.isNotFound]);

  // Sync active tab and comparison identifiers with URL query string, preserving Radar params
  useEffect(() => {
    if (notFoundState.isNotFound) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const tabParam = activeTab === "head-to-head" ? "h2h" : activeTab;
      params.set("tab", tabParam);

      if (activeTab === "compare" && comparePlayerId !== null) {
        params.set("compareId", String(comparePlayerId));
        if (comparePosition) {
          params.set("comparePos", comparePosition);
        } else {
          params.delete("comparePos");
        }
      } else {
        params.delete("compareId");
        if (activeTab !== "head-to-head") {
          params.delete("comparePos");
        }
      }

      if (activeTab === "head-to-head" && headToHeadIds !== null) {
        params.set("h2hA", String(headToHeadIds[0]));
        params.set("h2hB", String(headToHeadIds[1]));
        if (comparePosition) {
          params.set("comparePos", comparePosition);
        } else {
          params.delete("comparePos");
        }
      } else {
        params.delete("h2hA");
        params.delete("h2hB");
      }

      const nextQuery = params.toString();
      const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ""}${window.location.hash}`;
      const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (nextUrl !== currentUrl) {
        window.history.replaceState(null, "", nextUrl);
      }
    } catch {
      // Ignore history API failures in restricted contexts
    }
  }, [activeTab, comparePlayerId, comparePosition, headToHeadIds, notFoundState.isNotFound]);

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
        videoUrl: item.videoUrl ?? null,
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
      const nextVideoUrl =
        patch.videoUrl !== undefined ? patch.videoUrl : (item.videoUrl ?? null);

      const updated = await scoutApi.upsertShortlist({
        clubNeedId: item.clubNeedId,
        playerId: item.playerId,
        status: item.status,
        analystNotes: item.analystNotes ?? undefined,
        consultedSalaryRange: nextSalary,
        negotiationStage: nextStage,
        videoUrl: nextVideoUrl,
      });
      setShortlist((prev) => prev.map((row) => (row.id === item.id ? updated : row)));
      showToast(
        patch.videoUrl !== undefined
          ? nextVideoUrl
            ? `Link de vídeo de ${item.playerName} salvo.`
            : `Link de vídeo de ${item.playerName} removido.`
          : `Dados privados de ${item.playerName} salvos.`
      );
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

  if (notFoundState.isNotFound) {
    return (
      <>
        <NotFoundPage
          invalidPath={notFoundState.invalidPath}
          onGoHome={handleGoHomeFromNotFound}
        />
        <PrivacyPolicyModal
          open={privacyModalOpen}
          consentStatus={cookieConsent}
          onConsentChange={handleConsentChange}
          onClose={() => setPrivacyModalOpen(false)}
        />
        <CookieConsentBanner
          visible={cookieConsent === null}
          onAccept={() => handleConsentChange("accepted")}
          onReject={() => handleConsentChange("rejected")}
          onOpenPrivacy={() => setPrivacyModalOpen(true)}
        />
      </>
    );
  }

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
        onOpenGuide={() => {
          setGuideWelcomeName(null);
          setGuideOpen(true);
        }}
        onOpenPrivacy={() => setPrivacyModalOpen(true)}
        error={error}
        toast={toast}
      >
        {activeTab === "squad" && (
          analysis ? (
            <SquadAnalysisPage
              key={analysis.club.id}
              analysis={analysis}
              onExplorePosition={(pos) => {
                setRadarPreset(null);
                setRadarPosition(pos);
                setActiveTab("radar");
              }}
              onExploreRadarWithPreset={(preset) => {
                try {
                  const params = new URLSearchParams(window.location.search);
                  params.set("tab", "radar");
                  params.set("pos", preset.position);
                  if (preset.maxAge !== undefined) {
                    params.set("age", String(preset.maxAge));
                  }
                  if (preset.minMinutesPct !== undefined) {
                    params.set("min", String(preset.minMinutesPct));
                  }
                  const nextUrl = `${window.location.pathname}?${params.toString()}${window.location.hash}`;
                  window.history.replaceState(null, "", nextUrl);
                } catch {
                  // Ignore history API errors in restricted contexts
                }
                setRadarPreset({ ...preset });
                setRadarPosition(preset.position);
                setActiveTab("radar");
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

        <Suspense fallback={<PageLoadingSkeleton />}>
          {activeTab === "radar" && clubId !== null && (
            <ScoutingRadarPage
              clubId={clubId}
              clubBudgetTier={analysis?.club.budgetTier ?? focusClub?.budgetTier ?? 2}
              initialPosition={radarPosition}
              initialPreset={radarPreset}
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
        </Suspense>
      </AppShell>

      <AuthModal
        onSuccess={showToast}
        onAccountCreated={(createdUser) => {
          setGuideWelcomeName(createdUser.name);
          setGuideOpen(true);
        }}
      />
      <OnboardingGuideModal
        open={guideOpen}
        activeTab={activeTab}
        welcomeName={guideWelcomeName}
        isAuthenticated={isAuthenticated}
        onClose={() => {
          markPageGuideSeen(activeTab);
          setGuideOpen(false);
          setGuideWelcomeName(null);
        }}
        onOpenRegister={() => openAuthModal({ mode: "register" })}
      />
      <PrivacyPolicyModal
        open={privacyModalOpen}
        consentStatus={cookieConsent}
        onConsentChange={handleConsentChange}
        onClose={() => setPrivacyModalOpen(false)}
      />
      <CookieConsentBanner
        visible={cookieConsent === null}
        onAccept={() => handleConsentChange("accepted")}
        onReject={() => handleConsentChange("rejected")}
        onOpenPrivacy={() => setPrivacyModalOpen(true)}
      />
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
