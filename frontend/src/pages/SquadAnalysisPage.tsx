import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { scoutApi } from "../api/client";
import type {
  ClubNeed,
  ClubNeedPayload,
  Position,
  Priority,
  SquadAnalysisResponse,
} from "../types/scout";
import { POSITION_LABELS } from "../types/scout";
import {
  AvailabilityBadge,
  Card,
  ContractExpiryBadge,
  FootBadge,
  MinutesBar,
  PriorityBadge,
  SalaryTierPips,
} from "../components/UiPrimitives";

interface Props {
  analysis: SquadAnalysisResponse;
  onExplorePosition: (position: Position) => void;
  onNeedsChanged: () => void;
  onNotify: (message: string) => void;
}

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
  onExplorePosition,
  onNeedsChanged,
  onNotify,
}: Props) {
  const highGaps = analysis.positionGaps.filter((g) => g.gapSeverity === "HIGH").length;

  const [formOpen, setFormOpen] = useState(false);
  const [editingNeedId, setEditingNeedId] = useState<number | null>(null);
  const [form, setForm] = useState<ClubNeedPayload>(DEFAULT_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [squadSearch, setSquadSearch] = useState<string>("");

  const normalizedSearch = squadSearch.trim().toLowerCase();
  const filteredPlayers = normalizedSearch
    ? analysis.players.filter((p) => p.name.toLowerCase().includes(normalizedSearch))
    : analysis.players;

  function openCreateForm() {
    setEditingNeedId(null);
    setForm({
      ...DEFAULT_FORM,
      maxSalaryTier: Math.min(5, analysis.club.budgetTier),
    });
    setFormError(null);
    setFormOpen(true);
  }

  function openEditForm(need: ClubNeed) {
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
    setSubmitting(true);
    setFormError(null);
    try {
      const payload: ClubNeedPayload = {
        ...form,
        notes: form.notes?.trim() || undefined,
      };
      if (editingNeedId !== null) {
        await scoutApi.updateClubNeed(analysis.club.id, editingNeedId, payload);
        onNotify("Carência atualizada com sucesso.");
      } else {
        await scoutApi.createClubNeed(analysis.club.id, payload);
        onNotify("Nova carência cadastrada com sucesso.");
      }
      setFormOpen(false);
      setEditingNeedId(null);
      onNeedsChanged();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Erro ao salvar carência.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteNeed(needId: number) {
    setDeletingId(needId);
    try {
      await scoutApi.deleteClubNeed(analysis.club.id, needId);
      setConfirmDeleteId(null);
      onNotify("Carência removida com sucesso.");
      onNeedsChanged();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Erro ao remover carência.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* KPI Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium uppercase tracking-wider">Elenco Atual</span>
            <Users className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 text-3xl font-bold tabular-nums text-slate-900">
            {analysis.squadSize}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Prateleira do clube: {analysis.club.budgetTier}/5
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium uppercase tracking-wider">Idade Média</span>
            <Clock className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 text-3xl font-bold tabular-nums text-slate-900">
            {analysis.squadSize > 0 ? (
              <>
                {analysis.averageAge.toFixed(1)}{" "}
                <span className="text-base font-normal">anos</span>
              </>
            ) : (
              "—"
            )}
          </p>
          <p className="mt-1 text-xs text-slate-500">Temporada 2027 (PE + Série B)</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium uppercase tracking-wider">Contratos Vencendo</span>
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-3xl font-bold tabular-nums text-amber-600">
            {analysis.expiringContractsCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Atletas com vínculo em risco de saída</p>
        </Card>

        <Card className="border-red-200 bg-red-50/40 p-5">
          <div className="flex items-center justify-between text-red-700">
            <span className="text-xs font-medium uppercase tracking-wider">Carências Críticas</span>
            <ShieldAlert className="h-4 w-4 text-red-600" />
          </div>
          <p className="mt-2 text-3xl font-bold tabular-nums text-red-700">{highGaps}</p>
          <p className="mt-1 text-xs text-red-600">Setores com baixa minutagem ou reposição</p>
        </Card>
      </div>

      {/* Configured Club Needs CRUD */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Carências Ativas do Clube ({analysis.configuredNeeds.length})
            </h2>
            <p className="text-xs text-slate-500">
              Perfis prioritários usados para pré-configurar o Radar e vincular atletas na Shortlist.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-red-700 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Nova Carência
          </button>
        </div>

        {formError && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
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
                {editingNeedId !== null ? "Editar Carência" : "Cadastrar Nova Carência"}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setEditingNeedId(null);
                }}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
                aria-label="Fechar formulário"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <label className="block text-xs font-medium text-slate-600">
                Posição
                <select
                  value={form.position}
                  onChange={(e) => setForm({ ...form, position: e.target.value as Position })}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {(Object.keys(POSITION_LABELS) as Position[]).map((pos) => (
                    <option key={pos} value={pos}>
                      {pos} — {POSITION_LABELS[pos]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-medium text-slate-600">
                Prioridade
                <select
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value as Priority })}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="HIGH">Alta</option>
                  <option value="MEDIUM">Média</option>
                  <option value="LOW">Baixa</option>
                </select>
              </label>

              <label className="block text-xs font-medium text-slate-600">
                Minutagem Mín. (%)
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={5}
                  value={form.minMinutesPct}
                  onChange={(e) => setForm({ ...form, minMinutesPct: Number(e.target.value) })}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900"
                  required
                />
              </label>

              <label className="block text-xs font-medium text-slate-600">
                Idade Máxima
                <input
                  type="number"
                  min={16}
                  max={45}
                  value={form.maxAge}
                  onChange={(e) => setForm({ ...form, maxAge: Number(e.target.value) })}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900"
                  required
                />
              </label>

              <label className="block text-xs font-medium text-slate-600">
                Teto Salarial (1–5)
                <select
                  value={form.maxSalaryTier}
                  onChange={(e) => setForm({ ...form, maxSalaryTier: Number(e.target.value) })}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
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
              <label className="block flex-1 text-xs font-medium text-slate-600">
                Observações do Departamento (opcional, máx. 500 caracteres)
                <input
                  type="text"
                  maxLength={500}
                  value={form.notes ?? ""}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Ex.: Lateral esquerdo com boa chegada e contrato curto."
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFormOpen(false);
                    setEditingNeedId(null);
                  }}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-red-600 disabled:opacity-50 cursor-pointer"
                >
                  {submitting
                    ? "Salvando..."
                    : editingNeedId !== null
                      ? "Salvar Alterações"
                      : "Cadastrar Carência"}
                </button>
              </div>
            </div>
          </form>
        )}

        {analysis.configuredNeeds.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
            Nenhuma carência cadastrada para {analysis.club.name}. Clique em{" "}
            <strong>+ Nova Carência</strong> ou explore o Radar diretamente.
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
                        onClick={() => openEditForm(need)}
                        className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
                        title="Editar carência"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      {confirmDeleteId === need.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={deletingId === need.id}
                            onClick={() => handleDeleteNeed(need.id)}
                            className="rounded-lg bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(need.id)}
                          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-red-50 hover:text-red-600 cursor-pointer"
                          title="Excluir carência"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-600 tabular-nums">
                    <span>Minutagem &ge; {Number(need.minMinutesPct).toFixed(0)}%</span>
                    <span>·</span>
                    <span>Idade &le; {need.maxAge} anos</span>
                    <span>·</span>
                    <span>Teto Faixa {need.maxSalaryTier}/5</span>
                  </div>

                  {need.notes && (
                    <p className="mt-2 text-xs leading-relaxed text-slate-600">{need.notes}</p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onExplorePosition(need.position)}
                  className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition hover:border-red-600 hover:text-red-600 cursor-pointer"
                >
                  Abrir no Radar
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Positional Gap Diagnosis */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Diagnóstico Automático por Posição
            </h2>
            <p className="text-sm text-slate-500">
              Detectado a partir de minutagem real (&ge;45%), idade média e vencimento contratual.
            </p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {analysis.positionGaps.map((gap) => (
            <Card key={gap.position} className="flex flex-col justify-between p-4">
              <div>
                <div className="flex items-center justify-between">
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
                    <div className="text-[11px] text-slate-500">Atletas</div>
                    <div className="text-sm font-bold text-slate-900">{gap.totalPlayers}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Confiáveis</div>
                    <div className="text-sm font-bold text-slate-900">{gap.reliablePlayers}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Idade Méd.</div>
                    <div className="text-sm font-bold text-slate-900">
                      {gap.averageAge > 0 ? gap.averageAge.toFixed(1) : "—"}
                    </div>
                  </div>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-slate-600">{gap.diagnosis}</p>
              </div>

              <button
                type="button"
                onClick={() => onExplorePosition(gap.position)}
                className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-600 cursor-pointer"
              >
                Buscar {gap.positionLabel} no Mercado
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </Card>
          ))}
        </div>
      </div>

      {/* Squad Table */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Elenco Atual — {analysis.club.name}
            </h2>
            <p className="text-xs text-slate-500">
              {normalizedSearch
                ? `Exibindo ${filteredPlayers.length} de ${analysis.players.length} atletas.`
                : "Ordenado por setor e % de minutos disputados na temporada."}
            </p>
          </div>
          {analysis.squadSize > 0 && (
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                aria-label="Buscar atleta no elenco por nome"
                value={squadSearch}
                onChange={(e) => setSquadSearch(e.target.value)}
                placeholder="Buscar atleta por nome..."
                className="w-full rounded-xl border border-slate-300 bg-white py-1.5 pr-8 pl-8 text-xs text-slate-900 focus:border-red-600 focus:outline-none"
              />
              {squadSearch && (
                <button
                  type="button"
                  onClick={() => setSquadSearch("")}
                  aria-label="Limpar busca"
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
        {analysis.squadSize === 0 ? (
          <div className="p-8 text-center">
            <Users className="mx-auto h-8 w-8 text-slate-300" />
            <h3 className="mt-3 text-sm font-semibold text-slate-900">
              Elenco ainda não importado para este clube
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Importe via ETL ou cadastre carências acima para usar o Radar de Contratações.
            </p>
          </div>
        ) : filteredPlayers.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Nenhum atleta encontrado com &ldquo;{squadSearch}&rdquo;.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Atleta</th>
                  <th className="px-4 py-3">Pos</th>
                  <th className="px-4 py-3">Pé</th>
                  <th className="px-4 py-3 text-right">Idade</th>
                  <th className="px-4 py-3">Minutagem</th>
                  <th className="px-4 py-3 text-right">Jogos</th>
                  <th className="px-4 py-3 text-right">G/90</th>
                  <th className="px-4 py-3 text-right">A/90</th>
                  <th className="px-4 py-3">Prateleira</th>
                  <th className="px-4 py-3">Contrato</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPlayers.map((player) => (
                  <tr key={player.playerId} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 text-xs font-bold tabular-nums text-slate-700">
                          {player.shirtNumber ?? "–"}
                        </span>
                        <div>
                          <div>{player.name}</div>
                          <div className="text-[11px] font-normal text-slate-400">
                            {player.competitionName}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700"
                        title={POSITION_LABELS[player.primaryPosition]}
                      >
                        {player.primaryPosition}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <FootBadge foot={player.preferredFoot} />
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                      {player.age}
                    </td>
                    <td className="px-4 py-3">
                      <MinutesBar pct={player.minutesPct} />
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                      {player.matchesPlayed}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                      {player.goalsPer90.toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                      {player.assistsPer90.toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      <SalaryTierPips tier={player.salaryTierEstimate} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <AvailabilityBadge status={player.availabilityStatus} />
                        <ContractExpiryBadge monthsRemaining={player.contractMonthsRemaining} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
