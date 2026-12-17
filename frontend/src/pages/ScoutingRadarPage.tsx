import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Database,
  Eye,
  GitCompare,
  Info,
  LayoutList,
  Link2,
  Loader2,
  RotateCcw,
  Scale,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { scoutApi } from "../api/client";
import { useAuth } from "../context/AuthContext";
import type {
  ClubNeed,
  MarketScope,
  Position,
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
  RecentlyTransferredBadge,
  ShortlistBadge,
  SquadRoleBadge,
} from "../components/UiPrimitives";
import { RadarScatterChart } from "../components/RadarScatterChart";
import { PlayerQuickViewDrawer } from "../components/PlayerQuickViewDrawer";

interface Props {
  clubId: number;
  clubBudgetTier: number;
  initialPosition: Position | "";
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
  { id: "REGIONAL_2026", label: "Estaduais" },
  { id: "SOUTH_AMERICA", label: "Sul-Americano" },
];

const VALID_MARKET_SCOPES = new Set<MarketScope>([
  "ALL",
  "SERIE_B",
  "SERIE_A_LOAN",
  "SERIE_C_STANDOUT",
  "REGIONAL_2026",
  "SOUTH_AMERICA",
]);
const VALID_POSITIONS = new Set<Position>(["GOL", "ZAG", "LAT", "VOL", "MEI", "PON", "ATA"]);
const VALID_SORT_BY = new Set<RadarSortBy>([
  "FIT_SCORE",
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

function readInitialRadarUrlFilters(initialPosition: Position | "") {
  try {
    const params = new URLSearchParams(window.location.search);

    const rawScope = params.get("scope")?.trim().toUpperCase() as MarketScope | undefined;
    const marketScope: MarketScope =
      rawScope && VALID_MARKET_SCOPES.has(rawScope) ? rawScope : "ALL";

    const rawPos = params.get("pos")?.trim().toUpperCase() as Position | undefined;
    const urlPos: Position | "" = rawPos && VALID_POSITIONS.has(rawPos) ? rawPos : "";
    const position: Position | "" = initialPosition || urlPos;

    const rawAge = params.get("age");
    const parsedAge = rawAge !== null ? Number(rawAge) : NaN;
    const hasUrlAge = Number.isInteger(parsedAge) && parsedAge >= 20 && parsedAge <= 40;
    const maxAge = hasUrlAge ? parsedAge : DEFAULT_MAX_AGE;

    const rawMin = params.get("min");
    const parsedMin = rawMin !== null ? Number(rawMin) : NaN;
    const hasUrlMin = Number.isInteger(parsedMin) && parsedMin >= 0 && parsedMin <= 80;
    const minMinutesPct = hasUrlMin ? parsedMin : DEFAULT_MIN_MINUTES;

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

    const rawProfile = params.get("profile")?.trim().toUpperCase() as ScoutingProfile | undefined;
    const urlProfile: ScoutingProfile | null =
      rawProfile && VALID_PROFILES.has(rawProfile) ? rawProfile : null;

    return {
      marketScope,
      position,
      maxAge,
      minMinutesPct,
      minRating,
      sortBy,
      realisticOnly,
      hideRecentlyTransferred,
      search,
      urlProfile,
      hasUrlAge,
      hasUrlMin,
    };
  } catch {
    return {
      marketScope: "ALL" as MarketScope,
      position: initialPosition || ("" as Position | ""),
      maxAge: DEFAULT_MAX_AGE,
      minMinutesPct: DEFAULT_MIN_MINUTES,
      minRating: 0,
      sortBy: "FIT_SCORE" as RadarSortBy,
      realisticOnly: true,
      hideRecentlyTransferred: true,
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

function getPlayerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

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
  clubBudgetTier,
  initialPosition,
  profile,
  onProfileChange,
  configuredNeeds,
  onComparePlayer,
  onCompareHeadToHead,
  onShortlistChanged,
  onNotify,
}: Props) {
  const { isAuthenticated, openAuthModal } = useAuth();
  const initialUrlRef = useRef<ReturnType<typeof readInitialRadarUrlFilters> | null>(null);
  if (initialUrlRef.current === null) {
    initialUrlRef.current = readInitialRadarUrlFilters(initialPosition);
  }
  const initialUrl = initialUrlRef.current;

  const [marketScope, setMarketScope] = useState<MarketScope>(initialUrl.marketScope);
  const [position, setPosition] = useState<Position | "">(initialUrl.position);
  const [maxAge, setMaxAge] = useState<number>(initialUrl.maxAge);
  const [minMinutesPct, setMinMinutesPct] = useState<number>(initialUrl.minMinutesPct);
  const [minRating, setMinRating] = useState<number>(initialUrl.minRating);
  const [sortBy, setSortBy] = useState<RadarSortBy>(initialUrl.sortBy);
  const [realisticOnly, setRealisticOnly] = useState<boolean>(initialUrl.realisticOnly);
  const [hideRecentlyTransferred, setHideRecentlyTransferred] = useState<boolean>(
    initialUrl.hideRecentlyTransferred
  );
  const [searchInput, setSearchInput] = useState<string>(initialUrl.search);
  const [debouncedSearch, setDebouncedSearch] = useState<string>(initialUrl.search);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState<boolean>(
    initialUrl.minRating > 0 || initialUrl.sortBy !== "FIT_SCORE"
  );
  const [viewMode, setViewMode] = useState<"list" | "chart">("list");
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
    const syncKey = `${clubId}::${initialPosition}`;
    if (lastSyncKeyRef.current === syncKey) {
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
  }, [clubId, initialPosition, configuredNeeds, initialUrl.hasUrlAge, initialUrl.hasUrlMin]);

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

      if (maxAge !== DEFAULT_MAX_AGE) params.set("age", String(maxAge));
      else params.delete("age");

      if (minMinutesPct !== DEFAULT_MIN_MINUTES) params.set("min", String(minMinutesPct));
      else params.delete("min");

      if (minRating > 0) params.set("rating", String(minRating));
      else params.delete("rating");

      if (sortBy !== "FIT_SCORE") params.set("sort", sortBy);
      else params.delete("sort");

      if (debouncedSearch.length > 0) params.set("q", debouncedSearch);
      else params.delete("q");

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
    marketScope,
    position,
    profile,
    maxAge,
    minMinutesPct,
    minRating,
    sortBy,
    debouncedSearch,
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
    clubId,
    position,
    maxAge,
    minMinutesPct,
    minRating,
    sortBy,
    profile,
    marketScope,
    debouncedSearch,
    realisticOnly,
    hideRecentlyTransferred,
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
          maxAge,
          minMinutesPct,
          minRating: minRating > 0 ? minRating : undefined,
          sortBy,
          profile,
          marketScope,
          search: debouncedSearch || undefined,
          realisticOnly,
          hideRecentlyTransferred,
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
    maxAge,
    minMinutesPct,
    minRating,
    sortBy,
    profile,
    marketScope,
    debouncedSearch,
    realisticOnly,
    hideRecentlyTransferred,
  ]);

  const activeAdvancedFiltersCount =
    (minRating > 0 ? 1 : 0) +
    (sortBy !== "FIT_SCORE" ? 1 : 0) +
    (maxAge < 40 ? 1 : 0) +
    (minMinutesPct > 0 ? 1 : 0) +
    (realisticOnly ? 1 : 0) +
    (hideRecentlyTransferred ? 1 : 0);

  function handleResetFilters() {
    setMarketScope("ALL");
    setPosition("");
    setMaxAge(40);
    setMinMinutesPct(0);
    setMinRating(0);
    setSortBy("FIT_SCORE");
    setRealisticOnly(true);
    setHideRecentlyTransferred(true);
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
      let need =
        configuredNeeds.find((n) => n.position === candidate.primaryPosition) ??
        configuredNeeds[0];

      if (!need) {
        need = await scoutApi.createClubNeed(clubId, {
          position: candidate.primaryPosition,
          priority: "MEDIUM",
          minMinutesPct: Math.max(0, Math.min(100, minMinutesPct)),
          maxAge: Math.max(16, Math.min(45, maxAge)),
          maxSalaryTier: Math.max(1, Math.min(5, clubBudgetTier || 3)),
          notes: `Carência criada automaticamente ao salvar ${candidate.name} na shortlist.`,
        });
      }

      const saved = await scoutApi.upsertShortlist({
        clubNeedId: need.id,
        playerId: candidate.playerId,
        status: candidate.shortlistStatus ?? "WATCHING",
        analystNotes: `FitScore ${candidate.fitScore.toFixed(1)} · ${candidate.breakdown.explanation}`,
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
      {/* Page Title */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B0D10] sm:text-3xl">
              Radar de Mercado
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-black/[0.06] tabular-nums">
              <CalendarCheck className="h-3 w-3 shrink-0 text-emerald-600" aria-hidden="true" />
              Base oficial sincronizada em {formatSyncDate(data?.lastDataSyncDate)}
            </span>
          </div>
          <p className="mt-0.5 text-sm text-slate-600">
            Pesquisa unificada por FitScore nas Séries A/B/Estaduais (2026) e C (2025) com filtros sob demanda.
          </p>
        </div>

        {/* Quick Search by Player or Club Name */}
        <div className="relative w-full sm:w-80 lg:w-96">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Buscar atleta ou clube no Radar"
            maxLength={80}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Buscar atleta ou clube (ex.: Janderson, Palmeiras)..."
            className="w-full rounded-xl bg-white py-2.5 pr-9 pl-10 text-xs font-medium text-[#0B0D10] ring-1 ring-black/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] placeholder:text-slate-400 transition focus-visible:ring-[#D91E2A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
          />
          {searchInput.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                setDebouncedSearch("");
              }}
              aria-label="Limpar busca por atleta ou clube"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Market Scope Segmented Pill Bar */}
      <div className="space-y-2.5">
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
                  if (scope.id === "SERIE_A_LOAN" && minMinutesPct > 10) {
                    setMinMinutesPct(10);
                  }
                }}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-[transform,background-color,color,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] ${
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

        {marketScope === "SERIE_C_STANDOUT" && (
          <div
            role="note"
            className="flex items-start gap-2 rounded-xl bg-emerald-50/70 px-3.5 py-2 text-xs text-emerald-900 ring-1 ring-emerald-600/15"
          >
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>
              Exibindo destaques da Série C (atletas com jogos profissionais em 2026 já aparecem
              atualizados; demais exibem os números oficiais de 2025, pois a Série C 2026 ainda não
              foi publicada na API-Football).
            </span>
          </div>
        )}
      </div>

      {/* Minimalist Main Filter Bar + Progressive Disclosure */}
      <Card className="p-4 sm:p-5">
        {/* Line 1: Essential Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="min-w-[180px] flex-1 sm:max-w-[240px]">
            <select
              aria-label="Posição buscada"
              value={position}
              onChange={(e) => setPosition(e.target.value as Position | "")}
              className="w-full rounded-xl bg-slate-50/80 px-3 py-2 text-xs font-semibold text-[#0B0D10] ring-1 ring-black/[0.08] transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
            >
              <option value="">Todas as posições</option>
              {(Object.keys(POSITION_LABELS) as Position[]).map((pos) => (
                <option key={pos} value={pos}>
                  {pos} — {POSITION_LABELS[pos]}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowAdvancedFilters((v) => !v)}
            aria-expanded={showAdvancedFilters}
            aria-controls="radar-advanced-filters"
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] ${
              showAdvancedFilters
                ? "bg-[#0B0D10] text-white"
                : "bg-white text-slate-700 ring-1 ring-black/[0.08] hover:bg-slate-50 hover:text-[#0B0D10]"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {activeAdvancedFiltersCount > 0
                ? `Mais filtros (${activeAdvancedFiltersCount})`
                : "Mais filtros"}
            </span>
            {showAdvancedFilters ? (
              <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100/80 px-3 py-2 text-xs font-medium text-slate-700 transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] hover:bg-slate-200/70 hover:text-[#0B0D10] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Limpar
          </button>

          <button
            type="button"
            onClick={handleCopySearchLink}
            aria-label="Copiar link da busca"
            title="Copiar URL com os filtros atuais do Radar"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-medium text-slate-700 ring-1 ring-black/[0.08] transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] hover:bg-slate-50 hover:text-[#0B0D10] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
          >
            <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Copiar link
          </button>
        </div>

        {/* Line 2: Pesos do FitScore (3 Calibrated Profiles with Explicit Weights) */}
        <div className="mt-3.5 border-t border-slate-100 pt-3.5">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Pesos do FitScore
            </span>
            <span className="text-[11px] font-medium tabular-nums text-slate-600">
              {SCOUTING_PROFILE_META[profile].weightsLabel}
            </span>
          </div>
          <div
            role="group"
            aria-label="Pesos do FitScore"
            className="grid grid-cols-1 gap-1 rounded-xl bg-slate-200/60 p-1 sm:grid-cols-3"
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
                  title={meta.description}
                  className={`flex flex-col items-center rounded-lg px-2.5 py-1.5 text-center transition-[transform,background-color,color,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] ${
                    active
                      ? "bg-white text-[#0B0D10] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                      : "text-slate-600 hover:text-[#0B0D10]"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold leading-tight">
                    {active && (
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#D91E2A]"
                        aria-hidden="true"
                      />
                    )}
                    {meta.shortLabel}
                  </span>
                  <span
                    className={`mt-0.5 text-[10px] font-medium tabular-nums leading-tight ${
                      active ? "text-slate-600" : "text-slate-500"
                    }`}
                  >
                    {p === "BALANCED"
                      ? "55% Campo · 25% Min · 20% Idade"
                      : p === "WIN_NOW"
                        ? "65% Campo · 30% Min · 5% Idade"
                        : "45% Campo · 20% Min · 35% Idade"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {(position === "VOL" || position === "LAT" || position === "PON") && (
          <div
            role="note"
            className="mt-3 flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700"
          >
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
            <span>
              A API-Football agrupa jogadores em 4 setores (Goleiro, Defensor, Meio-Campista e
              Atacante). Para <strong>{POSITION_LABELS[position]}</strong>, o Radar filtra atletas
              com <strong>perfil estatístico real da função</strong> (ex.:{" "}
              {position === "VOL"
                ? "desarmes, interceptações e duelos"
                : position === "LAT"
                  ? "defensores com apoio ofensivo, dribles e passes-chave"
                  : "atacantes/meias com alto volume de dribles e criação"}
              ).
            </span>
          </div>
        )}

        {/* Collapsible Advanced Filters Drawer — 100% Dados Reais */}
        {showAdvancedFilters && (
          <div
            id="radar-advanced-filters"
            className="mt-4 space-y-4 border-t border-slate-200 pt-4"
          >
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block text-xs font-medium text-slate-700">
                Nota Média Mínima
                <select
                  aria-label="Nota Média Mínima"
                  value={minRating}
                  onChange={(e) => setMinRating(Number(e.target.value))}
                  className="mt-1.5 w-full rounded-xl bg-slate-50/80 px-3 py-2 text-sm text-[#0B0D10] ring-1 ring-black/[0.08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
                >
                  <option value={0}>Qualquer nota</option>
                  <option value={6.5}>≥ 6,5 (Regular+)</option>
                  <option value={6.8}>≥ 6,8 (Acima da média)</option>
                  <option value={7.0}>≥ 7,0 (Destaque)</option>
                  <option value={7.2}>≥ 7,2 (Elite)</option>
                </select>
              </label>

              <label className="block text-xs font-medium text-slate-700">
                Ordenar por
                <select
                  aria-label="Ordenar por"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as RadarSortBy)}
                  className="mt-1.5 w-full rounded-xl bg-slate-50/80 px-3 py-2 text-sm text-[#0B0D10] ring-1 ring-black/[0.08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
                >
                  <option value="FIT_SCORE">Maior FitScore</option>
                  <option value="AVG_RATING">Maior Nota Média</option>
                  <option value="MINUTES">Mais Minutos Jogados</option>
                  <option value="GOAL_CONTRIBUTIONS">Mais Gols + Assist.</option>
                  <option value="YOUNGEST">Mais Jovens</option>
                </select>
              </label>

              <label className="block text-xs font-medium text-slate-700">
                Idade Máxima (<span className="tabular-nums">{maxAge}</span> anos)
                <input
                  type="range"
                  min={20}
                  max={40}
                  value={maxAge}
                  onChange={(e) => setMaxAge(Number(e.target.value))}
                  className="mt-3 w-full accent-red-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                />
              </label>

              <label className="block text-xs font-medium text-slate-700">
                Minutagem Mínima (<span className="tabular-nums">{minMinutesPct}%</span>)
                <input
                  type="range"
                  min={0}
                  max={80}
                  step={5}
                  value={minMinutesPct}
                  onChange={(e) => setMinMinutesPct(Number(e.target.value))}
                  className="mt-3 w-full accent-red-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-3.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Proteções de mercado:
              </span>
              <button
                type="button"
                onClick={() => setRealisticOnly((v) => !v)}
                aria-pressed={realisticOnly}
                title="Oculta estrelas e atletas de alta minutagem da Série A incompatíveis com uma folha de ~R$ 2 milhões/mês. Desligue apenas se quiser explorar todo o mercado."
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                  realisticOnly
                    ? "border-red-600 bg-red-50 text-red-800"
                    : "border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:text-slate-900"
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {realisticOnly
                    ? "Ocultando fora da folha (~R$ 2M)"
                    : "Ocultar fora da folha (~R$ 2M)"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setHideRecentlyTransferred((v) => !v)}
                aria-pressed={hideRecentlyTransferred}
                title="Oculta atletas que assinaram com outro clube nos últimos 90 dias. Desligue para visualizar todos com alerta de contratação recente."
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                  hideRecentlyTransferred
                    ? "border-red-600 bg-red-50 text-red-800"
                    : "border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:text-slate-900"
                }`}
              >
                <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {hideRecentlyTransferred
                    ? "Ocultando recém-contratados"
                    : "Ocultar recém-contratados"}
                  {typeof data?.intentCounts?.recentlyTransferred === "number"
                    ? ` (${data.intentCounts.recentlyTransferred})`
                    : ""}
                </span>
              </button>
            </div>
          </div>
        )}
      </Card>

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
        <p className="text-sm text-slate-600 tabular-nums">
          {loading
            ? "Calculando FitScore..."
            : data
              ? `Mostrando ${items.length} de ${
                  typeof data.totalMatched === "number" ? data.totalMatched : items.length
                } atletas encontrados · Perfil: ${SCOUTING_PROFILE_META[data.profile].label}`
              : ""}
        </p>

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
            aria-pressed={viewMode === "chart"}
            onClick={() => setViewMode("chart")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] ${
              viewMode === "chart"
                ? "bg-white text-[#0B0D10] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                : "text-slate-600 hover:text-[#0B0D10]"
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
            Gráfico
          </button>
        </div>
      </div>

      {/* Empty State */}
      {!loading && data && items.length === 0 && (
        data.totalCandidatesEvaluated === 0 ? (
          <Card className="p-8 sm:p-10 text-center">
            <Database className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              Nenhum atleta de mercado sincronizado ainda
            </h2>
            <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-600">
              No ScoutCoral nenhum dado fictício é exibido. Os atletas de outros clubes e suas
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
              Tente reduzir a minutagem mínima, ampliar a idade máxima ou limpar os filtros para
              visualizar mais opções.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-600 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Limpar filtros
            </button>
          </Card>
        )
      )}

      {/* Scatter Chart Mode */}
      {!loading && data && items.length > 0 && viewMode === "chart" && (
        <RadarScatterChart
          players={items}
          savingId={savingId}
          onComparePlayer={(pid) => onComparePlayer(pid, position)}
          onSaveShortlist={handleSaveShortlist}
        />
      )}

      {/* Clean Modern Scouting Cards (FotMob / SciSports / Linear) */}
      {viewMode === "list" && (
      <div className="grid gap-3.5">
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
          const squadAdj = player.breakdown.squadFitAdjustment;
          const hasSquadAdj = Math.abs(squadAdj) >= 0.05;
          const isSelectedH2H = selectedForH2H.some(
            (item) => item.playerId === player.playerId
          );

          const deltaMin = formatInlineDelta(player.deltaMinutesPct, "% min");
          const deltaAge = formatInlineDelta(player.deltaAge, " anos", true);
          const deltaProd = formatInlineDelta(player.deltaProductionScore, " prod", false, 1);
          const inlineDeltas = [deltaMin, deltaAge, deltaProd].filter(
            (d): d is { text: string; toneClass: string } => d !== null
          );

          return (
            <Card
              key={player.playerId}
              className="p-4 sm:p-5 transition-[box-shadow,ring-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:ring-black/[0.11] hover:shadow-[0_4px_14px_rgba(0,0,0,0.04)]"
            >
              <div className="grid gap-4 lg:grid-cols-12 lg:items-center">
                {/* Left Column (5 cols): Rank + Circular Avatar + Name + Subtitle + 1-Line Verdict + Discreet Badges */}
                <div className="flex min-w-0 items-start gap-3.5 lg:col-span-5">
                  <div className="flex shrink-0 items-center gap-2 pt-0.5">
                    <span className="w-6 text-right text-xs font-bold tabular-nums text-slate-400">
                      #{index + 1}
                    </span>
                    <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0B0D10] text-xs font-bold tracking-tight text-white shadow-xs">
                      <span>{getPlayerInitials(player.name)}</span>
                      <span
                        title={
                          matchedViaSecondary
                            ? `${player.primaryPosition} → atua como ${player.secondaryPosition}`
                            : POSITION_LABELS[player.primaryPosition]
                        }
                        className="absolute -right-1 -bottom-1 rounded-full bg-white px-1.5 py-0.5 text-[9px] font-extrabold leading-none text-[#0B0D10] ring-1 ring-black/[0.12]"
                      >
                        {player.primaryPosition}
                      </span>
                    </div>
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
                      {player.opportunityTag ? (
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${getOpportunityTagClasses(
                            player.opportunityTag
                          )}`}
                        >
                          {player.opportunityTag}
                        </span>
                      ) : (
                        <ShortlistBadge status={player.shortlistStatus} />
                      )}
                      {(player.injuryCountRecent ?? 0) >= 2 ? (
                        <MedicalRiskBadge
                          injuryCountRecent={player.injuryCountRecent}
                          lastInjuryReason={player.lastInjuryReason}
                          lastInjuryDate={player.lastInjuryDate}
                        />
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
                      ) : null}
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

                {/* Center Column (4 cols): 3 Open Inline Key Metrics (no bordered boxes) */}
                <div className="grid grid-cols-3 divide-x divide-slate-100 border-t border-slate-100 pt-3 lg:col-span-4 lg:border-t-0 lg:border-l lg:border-slate-100 lg:pt-0 lg:pl-2">
                  {keyMetrics.map((metric) => (
                    <div
                      key={metric.label}
                      title={metric.tooltip}
                      className="flex flex-col justify-center px-2.5 first:pl-0 lg:first:pl-3"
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

                {/* Right Column (3 cols): Circular FitScore + 1 Primary CTA + 3 Compact Ghost Actions */}
                <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3 lg:col-span-3 lg:border-t-0 lg:border-l lg:border-slate-100 lg:pt-0 lg:pl-4">
                  <div className="flex flex-col items-center gap-1">
                    <FitScoreBadge
                      score={player.fitScore}
                      label="FIT"
                      tooltip="Nota de 0 a 100 que combina ritmo em campo, produção na função e faixa etária para o perfil escolhido."
                    />
                    {hasSquadAdj && (
                      <span
                        className={`text-[10px] font-semibold tabular-nums ${
                          squadAdj > 0 ? "text-emerald-700" : "text-amber-700"
                        }`}
                      >
                        {squadAdj > 0 ? "+" : ""}
                        {squadAdj.toFixed(1)} elenco
                      </span>
                    )}
                  </div>

                  <div className="flex min-w-[182px] flex-1 flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => onComparePlayer(player.playerId, position)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0B0D10] px-3 py-2 text-xs font-semibold text-white transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] hover:bg-[#D91E2A] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
                    >
                      <GitCompare className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Comparar
                    </button>

                    <div className="flex items-center justify-between gap-0.5">
                      <button
                        type="button"
                        onClick={() => setQuickViewPlayerId(player.playerId)}
                        title="Abrir resumo rápido"
                        className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-1.5 text-[11px] font-semibold text-slate-600 transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] hover:bg-slate-100 hover:text-[#0B0D10] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A]"
                      >
                        <Eye className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>Resumo</span>
                      </button>

                      <button
                        type="button"
                        disabled={savingId === player.playerId}
                        onClick={() => handleSaveShortlist(player)}
                        title={player.shortlistStatus ? "Atualizar na shortlist" : "Salvar na shortlist"}
                        className={`inline-flex items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-[11px] font-semibold transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] ${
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
                        className={`inline-flex items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-[11px] font-semibold transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D91E2A] ${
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
          className="no-print fixed right-4 bottom-4 left-4 z-40 mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-700 bg-slate-900 px-4 py-3 text-white shadow-xl lg:left-68"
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
    </div>
  );
}
