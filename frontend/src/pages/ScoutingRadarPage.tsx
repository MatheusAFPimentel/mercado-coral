import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  Database,
  GitCompare,
  Info,
  LayoutList,
  Link2,
  Loader2,
  RotateCcw,
  Scale,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { scoutApi } from "../api/client";
import { useAuth } from "../context/AuthContext";
import type {
  ClubNeed,
  MarketScope,
  Position,
  RadarSearchPreset,
  RadarSortBy,
  RecommendedPlayer,
  ScoutingProfile,
  ScoutingRecommendationResponse,
} from "../types/scout";
import {
  FOOT_LABELS,
  POSITION_LABELS,
  SCOUTING_PROFILE_META,
} from "../types/scout";
import {
  getPositionCardMetrics,
  type PositionCardMetricTone,
} from "../utils/modernKpis";
import {
  Card,
  FitScoreBadge,
  MedicalRiskBadge,
  MetricLabel,
  PlayerAvatar,
  RecentlyTransferredBadge,
  ShortlistBadge,
  SquadRoleBadge,
} from "../components/UiPrimitives";
import { RadarDiscoveryDeck } from "../components/RadarDiscoveryDeck";
import { ClubSearchCombobox } from "../components/ClubSearchCombobox";
import { PlayerQuickViewDrawer } from "../components/PlayerQuickViewDrawer";
import { SuggestFreeAgentModal } from "../components/SuggestFreeAgentModal";
import { AdminModerationModal } from "../components/AdminModerationModal";

interface Props {
  clubId: number;
  clubBudgetTier: number;
  initialPosition: Position | "";
  initialPreset?: RadarSearchPreset | null;
  profile: ScoutingProfile;
  onProfileChange: (profile: ScoutingProfile) => void;
  configuredNeeds: ClubNeed[];
  onComparePlayer: (playerId: number, position?: Position | "") => void;
  onCompareHeadToHead: (playerAId: number, playerBId: number, position?: Position | "") => void;
  onShortlistChanged: () => void;
  onNotify: (message: string) => void;
}

const PROFILES: ScoutingProfile[] = ["BALANCED", "WIN_NOW", "YOUTH_UPSIDE"];

const MARKET_SCOPES: Array<{ id: MarketScope; label: string }> = [
  { id: "ALL", label: "Todos" },
  { id: "SERIE_B", label: "Série B" },
  { id: "SERIE_A_LOAN", label: "Série A" },
  { id: "SERIE_C_STANDOUT", label: "Série C" },
  { id: "REGIONAL_2026", label: "Estaduais (SP/PE)" },
];

const VALID_MARKET_SCOPES = new Set<MarketScope>([
  "ALL",
  "SERIE_B",
  "SERIE_A_LOAN",
  "SERIE_C_STANDOUT",
  "REGIONAL_2026",
]);
const VALID_POSITIONS = new Set<Position>(["GOL", "ZAG", "LAT", "VOL", "MEI", "PON", "ATA"]);
const VALID_SORT_BY = new Set<RadarSortBy>([
  "FIT_SCORE",
  "FIT_SCORE_PURE",
  "AVG_RATING",
  "MINUTES",
  "GOAL_CONTRIBUTIONS",
  "YOUNGEST",
]);
const VALID_PROFILES = new Set<ScoutingProfile>([
  "BALANCED",
  "WIN_NOW",
  "VALUE_MARKET",
  "YOUTH_UPSIDE",
]);

const DEFAULT_MAX_AGE = 30;
const DEFAULT_MIN_MINUTES = 30;

function formatSyncDate(isoDate?: string | null): string {
  if (!isoDate) return "16/12/2026";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return "16/12/2026";
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function readInitialRadarUrlFilters(
  initialPosition: Position | "",
  initialPreset?: RadarSearchPreset | null
) {
  try {
    const params = new URLSearchParams(window.location.search);

    const rawScope = params.get("scope")?.trim().toUpperCase() as MarketScope | undefined;
    const marketScope: MarketScope =
      rawScope && VALID_MARKET_SCOPES.has(rawScope) ? rawScope : "ALL";

    const rawPos = params.get("pos")?.trim().toUpperCase() as Position | undefined;
    const urlPos: Position | "" = rawPos && VALID_POSITIONS.has(rawPos) ? rawPos : "";
    const position: Position | "" = initialPreset?.position || initialPosition || urlPos;

    const rawAge = params.get("age");
    const parsedAge = rawAge !== null ? Number(rawAge) : NaN;
    const hasUrlAge = Number.isInteger(parsedAge) && parsedAge >= 20 && parsedAge <= 45;
    const maxAge: number | undefined =
      initialPreset?.maxAge !== undefined
        ? initialPreset.maxAge
        : hasUrlAge
          ? parsedAge
          : undefined;

    const rawMin = params.get("min");
    const parsedMin = rawMin !== null ? Number(rawMin) : NaN;
    const hasUrlMin = Number.isInteger(parsedMin) && parsedMin >= 0 && parsedMin <= 80;
    const minMinutesPct: number | undefined =
      initialPreset?.minMinutesPct !== undefined
        ? initialPreset.minMinutesPct
        : hasUrlMin
          ? parsedMin
          : undefined;

    const rawRating = params.get("rating");
    const parsedRating = rawRating !== null ? Number(rawRating) : NaN;
    const minRating =
      Number.isFinite(parsedRating) && parsedRating >= 0 && parsedRating <= 10 ? parsedRating : 0;

    const rawSort = params.get("sort")?.trim().toUpperCase() as RadarSortBy | undefined;
    const sortBy: RadarSortBy =
      rawSort && VALID_SORT_BY.has(rawSort) ? rawSort : "FIT_SCORE";

    const rawRealistic = params.get("realistic")?.trim().toLowerCase();
    const realisticOnly = rawRealistic === "false" || rawRealistic === "0" ? false : true;

    const rawHideRecent = params.get("hideRecent")?.trim().toLowerCase();
    const hideRecentlyTransferred =
      rawHideRecent === "0" || rawHideRecent === "false" ? false : true;

    const rawQuery = params.get("q") ?? "";
    const search = rawQuery.trim().slice(0, 80);

    const rawClub = params.get("club") ?? "";
    const currentClubName = rawClub.trim().slice(0, 100);

    const rawMinAge = params.get("minAge");
    const parsedMinAge = rawMinAge !== null ? Number(rawMinAge) : NaN;
    const minAge =
      Number.isFinite(parsedMinAge) && parsedMinAge >= 16 && parsedMinAge <= 45
        ? parsedMinAge
        : undefined;

    const healthyOnly = params.get("healthy")?.trim().toLowerCase() === "true";

    const rawProfile = params.get("profile")?.trim().toUpperCase() as ScoutingProfile | undefined;
    const urlProfile: ScoutingProfile | null =
      rawProfile && VALID_PROFILES.has(rawProfile) ? rawProfile : null;

    const rawAvailability = params.get("availability")?.trim().toUpperCase();
    const freeAgentsOnly = rawAvailability === "FREE_AGENT";

    return {
      marketScope,
      position,
      minAge,
      maxAge,
      minMinutesPct,
      minRating,
      sortBy,
      realisticOnly,
      hideRecentlyTransferred,
      healthyOnly,
      freeAgentsOnly,
      currentClubName,
      search,
      urlProfile,
      hasUrlAge: hasUrlAge || initialPreset?.maxAge !== undefined,
      hasUrlMin: hasUrlMin || initialPreset?.minMinutesPct !== undefined,
    };
  } catch {
    return {
      marketScope: "ALL" as MarketScope,
      position: initialPreset?.position || initialPosition || ("" as Position | ""),
      minAge: undefined as number | undefined,
      maxAge: initialPreset?.maxAge ?? DEFAULT_MAX_AGE,
      minMinutesPct: initialPreset?.minMinutesPct ?? DEFAULT_MIN_MINUTES,
      minRating: 0,
      sortBy: "FIT_SCORE" as RadarSortBy,
      realisticOnly: true,
      hideRecentlyTransferred: true,
      healthyOnly: false,
      freeAgentsOnly: false,
      currentClubName: "",
      search: "",
      urlProfile: null as ScoutingProfile | null,
      hasUrlAge: false,
      hasUrlMin: false,
    };
  }
}

function getOpportunityTagClasses(tag: string): string {
  const normalized = tag.toLowerCase();
  if (
    normalized.includes("série c") ||
    normalized.includes("serie c") ||
    normalized.includes("2025")
  ) {
    return "bg-emerald-50/90 text-emerald-700 ring-emerald-600/15";
  }
  return "bg-indigo-50/90 text-indigo-700 ring-indigo-600/15";
}

const METRIC_DOT_TONE_CLASSES: Record<PositionCardMetricTone, string> = {
  emerald: "bg-emerald-500",
  slate: "bg-slate-400",
  amber: "bg-amber-500",
};

function formatInlineDelta(
  value: number | null,
  suffix: string,
  invertGood = false,
  decimals = 0
): { text: string; toneClass: string } | null {
  if (value === null || Math.abs(value) < 0.05) return null;
  const isPositive = value > 0;
  const isGood = invertGood ? !isPositive : isPositive;
  const sign = isPositive ? "+" : "";
  return {
    text: `${sign}${value.toFixed(decimals)}${suffix}`,
    toneClass: isGood ? "text-emerald-700 font-semibold" : "text-rose-600 font-semibold",
  };
}

export function ScoutingRadarPage({
  clubId,
  clubBudgetTier: _clubBudgetTier,
  initialPosition,
  initialPreset = null,
  profile,
  onProfileChange,
  configuredNeeds,
  onComparePlayer,
  onCompareHeadToHead,
  onShortlistChanged,
  onNotify,
}: Props) {
  const { isAuthenticated, user, openAuthModal } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [suggestModalOpen, setSuggestModalOpen] = useState(false);
  const [moderationModalOpen, setModerationModalOpen] = useState(false);
  const [reloadCounter, setReloadCounter] = useState(0);
  const initialUrlRef = useRef<ReturnType<typeof readInitialRadarUrlFilters> | null>(null);
  if (initialUrlRef.current === null) {
    initialUrlRef.current = readInitialRadarUrlFilters(initialPosition, initialPreset);
  }
  const initialUrl = initialUrlRef.current;

  const [marketScope, setMarketScope] = useState<MarketScope>(initialUrl.marketScope);
  const [position, setPosition] = useState<Position | "">(initialUrl.position);
  const [minAge, setMinAge] = useState<number | undefined>(initialUrl.minAge);
  const [maxAge, setMaxAge] = useState<number | undefined>(initialUrl.maxAge);
  const [minMinutesPct, setMinMinutesPct] = useState<number | undefined>(initialUrl.minMinutesPct);
  const [minRating, setMinRating] = useState<number>(initialUrl.minRating);
  const [sortBy, setSortBy] = useState<RadarSortBy>(initialUrl.sortBy);
  const [realisticOnly, setRealisticOnly] = useState<boolean>(initialUrl.realisticOnly);
  const [hideRecentlyTransferred, setHideRecentlyTransferred] = useState<boolean>(
    initialUrl.hideRecentlyTransferred
  );
  const [healthyOnly, setHealthyOnly] = useState<boolean>(initialUrl.healthyOnly);
  const [freeAgentsOnly, setFreeAgentsOnly] = useState<boolean>(initialUrl.freeAgentsOnly);
  const [currentClubName, setCurrentClubName] = useState<string>(initialUrl.currentClubName);
  const [searchInput, setSearchInput] = useState<string>(initialUrl.search);
  const [debouncedSearch, setDebouncedSearch] = useState<string>(initialUrl.search);
  const [viewMode, setViewMode] = useState<"list" | "discovery">("list");
  const [selectedForH2H, setSelectedForH2H] = useState<
    Array<{ playerId: number; name: string }>
  >([]);
  const [quickViewPlayerId, setQuickViewPlayerId] = useState<number | null>(null);

  const [page, setPage] = useState<number>(0);
  const [items, setItems] = useState<RecommendedPlayer[]>([]);
  const [data, setData] = useState<ScoutingRecommendationResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);

  // Sync profile from URL once on mount if present
  const syncedUrlProfileRef = useRef<boolean>(false);
  useEffect(() => {
    if (!syncedUrlProfileRef.current) {
      syncedUrlProfileRef.current = true;
      if (initialUrl.urlProfile && initialUrl.urlProfile !== profile) {
        onProfileChange(initialUrl.urlProfile);
      }
    }
  }, [initialUrl.urlProfile, onProfileChange, profile]);

  const lastSyncKeyRef = useRef<string>("");
  useEffect(() => {
    const presetKey = initialPreset
      ? `${initialPreset.position}:${initialPreset.maxAge ?? ""}:${initialPreset.minMinutesPct ?? ""}`
      : "";
    const syncKey = `${clubId}::${initialPosition}::${presetKey}`;
    if (lastSyncKeyRef.current === syncKey) {
      return;
    }

    if (initialPreset) {
      setPosition(initialPreset.position);
      if (initialPreset.maxAge !== undefined) {
        setMaxAge(initialPreset.maxAge);
      }
      if (initialPreset.minMinutesPct !== undefined) {
        setMinMinutesPct(initialPreset.minMinutesPct);
      }
      lastSyncKeyRef.current = syncKey;
      return;
    }

    if (initialPosition) {
      setPosition(initialPosition);
      const matchingNeed = configuredNeeds.find((n) => n.position === initialPosition);
      if (matchingNeed) {
        if (!initialUrl.hasUrlAge) {
          setMaxAge(matchingNeed.maxAge);
        }
        if (!initialUrl.hasUrlMin) {
          setMinMinutesPct(Number(matchingNeed.minMinutesPct));
        }
      }
    }

    if (configuredNeeds.length > 0) {
      lastSyncKeyRef.current = syncKey;
    }
  }, [
    clubId,
    initialPosition,
    initialPreset,
    configuredNeeds,
    initialUrl.hasUrlAge,
    initialUrl.hasUrlMin,
  ]);

  // Sync Radar filters with URL query parameters via history.replaceState (preserving tab & other params)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);

      if (marketScope !== "ALL") params.set("scope", marketScope);
      else params.delete("scope");

      if (position) params.set("pos", position);
      else params.delete("pos");

      if (profile !== "BALANCED") params.set("profile", profile);
      else params.delete("profile");

      if (maxAge !== undefined) params.set("age", String(maxAge));
      else params.delete("age");

      if (minMinutesPct !== undefined) params.set("min", String(minMinutesPct));
      else params.delete("min");

      if (minRating > 0) params.set("rating", String(minRating));
      else params.delete("rating");

      if (sortBy !== "FIT_SCORE") params.set("sort", sortBy);
      else params.delete("sort");

      if (debouncedSearch.length > 0) params.set("q", debouncedSearch);
      else params.delete("q");

      if (currentClubName.length > 0) params.set("club", currentClubName);
      else params.delete("club");

      if (minAge !== undefined) params.set("minAge", String(minAge));
      else params.delete("minAge");

      if (healthyOnly) params.set("healthy", "true");
      else params.delete("healthy");

      if (freeAgentsOnly) params.set("availability", "FREE_AGENT");
      else params.delete("availability");

      if (!realisticOnly) params.set("realistic", "false");
      else params.delete("realistic");

      if (!hideRecentlyTransferred) params.set("hideRecent", "0");
      else params.delete("hideRecent");

      const nextQuery = params.toString();
      const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ""}${window.location.hash}`;
      const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (nextUrl !== currentUrl) {
        window.history.replaceState(null, "", nextUrl);
      }
    } catch {
      // Ignore history API errors in restricted environments
    }
  }, [
    initialPosition,
    initialPreset,
    marketScope,
    position,
    profile,
    maxAge,
    minMinutesPct,
    minRating,
    sortBy,
    debouncedSearch,
    currentClubName,
    minAge,
    healthyOnly,
    realisticOnly,
    hideRecentlyTransferred,
  ]);

  useEffect(() => {
    const trimmed = searchInput.trim();
    const timer = window.setTimeout(() => {
      setDebouncedSearch(trimmed);
    }, 250);
    return () => {
      window.clearTimeout(timer);
    };
  }, [searchInput]);

  const filterKey = JSON.stringify([
    reloadCounter,
    clubId,
    position,
    minAge,
    maxAge,
    minMinutesPct,
    minRating,
    sortBy,
    profile,
    initialPosition,
    initialPreset,
    marketScope,
    currentClubName,
    debouncedSearch,
    realisticOnly,
    hideRecentlyTransferred,
    healthyOnly,
    freeAgentsOnly,
  ]);
  const prevFilterKeyRef = useRef<string>(filterKey);

  useEffect(() => {
    if (prevFilterKeyRef.current !== filterKey) {
      prevFilterKeyRef.current = filterKey;
      if (page !== 0) {
        setPage(0);
        return;
      }
    }

    const controller = new AbortController();
    const isLoadMore = page > 0;
    if (isLoadMore) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }
    setError(null);

    scoutApi
      .getRecommendations(
        {
          clubId,
          position,
          minAge,
          maxAge,
          minMinutesPct,
          minRating: minRating > 0 ? minRating : undefined,
          sortBy,
          profile,
          marketScope,
          availability: freeAgentsOnly ? "FREE_AGENT" : undefined,
          currentClubName: currentClubName || undefined,
          search: debouncedSearch || undefined,
          realisticOnly,
          hideRecentlyTransferred,
          healthyOnly,
          limit: 20,
          page,
        },
        controller.signal
      )
      .then((res) => {
        if (!controller.signal.aborted) {
          setData(res);
          if (isLoadMore) {
            setItems((prev) => {
              const seen = new Set(prev.map((p) => p.playerId));
              const appended = res.recommendations.filter((p) => !seen.has(p.playerId));
              return [...prev, ...appended];
            });
          } else {
            setItems(res.recommendations);
          }
        }
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Erro ao carregar recomendações.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          if (isLoadMore) {
            setLoadingMore(false);
          } else {
            setLoading(false);
          }
        }
      });

    return () => {
      controller.abort();
    };
  }, [
    filterKey,
    page,
    clubId,
    position,
    minAge,
    maxAge,
    minMinutesPct,
    minRating,
    sortBy,
    profile,
    initialPosition,
    initialPreset,
    marketScope,
    currentClubName,
    debouncedSearch,
    realisticOnly,
    hideRecentlyTransferred,
    healthyOnly,
    freeAgentsOnly,
  ]);

  function handleResetFilters() {
    setMarketScope("ALL");
    setPosition("");
    setCurrentClubName("");
    setMinAge(undefined);
    setMaxAge(undefined);
    setMinMinutesPct(undefined);
    setMinRating(0);
    setSortBy("FIT_SCORE");
    setRealisticOnly(true);
    setHideRecentlyTransferred(true);
    setHealthyOnly(false);
    setFreeAgentsOnly(false);
    setSearchInput("");
    setDebouncedSearch("");
    setPage(0);
    onProfileChange("BALANCED");
  }

  async function handleCopySearchLink() {
    const url = window.location.href;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = url;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      onNotify("Link da busca copiado!");
    } catch {
      onNotify("Não foi possível copiar o link automaticamente.");
    }
  }

  function handleOpenSuggestFreeAgent() {
    if (!isAuthenticated) {
      openAuthModal({
        message: "Entre ou crie uma conta gratuita para sugerir atletas sem clube.",
      });
      return;
    }
    setSuggestModalOpen(true);
  }

  function handleToggleH2H(player: RecommendedPlayer) {
    setSelectedForH2H((prev) => {
      const exists = prev.some((item) => item.playerId === player.playerId);
      if (exists) {
        return prev.filter((item) => item.playerId !== player.playerId);
      }
      if (prev.length >= 2) {
        onNotify("Máximo de 2 finalistas selecionados. Desmarque um atleta para trocar.");
        return prev;
      }
      return [...prev, { playerId: player.playerId, name: player.name }];
    });
  }

  async function handleSaveShortlist(candidate: RecommendedPlayer) {
    if (!isAuthenticated) {
      openAuthModal({
        message: "Entre ou crie uma conta gratuita para salvar sua shortlist pessoal.",
      });
      return;
    }
    setSavingId(candidate.playerId);
    setError(null);
    try {
      const matchingNeed = configuredNeeds.find((n) => n.position === candidate.primaryPosition);

      const saved = await scoutApi.upsertShortlist({
        clubNeedId: matchingNeed?.id,
        clubId,
        playerId: candidate.playerId,
        status: candidate.shortlistStatus ?? "WATCHING",
        analystNotes: "",
      });

      setItems((prev) =>
        prev.map((item) =>
          item.playerId === candidate.playerId
            ? { ...item, shortlistStatus: saved.status }
            : item
        )
      );
      setData((prev) =>
        prev
          ? {
              ...prev,
              recommendations: prev.recommendations.map((item) =>
                item.playerId === candidate.playerId
                  ? { ...item, shortlistStatus: saved.status }
                  : item
              ),
            }
          : prev
      );

      onShortlistChanged();
      onNotify(`${candidate.name} salvo na shortlist.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar shortlist");
    } finally {
      setSavingId(null);
    }
  }

  const quickViewPlayer =
    quickViewPlayerId !== null
      ? (items.find((item) => item.playerId === quickViewPlayerId) ?? null)
      : null;

  return (
    <div className="space-y-5">
      {/* Clean Page Title */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B0D10] sm:text-3xl">
            Radar de Mercado
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {data?.totalCandidatesEvaluated
              ? `${data.totalCandidatesEvaluated.toLocaleString("pt-BR")} atletas monitorados · Base oficial (${formatSyncDate(data.lastDataSyncDate)})`
              : "Pesquisa de mercado com dados oficiais"}
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopySearchLink}
          aria-label="Copiar link da busca"
          title="Copiar URL com os filtros atuais do Radar"
          className="inline-flex w-fit items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-black/[0.08] hover:bg-slate-50 hover:text-[#0B0D10] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
        >
          <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Copiar link
        </button>
      </div>

      {/* Mobile Compact Search + Filter Drawer Trigger (< md) */}
      <div className="space-y-2.5 md:hidden">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Buscar jogador por nome"
              maxLength={80}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Buscar jogador por nome..."
              className="min-h-[42px] w-full rounded-xl bg-white py-2 pr-8 pl-9 text-xs font-medium text-[#0B0D10] ring-1 ring-black/[0.08] placeholder:text-slate-400 focus-visible:ring-[#D91E2A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
            />
            {searchInput.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  setDebouncedSearch("");
                }}
                aria-label="Limpar busca por nome"
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {(() => {
            const activeCount =
              (marketScope !== "ALL" ? 1 : 0) +
              (position !== "" ? 1 : 0) +
              (currentClubName !== "" ? 1 : 0) +
              (profile !== "BALANCED" ? 1 : 0) +
              (sortBy !== "FIT_SCORE" ? 1 : 0) +
              (freeAgentsOnly ? 1 : 0);
            return (
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(true)}
                aria-label="Abrir filtros do Radar"
                className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-[#0B0D10] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-slate-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Filtros</span>
                {activeCount > 0 && (
                  <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#D91E2A] px-1 text-[10px] font-bold text-white tabular-nums">
                    {activeCount}
                  </span>
                )}
              </button>
            );
          })()}
        </div>

        {/* Active Filter Chips (Horizontal Scrollable) */}
        {(marketScope !== "ALL" ||
          position !== "" ||
          currentClubName !== "" ||
          profile !== "BALANCED" ||
          sortBy !== "FIT_SCORE" ||
          freeAgentsOnly) && (
          <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5">
            {freeAgentsOnly && (
              <button
                type="button"
                onClick={() => setFreeAgentsOnly(false)}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-600/20"
              >
                <span>Sem clube</span>
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
            {marketScope !== "ALL" && (
              <button
                type="button"
                onClick={() => setMarketScope("ALL")}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B0D10] ring-1 ring-black/[0.08]"
              >
                <span>{MARKET_SCOPES.find((s) => s.id === marketScope)?.label ?? marketScope}</span>
                <X className="h-3 w-3 text-slate-400" aria-hidden="true" />
              </button>
            )}
            {position !== "" && (
              <button
                type="button"
                onClick={() => setPosition("")}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B0D10] ring-1 ring-black/[0.08]"
              >
                <span>{position}</span>
                <X className="h-3 w-3 text-slate-400" aria-hidden="true" />
              </button>
            )}
            {currentClubName !== "" && (
              <button
                type="button"
                onClick={() => setCurrentClubName("")}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B0D10] ring-1 ring-black/[0.08]"
              >
                <span className="max-w-[120px] truncate">{currentClubName}</span>
                <X className="h-3 w-3 text-slate-400" aria-hidden="true" />
              </button>
            )}
            {profile !== "BALANCED" && (
              <button
                type="button"
                onClick={() => onProfileChange("BALANCED")}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-[#D91E2A] ring-1 ring-red-600/20"
              >
                <span>{SCOUTING_PROFILE_META[profile].shortLabel}</span>
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
            {sortBy !== "FIT_SCORE" && (
              <button
                type="button"
                onClick={() => setSortBy("FIT_SCORE")}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B0D10] ring-1 ring-black/[0.08]"
              >
                <span>Ord.: {sortBy}</span>
                <X className="h-3 w-3 text-slate-400" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Mobile Filter Bottom Sheet Drawer */}
      {mobileFiltersOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Filtros do Radar de Mercado"
          className="fixed inset-0 z-50 flex items-end bg-black/50 backdrop-blur-[2px] md:hidden"
          onClick={() => setMobileFiltersOpen(false)}
        >
          <div
            className="animate-sheet-in w-full max-h-[88vh] overflow-y-auto rounded-t-2xl bg-white p-4 pb-safe shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-[#0B0D10]">Filtros do Radar</h2>
                <p className="text-[11px] text-slate-500">
                  Combine competição, perfil, clube e posição
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                aria-label="Fechar filtros"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Competição
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {MARKET_SCOPES.map((scope) => {
                    const active = marketScope === scope.id;
                    return (
                      <button
                        key={scope.id}
                        type="button"
                        onClick={() => setMarketScope(scope.id)}
                        className={`rounded-xl px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                          active
                            ? "bg-[#0B0D10] text-white"
                            : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        }`}
                      >
                        {scope.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Critério de busca
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {PROFILES.map((p) => {
                    const meta = SCOUTING_PROFILE_META[p];
                    const active = profile === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => onProfileChange(p)}
                        className={`rounded-xl px-2 py-2 text-center text-xs font-semibold transition cursor-pointer ${
                          active
                            ? "bg-[#D91E2A] text-white"
                            : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        }`}
                      >
                        {meta.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Posição
                </label>
                <select
                  aria-label="Posição buscada"
                  value={position}
                  onChange={(e) => setPosition(e.target.value as Position | "")}
                  className="min-h-[42px] w-full rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-[#0B0D10] ring-1 ring-black/[0.08]"
                >
                  <option value="">Todas posições</option>
                  {(Object.keys(POSITION_LABELS) as Position[]).map((pos) => (
                    <option key={pos} value={pos}>
                      {pos} — {POSITION_LABELS[pos]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Clube atual
                </label>
                <ClubSearchCombobox
                  clubs={data?.availableClubs ?? []}
                  value={currentClubName}
                  onChange={setCurrentClubName}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Ordenar por
                </label>
                <select
                  aria-label="Ordenar resultados por"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as RadarSortBy)}
                  className="min-h-[42px] w-full rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-[#0B0D10] ring-1 ring-black/[0.08]"
                >
                  <option value="FIT_SCORE">Relevância (liga + Fit)</option>
                  <option value="FIT_SCORE_PURE">Encaixe puro</option>
                  <option value="AVG_RATING">Maior Nota</option>
                  <option value="MINUTES">Minutagem</option>
                  <option value="GOAL_CONTRIBUTIONS">G + A</option>
                  <option value="YOUNGEST">Mais Jovem</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Situação contratual
                </label>
                <button
                  type="button"
                  aria-pressed={freeAgentsOnly}
                  onClick={() => {
                setFreeAgentsOnly((prev) => {
                  const next = !prev;
                  if (next) setCurrentClubName("");
                  return next;
                });
              }}
                  className={`flex min-h-[42px] w-full items-center justify-between rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                    freeAgentsOnly
                      ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-600/30"
                      : "bg-slate-50 text-slate-700 ring-1 ring-black/[0.08] hover:bg-slate-100"
                  }`}
                >
                  <span>Apenas atletas sem clube (livres)</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      freeAgentsOnly ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {freeAgentsOnly ? "Ativo" : "Off"}
                  </span>
                </button>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => {
                  handleResetFilters();
                  setMobileFiltersOpen(false);
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Limpar
              </button>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-[#D91E2A] px-4 py-2 text-xs font-bold text-white hover:bg-[#B91C26] cursor-pointer"
              >
                Ver resultados
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Desktop Scope + Profile + Toolbar (md+) */}
      <div className="hidden space-y-3 md:block">
      {/* Scope + Compact Profile Row (1 Clean Line) */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="group"
          aria-label="Escopo de mercado"
          className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-200/60 p-1"
        >
          {MARKET_SCOPES.map((scope) => {
            const active = marketScope === scope.id;
            return (
              <button
                key={scope.id}
                type="button"
                onClick={() => {
                  setMarketScope(scope.id);
                }}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] ${
                  active
                    ? "bg-white text-[#0B0D10] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                    : "text-slate-600 hover:text-[#0B0D10]"
                }`}
              >
                {active && (
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#D91E2A]"
                    aria-hidden="true"
                  />
                )}
                {scope.label}
              </button>
            );
          })}
        </div>

        {/* Compact FitScore Profile Selector */}
        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label="Critério de busca do Radar"
            className="inline-flex rounded-xl bg-slate-200/60 p-1"
          >
            {PROFILES.map((p) => {
              const meta = SCOUTING_PROFILE_META[p];
              const active = profile === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => onProfileChange(p)}
                  aria-pressed={active}
                  title={`${meta.shortLabel}: ${meta.weightsLabel}`}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] ${
                    active
                      ? "bg-white text-[#0B0D10] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                      : "text-slate-600 hover:text-[#0B0D10]"
                  }`}
                >
                  {active && (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#D91E2A]" aria-hidden="true" />
                  )}
                  {meta.shortLabel}
                </button>
              );
            })}
          </div>
          <span
            title={SCOUTING_PROFILE_META[profile].weightsLabel}
            className="hidden sm:inline-flex items-center text-slate-400 hover:text-slate-600 cursor-help"
          >
            <Info className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </div>
      </div>

      {/* Protagonist Toolbar (Search by Name + Current Club + Position + Sort + More Filters) */}
      <Card className="p-3.5 sm:p-4">
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12 md:items-center">
          {/* 1. Search by Player Name (Protagonist) */}
          <div className="relative md:col-span-3">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Buscar jogador por nome"
              maxLength={80}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Buscar jogador por nome..."
              className="w-full rounded-xl bg-slate-50/80 py-2 pr-8 pl-9 text-xs font-medium text-[#0B0D10] ring-1 ring-black/[0.08] placeholder:text-slate-400 focus:bg-white focus-visible:ring-[#D91E2A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
            />
            {searchInput.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  setDebouncedSearch("");
                }}
                aria-label="Limpar busca por nome"
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* 2. Filter by Current Club (Searchable Combobox) */}
          <div className="md:col-span-3">
            <ClubSearchCombobox
              clubs={data?.availableClubs ?? []}
              value={currentClubName}
              onChange={setCurrentClubName}
            />
          </div>

          {/* 3. Position */}
          <div className="md:col-span-2">
            <select
              aria-label="Posição buscada"
              value={position}
              onChange={(e) => setPosition(e.target.value as Position | "")}
              className="w-full rounded-xl bg-slate-50/80 px-3 py-2 text-xs font-semibold text-[#0B0D10] ring-1 ring-black/[0.08] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
            >
              <option value="">Todas posições</option>
              {(Object.keys(POSITION_LABELS) as Position[]).map((pos) => (
                <option key={pos} value={pos}>
                  {pos} — {POSITION_LABELS[pos]}
                </option>
              ))}
            </select>
          </div>

          {/* 4. Sort By (Direct in Toolbar) */}
          <div className="md:col-span-2">
            <select
              aria-label="Ordenar resultados por"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as RadarSortBy)}
              className="h-9 w-full truncate rounded-xl bg-slate-50/80 px-3 py-2 text-xs font-semibold text-[#0B0D10] ring-1 ring-black/[0.08] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
            >
              <option value="FIT_SCORE">Ord.: Relevância</option>
              <option value="FIT_SCORE_PURE">Ord.: Encaixe puro</option>
              <option value="AVG_RATING">Ord.: Maior Nota</option>
              <option value="MINUTES">Ord.: Minutagem</option>
              <option value="GOAL_CONTRIBUTIONS">Ord.: G + A</option>
              <option value="YOUNGEST">Ord.: Mais Jovem</option>
            </select>
          </div>

          {/* 5. Sem clube + Limpar */}
          <div className="flex items-center justify-end gap-1.5 md:col-span-2">
            <button
              type="button"
              aria-pressed={freeAgentsOnly}
              onClick={() => {
                setFreeAgentsOnly((prev) => {
                  const next = !prev;
                  if (next) setCurrentClubName("");
                  return next;
                });
              }}
              title="Filtrar apenas atletas sem clube (pode haver atraso na atualização da base)"
              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-2.5 py-2 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] ${
                freeAgentsOnly
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200/70 hover:text-[#0B0D10]"
              }`}
            >
              Sem clube
            </button>
            <button
              type="button"
              onClick={handleResetFilters}
              title="Limpar todos os filtros"
              aria-label="Limpar filtros"
              className="inline-flex items-center justify-center rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200/70 hover:text-[#0B0D10] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </Card>
      </div>

      {freeAgentsOnly && (
        <div
          role="note"
          aria-label="Aviso sobre precisão dos dados de atletas sem clube"
          className="flex flex-col gap-2.5 rounded-xl border border-amber-200/90 bg-amber-50/80 px-3.5 py-3 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <p className="leading-relaxed">
              <strong>Sobre atletas sem clube:</strong> a informação de vínculo livre depende das
              atualizações da base oficial e pode apresentar atraso em relação a
              rescisões ou contratações recentes.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleOpenSuggestFreeAgent}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#0B0D10] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#D91E2A] cursor-pointer"
            >
              Sugerir atleta sem clube
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setModerationModalOpen(true)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-[#0B0D10] ring-1 ring-black/[0.1] transition hover:bg-slate-100 cursor-pointer"
              >
                Moderar sugestões
              </button>
            )}
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* Results Count + Lista | Gráfico Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <p className="text-sm text-slate-600 tabular-nums">
            {loading
              ? "Calculando encaixe..."
              : data
                ? `Mostrando ${items.length} de ${
                    typeof data.totalMatched === "number" ? data.totalMatched : items.length
                  } ${
                    (typeof data.totalMatched === "number" ? data.totalMatched : items.length) === 1
                      ? "atleta encontrado"
                      : "atletas encontrados"
                  } · Critério: ${SCOUTING_PROFILE_META[data.profile].label}`
                : ""}
          </p>
          {sortBy === "FIT_SCORE" && (
            <p className="text-[11px] text-slate-500">
              Ordenado por peso da liga (Série B → Série A → Série C → Estaduais SP/PE) e Encaixe · use{" "}
              <button
                type="button"
                onClick={() => setSortBy("FIT_SCORE_PURE")}
                className="font-semibold text-[#D91E2A] underline-offset-2 hover:underline cursor-pointer"
              >
                Encaixe puro
              </button>{" "}
              para ranking geral sem filtro de liga.
            </p>
          )}
          {((maxAge !== undefined && maxAge < 40) || (minMinutesPct !== undefined && minMinutesPct > 0)) && (
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {maxAge !== undefined && maxAge < 40 && (
                <button
                  type="button"
                  onClick={() => setMaxAge(undefined)}
                  className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                >
                  Idade &le; {maxAge} anos ×
                </button>
              )}
              {minMinutesPct !== undefined && minMinutesPct > 0 && (
                <button
                  type="button"
                  onClick={() => setMinMinutesPct(undefined)}
                  className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                >
                  Minutagem &ge; {minMinutesPct}% ×
                </button>
              )}
            </div>
          )}
        </div>

        <div
          role="group"
          aria-label="Modo de visualização dos resultados"
          className="inline-flex rounded-xl bg-slate-200/60 p-1"
        >
          <button
            type="button"
            aria-pressed={viewMode === "list"}
            onClick={() => setViewMode("list")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] ${
              viewMode === "list"
                ? "bg-white text-[#0B0D10] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                : "text-slate-600 hover:text-[#0B0D10]"
            }`}
          >
            <LayoutList className="h-3.5 w-3.5" aria-hidden="true" />
            Lista
          </button>
          <button
            type="button"
            aria-pressed={viewMode === "discovery"}
            onClick={() => setViewMode("discovery")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] ${
              viewMode === "discovery"
                ? "bg-white text-[#0B0D10] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                : "text-slate-600 hover:text-[#0B0D10]"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-[#D91E2A]" aria-hidden="true" />
            Descoberta
          </button>
        </div>
      </div>

      {/* Empty State */}
      {!loading && data && items.length === 0 && (
        data.totalCandidatesEvaluated === 0 &&
        !debouncedSearch &&
        !currentClubName &&
        !position &&
        !freeAgentsOnly &&
        marketScope === "ALL" ? (
          <Card className="p-8 sm:p-10 text-center">
            <Database className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              Nenhum atleta de mercado sincronizado ainda
            </h2>
            <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-600">
              No Mercado Coral nenhum dado fictício é exibido. Os atletas de outros clubes e suas
              estatísticas oficiais aparecerão aqui assim que a base da temporada for sincronizada.
            </p>
          </Card>
        ) : (
          <Card className="p-10 text-center">
            <Search className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              Nenhum candidato passou nos filtros atuais
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {freeAgentsOnly
                ? "Nenhum atleta marcado como livre (sem clube) foi encontrado na base atual para esses filtros. Como a atualização de rescisões na API pública pode demorar, tente desativar o filtro Sem clube para ver todo o mercado."
                : "Nenhum atleta encontrado para a combinação atual de liga, clube, posição ou busca. Tente trocar a liga ou limpar os filtros para visualizar mais opções."}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-600 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Limpar filtros
              </button>
            </div>
          </Card>
        )
      )}

      {/* Modo Descoberta (1 jogador por vez) */}
      {!loading && data && items.length > 0 && viewMode === "discovery" && (
        <RadarDiscoveryDeck
          players={items}
          totalMatched={typeof data.totalMatched === "number" ? data.totalMatched : items.length}
          hasMore={data.hasMore}
          loadingMore={loadingMore}
          savingId={savingId}
          onLoadMore={() => setPage((prev) => prev + 1)}
          onOpenQuickView={(pid) => setQuickViewPlayerId(pid)}
          onComparePlayer={(pid) => onComparePlayer(pid, position)}
          onCompareHeadToHead={(aId, bId) => onCompareHeadToHead(aId, bId, position)}
          onSaveShortlist={handleSaveShortlist}
        />
      )}

      {/* Clean Modern Scouting Cards (FotMob / SciSports / Linear) */}
      {viewMode === "list" && (
      <div className="grid min-w-0 gap-3.5">
        {items.map((player, index) => {
          const matchedViaSecondary =
            Boolean(position) &&
            player.primaryPosition !== position &&
            player.secondaryPosition === position;

          const contractPill =
            player.availabilityStatus === "FREE_AGENT"
              ? "Livre"
              : player.preContractEligible
                ? player.contractMonthsRemaining !== null
                  ? `Pré-Contrato (${player.contractMonthsRemaining}m)`
                  : "Pré-Contrato"
                : null;

          const keyMetrics = getPositionCardMetrics(player).slice(0, 3);
          const isSelectedH2H = selectedForH2H.some(
            (item) => item.playerId === player.playerId
          );

          const deltaMin = formatInlineDelta(player.deltaMinutesPct, "% min");
          const deltaAge = formatInlineDelta(player.deltaAge, " anos", true);
          const inlineDeltas = [deltaMin, deltaAge].filter(
            (d): d is { text: string; toneClass: string } => d !== null
          );

          return (
            <Card
              key={player.playerId}
              className="min-w-0 overflow-hidden p-4 sm:p-5 transition-[box-shadow,ring-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:ring-black/[0.11] hover:shadow-[0_4px_14px_rgba(0,0,0,0.04)]"
            >
              <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_285px_276px] lg:items-center">
                {/* Left Column: Rank + Circular Avatar + Name + Subtitle + 1-Line Verdict + Discreet Badges */}
                <div className="flex min-w-0 items-start gap-3.5">
                  <div className="flex shrink-0 items-center gap-2 pt-0.5">
                    <span className="w-6 text-right text-xs font-bold tabular-nums text-slate-400">
                      #{index + 1}
                    </span>
                    <PlayerAvatar
                      photoUrl={player.photoUrl}
                      name={player.name}
                      position={player.primaryPosition}
                      positionTitle={
                        matchedViaSecondary
                          ? `${player.primaryPosition} → atua como ${player.secondaryPosition}`
                          : POSITION_LABELS[player.primaryPosition]
                      }
                      size="md"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-[15px] font-bold tracking-tight text-[#0B0D10] sm:text-base">
                        <button
                          type="button"
                          onClick={() => setQuickViewPlayerId(player.playerId)}
                          title={`Abrir resumo rápido de ${player.name}`}
                          className="text-left transition hover:text-[#D91E2A] hover:underline underline-offset-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] rounded"
                        >
                          {player.name}
                        </button>
                      </h2>
                      <SquadRoleBadge role={player.squadRoleTag} />
                      {(player.injuryCountRecent ?? 0) >= 2 ? (
                        <MedicalRiskBadge
                          injuryCountRecent={player.injuryCountRecent}
                          lastInjuryReason={player.lastInjuryReason}
                          lastInjuryDate={player.lastInjuryDate}
                        />
                      ) : player.opportunityTag ? (
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${getOpportunityTagClasses(
                            player.opportunityTag
                          )}`}
                        >
                          {player.opportunityTag}
                        </span>
                      ) : player.recentlyTransferred ? (
                        <RecentlyTransferredBadge
                          recentlyTransferred={player.recentlyTransferred}
                          club={player.lastTransferClub}
                          date={player.lastTransferDate}
                          note={player.lastTransferNote}
                        />
                      ) : contractPill ? (
                        <span className="inline-flex items-center rounded-full bg-emerald-50/90 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/15">
                          {contractPill}
                        </span>
                      ) : (
                        <ShortlistBadge status={player.shortlistStatus} />
                      )}
                    </div>

                    {/* Clean Metadata Subtitle */}
                    <p className="mt-1 truncate text-xs text-slate-500 tabular-nums">
                      <span className="font-semibold text-slate-700">
                        {player.currentClubName}
                      </span>
                      {" · "}
                      {player.seasonYear
                        ? `${player.competitionName} ${player.seasonYear}`
                        : player.competitionName}
                      {" · "}
                      {player.age !== null ? `${player.age} anos` : "Idade n/d"}
                      {player.preferredFoot ? ` · ${FOOT_LABELS[player.preferredFoot]}` : ""}
                      {player.hasOfficialStats &&
                      player.matchesPlayed !== null &&
                      player.totalMinutes !== null
                        ? ` · ${player.matchesPlayed}J (${player.totalMinutes.toLocaleString("pt-BR")}')`
                        : ""}
                    </p>

                    {/* Clean 1-Line Verdict (no red-bordered box) */}
                    {player.breakdown.explanation && (
                      <p
                        title={player.breakdown.explanation}
                        className="mt-1.5 line-clamp-1 text-xs text-slate-600"
                      >
                        {player.breakdown.explanation}
                      </p>
                    )}
                  </div>
                </div>

                {/* Center Column: 3 Open Inline Key Metrics (no bordered boxes) */}
                <div className="grid min-w-0 grid-cols-3 divide-x divide-slate-100 border-t border-slate-100 pt-3 lg:border-t-0 lg:border-l lg:border-slate-100 lg:pt-0 lg:pl-2">
                  {keyMetrics.map((metric) => (
                    <div
                      key={metric.label}
                      title={metric.tooltip}
                      className="flex min-w-0 flex-col justify-center px-2 first:pl-0 sm:px-2.5 lg:first:pl-3"
                    >
                      <MetricLabel
                        label={metric.label}
                        tooltip={metric.tooltip}
                        className="max-w-full text-[11px] font-medium text-slate-500"
                      />
                      <span className="mt-0.5 text-[15px] font-bold tabular-nums tracking-tight text-[#0B0D10]">
                        {metric.value}
                      </span>
                      <span className="mt-0.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 truncate">
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${METRIC_DOT_TONE_CLASSES[metric.tone]}`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{metric.subtext}</span>
                      </span>
                    </div>
                  ))}
                </div>

                {/* Right Column: Circular FitScore + 1 Primary CTA + 3 Compact Ghost Actions */}
                <div className="flex min-w-0 items-center justify-between gap-2.5 border-t border-slate-100 pt-3 lg:border-t-0 lg:border-l lg:border-slate-100 lg:pt-0 lg:pl-3">
                  <div className="flex flex-col items-center">
                    <FitScoreBadge
                      score={player.fitScore}
                      label="Encaixe"
                      tooltip="Nota de 0 a 100 que combina ritmo em campo, produção na função e faixa etária para o perfil escolhido."
                    />
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => onComparePlayer(player.playerId, position)}
                      className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#0B0D10] px-3 py-2 text-xs font-semibold text-white transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] hover:bg-[#D91E2A] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
                    >
                      <GitCompare className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Comparar
                    </button>

                    <div className="grid grid-cols-2 gap-1.5">

                      <button
                        type="button"
                        disabled={savingId === player.playerId}
                        onClick={() => handleSaveShortlist(player)}
                        title={player.shortlistStatus ? "Atualizar na shortlist" : "Salvar na shortlist"}
                        className={`inline-flex min-h-[34px] items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-1 text-[11px] font-semibold transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] ${
                          player.shortlistStatus
                            ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            : "text-slate-600 hover:bg-slate-100 hover:text-[#0B0D10]"
                        }`}
                      >
                        {player.shortlistStatus ? (
                          <BookmarkCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                        ) : (
                          <BookmarkPlus className="h-3 w-3 shrink-0" aria-hidden="true" />
                        )}
                        <span>{player.shortlistStatus ? "Salvo" : "Salvar"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleH2H(player)}
                        aria-pressed={isSelectedH2H}
                        title={isSelectedH2H ? "Remover do comparador A×B" : "Adicionar ao comparador A×B"}
                        className={`inline-flex min-h-[34px] items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-1 text-[11px] font-semibold transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] ${
                          isSelectedH2H
                            ? "bg-red-50 text-[#D91E2A] ring-1 ring-inset ring-red-600/20"
                            : "text-slate-600 hover:bg-slate-100 hover:text-[#0B0D10]"
                        }`}
                      >
                        {isSelectedH2H ? (
                          <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                        ) : (
                          <Scale className="h-3 w-3 shrink-0" aria-hidden="true" />
                        )}
                        <span>{isSelectedH2H ? "A×B" : "+ A×B"}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Subtle Footer Line: vs. Titular + Risk Alert (no heavy boxes) */}
              {(inlineDeltas.length > 0 || player.breakdown.riskAlerts.length > 0) && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                  {inlineDeltas.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                      <span className="font-medium text-slate-400">
                        {player.benchmarkPlayerName
                          ? `vs. ${player.benchmarkPlayerName}:`
                          : "vs. média do setor:"}
                      </span>
                      {inlineDeltas.map((d, dIdx) => (
                        <span key={d.text} className="inline-flex items-center gap-2">
                          {dIdx > 0 && (
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                          )}
                          <span className={d.toneClass}>{d.text}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  {player.breakdown.riskAlerts.length > 0 && (
                    <div className="flex min-w-0 items-center gap-1.5 font-medium text-amber-700">
                      <AlertTriangle
                        className="h-3 w-3 shrink-0 text-amber-500"
                        aria-hidden="true"
                      />
                      <span className="truncate" title={player.breakdown.riskAlerts.join(" · ")}>
                        {player.breakdown.riskAlerts.join(" · ")}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </Card>
          );
        })}

        {!loading && data?.hasMore && (
          <div className="flex justify-center pt-2 pb-4">
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => setPage((prev) => prev + 1)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-semibold text-[#0B0D10] ring-1 ring-black/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] hover:bg-[#0B0D10] hover:text-white disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
            >
              {loadingMore ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Carregando mais atletas...
                </>
              ) : (
                "Carregar mais (+20)"
              )}
            </button>
          </div>
        )}
      </div>
      )}
      {/* Floating Head-to-Head Selection Bar */}
      {selectedForH2H.length > 0 && (
        <div
          role="region"
          aria-label="Seleção de finalistas para comparativo A×B"
          className="no-print fixed right-3 bottom-16 left-3 z-40 mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-700 bg-slate-900 px-4 py-3 text-white shadow-xl lg:right-4 lg:bottom-4 lg:left-68"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-red-600 text-white">
              <Scale className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold">
                {selectedForH2H.length === 1
                  ? `1 finalista selecionado: ${selectedForH2H[0].name}`
                  : `2 finalistas selecionados: ${selectedForH2H[0].name} × ${selectedForH2H[1].name}`}
              </p>
              <p className="text-[11px] text-slate-300">
                {selectedForH2H.length === 1
                  ? "Selecione mais 1 atleta para abrir o comparador executivo A × B."
                  : "Pronto para comparar lado a lado com o titular do Santa Cruz."}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {selectedForH2H.length === 2 && (
              <button
                type="button"
                onClick={() =>
                  onCompareHeadToHead(
                    selectedForH2H[0].playerId,
                    selectedForH2H[1].playerId,
                    position
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-red-500 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Comparar A × B
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedForH2H([])}
              aria-label="Limpar seleção de finalistas"
              className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-500 hover:text-white cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Limpar
            </button>
          </div>
        </div>
      )}

      {/* Quick View Slide-over Drawer (preserves Radar scroll & pagination) */}
      <PlayerQuickViewDrawer
        player={quickViewPlayer}
        clubId={clubId}
        profile={profile}
        evaluatedPosition={position}
        isSelectedForH2H={
          quickViewPlayer !== null &&
          selectedForH2H.some((item) => item.playerId === quickViewPlayer.playerId)
        }
        isSavingShortlist={
          quickViewPlayer !== null && savingId === quickViewPlayer.playerId
        }
        onClose={() => setQuickViewPlayerId(null)}
        onOpenFullDossier={(pid) => onComparePlayer(pid, position)}
        onSaveShortlist={handleSaveShortlist}
        onToggleH2H={handleToggleH2H}
      />

      <SuggestFreeAgentModal
        open={suggestModalOpen}
        onClose={() => setSuggestModalOpen(false)}
        onNotify={onNotify}
      />

      {isAdmin && (
        <AdminModerationModal
          open={moderationModalOpen}
          onClose={() => setModerationModalOpen(false)}
          onApproved={() => setReloadCounter((c) => c + 1)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
