import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Database,
  GitCompare,
  Info,
  LayoutList,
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
  AvailabilityStatus,
  ClubNeed,
  Foot,
  MarketScope,
  Position,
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
  DataConfidenceBadge,
  DataSourceLegend,
  DeltaPill,
  FitScoreBadge,
  MarketRealismBadge,
  MetricLabel,
  ShortlistBadge,
  SquadRoleBadge,
} from "../components/UiPrimitives";
import { RadarScatterChart } from "../components/RadarScatterChart";

interface Props {
  clubId: number;
  clubBudgetTier: number;
  initialPosition: Position | "";
  profile: ScoutingProfile;
  onProfileChange: (profile: ScoutingProfile) => void;
  configuredNeeds: ClubNeed[];
  onComparePlayer: (playerId: number) => void;
  onCompareHeadToHead: (playerAId: number, playerBId: number) => void;
  onShortlistChanged: () => void;
  onNotify: (message: string) => void;
}

const PROFILES: ScoutingProfile[] = ["BALANCED", "WIN_NOW", "VALUE_MARKET", "YOUTH_UPSIDE"];

const MARKET_SCOPES: Array<{ id: MarketScope; label: string }> = [
  { id: "ALL", label: "Todo o Mercado" },
  { id: "SERIE_B", label: "Série B (2026)" },
  { id: "SERIE_A_LOAN", label: "Oportunidades Série A (2026)" },
  { id: "SERIE_C_STANDOUT", label: "Destaques Série C (2025)" },
];

function getOpportunityTagClasses(tag: string): string {
  const normalized = tag.toLowerCase();
  if (
    normalized.includes("série c") ||
    normalized.includes("serie c") ||
    normalized.includes("2025")
  ) {
    return "border-emerald-200 bg-emerald-50 text-emerald-800";
  }
  return "border-indigo-200 bg-indigo-50 text-indigo-800";
}

const TILE_SUBTEXT_TONE_CLASSES: Record<PositionCardMetricTone, string> = {
  emerald: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200/80",
  slate: "bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200/80",
  amber: "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200/80",
};

function FitPillarMiniBar({
  label,
  score,
  maxWeight,
}: {
  label: string;
  score: number;
  maxWeight: number;
}) {
  const ratio = maxWeight > 0 ? Math.min(100, Math.max(0, (score / maxWeight) * 100)) : 0;
  const barColor =
    ratio >= 75 ? "bg-emerald-500" : ratio >= 50 ? "bg-slate-700" : "bg-amber-500";

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px] leading-none">
        <span className="font-medium text-slate-600">{label}</span>
        <span className="font-semibold tabular-nums text-slate-900">
          {Math.round(score)}
          <span className="font-normal text-slate-400">/{Math.round(maxWeight)}</span>
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={`${label}: ${Math.round(score)} de ${Math.round(maxWeight)}`}
        aria-valuenow={Math.round(score)}
        aria-valuemin={0}
        aria-valuemax={Math.round(maxWeight)}
        className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
      >
        <div
          className={`h-full rounded-full transition-all ${barColor}`}
          style={{ width: `${ratio}%` }}
        />
      </div>
    </div>
  );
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
  const [marketScope, setMarketScope] = useState<MarketScope>("ALL");
  const [position, setPosition] = useState<Position | "">(initialPosition || "");
  const [maxSalaryTier, setMaxSalaryTier] = useState<number>(3);
  const [maxAge, setMaxAge] = useState<number>(28);
  const [minMinutesPct, setMinMinutesPct] = useState<number>(35);
  const [availability, setAvailability] = useState<AvailabilityStatus | "">("");
  const [preferredFoot, setPreferredFoot] = useState<Foot | "">("");
  const [preContractOnly, setPreContractOnly] = useState<boolean>(false);
  const [realisticOnly, setRealisticOnly] = useState<boolean>(true);
  const [onlyClubNeeds, setOnlyClubNeeds] = useState<boolean>(false);
  const [competitionName, setCompetitionName] = useState<string>("");
  const [searchInput, setSearchInput] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");
  const [showAdvancedFilters, setShowAdvancedFilters] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<"list" | "chart">("list");
  const [selectedForH2H, setSelectedForH2H] = useState<
    Array<{ playerId: number; name: string }>
  >([]);

  const [data, setData] = useState<ScoutingRecommendationResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);

  const lastSyncKeyRef = useRef<string>("");
  useEffect(() => {
    const syncKey = `${clubId}::${initialPosition}`;
    if (lastSyncKeyRef.current === syncKey) {
      return;
    }

    if (initialPosition) {
      setPosition(initialPosition);
      setOnlyClubNeeds(false);
      const matchingNeed = configuredNeeds.find((n) => n.position === initialPosition);
      if (matchingNeed) {
        setMaxSalaryTier(matchingNeed.maxSalaryTier);
        setMaxAge(matchingNeed.maxAge);
        setMinMinutesPct(Number(matchingNeed.minMinutesPct));
      }
    }

    if (configuredNeeds.length > 0) {
      lastSyncKeyRef.current = syncKey;
    }
  }, [clubId, initialPosition, configuredNeeds]);

  useEffect(() => {
    const trimmed = searchInput.trim();
    const timer = window.setTimeout(() => {
      setDebouncedSearch(trimmed);
    }, 250);
    return () => {
      window.clearTimeout(timer);
    };
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    scoutApi
      .getRecommendations(
        {
          clubId,
          position,
          maxSalaryTier,
          maxAge,
          minMinutesPct,
          availability,
          preferredFoot,
          profile,
          preContractOnly,
          onlyClubNeeds,
          competitionName: competitionName || undefined,
          marketScope,
          search: debouncedSearch || undefined,
          realisticOnly,
          limit: 20,
        },
        controller.signal
      )
      .then((res) => {
        if (!controller.signal.aborted) {
          setData(res);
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
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [
    clubId,
    position,
    maxSalaryTier,
    maxAge,
    minMinutesPct,
    availability,
    preferredFoot,
    profile,
    preContractOnly,
    onlyClubNeeds,
    competitionName,
    marketScope,
    debouncedSearch,
    realisticOnly,
  ]);

  const activeAdvancedFiltersCount =
    (preferredFoot !== "" ? 1 : 0) +
    (competitionName !== "" ? 1 : 0) +
    (availability !== "" ? 1 : 0) +
    (maxSalaryTier < 5 ? 1 : 0) +
    (maxAge < 36 ? 1 : 0) +
    (minMinutesPct > 0 ? 1 : 0);

  function handleResetFilters() {
    setMarketScope("ALL");
    setPosition("");
    setMaxSalaryTier(5);
    setMaxAge(36);
    setMinMinutesPct(0);
    setAvailability("");
    setPreferredFoot("");
    setPreContractOnly(false);
    setRealisticOnly(true);
    setOnlyClubNeeds(false);
    setCompetitionName("");
    setSearchInput("");
    setDebouncedSearch("");
    onProfileChange("BALANCED");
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

  const intentShortcuts: Array<{
    key: "clubNeeds" | "u23Gems" | "serieALoan" | "ironStarters" | "serieCStandouts";
    label: string;
    active: boolean;
    onClick: () => void;
  }> = [
    {
      key: "clubNeeds",
      label: "Carências críticas",
      active: onlyClubNeeds,
      onClick: () => {
        if (onlyClubNeeds) {
          setOnlyClubNeeds(false);
        } else {
          setOnlyClubNeeds(true);
          setPosition("");
        }
      },
    },
    {
      key: "u23Gems",
      label: "Joias Sub-23",
      active: maxAge === 23 && profile === "YOUTH_UPSIDE",
      onClick: () => {
        if (maxAge === 23 && profile === "YOUTH_UPSIDE") {
          setMaxAge(28);
          onProfileChange("BALANCED");
        } else {
          setMaxAge(23);
          onProfileChange("YOUTH_UPSIDE");
        }
      },
    },
    {
      key: "serieALoan",
      label: "Empréstimo Série A",
      active: marketScope === "SERIE_A_LOAN",
      onClick: () => {
        setMarketScope((prev) => (prev === "SERIE_A_LOAN" ? "ALL" : "SERIE_A_LOAN"));
      },
    },
    {
      key: "ironStarters",
      label: "Titulares absolutos ≥75%",
      active: minMinutesPct >= 75,
      onClick: () => {
        setMinMinutesPct((prev) => (prev >= 75 ? 0 : 75));
      },
    },
    {
      key: "serieCStandouts",
      label: "Destaques Série C 2025",
      active: marketScope === "SERIE_C_STANDOUT",
      onClick: () => {
        setMarketScope((prev) => (prev === "SERIE_C_STANDOUT" ? "ALL" : "SERIE_C_STANDOUT"));
      },
    },
  ];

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
          maxSalaryTier: Math.max(1, Math.min(5, clubBudgetTier || maxSalaryTier)),
          notes: `Carência criada automaticamente ao salvar ${candidate.name} na shortlist.`,
        });
      }

      const saved = await scoutApi.upsertShortlist({
        clubNeedId: need.id,
        playerId: candidate.playerId,
        status: candidate.shortlistStatus ?? "WATCHING",
        analystNotes: `FitScore ${candidate.fitScore.toFixed(1)} · ${candidate.breakdown.explanation}`,
      });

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

  return (
    <div className="space-y-5">
      {/* Page Title */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Radar de Mercado
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Pesquisa unificada por FitScore nas Séries A/B (2026) e C (2025) com filtros sob demanda.
          </p>
        </div>

        {/* Quick Search by Player or Club Name */}
        <div className="relative w-full sm:w-80 lg:w-96">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Buscar atleta ou clube no Radar"
            maxLength={80}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Buscar atleta ou clube (ex.: Janderson, Palmeiras)..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-9 pl-10 text-xs font-medium text-slate-900 shadow-2xs placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
          />
          {searchInput.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                setDebouncedSearch("");
              }}
              aria-label="Limpar busca por atleta ou clube"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Market Scope Pills */}
      <div className="space-y-2.5">
        <div
          role="group"
          aria-label="Escopo de mercado"
          className="flex flex-wrap items-center gap-2"
        >
          {MARKET_SCOPES.map((scope) => {
            const active = marketScope === scope.id;
            return (
              <button
                key={scope.id}
                type="button"
                onClick={() => setMarketScope(scope.id)}
                aria-pressed={active}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                  active
                    ? "border-red-600 bg-red-600 text-white shadow-xs"
                    : "border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:text-slate-900"
                }`}
              >
                {scope.label}
              </button>
            );
          })}
        </div>

        {/* Intent Quick Shortcuts with Live Counts (Proposta C) */}
        <div
          role="group"
          aria-label="Atalhos rápidos de intenção de busca"
          className="flex flex-wrap items-center gap-1.5"
        >
          <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Atalhos rápidos:
          </span>
          {intentShortcuts.map((shortcut) => {
            const count = data?.intentCounts?.[shortcut.key];
            const hasCount = typeof count === "number";
            return (
              <button
                key={shortcut.key}
                type="button"
                onClick={shortcut.onClick}
                aria-pressed={shortcut.active}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                  shortcut.active
                    ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white hover:text-slate-900"
                }`}
              >
                <span>{shortcut.label}</span>
                {hasCount && (
                  <span
                    className={`tabular-nums text-[11px] font-semibold ${
                      shortcut.active ? "text-slate-200" : "text-slate-500"
                    }`}
                  >
                    ({count})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {marketScope === "SERIE_C_STANDOUT" && (
          <div
            role="note"
            className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs text-emerald-900"
          >
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>
              Exibindo destaques oficiais da Temporada 2025 (Série C 2026 ainda não publicada na
              API-Football).
            </span>
          </div>
        )}
      </div>

      <DataSourceLegend />

      {/* Minimalist Main Filter Bar + Progressive Disclosure */}
      <Card className="p-4 sm:p-5">
        {/* Line 1: Essential Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="min-w-[180px] flex-1 sm:max-w-[240px]">
            <select
              aria-label="Posição buscada"
              value={position}
              onChange={(e) => {
                const nextPos = e.target.value as Position | "";
                setPosition(nextPos);
                if (nextPos) {
                  setOnlyClubNeeds(false);
                }
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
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
            onClick={() => setRealisticOnly((v) => !v)}
            aria-pressed={realisticOnly}
            title="Oculta titulares e protagonistas de elite da Série A fora da realidade financeira do Santa Cruz."
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
              realisticOnly
                ? "border-red-600 bg-red-50 text-red-800"
                : "border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:text-slate-900"
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Só alvos realistas para o Santa</span>
          </button>

          <button
            type="button"
            onClick={() => setPreContractOnly((v) => !v)}
            aria-pressed={preContractOnly}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
              preContractOnly
                ? "border-emerald-600 bg-emerald-600 text-white"
                : "border-slate-300 bg-white text-slate-700 hover:border-emerald-500 hover:text-emerald-800"
            }`}
          >
            <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Só Livres / Pré-Contrato</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAdvancedFilters((v) => !v)}
            aria-expanded={showAdvancedFilters}
            aria-controls="radar-advanced-filters"
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
              showAdvancedFilters
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-300 bg-white text-slate-700 hover:border-slate-900 hover:text-slate-900"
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
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Limpar
          </button>
        </div>

        {/* Line 2: Compact 4 Scouting Profiles */}
        <div className="mt-3.5 border-t border-slate-100 pt-3.5">
          <div
            role="group"
            aria-label="Perfil de busca"
            className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 sm:grid-cols-4"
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
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                    active
                      ? "bg-slate-900 text-white shadow-xs"
                      : "text-slate-700 hover:bg-white/80 hover:text-slate-900"
                  }`}
                >
                  {meta.shortLabel}
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-xs text-slate-600">
            <span className="font-semibold text-slate-800">
              {SCOUTING_PROFILE_META[profile].label}:
            </span>{" "}
            {SCOUTING_PROFILE_META[profile].description}
          </p>
        </div>

        {/* Collapsible Advanced Filters Drawer */}
        {showAdvancedFilters && (
          <div
            id="radar-advanced-filters"
            className="mt-4 grid gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            <label className="block text-xs font-medium text-slate-700">
              Pé Dominante
              <select
                value={preferredFoot}
                onChange={(e) => setPreferredFoot(e.target.value as Foot | "")}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
              >
                <option value="">Todos</option>
                <option value="RIGHT">Destro</option>
                <option value="LEFT">Canhoto</option>
                <option value="BOTH">Ambidestro</option>
              </select>
            </label>

            <label className="block text-xs font-medium text-slate-700">
              Competição
              <select
                value={competitionName}
                onChange={(e) => setCompetitionName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
              >
                <option value="">Todas</option>
                <option value="Série A">Série A</option>
                <option value="Série B">Série B</option>
                <option value="Série C">Série C</option>
                <option value="Pernambucano">Pernambucano</option>
              </select>
            </label>

            <label className="block text-xs font-medium text-slate-700">
              Situação Contratual
              <select
                value={availability}
                onChange={(e) => setAvailability(e.target.value as AvailabilityStatus | "")}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
              >
                <option value="">Qualquer situação</option>
                <option value="FREE_AGENT">Livre no mercado</option>
                <option value="EXPIRING">Fim de contrato</option>
                <option value="LOAN">Empréstimo</option>
                <option value="ACTIVE">Contrato vigente</option>
              </select>
            </label>

            <label className="block text-xs font-medium text-slate-700">
              Teto Salarial (1–5)
              <select
                value={maxSalaryTier}
                onChange={(e) => setMaxSalaryTier(Number(e.target.value))}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
              >
                <option value={1}>Até Faixa 1 (Estadual / Base)</option>
                <option value={2}>Até Faixa 2 (Série C / B econômica)</option>
                <option value={3}>Até Faixa 3 (Titular Série B)</option>
                <option value={4}>Até Faixa 4 (Topo Série B)</option>
                <option value={5}>Sem teto (Faixa 5)</option>
              </select>
            </label>

            <label className="block text-xs font-medium text-slate-700">
              Idade Máxima (<span className="tabular-nums">{maxAge}</span> anos)
              <input
                type="range"
                min={21}
                max={36}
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
        <p className="text-sm text-slate-600">
          {loading
            ? "Calculando FitScore..."
            : data
              ? `${data.recommendations.length} atletas ranqueados (de ${data.totalCandidatesEvaluated} avaliados) · Perfil: ${SCOUTING_PROFILE_META[data.profile].label}`
              : ""}
        </p>

        <div
          role="group"
          aria-label="Modo de visualização dos resultados"
          className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5"
        >
          <button
            type="button"
            aria-pressed={viewMode === "list"}
            onClick={() => setViewMode("list")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
              viewMode === "list"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-700 hover:text-slate-900"
            }`}
          >
            <LayoutList className="h-3.5 w-3.5" aria-hidden="true" />
            Lista
          </button>
          <button
            type="button"
            aria-pressed={viewMode === "chart"}
            onClick={() => setViewMode("chart")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
              viewMode === "chart"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-700 hover:text-slate-900"
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
            Gráfico
          </button>
        </div>
      </div>

      {/* Empty State */}
      {!loading && data && data.recommendations.length === 0 && (
        data.totalCandidatesEvaluated === 0 ? (
          <Card className="p-8 sm:p-10 text-center">
            <Database className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              Nenhum atleta de mercado sincronizado ainda
            </h2>
            <p className="mx-auto mt-1.5 max-w-xl text-sm text-slate-600">
              No ScoutCoral <strong>nenhum dado fictício é exibido</strong>. Os candidatos de
              outros clubes e suas estatísticas oficiais aparecerão aqui assim que o ETL real da{" "}
              <strong>API-Football</strong> for executado com sua chave{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-mono text-slate-800">
                API_FOOTBALL_KEY
              </code>
              .
            </p>
            <div className="mx-auto mt-4 max-w-2xl overflow-x-auto rounded-xl border border-slate-200 bg-slate-900 px-4 py-3 text-left text-xs font-mono text-slate-100">
              <code>
                python -m scout_etl.main --source api-football --target postgres --league-ids 72
                --season 2026 --max-pages 5
              </code>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Configure <code className="font-mono">API_FOOTBALL_KEY</code> no arquivo{" "}
              <code className="font-mono">.env</code> e rode o comando acima na pasta{" "}
              <code className="font-mono">etl-python/</code>.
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
      {!loading && data && data.recommendations.length > 0 && viewMode === "chart" && (
        <RadarScatterChart
          players={data.recommendations}
          savingId={savingId}
          onComparePlayer={onComparePlayer}
          onSaveShortlist={handleSaveShortlist}
        />
      )}

      {/* Executive Scouting Cards */}
      {viewMode === "list" && (
      <div className="grid gap-4">
        {data?.recommendations.map((player, index) => {
          const matchedViaSecondary =
            Boolean(position) &&
            player.primaryPosition !== position &&
            player.secondaryPosition === position;

          const positionText = matchedViaSecondary
            ? `${player.primaryPosition} → atua como ${player.secondaryPosition}`
            : player.secondaryPosition
              ? `${player.primaryPosition} / ${player.secondaryPosition}`
              : player.primaryPosition;

          const contractPill =
            player.availabilityStatus === "FREE_AGENT"
              ? "Livre"
              : player.preContractEligible
                ? player.contractMonthsRemaining !== null
                  ? `Pré-Contrato (${player.contractMonthsRemaining}m)`
                  : "Pré-Contrato"
                : null;

          const positionMetrics = getPositionCardMetrics(player);
          const squadAdj = player.breakdown.squadFitAdjustment;
          const hasSquadAdj = Math.abs(squadAdj) >= 0.05;
          const fitHeadline = player.breakdown.fitHeadline?.trim() || null;
          const isPositiveHeadline = fitHeadline
            ? fitHeadline.toLowerCase().startsWith("puxou") || player.fitScore >= 80
            : player.fitScore >= 80;

          return (
            <Card
              key={player.playerId}
              className="p-4 sm:p-5 transition hover:border-slate-300"
            >
              <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
                {/* Main Column: Identity + Scout Callout + 4 Position Decision Tiles */}
                <div className="min-w-0 lg:col-span-8">
                  {/* Top Header */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold tabular-nums text-slate-400">
                      #{index + 1}
                    </span>
                    <h2 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                      {player.name}
                    </h2>
                    <SquadRoleBadge role={player.squadRoleTag} />
                    <MarketRealismBadge
                      realism={player.marketRealism}
                      reason={player.realismReason}
                    />
                    {player.opportunityTag && (
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getOpportunityTagClasses(
                          player.opportunityTag
                        )}`}
                      >
                        {player.opportunityTag}
                      </span>
                    )}
                    <DataConfidenceBadge
                      confidence={player.dataConfidence}
                      source={player.dataSource}
                      note={player.sourceNote}
                    />
                    <ShortlistBadge status={player.shortlistStatus} />
                  </div>

                  {/* Clean Metadata Line */}
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-slate-600">
                    <span className="font-semibold text-slate-800">{positionText}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-slate-800">{player.currentClubName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {player.seasonYear
                        ? `${player.competitionName} · ${player.seasonYear}`
                        : player.competitionName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {player.age !== null ? `${player.age} anos` : "Idade n/d"}
                    </span>
                    {player.preferredFoot && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{FOOT_LABELS[player.preferredFoot]}</span>
                      </>
                    )}
                    {player.hasOfficialStats &&
                      player.matchesPlayed !== null &&
                      player.totalMinutes !== null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums text-slate-700">
                            {player.matchesPlayed} jogos ·{" "}
                            {player.totalMinutes.toLocaleString("pt-BR")}&apos;
                          </span>
                        </>
                      )}
                    {contractPill && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          {contractPill}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Scout Reading Callout */}
                  {player.breakdown.explanation && (
                    <div className="mt-3 rounded-r-lg border-l-2 border-red-500/70 bg-slate-50/80 px-3 py-2 text-xs leading-relaxed text-slate-700">
                      {player.breakdown.explanation}
                    </div>
                  )}

                  {/* 4 Position-Adapted Decision Tiles */}
                  <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {positionMetrics.map((metric) => (
                      <div
                        key={metric.label}
                        title={metric.tooltip}
                        className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white px-3 py-2.5"
                      >
                        <MetricLabel
                          label={metric.label}
                          tooltip={metric.tooltip}
                          className="max-w-full text-[11px] font-medium text-slate-600"
                        />
                        <span className="mt-1 text-sm font-bold tabular-nums tracking-tight text-slate-900 sm:text-[15px]">
                          {metric.value}
                        </span>
                        <span
                          className={`mt-1.5 inline-flex w-fit items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold leading-tight ${TILE_SUBTEXT_TONE_CLASSES[metric.tone]}`}
                        >
                          {metric.subtext}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Incumbent Comparison Strip (when available) */}
                  {(player.benchmarkPlayerName || player.deltaAge !== null) && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                      <span className="font-medium text-slate-500">
                        {player.benchmarkPlayerName
                          ? `vs. ${player.benchmarkPlayerName}:`
                          : "vs. média do setor:"}
                      </span>
                      <DeltaPill value={player.deltaMinutesPct} suffix="% min" />
                      <DeltaPill value={player.deltaAge} suffix=" anos" invertGood />
                      <DeltaPill
                        value={player.deltaProductionScore}
                        suffix=" prod"
                        decimals={1}
                      />
                    </div>
                  )}
                </div>

                {/* Right Panel: Explainable FitScore + 3 Pillar Mini-Bars + Headline + CTAs */}
                <div className="flex flex-col justify-between gap-3 border-t border-slate-100 pt-3.5 lg:col-span-4 lg:border-t-0 lg:border-l lg:border-slate-100 lg:pt-0 lg:pl-4">
                  <div className="space-y-3">
                    {/* FitScore Badge + Squad Adjustment Chip */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <FitScoreBadge
                        score={player.fitScore}
                        label="FIT"
                        tooltip="Nota de 0 a 100 que combina ritmo em campo, produção na função e faixa etária para o perfil escolhido."
                      />
                      {hasSquadAdj && (
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                            squadAdj > 0
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border-amber-200 bg-amber-50 text-amber-800"
                          }`}
                        >
                          {squadAdj > 0 ? "+" : ""}
                          {squadAdj.toFixed(1)} elenco
                        </span>
                      )}
                    </div>

                    {/* 3 Active Pillars Mini-Bars */}
                    <div className="space-y-2">
                      <FitPillarMiniBar
                        label="Ritmo"
                        score={player.breakdown.minutesScore}
                        maxWeight={player.breakdown.minutesMaxWeight}
                      />
                      <FitPillarMiniBar
                        label="Em campo"
                        score={player.breakdown.productionScore}
                        maxWeight={player.breakdown.productionMaxWeight}
                      />
                      <FitPillarMiniBar
                        label="Idade"
                        score={player.breakdown.ageScore}
                        maxWeight={player.breakdown.ageMaxWeight}
                      />
                    </div>

                    {/* Explainable Fit Headline */}
                    {fitHeadline && (
                      <p
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium leading-snug ${
                          isPositiveHeadline
                            ? "border-emerald-200/80 bg-emerald-50/70 text-emerald-900"
                            : "border-amber-200/80 bg-amber-50/70 text-amber-900"
                        }`}
                      >
                        {fitHeadline}
                      </p>
                    )}
                  </div>

                  {/* Clean Primary & Secondary Action Buttons */}
                  <div className="space-y-2 pt-0.5">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onComparePlayer(player.playerId)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-600 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                      >
                        <GitCompare className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        Comparar
                      </button>
                      <button
                        type="button"
                        disabled={savingId === player.playerId}
                        onClick={() => handleSaveShortlist(player)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                      >
                        {player.shortlistStatus ? (
                          <>
                            <BookmarkCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            Atualizar
                          </>
                        ) : (
                          <>
                            <BookmarkPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            Salvar
                          </>
                        )}
                      </button>
                    </div>
                    {(() => {
                      const isSelected = selectedForH2H.some(
                        (item) => item.playerId === player.playerId
                      );
                      return (
                        <button
                          type="button"
                          onClick={() => handleToggleH2H(player)}
                          aria-pressed={isSelected}
                          className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                            isSelected
                              ? "border-red-600 bg-red-50 text-red-800"
                              : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white hover:text-slate-900"
                          }`}
                        >
                          {isSelected ? (
                            <>
                              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              Selecionado para A×B
                            </>
                          ) : (
                            <>
                              <Scale className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              + A×B
                            </>
                          )}
                        </button>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* Subtle 1-Line Risk Alert Footer */}
              {player.breakdown.riskAlerts.length > 0 && (
                <div className="mt-3.5 flex items-center gap-1.5 border-t border-slate-100 pt-2.5 text-[11px] font-medium text-amber-800">
                  <AlertTriangle
                    className="h-3.5 w-3.5 shrink-0 text-amber-600"
                    aria-hidden="true"
                  />
                  <span className="truncate" title={player.breakdown.riskAlerts.join(" · ")}>
                    {player.breakdown.riskAlerts.join(" · ")}
                  </span>
                </div>
              )}
            </Card>
          );
        })}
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
                  onCompareHeadToHead(selectedForH2H[0].playerId, selectedForH2H[1].playerId)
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
    </div>
  );
}
