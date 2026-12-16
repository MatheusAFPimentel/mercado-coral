import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BookmarkCheck,
  BookmarkPlus,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Database,
  GitCompare,
  Info,
  RotateCcw,
  Search,
  SlidersHorizontal,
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
import { getRadarModernKpis } from "../utils/modernKpis";
import {
  Card,
  DataConfidenceBadge,
  DataSourceLegend,
  DeltaPill,
  FitScoreBadge,
  MinutesBar,
  SalaryTierPips,
  ShortlistBadge,
  SquadRoleBadge,
} from "../components/UiPrimitives";

interface Props {
  clubId: number;
  clubBudgetTier: number;
  initialPosition: Position | "";
  profile: ScoutingProfile;
  onProfileChange: (profile: ScoutingProfile) => void;
  configuredNeeds: ClubNeed[];
  onComparePlayer: (playerId: number) => void;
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

export function ScoutingRadarPage({
  clubId,
  clubBudgetTier,
  initialPosition,
  profile,
  onProfileChange,
  configuredNeeds,
  onComparePlayer,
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
  const [competitionName, setCompetitionName] = useState<string>("");
  const [showAdvancedFilters, setShowAdvancedFilters] = useState<boolean>(false);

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
          competitionName: competitionName || undefined,
          marketScope,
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
    competitionName,
    marketScope,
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
    setCompetitionName("");
    onProfileChange("BALANCED");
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
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Radar de Mercado
        </h1>
        <p className="mt-0.5 text-sm text-slate-600">
          Pesquisa unificada por FitScore nas Séries A/B (2026) e C (2025) com filtros sob demanda.
        </p>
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
              onChange={(e) => setPosition(e.target.value as Position | "")}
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
                      ? "bg-white text-red-700 shadow-xs ring-1 ring-red-200"
                      : "text-slate-700 hover:text-slate-900"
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

      {/* Results Count */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          {loading
            ? "Calculando FitScore..."
            : data
              ? `${data.recommendations.length} atletas ranqueados (de ${data.totalCandidatesEvaluated} avaliados) · Perfil: ${SCOUTING_PROFILE_META[data.profile].label}`
              : ""}
        </p>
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

      {/* Clean 3-Zone Candidate Cards */}
      <div className="grid gap-3.5">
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

          const modernKpiSummary = getRadarModernKpis(player.primaryPosition, player);
          const hasModernKpiRow =
            modernKpiSummary.avgRatingFormatted !== null ||
            modernKpiSummary.positionKpis.length > 0;

          return (
            <Card key={player.playerId} className="p-4 sm:p-5 transition hover:border-slate-300">
              <div className="grid gap-4 lg:grid-cols-12 lg:items-center">
                {/* Zone 1: Identity + Role Seal (Left) */}
                <div className="min-w-0 lg:col-span-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold tabular-nums text-slate-500">
                      #{index + 1}
                    </span>
                    <h2 className="text-base font-bold text-slate-900">{player.name}</h2>
                    <SquadRoleBadge role={player.squadRoleTag} />
                    <DataConfidenceBadge
                      confidence={player.dataConfidence}
                      source={player.dataSource}
                      note={player.sourceNote}
                    />
                    <ShortlistBadge status={player.shortlistStatus} />
                  </div>

                  {/* Clean Metadata Line (no badge clutter) */}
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
                    {player.opportunityTag && (
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getOpportunityTagClasses(
                          player.opportunityTag
                        )}`}
                      >
                        {player.opportunityTag}
                      </span>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {player.age !== null ? `${player.age} anos` : "Idade não divulgada"}
                    </span>
                    {player.preferredFoot && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{FOOT_LABELS[player.preferredFoot]}</span>
                      </>
                    )}
                    {contractPill ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          {contractPill}
                        </span>
                      </>
                    ) : player.contractUntil ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Contrato até {player.contractUntil}</span>
                      </>
                    ) : (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Contrato não divulgado</span>
                      </>
                    )}
                  </div>

                  {/* 1-Line Technical Summary */}
                  <p className="mt-2 text-xs leading-relaxed text-slate-700">
                    {player.breakdown.explanation}
                  </p>

                  {/* Consolidated 1-Line Risk Alerts */}
                  {player.breakdown.riskAlerts.length > 0 && (
                    <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-1.5 text-[11px] font-medium text-amber-900">
                      <AlertTriangle
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600"
                        aria-hidden="true"
                      />
                      <span>{player.breakdown.riskAlerts.join(" · ")}</span>
                    </div>
                  )}
                </div>

                {/* Zone 2: Key Numbers + Delta vs Incumbent (Center) */}
                <div className="lg:col-span-5">
                  <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 px-3.5 py-3 sm:grid-cols-5">
                    <div className="col-span-2 sm:col-span-1">
                      <div className="text-[11px] text-slate-600">Minutagem</div>
                      <div className="mt-1">
                        <MinutesBar
                          pct={player.hasOfficialStats ? player.minutesPct : null}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-600">Jogos / Min</div>
                      <div className="mt-1 text-xs font-semibold tabular-nums text-slate-900">
                        {player.hasOfficialStats &&
                        player.matchesPlayed !== null &&
                        player.totalMinutes !== null
                          ? `${player.matchesPlayed} · ${player.totalMinutes}'`
                          : "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-600">G/90</div>
                      <div className="mt-1 text-xs font-semibold tabular-nums text-slate-900">
                        {player.hasOfficialStats && player.goalsPer90 !== null
                          ? player.goalsPer90.toFixed(2)
                          : "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-600">A/90</div>
                      <div className="mt-1 text-xs font-semibold tabular-nums text-slate-900">
                        {player.hasOfficialStats && player.assistsPer90 !== null
                          ? player.assistsPer90.toFixed(2)
                          : "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-600">Prateleira</div>
                      <div className="mt-1.5">
                        <SalaryTierPips tier={player.salaryTierEstimate} />
                      </div>
                    </div>
                  </div>

                  {/* Modern Position KPIs Strip (avgRating + top 2 role KPIs) */}
                  {hasModernKpiRow && (
                    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-700">
                      {modernKpiSummary.avgRatingFormatted !== null && (
                        <span className="inline-flex items-center rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-900">
                          Nota {modernKpiSummary.avgRatingFormatted}
                        </span>
                      )}
                      {modernKpiSummary.positionKpis.length > 0 && (
                        <span className="tabular-nums text-slate-700">
                          {modernKpiSummary.positionKpis.map((kpi, idx) => (
                            <span key={kpi.key}>
                              {idx > 0 && (
                                <span className="mx-1.5 text-slate-400" aria-hidden="true">
                                  ·
                                </span>
                              )}
                              <span className="text-slate-500">{kpi.label}</span>{" "}
                              <strong className="font-semibold text-slate-900">{kpi.value}</strong>
                            </span>
                          ))}
                        </span>
                      )}
                    </div>
                  )}

                  {(player.benchmarkPlayerName || player.deltaAge !== null) && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                      <span className="font-medium">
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

                {/* Zone 3: FitScore + 2 Direct Action Buttons (Right) */}
                <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3 lg:col-span-2 lg:flex-col lg:items-stretch lg:border-t-0 lg:pt-0">
                  <div className="flex lg:justify-center">
                    <FitScoreBadge score={player.fitScore} />
                  </div>
                  <div className="flex flex-1 items-center justify-end gap-2 lg:flex-col lg:items-stretch">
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
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
