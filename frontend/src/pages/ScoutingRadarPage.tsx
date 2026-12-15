import { useEffect, useRef, useState } from "react";
import { BookmarkPlus, GitCompare, RotateCcw, Search, SlidersHorizontal } from "lucide-react";
import { scoutApi } from "../api/client";
import type {
  AvailabilityStatus,
  ClubNeed,
  Foot,
  Position,
  RecommendedPlayer,
  ScoutingRecommendationResponse,
} from "../types/scout";
import { POSITION_LABELS } from "../types/scout";
import {
  AvailabilityBadge,
  Card,
  FitScoreBadge,
  FootBadge,
  MinutesBar,
  SalaryTierPips,
  ShortlistBadge,
} from "../components/UiPrimitives";

interface Props {
  clubId: number;
  clubBudgetTier: number;
  initialPosition: Position | "";
  configuredNeeds: ClubNeed[];
  onComparePlayer: (playerId: number) => void;
  onShortlistChanged: () => void;
  onNotify: (message: string) => void;
}

export function ScoutingRadarPage({
  clubId,
  clubBudgetTier,
  initialPosition,
  configuredNeeds,
  onComparePlayer,
  onShortlistChanged,
  onNotify,
}: Props) {
  const [position, setPosition] = useState<Position | "">(initialPosition || "LAT");
  const [maxSalaryTier, setMaxSalaryTier] = useState<number>(3);
  const [maxAge, setMaxAge] = useState<number>(28);
  const [minMinutesPct, setMinMinutesPct] = useState<number>(35);
  const [availability, setAvailability] = useState<AvailabilityStatus | "">("");
  const [preferredFoot, setPreferredFoot] = useState<Foot | "">("");

  const [data, setData] = useState<ScoutingRecommendationResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);

  // Sync initial filters ONLY when clubId or initialPosition genuinely changes
  // and configuredNeeds has loaded (avoid locking sync before needs arrive)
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
  }, [clubId, position, maxSalaryTier, maxAge, minMinutesPct, availability, preferredFoot]);

  function handleResetFilters() {
    setPosition("");
    setMaxSalaryTier(5);
    setMaxAge(36);
    setMinMinutesPct(0);
    setAvailability("");
    setPreferredFoot("");
  }

  async function handleSaveShortlist(candidate: RecommendedPlayer) {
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

      // Local optimistic update avoids duplicate getRecommendations fetch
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
    <div className="space-y-6">
      {/* Filter Bar */}
      <Card className="p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-slate-900">
            <SlidersHorizontal className="h-4 w-4 text-red-600" />
            <h2 className="text-base font-semibold">
              Radar de Contratações (Pernambucano + Série B)
            </h2>
          </div>
          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Limpar filtros
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <label className="block text-xs font-medium text-slate-600">
            Posição Buscada
            <select
              value={position}
              onChange={(e) => setPosition(e.target.value as Position | "")}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-red-600 focus:outline-none"
            >
              <option value="">Todas as posições</option>
              {(Object.keys(POSITION_LABELS) as Position[]).map((pos) => (
                <option key={pos} value={pos}>
                  {pos} — {POSITION_LABELS[pos]}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-medium text-slate-600">
            Pé Dominante
            <select
              value={preferredFoot}
              onChange={(e) => setPreferredFoot(e.target.value as Foot | "")}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-red-600 focus:outline-none"
            >
              <option value="">Todos</option>
              <option value="RIGHT">Destro</option>
              <option value="LEFT">Canhoto</option>
              <option value="BOTH">Ambidestro</option>
            </select>
          </label>

          <label className="block text-xs font-medium text-slate-600">
            Teto Salarial (1–5)
            <select
              value={maxSalaryTier}
              onChange={(e) => setMaxSalaryTier(Number(e.target.value))}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-red-600 focus:outline-none"
            >
              <option value={1}>Até Faixa 1 (Estadual / Base)</option>
              <option value={2}>Até Faixa 2 (Série C / B econômica)</option>
              <option value={3}>Até Faixa 3 (Titular Série B)</option>
              <option value={4}>Até Faixa 4 (Topo Série B)</option>
              <option value={5}>Sem teto (Faixa 5)</option>
            </select>
          </label>

          <label className="block text-xs font-medium text-slate-600">
            Idade Máxima ({maxAge} anos)
            <input
              type="range"
              min={21}
              max={36}
              value={maxAge}
              onChange={(e) => setMaxAge(Number(e.target.value))}
              className="mt-3 w-full accent-red-600"
            />
          </label>

          <label className="block text-xs font-medium text-slate-600">
            Minutagem Mínima ({minMinutesPct}%)
            <input
              type="range"
              min={0}
              max={80}
              step={5}
              value={minMinutesPct}
              onChange={(e) => setMinMinutesPct(Number(e.target.value))}
              className="mt-3 w-full accent-red-600"
            />
          </label>

          <label className="block text-xs font-medium text-slate-600">
            Situação Contratual
            <select
              value={availability}
              onChange={(e) => setAvailability(e.target.value as AvailabilityStatus | "")}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-red-600 focus:outline-none"
            >
              <option value="">Qualquer situação</option>
              <option value="FREE_AGENT">Livre no mercado</option>
              <option value="EXPIRING">Fim de contrato</option>
              <option value="LOAN">Empréstimo</option>
              <option value="ACTIVE">Contrato vigente</option>
            </select>
          </label>
        </div>
      </Card>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Results Header */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-600">
          {loading
            ? "Calculando FitScore..."
            : data
              ? `${data.recommendations.length} atletas ranqueados (de ${data.totalCandidatesEvaluated} avaliados no recorte)`
              : ""}
        </p>
      </div>

      {/* Candidate Cards */}
      {!loading && data && data.recommendations.length === 0 && (
        <Card className="p-10 text-center">
          <Search className="mx-auto h-8 w-8 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">
            Nenhum candidato passou nos filtros atuais
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Tente reduzir a minutagem mínima, ampliar a idade máxima ou limpar os filtros para visualizar mais opções.
          </p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-600 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Limpar filtros
          </button>
        </Card>
      )}

      <div className="grid gap-4">
        {data?.recommendations.map((player, index) => {
          const matchedViaSecondary =
            Boolean(position) &&
            player.primaryPosition !== position &&
            player.secondaryPosition === position;

          return (
            <Card key={player.playerId} className="p-5 transition hover:border-slate-300">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                {/* Identity + FitScore */}
                <div className="flex items-start gap-4">
                  <FitScoreBadge score={player.fitScore} />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-400">#{index + 1}</span>
                      <h3 className="text-base font-bold text-slate-900">{player.name}</h3>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                        {player.primaryPosition}
                      </span>
                      {matchedViaSecondary ? (
                        <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          {player.primaryPosition} · atua como {player.secondaryPosition}
                        </span>
                      ) : (
                        player.secondaryPosition && (
                          <span className="rounded-md bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                            +{player.secondaryPosition}
                          </span>
                        )
                      )}
                      <FootBadge foot={player.preferredFoot} />
                      <AvailabilityBadge status={player.availabilityStatus} />
                      <ShortlistBadge status={player.shortlistStatus} />
                    </div>
                    <p className="mt-1 text-sm text-slate-600">
                      <strong>{player.currentClubName}</strong> · {player.competitionName} ·{" "}
                      <span className="tabular-nums">{player.age} anos</span>
                      {player.contractUntil ? ` · Contrato até ${player.contractUntil}` : ""}
                    </p>
                    <p className="mt-1.5 text-xs font-medium text-slate-500">
                      Por que foi indicado:{" "}
                      <span className="text-slate-800">{player.breakdown.explanation}</span>
                    </p>
                  </div>
                </div>

                {/* Metrics Grid */}
                <div className="grid grid-cols-2 gap-4 rounded-xl bg-slate-50 px-4 py-3 sm:grid-cols-5 lg:min-w-[430px]">
                  <div>
                    <div className="text-[11px] text-slate-500">Minutagem</div>
                    <div className="mt-1">
                      <MinutesBar pct={player.minutesPct} />
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Jogos / Min</div>
                    <div className="mt-1 text-sm font-semibold tabular-nums text-slate-900">
                      {player.matchesPlayed} · {player.totalMinutes}&apos;
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Gols / 90</div>
                    <div className="mt-1 text-sm font-semibold tabular-nums text-slate-900">
                      {player.goalsPer90.toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Assist / 90</div>
                    <div className="mt-1 text-sm font-semibold tabular-nums text-slate-900">
                      {player.assistsPer90.toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Prateleira</div>
                    <div className="mt-1.5">
                      <SalaryTierPips tier={player.salaryTierEstimate} />
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 lg:flex-col lg:items-stretch">
                  <button
                    type="button"
                    onClick={() => onComparePlayer(player.playerId)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-red-600 cursor-pointer"
                  >
                    <GitCompare className="h-3.5 w-3.5" />
                    Comparar c/ Elenco
                  </button>
                  <button
                    type="button"
                    disabled={savingId === player.playerId}
                    onClick={() => handleSaveShortlist(player)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    {player.shortlistStatus ? "Atualizar Shortlist" : "Salvar na Shortlist"}
                  </button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
