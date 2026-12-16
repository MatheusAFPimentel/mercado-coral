import { useEffect, useState } from "react";
import {
  BookmarkCheck,
  BookmarkPlus,
  Calendar,
  CheckCircle2,
  Database,
  GitCompare,
  Info,
  RotateCcw,
  Search,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { scoutApi } from "../api/client";
import { useAuth } from "../context/AuthContext";
import type {
  ClubNeed,
  OpportunityPlayer,
  OpportunityResponse,
  OpportunityTier,
  Position,
} from "../types/scout";
import { POSITION_LABELS } from "../types/scout";
import { getRadarModernKpis } from "../utils/modernKpis";
import {
  Card,
  DataConfidenceBadge,
  DataSourceLegend,
  FitScoreBadge,
  MinutesBar,
  ShortlistBadge,
} from "../components/UiPrimitives";

interface Props {
  clubId: number;
  clubName: string;
  clubBudgetTier: number;
  configuredNeeds: ClubNeed[];
  onComparePlayer: (playerId: number) => void;
  onShortlistChanged: () => void;
  onNotify: (message: string) => void;
}

interface TierTabMeta {
  id: OpportunityTier;
  tabId: string;
  label: string;
  shortSeasonBadge: string;
  description: string;
  icon: typeof Sparkles;
}

const TIER_TABS: TierTabMeta[] = [
  {
    id: "SERIE_A_LOAN",
    tabId: "tab-serie-a-loan",
    label: "Sem espaço na Série A (2026)",
    shortSeasonBadge: "Série A · 2026",
    description:
      "Atletas de clubes da Série A 2026 com baixa minutagem (150–1700 min e ≤ 50% dos jogos), priorizando jovens Sub-24 ou boa Nota Média viáveis para empréstimo.",
    icon: Sparkles,
  },
  {
    id: "SERIE_C_STANDOUT",
    tabId: "tab-serie-c-standout",
    label: "Destaques da Série C (2025)",
    shortSeasonBadge: "Série C · 2025",
    description:
      "Atletas com alta minutagem (≥ 900 min e ≥ 55%) e forte entrega na função na Série C 2025. Dados oficiais históricos da temporada anterior.",
    icon: TrendingUp,
  },
];

const MAX_AGE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "", label: "Qualquer idade" },
  { value: "22", label: "Até 22 anos" },
  { value: "24", label: "Até 24 anos" },
  { value: "26", label: "Até 26 anos" },
  { value: "28", label: "Até 28 anos" },
  { value: "30", label: "Até 30 anos" },
  { value: "33", label: "Até 33 anos" },
];

export function OpportunitiesPage({
  clubId,
  clubName,
  clubBudgetTier,
  configuredNeeds,
  onComparePlayer,
  onShortlistChanged,
  onNotify,
}: Props) {
  const { isAuthenticated, openAuthModal } = useAuth();

  const [tier, setTier] = useState<OpportunityTier>("SERIE_A_LOAN");
  const [position, setPosition] = useState<Position | "">("");
  const [maxAge, setMaxAge] = useState<string>("");
  const [onlyClubNeeds, setOnlyClubNeeds] = useState<boolean>(false);

  const [data, setData] = useState<OpportunityResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);

  const activeTabMeta = TIER_TABS.find((t) => t.id === tier) ?? TIER_TABS[0];
  const isSerieC = tier === "SERIE_C_STANDOUT";

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    scoutApi
      .getOpportunities(
        {
          clubId,
          tier,
          position,
          maxAge: maxAge ? Number(maxAge) : undefined,
          onlyClubNeeds,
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
          setError(
            err instanceof Error
              ? err.message
              : "Erro ao carregar oportunidades de mercado."
          );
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
  }, [clubId, tier, position, maxAge, onlyClubNeeds]);

  function handleResetFilters() {
    setPosition("");
    setMaxAge("");
    setOnlyClubNeeds(false);
  }

  function handleTabKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const nextIndex = (index + (event.key === "ArrowRight" ? 1 : -1) + TIER_TABS.length) % TIER_TABS.length;
      const nextTab = TIER_TABS[nextIndex];
      setTier(nextTab.id);
      document.getElementById(nextTab.tabId)?.focus();
    }
  }

  async function handleSaveShortlist(player: OpportunityPlayer) {
    if (!isAuthenticated) {
      openAuthModal({
        message: "Entre ou crie uma conta gratuita para salvar sua shortlist pessoal.",
      });
      return;
    }

    setSavingId(player.playerId);
    setError(null);
    try {
      let need =
        configuredNeeds.find((n) => n.position === player.primaryPosition) ??
        configuredNeeds[0];

      if (!need) {
        need = await scoutApi.createClubNeed(clubId, {
          position: player.primaryPosition,
          priority: "MEDIUM",
          minMinutesPct: 35,
          maxAge: maxAge ? Math.max(16, Math.min(45, Number(maxAge))) : 28,
          maxSalaryTier: Math.max(1, Math.min(5, clubBudgetTier || 2)),
          notes: `Carência criada automaticamente ao salvar ${player.name} na shortlist.`,
        });
      }

      const saved = await scoutApi.upsertShortlist({
        clubNeedId: need.id,
        playerId: player.playerId,
        status: player.shortlistStatus ?? "WATCHING",
        analystNotes: `Oportunidade (${player.opportunityScore.toFixed(1)}) · ${player.opportunityTag} · ${player.opportunityReason}`,
      });

      setData((prev) =>
        prev
          ? {
              ...prev,
              opportunities: prev.opportunities.map((item) =>
                item.playerId === player.playerId
                  ? { ...item, shortlistStatus: saved.status }
                  : item
              ),
            }
          : prev
      );

      onShortlistChanged();
      onNotify(`${player.name} salvo na shortlist.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar na shortlist.");
    } finally {
      setSavingId(null);
    }
  }

  const hasActiveFilters = position !== "" || maxAge !== "" || onlyClubNeeds;

  return (
    <div className="space-y-5">
      {/* Page Title */}
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Oportunidades de Mercado
        </h1>
        <p className="mt-0.5 text-sm text-slate-600">
          Contratações de alto ROI nas divisões acima e abaixo do {clubName} com dados oficiais.
        </p>
      </div>

      {/* 2 Clean Sub-Tabs (role="tablist") */}
      <div
        role="tablist"
        aria-label="Tipo de oportunidade"
        className="grid grid-cols-1 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1.5 sm:grid-cols-2"
      >
        {TIER_TABS.map((tab, index) => {
          const active = tier === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              id={tab.tabId}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls="opportunities-panel"
              tabIndex={active ? 0 : -1}
              onClick={() => setTier(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, index)}
              className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                active
                  ? "bg-white text-red-700 shadow-xs ring-1 ring-red-200"
                  : "text-slate-700 hover:bg-white/60 hover:text-slate-900"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Panel */}
      <div
        id="opportunities-panel"
        role="tabpanel"
        aria-labelledby={activeTabMeta.tabId}
        aria-busy={loading}
        className="space-y-4"
      >
        {/* Short Explanatory Strip */}
        <div
          className={`flex flex-wrap items-start gap-2.5 rounded-xl border px-4 py-3 text-xs leading-relaxed ${
            isSerieC
              ? "border-amber-200 bg-amber-50/70 text-amber-950"
              : "border-slate-200 bg-white text-slate-700"
          }`}
        >
          <Info
            className={`mt-0.5 h-4 w-4 shrink-0 ${
              isSerieC ? "text-amber-700" : "text-red-600"
            }`}
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-900">{activeTabMeta.label}</span>
              {isSerieC && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                  <Calendar className="h-3 w-3" aria-hidden="true" />
                  Temporada 2025
                </span>
              )}
            </div>
            <p>{activeTabMeta.description}</p>
          </div>
        </div>

        <DataSourceLegend
          officialSeasonText={
            isSerieC
              ? "números reais da Temporada 2025 (Série C)"
              : "números reais da temporada 2026 (Série A)"
          }
        />

        {/* Simple Filter Bar */}
        <Card className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="min-w-[180px] flex-1 sm:max-w-[230px]">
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

            <div className="min-w-[150px] flex-1 sm:max-w-[180px]">
              <select
                aria-label="Idade máxima"
                value={maxAge}
                onChange={(e) => setMaxAge(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
              >
                {MAX_AGE_OPTIONS.map((opt) => (
                  <option key={opt.value || "all"} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setOnlyClubNeeds((v) => !v)}
              aria-pressed={onlyClubNeeds}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                onlyClubNeeds
                  ? "border-emerald-600 bg-emerald-600 text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:border-emerald-500 hover:text-emerald-800"
              }`}
            >
              <Target className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Só carências do Santa Cruz</span>
            </button>

            <button
              type="button"
              onClick={handleResetFilters}
              disabled={!hasActiveFilters}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Limpar
            </button>
          </div>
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
              ? "Carregando oportunidades..."
              : data
                ? `${data.opportunities.length} oportunidades ranqueadas (de ${data.totalEvaluated} avaliados) · ${data.seasonLabel}`
                : ""}
          </p>
        </div>

        {/* Empty State */}
        {!loading && data && data.opportunities.length === 0 && (
          data.totalEvaluated === 0 ? (
            <Card className="p-8 sm:p-10 text-center">
              <Database className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
              <h2 className="mt-3 text-base font-semibold text-slate-900">
                Nenhuma oportunidade disponível nesta divisão
              </h2>
              <p className="mx-auto mt-1.5 max-w-xl text-sm text-slate-600">
                No ScoutCoral exibimos apenas estatísticas oficiais da API-Football. Assim que a
                base de {activeTabMeta.shortSeasonBadge} estiver sincronizada, os atletas aparecerão
                aqui.
              </p>
            </Card>
          ) : (
            <Card className="p-10 text-center">
              <Search className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
              <h2 className="mt-3 text-base font-semibold text-slate-900">
                Nenhuma oportunidade passou nos filtros atuais
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Tente ampliar a idade máxima, liberar todas as posições ou limpar os filtros.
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

        {/* Clean 3-Zone Opportunity Cards */}
        <div className="grid gap-3.5">
          {data?.opportunities.map((player, index) => {
            const positionText = player.secondaryPosition
              ? `${player.primaryPosition} / ${player.secondaryPosition}`
              : player.primaryPosition;

            const seasonBadgeLabel =
              player.seasonYear === 2025
                ? `Série C · ${player.seasonYear}`
                : `${player.competitionName.includes("Série A") ? "Série A" : player.competitionName} · ${player.seasonYear}`;

            const modernKpiSummary = getRadarModernKpis(player.primaryPosition, {
              ...player,
              hasOfficialStats: player.dataConfidence === "OFFICIAL",
            });

            const hasModernKpiRow =
              modernKpiSummary.avgRatingFormatted !== null ||
              modernKpiSummary.positionKpis.length > 0;

            return (
              <Card
                key={player.playerId}
                className="p-4 sm:p-5 transition hover:border-slate-300"
              >
                <div className="grid gap-4 lg:grid-cols-12 lg:items-center">
                  {/* Zone 1: Identity + Season & Opportunity Context (Left) */}
                  <div className="min-w-0 lg:col-span-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold tabular-nums text-slate-500">
                        #{index + 1}
                      </span>
                      <h2 className="text-base font-bold text-slate-900">
                        {player.name}
                      </h2>
                      <DataConfidenceBadge
                        confidence={player.dataConfidence}
                        source={player.dataSource}
                        note={player.sourceNote}
                      />
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                          player.seasonYear === 2025
                            ? "border-amber-200 bg-amber-50 text-amber-800"
                            : "border-slate-200 bg-slate-100 text-slate-700"
                        }`}
                      >
                        {seasonBadgeLabel}
                      </span>
                      <ShortlistBadge status={player.shortlistStatus} />
                    </div>

                    {/* Clean Metadata Line */}
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-slate-600">
                      <span className="font-semibold text-slate-800">{positionText}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-800">
                        {player.currentClubName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {player.age !== null ? `${player.age} anos` : "Idade não divulgada"}
                      </span>
                    </div>

                    {/* Subtle Opportunity Tag + Club Need Seal */}
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {player.opportunityTag && (
                        <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-800">
                          {player.opportunityTag}
                        </span>
                      )}
                      {player.fitsClubNeed && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                          Atende carência do Santa
                        </span>
                      )}
                    </div>

                    {/* 1-Sentence Reason */}
                    {player.opportunityReason && (
                      <p className="mt-2 text-xs leading-relaxed text-slate-700">
                        {player.opportunityReason}
                      </p>
                    )}
                  </div>

                  {/* Zone 2: Minutes, Games, Rating + Top 2 Position KPIs (Center) */}
                  <div className="lg:col-span-5">
                    <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 px-3.5 py-3 sm:grid-cols-4">
                      <div className="col-span-2 sm:col-span-1">
                        <div className="text-[11px] text-slate-600">Minutagem</div>
                        <div className="mt-1">
                          <MinutesBar pct={player.minutesPct} />
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-600">Jogos / Min</div>
                        <div className="mt-1 text-xs font-semibold tabular-nums text-slate-900">
                          {player.matchesPlayed !== null && player.totalMinutes !== null
                            ? `${player.matchesPlayed} · ${player.totalMinutes}'`
                            : "—"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-600">G/90</div>
                        <div className="mt-1 text-xs font-semibold tabular-nums text-slate-900">
                          {player.goalsPer90 !== null ? player.goalsPer90.toFixed(2) : "—"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-600">A/90</div>
                        <div className="mt-1 text-xs font-semibold tabular-nums text-slate-900">
                          {player.assistsPer90 !== null ? player.assistsPer90.toFixed(2) : "—"}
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
                                <strong className="font-semibold text-slate-900">
                                  {kpi.value}
                                </strong>
                              </span>
                            ))}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Zone 3: Opportunity Score + Direct Actions (Right) */}
                  <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3 lg:col-span-2 lg:flex-col lg:items-stretch lg:border-t-0 lg:pt-0">
                    <div className="flex lg:justify-center">
                      <FitScoreBadge score={player.opportunityScore} label="Score" />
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
                            <BookmarkCheck
                              className="h-3.5 w-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            Atualizar
                          </>
                        ) : (
                          <>
                            <BookmarkPlus
                              className="h-3.5 w-3.5 shrink-0"
                              aria-hidden="true"
                            />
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
    </div>
  );
}
