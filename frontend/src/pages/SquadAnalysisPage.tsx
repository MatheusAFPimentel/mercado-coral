import { useState } from "react";
import {
  ArrowRight,
  Clock,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Star,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { scoutApi } from "../api/client";
import { useAuth } from "../context/AuthContext";
import type {
  ClubNeed,
  ClubNeedPayload,
  Position,
  PositionGap,
  Priority,
  ShortlistItem,
  SquadAnalysisResponse,
} from "../types/scout";
import { POSITION_LABELS } from "../types/scout";
import {
  AvailabilityBadge,
  Card,
  ContractExpiryBadge,
  DataConfidenceBadge,
  DataSourceLegend,
  FootBadge,
  MetricLabel,
  MinutesBar,
  PriorityBadge,
  SalaryTierPips,
  YouthPromotedBadge,
} from "../components/UiPrimitives";
import { formatDecimalPtBr } from "../utils/modernKpis";
import { SquadPitchView } from "../components/SquadPitchView";

interface Props {
  analysis: SquadAnalysisResponse;
  shortlist: ShortlistItem[];
  onExplorePosition: (position: Position) => void;
  onComparePlayer: (playerId: number) => void;
  onNeedsChanged: () => void;
  onNotify: (message: string) => void;
}

type SquadSubTab = "pitch" | "gaps" | "players" | "needs";
type SquadOriginFilter = "all" | "pro" | "youth";

const DEFAULT_FORM: ClubNeedPayload = {
  position: "LAT",
  priority: "HIGH",
  minMinutesPct: 50,
  maxAge: 28,
  maxSalaryTier: 2,
  notes: "",
};

export function SquadAnalysisPage({
  analysis,
  shortlist,
  onExplorePosition,
  onComparePlayer,
  onNeedsChanged,
  onNotify,
}: Props) {
  const { isAuthenticated, openAuthModal } = useAuth();
  const highGaps = analysis.positionGaps.filter((g) => g.gapSeverity === "HIGH").length;
  const configuredPositions = new Set(analysis.configuredNeeds.map((n) => n.position));
  const suggestedHighGaps = analysis.positionGaps.filter(
    (g) => g.gapSeverity === "HIGH" && !configuredPositions.has(g.position)
  );

  const [activeSubTab, setActiveSubTab] = useState<SquadSubTab>("pitch");
  const [formOpen, setFormOpen] = useState(false);
  const [editingNeedId, setEditingNeedId] = useState<number | null>(null);
  const [form, setForm] = useState<ClubNeedPayload>(DEFAULT_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [adoptingPosition, setAdoptingPosition] = useState<Position | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [squadSearch, setSquadSearch] = useState<string>("");
  const [originFilter, setOriginFilter] = useState<SquadOriginFilter>("all");

  const youthCount = analysis.players.filter((p) => p.youthPromoted === true).length;
  const proCount = analysis.players.length - youthCount;
  const normalizedSearch = squadSearch.trim().toLowerCase();
  const filteredPlayers = analysis.players.filter((p) => {
    if (originFilter === "youth" && !p.youthPromoted) return false;
    if (originFilter === "pro" && p.youthPromoted) return false;
    if (normalizedSearch && !p.name.toLowerCase().includes(normalizedSearch)) return false;
    return true;
  });

  function openCreateForm() {
    if (!isAuthenticated) {
      openAuthModal({
        message: "Entre ou crie uma conta gratuita para cadastrar metas de contratação.",
      });
      return;
    }
    setEditingNeedId(null);
    setForm({
      ...DEFAULT_FORM,
      maxSalaryTier: Math.min(5, analysis.club.budgetTier),
    });
    setFormError(null);
    setFormOpen(true);
  }

  function openEditForm(need: ClubNeed) {
    if (!isAuthenticated) {
      openAuthModal({
        message: "Entre ou crie uma conta gratuita para editar metas de contratação.",
      });
      return;
    }
    setEditingNeedId(need.id);
    setForm({
      position: need.position,
      priority: need.priority,
      minMinutesPct: Number(need.minMinutesPct),
      maxAge: need.maxAge,
      maxSalaryTier: need.maxSalaryTier,
      notes: need.notes ?? "",
    });
    setFormError(null);
    setFormOpen(true);
  }

  async function handleSubmitNeed(e: React.FormEvent) {
    e.preventDefault();
    if (!isAuthenticated) {
      openAuthModal({
        message: "Entre ou crie uma conta gratuita para salvar metas de contratação.",
      });
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      const payload: ClubNeedPayload = {
        ...form,
        notes: form.notes?.trim() || undefined,
      };
      if (editingNeedId !== null) {
        await scoutApi.updateClubNeed(analysis.club.id, editingNeedId, payload);
        onNotify("Meta atualizada com sucesso.");
      } else {
        await scoutApi.createClubNeed(analysis.club.id, payload);
        onNotify("Nova meta cadastrada com sucesso.");
      }
      setFormOpen(false);
      setEditingNeedId(null);
      onNeedsChanged();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Erro ao salvar meta.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAdoptGapAsNeed(gap: PositionGap) {
    if (!isAuthenticated) {
      openAuthModal({
        message: "Entre ou crie uma conta gratuita para adotar metas de contratação.",
      });
      return;
    }
    setAdoptingPosition(gap.position);
    setFormError(null);
    try {
      const payload: ClubNeedPayload = {
        position: gap.position,
        priority: "HIGH",
        minMinutesPct: 50,
        maxAge: 28,
        maxSalaryTier: Math.min(5, Math.max(1, analysis.club.budgetTier)),
        notes: gap.diagnosis.slice(0, 500),
      };
      await scoutApi.createClubNeed(analysis.club.id, payload);
      onNotify(`Meta de ${gap.positionLabel} adicionada às prioridades do clube.`);
      onNeedsChanged();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Erro ao adotar meta de contratação.");
    } finally {
      setAdoptingPosition(null);
    }
  }

  async function handleDeleteNeed(needId: number) {
    if (!isAuthenticated) {
      openAuthModal({
        message: "Entre ou crie uma conta gratuita para excluir metas de contratação.",
      });
      return;
    }
    setDeletingId(needId);
    try {
      await scoutApi.deleteClubNeed(analysis.club.id, needId);
      setConfirmDeleteId(null);
      onNotify("Meta removida com sucesso.");
      onNeedsChanged();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Erro ao remover meta.");
    } finally {
      setDeletingId(null);
    }
  }

  const subTabs: Array<{ id: SquadSubTab; label: string }> = [
    { id: "pitch", label: "Campinho & Profundidade" },
    { id: "gaps", label: "Carências por Setor" },
    { id: "players", label: `Elenco Atual (${analysis.squadSize})` },
    { id: "needs", label: `Metas de Contratação (${analysis.configuredNeeds.length})` },
  ];

  return (
    <div className="space-y-5">
      {/* Page Title */}
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Raio-X do Elenco — {analysis.club.name}
        </h1>
        <p className="mt-0.5 text-sm text-slate-600">
          Diagnóstico automático por setor, elenco da temporada 2027 e metas prioritárias de contratação.
        </p>
      </div>

      {/* 4 Compact KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Elenco Atual</span>
            <Users className="h-4 w-4 text-slate-500" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">
            {analysis.squadSize}
          </p>
          <p className="mt-0.5 text-xs text-slate-600">
            Prateleira {analysis.club.budgetTier}/5
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Idade Média</span>
            <Clock className="h-4 w-4 text-slate-500" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">
            {analysis.averageAge !== null ? (
              <>
                {analysis.averageAge.toFixed(1)}{" "}
                <span className="text-sm font-medium text-slate-600">anos</span>
              </>
            ) : (
              "—"
            )}
          </p>
          <p className="mt-0.5 text-xs text-slate-600">
            {analysis.averageAge !== null ? "PE + Série B" : "Aguardando API-Football"}
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between gap-2 text-slate-600">
            <MetricLabel
              label="Nota Média do Elenco"
              tooltip="Média das notas oficiais da API-Football dos atletas do elenco com estatísticas importadas"
              className="text-[11px] font-semibold uppercase tracking-wider"
            />
            <Star className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">
            {analysis.averageRating != null ? formatDecimalPtBr(analysis.averageRating, 2) : "—"}
          </p>
          <p className="mt-0.5 text-xs tabular-nums text-slate-600">
            {analysis.officialStatsCount}/{analysis.squadSize} atletas com dados oficiais
          </p>
        </Card>

        <Card className="border-red-200 bg-red-50/40 p-4">
          <div className="flex items-center justify-between text-red-700">
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              Carências Críticas
            </span>
            <ShieldAlert className="h-4 w-4 text-red-600" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-red-700">{highGaps}</p>
          <p className="mt-0.5 text-xs text-red-700">Prioridade alta</p>
        </Card>
      </div>

      {/* 4 Internal Sub-Tabs */}
      <div
        role="tablist"
        aria-label="Seções do Raio-X do Elenco"
        className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2"
      >
        {subTabs.map((tab) => {
          const selected = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              id={`squad-tab-${tab.id}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls={`squad-panel-${tab.id}`}
              onClick={() => setActiveSubTab(tab.id)}
              className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                selected
                  ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                  : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Sub-Tab 1: Positional Gap Diagnosis */}
      {activeSubTab === "gaps" && (
        <section
          id="squad-panel-gaps"
          role="tabpanel"
          aria-labelledby="squad-tab-gaps"
          className="space-y-3"
        >
          <div
            role="note"
            aria-label="Como o Raio-X classifica cada setor"
            className="rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3"
          >
            <p className="text-xs font-semibold text-slate-800">
              Como o Raio-X classifica cada setor
            </p>
            <ul className="mt-2 grid gap-2 text-xs leading-relaxed text-slate-600 md:grid-cols-3 md:gap-4">
              <li className="flex items-start gap-2">
                <span
                  className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-emerald-600"
                  aria-hidden="true"
                />
                <span>
                  <strong className="font-semibold text-slate-800">Titular consolidado:</strong>{" "}
                  &ge; 45% dos minutos em 2026 <strong>ou</strong> histórico forte em 2025 (&ge;
                  1.500 min) com titularidade em 2026.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span
                  className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-amber-500"
                  aria-hidden="true"
                />
                <span>
                  <strong className="font-semibold text-slate-800">Atenção:</strong> titular vindo
                  de poucos minutos em 2026 (validar ritmo/lesão), setor envelhecido ou atletas
                  ainda sem stats.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span
                  className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-red-600"
                  aria-hidden="true"
                />
                <span>
                  <strong className="font-semibold text-slate-800">Carência Alta:</strong> nenhum
                  atleta com minutagem consolidada em 2025–2026 ou falta de reposição.
                </span>
              </li>
            </ul>
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {analysis.positionGaps.map((gap) => {
              const isCritical = gap.gapSeverity === "HIGH";
              return (
                <Card key={gap.position} className="flex flex-col justify-between p-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg bg-slate-900 px-2 py-0.5 text-xs font-bold text-white">
                          {gap.position}
                        </span>
                        <span className="font-semibold text-slate-900">{gap.positionLabel}</span>
                      </div>
                      <PriorityBadge priority={gap.gapSeverity} />
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center tabular-nums">
                      <div>
                        <div className="text-[11px] text-slate-600">Atletas</div>
                        <div className="text-sm font-bold text-slate-900">{gap.totalPlayers}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-600">Confiáveis</div>
                        <div className="text-sm font-bold text-slate-900">{gap.reliablePlayers}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-600">Idade Méd.</div>
                        <div className="text-sm font-bold text-slate-900">
                          {gap.averageAge !== null && gap.averageAge > 0
                            ? gap.averageAge.toFixed(1)
                            : "—"}
                        </div>
                      </div>
                    </div>

                    <p className="mt-3 text-xs leading-relaxed text-slate-600">{gap.diagnosis}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onExplorePosition(gap.position)}
                    className={`mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                      isCritical
                        ? "bg-red-600 text-white hover:bg-red-700"
                        : "border border-slate-300 bg-white text-slate-800 hover:border-slate-900 hover:bg-slate-50"
                    }`}
                  >
                    Buscar reforço
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {/* Sub-Tab 2: Tactical Pitch & Depth Matrix */}
      {activeSubTab === "pitch" && (
        <section
          id="squad-panel-pitch"
          role="tabpanel"
          aria-labelledby="squad-tab-pitch"
        >
          <SquadPitchView
            analysis={analysis}
            shortlist={shortlist}
            onExplorePosition={onExplorePosition}
            onComparePlayer={onComparePlayer}
          />
        </section>
      )}

      {/* Sub-Tab 3: Current Squad Table */}
      {activeSubTab === "players" && (
        <section
          id="squad-panel-players"
          role="tabpanel"
          aria-labelledby="squad-tab-players"
          className="space-y-3"
        >
          <DataSourceLegend />
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Elenco Atual — {analysis.club.name}
                </h2>
                <p className="text-xs text-slate-600">
                  {normalizedSearch || originFilter !== "all"
                    ? `Exibindo ${filteredPlayers.length} de ${analysis.players.length} atletas.`
                    : "Ordenado por setor e % de minutos disputados na temporada."}
                </p>
              </div>
              {analysis.squadSize > 0 && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <div
                    role="group"
                    aria-label="Filtrar elenco por origem"
                    className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5"
                  >
                    {(
                      [
                        { id: "all", label: "Todos", count: analysis.players.length },
                        { id: "pro", label: "Profissional", count: proCount },
                        { id: "youth", label: "Base Sub-20", count: youthCount },
                      ] as const
                    ).map((opt) => {
                      const active = originFilter === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setOriginFilter(opt.id)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                            active
                              ? "bg-slate-900 text-white shadow-xs"
                              : "text-slate-700 hover:text-slate-900"
                          }`}
                        >
                          <span>{opt.label}</span>
                          <span
                            className={`tabular-nums text-[11px] ${
                              active ? "text-slate-200" : "text-slate-500"
                            }`}
                          >
                            ({opt.count})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="relative w-full sm:w-64">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="Buscar atleta no elenco por nome"
                    maxLength={100}
                    value={squadSearch}
                    onChange={(e) => setSquadSearch(e.target.value)}
                    placeholder="Buscar atleta por nome..."
                    className="w-full rounded-xl border border-slate-300 bg-white py-1.5 pr-8 pl-8 text-xs text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                  />
                  {squadSearch && (
                    <button
                      type="button"
                      onClick={() => setSquadSearch("")}
                      aria-label="Limpar busca"
                      className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-slate-500 hover:text-slate-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                  </div>
                </div>
              )}
            </div>

            {analysis.squadSize === 0 ? (
              <div className="p-8 text-center">
                <Users className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
                <h3 className="mt-3 text-sm font-semibold text-slate-900">
                  Elenco ainda não importado para este clube
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Importe via ETL ou cadastre metas na aba Metas de Contratação para usar o Radar.
                </p>
              </div>
            ) : filteredPlayers.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-600">
                {normalizedSearch
                  ? <>Nenhum atleta encontrado com &ldquo;{squadSearch}&rdquo;.</>
                  : "Nenhum atleta encontrado para o filtro selecionado."}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Atleta</th>
                      <th className="px-4 py-3">Pos</th>
                      <th className="px-4 py-3">Origem do Dado</th>
                      <th className="px-4 py-3">Pé</th>
                      <th className="px-4 py-3 text-right">Idade</th>
                      <th className="px-4 py-3">Minutagem</th>
                      <th className="px-4 py-3 text-right">Jogos</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">
                        <MetricLabel
                          label="Gols / jogo"
                          tooltip="Média de gols a cada 90 minutos em campo."
                          align="right"
                        />
                      </th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">
                        <MetricLabel
                          label="Assist. / jogo"
                          tooltip="Média de assistências a cada 90 minutos em campo."
                          align="right"
                        />
                      </th>
                      <th className="px-4 py-3">Prateleira</th>
                      <th className="px-4 py-3">Contrato</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPlayers.map((player) => (
                      <tr key={player.playerId} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-medium text-slate-900">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs font-bold tabular-nums text-slate-700">
                              {player.shirtNumber ?? "–"}
                            </span>
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span>{player.name}</span>
                                <YouthPromotedBadge
                                  youthPromoted={player.youthPromoted}
                                  note={player.sourceNote}
                                />
                              </div>
                              <div className="text-[11px] font-normal text-slate-600">
                                {player.competitionName}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-800"
                            title={POSITION_LABELS[player.primaryPosition]}
                          >
                            {player.primaryPosition}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col items-start gap-1">
                            <DataConfidenceBadge
                              confidence={player.dataConfidence}
                              source={player.dataSource}
                              note={player.sourceNote}
                              labelOverride={
                                player.dataConfidence === "OFFICIAL"
                                  ? "Anunciado"
                                  : player.dataConfidence === "NEWS_RUMOR"
                                    ? "Imprensa"
                                    : undefined
                              }
                            />
                            <span
                              className={`text-[11px] whitespace-nowrap ${
                                player.hasOfficialStats
                                  ? "font-medium text-emerald-700"
                                  : "text-slate-500"
                              }`}
                            >
                              {player.hasOfficialStats
                                ? "Stats 2026: API-Football"
                                : "Sem stats 2026"}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {player.preferredFoot ? (
                            <FootBadge foot={player.preferredFoot} />
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                          {player.age !== null ? player.age : "—"}
                        </td>
                        <td className="px-4 py-3">
                          <MinutesBar
                            pct={player.hasOfficialStats ? player.minutesPct : null}
                          />
                          {player.prevSeasonMinutes != null && player.prevSeasonYear != null && (
                            <div className="mt-1 whitespace-nowrap text-[11px] tabular-nums text-slate-600">
                              Hist. {player.prevSeasonYear}:{" "}
                              {player.prevSeasonMatches != null
                                ? `${player.prevSeasonMatches}J · `
                                : ""}
                              {player.prevSeasonMinutes.toLocaleString("pt-BR")}&apos;
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                          {player.hasOfficialStats && player.matchesPlayed !== null
                            ? player.matchesPlayed
                            : "—"}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                          {player.hasOfficialStats && player.goalsPer90 !== null
                            ? formatDecimalPtBr(player.goalsPer90, 2)
                            : "—"}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                          {player.hasOfficialStats && player.assistsPer90 !== null
                            ? formatDecimalPtBr(player.assistsPer90, 2)
                            : "—"}
                        </td>
                        <td className="px-4 py-3">
                          <SalaryTierPips tier={player.salaryTierEstimate} />
                        </td>
                        <td className="px-4 py-3">
                          {player.contractUntil === null &&
                          player.availabilityStatus === "ACTIVE" ? (
                            <span className="text-xs text-slate-500 whitespace-nowrap">
                              Não divulgado
                            </span>
                          ) : (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <AvailabilityBadge status={player.availabilityStatus} />
                              <ContractExpiryBadge
                                monthsRemaining={player.contractMonthsRemaining}
                              />
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </section>
      )}

      {/* Sub-Tab 3: Configured Club Needs CRUD */}
      {activeSubTab === "needs" && (
        <section
          id="squad-panel-needs"
          role="tabpanel"
          aria-labelledby="squad-tab-needs"
        >
          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Metas de Contratação ({analysis.configuredNeeds.length})
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  Carências por Setor são calculadas automaticamente pelos números do elenco; aqui
                  ficam as Metas priorizadas pela diretoria para guiar o Radar.
                </p>
              </div>
              <button
                type="button"
                onClick={openCreateForm}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-red-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Nova Meta
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
              >
                {formError}
              </div>
            )}

            {formOpen && (
              <form
                onSubmit={handleSubmitNeed}
                className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4"
              >
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {editingNeedId !== null ? "Editar Meta" : "Cadastrar Nova Meta"}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setFormOpen(false);
                      setEditingNeedId(null);
                    }}
                    className="rounded-lg p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                    aria-label="Fechar formulário"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <label className="block text-xs font-medium text-slate-700">
                    Posição
                    <select
                      value={form.position}
                      onChange={(e) => setForm({ ...form, position: e.target.value as Position })}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                    >
                      {(Object.keys(POSITION_LABELS) as Position[]).map((pos) => (
                        <option key={pos} value={pos}>
                          {pos} — {POSITION_LABELS[pos]}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-xs font-medium text-slate-700">
                    Prioridade
                    <select
                      value={form.priority}
                      onChange={(e) => setForm({ ...form, priority: e.target.value as Priority })}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                    >
                      <option value="HIGH">Alta</option>
                      <option value="MEDIUM">Média</option>
                      <option value="LOW">Baixa</option>
                    </select>
                  </label>

                  <label className="block text-xs font-medium text-slate-700">
                    Minutagem Mín. (%)
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={5}
                      value={form.minMinutesPct}
                      onChange={(e) =>
                        setForm({ ...form, minMinutesPct: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                      required
                    />
                  </label>

                  <label className="block text-xs font-medium text-slate-700">
                    Idade Máxima
                    <input
                      type="number"
                      min={16}
                      max={45}
                      value={form.maxAge}
                      onChange={(e) => setForm({ ...form, maxAge: Number(e.target.value) })}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                      required
                    />
                  </label>

                  <label className="block text-xs font-medium text-slate-700">
                    Teto Salarial (1–5)
                    <select
                      value={form.maxSalaryTier}
                      onChange={(e) =>
                        setForm({ ...form, maxSalaryTier: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                    >
                      {[1, 2, 3, 4, 5].map((tier) => (
                        <option key={tier} value={tier}>
                          Faixa {tier}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
                  <label className="block flex-1 text-xs font-medium text-slate-700">
                    Observações do Departamento (opcional, máx. 500 caracteres)
                    <input
                      type="text"
                      maxLength={500}
                      value={form.notes ?? ""}
                      onChange={(e) => setForm({ ...form, notes: e.target.value })}
                      placeholder="Ex.: Lateral esquerdo com boa chegada e contrato curto."
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                    />
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFormOpen(false);
                        setEditingNeedId(null);
                      }}
                      className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-red-600 disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                    >
                      {submitting
                        ? "Salvando..."
                        : editingNeedId !== null
                          ? "Salvar Alterações"
                          : "Cadastrar Meta"}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {analysis.configuredNeeds.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-600">
                Nenhuma meta cadastrada para {analysis.club.name}. Clique em{" "}
                <strong>+ Nova Meta</strong> ou explore o Radar diretamente.
              </div>
            ) : (
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {analysis.configuredNeeds.map((need) => (
                  <div
                    key={need.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-bold text-white">
                            {need.position}
                          </span>
                          <span className="text-sm font-semibold text-slate-900">
                            {POSITION_LABELS[need.position]}
                          </span>
                          <PriorityBadge priority={need.priority} />
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Editar meta de ${POSITION_LABELS[need.position]}`}
                            onClick={() => openEditForm(need)}
                            className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-200 hover:text-slate-900 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                            title="Editar meta"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          {confirmDeleteId === need.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={deletingId === need.id}
                                onClick={() => handleDeleteNeed(need.id)}
                                className="rounded-lg bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                disabled={deletingId === need.id}
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              aria-label={`Excluir meta de ${POSITION_LABELS[need.position]}`}
                              onClick={() => setConfirmDeleteId(need.id)}
                              className="rounded-lg p-1.5 text-slate-600 transition hover:bg-red-50 hover:text-red-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                              title="Excluir meta"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-600 tabular-nums">
                        <span>Minutagem &ge; {Number(need.minMinutesPct).toFixed(0)}%</span>
                        <span aria-hidden="true">·</span>
                        <span>Idade &le; {need.maxAge} anos</span>
                        <span aria-hidden="true">·</span>
                        <span>Teto Faixa {need.maxSalaryTier}/5</span>
                      </div>

                      {need.notes && (
                        <p className="mt-2 text-xs leading-relaxed text-slate-600">{need.notes}</p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onExplorePosition(need.position)}
                      className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition hover:border-red-600 hover:text-red-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                    >
                      Abrir no Radar
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {suggestedHighGaps.length > 0 && (
              <div className="mt-6 border-t border-slate-200 pt-5">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-red-600" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    Sugeridas pelo Raio-X (Carência Alta)
                  </h3>
                </div>
                <p className="mt-0.5 text-xs text-slate-600">
                  Setores detectados com carência alta que ainda não possuem meta cadastrada.
                </p>

                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  {suggestedHighGaps.map((gap) => {
                    const isAdopting = adoptingPosition === gap.position;
                    return (
                      <div
                        key={gap.position}
                        className="flex flex-col justify-between rounded-xl border border-dashed border-red-200 bg-red-50/40 p-4"
                      >
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-bold text-white">
                                {gap.position}
                              </span>
                              <span className="text-sm font-semibold text-slate-900">
                                {gap.positionLabel}
                              </span>
                            </div>
                            <PriorityBadge priority={gap.gapSeverity} />
                          </div>
                          <p className="mt-2 text-xs leading-relaxed text-slate-700">
                            {gap.diagnosis}
                          </p>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={adoptingPosition !== null}
                            onClick={() => handleAdoptGapAsNeed(gap)}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            {isAdopting ? "Adotando..." : "Adotar como Meta"}
                          </button>
                          <button
                            type="button"
                            onClick={() => onExplorePosition(gap.position)}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition hover:border-slate-900 hover:bg-slate-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                          >
                            Ver no Radar
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </Card>
        </section>
      )}
    </div>
  );
}
