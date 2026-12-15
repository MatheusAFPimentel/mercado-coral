import { useEffect, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { scoutApi } from "../api/client";
import type {
  ClubNeed,
  PlayerComparisonResponse,
  ShortlistStatus,
} from "../types/scout";
import {
  AvailabilityBadge,
  Card,
  FitScoreBadge,
  FootBadge,
  MinutesBar,
  SalaryTierPips,
} from "../components/UiPrimitives";

interface Props {
  clubId: number;
  playerId: number;
  configuredNeeds: ClubNeed[];
  backLabel: string;
  onBack: () => void;
  onShortlistChanged: () => void;
  onNotify: (message: string) => void;
}

export function PlayerComparePage({
  clubId,
  playerId,
  configuredNeeds,
  backLabel,
  onBack,
  onShortlistChanged,
  onNotify,
}: Props) {
  const [comparison, setComparison] = useState<PlayerComparisonResponse | null>(null);
  const [status, setStatus] = useState<ShortlistStatus>("WATCHING");
  const [notes, setNotes] = useState<string>("");
  const [savedFeedback, setSavedFeedback] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    setError(null);
    scoutApi
      .comparePlayer(playerId, clubId)
      .then((res) => {
        if (!active) return;
        setComparison(res);
        setStatus(res.candidate.shortlistStatus ?? "WATCHING");
        setNotes(res.existingAnalystNotes ?? "");
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [playerId, clubId]);

  async function handleSave() {
    if (!comparison) return;
    setSaving(true);
    setError(null);
    try {
      let need =
        configuredNeeds.find((n) => n.position === comparison.candidate.primaryPosition) ??
        configuredNeeds[0];

      if (!need) {
        need = await scoutApi.createClubNeed(clubId, {
          position: comparison.candidate.primaryPosition,
          priority: "MEDIUM",
          minMinutesPct: 40,
          maxAge: 30,
          maxSalaryTier: Math.max(1, Math.min(5, comparison.targetClub.budgetTier)),
          notes: `Carência criada automaticamente ao avaliar ${comparison.candidate.name}.`,
        });
      }

      await scoutApi.upsertShortlist({
        clubNeedId: need.id,
        playerId: comparison.candidate.playerId,
        status,
        analystNotes: notes.trim() || comparison.candidate.breakdown.explanation,
      });
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
      setSavedFeedback(true);
      onShortlistChanged();
      onNotify(`Parecer de ${comparison.candidate.name} salvo na shortlist.`);
      feedbackTimerRef.current = window.setTimeout(() => {
        setSavedFeedback(false);
        feedbackTimerRef.current = null;
      }, 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar decisão");
    } finally {
      setSaving(false);
    }
  }

  if (error) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" /> {backLabel}
        </button>
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      </div>
    );
  }

  if (!comparison) {
    return <p className="text-sm text-slate-500">Carregando comparativo...</p>;
  }

  const { candidate, incumbentPlayersInPosition, targetClub } = comparison;

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" /> {backLabel}
      </button>

      {/* Candidate Header + Score Breakdown */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <FitScoreBadge score={candidate.fitScore} />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900">{candidate.name}</h2>
                <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-bold text-white">
                  {candidate.primaryPosition}
                </span>
                {candidate.secondaryPosition && (
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                    +{candidate.secondaryPosition}
                  </span>
                )}
                <FootBadge foot={candidate.preferredFoot} />
                <AvailabilityBadge status={candidate.availabilityStatus} />
              </div>
              <p className="mt-1 text-sm text-slate-600">
                {candidate.currentClubName} ({candidate.competitionName}) · {candidate.age} anos
                {candidate.heightCm ? ` · ${candidate.heightCm} cm` : ""}
              </p>
              <p className="mt-2 text-xs text-slate-500">{candidate.breakdown.explanation}</p>
            </div>
          </div>

          {/* 5-Axis Fit Breakdown (responsive grid prevents mobile label collision) */}
          <div className="grid grid-cols-2 gap-3 rounded-2xl bg-slate-50 p-4 text-center tabular-nums sm:grid-cols-5">
            <div>
              <div className="text-[11px] text-slate-500">Minutagem</div>
              <div className="text-sm font-bold text-slate-900">
                {candidate.breakdown.minutesScore.toFixed(1)}
                <span className="text-[10px] font-normal text-slate-400">/35</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Produção</div>
              <div className="text-sm font-bold text-slate-900">
                {candidate.breakdown.productionScore.toFixed(1)}
                <span className="text-[10px] font-normal text-slate-400">/25</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Idade</div>
              <div className="text-sm font-bold text-slate-900">
                {candidate.breakdown.ageScore.toFixed(1)}
                <span className="text-[10px] font-normal text-slate-400">/15</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Contrato</div>
              <div className="text-sm font-bold text-slate-900">
                {candidate.breakdown.availabilityScore.toFixed(1)}
                <span className="text-[10px] font-normal text-slate-400">/15</span>
              </div>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <div className="text-[11px] text-slate-500">Orçamento</div>
              <div className="text-sm font-bold text-slate-900">
                {candidate.breakdown.budgetFitScore.toFixed(1)}
                <span className="text-[10px] font-normal text-slate-400">/10</span>
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Side-by-Side Comparison Table */}
      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h3 className="text-base font-semibold text-slate-900">
            Comparativo Direto — {candidate.name} vs. Elenco do {targetClub.name} (
            {candidate.primaryPosition})
          </h3>
          <p className="text-xs text-slate-500">
            Números normalizados por 90 minutos na temporada 2027.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-3">Atleta</th>
                <th className="px-3 py-3">Posição</th>
                <th className="px-3 py-3">Clube</th>
                <th className="px-3 py-3 text-right">Idade</th>
                <th className="px-3 py-3">Minutagem</th>
                <th className="px-3 py-3 text-right whitespace-nowrap">Gols/90</th>
                <th className="px-3 py-3 text-right whitespace-nowrap">Assist/90</th>
                <th className="px-3 py-3 text-right whitespace-nowrap">Cartões/90</th>
                <th className="px-3 py-3 text-right whitespace-nowrap">Consistência</th>
                <th className="px-3 py-3 whitespace-nowrap">Prateleira</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr className="bg-red-50/50 font-medium">
                <td className="px-3 py-3 text-slate-900">
                  {candidate.name}{" "}
                  <span className="ml-1.5 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    ALVO
                  </span>
                </td>
                <td className="px-3 py-3">
                  <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                    {candidate.primaryPosition}
                  </span>
                </td>
                <td className="px-3 py-3 text-slate-700">{candidate.currentClubShortName}</td>
                <td className="px-3 py-3 text-right tabular-nums">{candidate.age}</td>
                <td className="px-3 py-3">
                  <MinutesBar pct={candidate.minutesPct} />
                </td>
                <td className="px-3 py-3 text-right tabular-nums">
                  {candidate.goalsPer90.toFixed(2)}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">
                  {candidate.assistsPer90.toFixed(2)}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">
                  {candidate.cardsPer90.toFixed(2)}
                </td>
                <td className="px-3 py-3 text-right font-bold tabular-nums text-slate-900">
                  {candidate.consistencyScore.toFixed(1)}
                </td>
                <td className="px-3 py-3">
                  <SalaryTierPips tier={candidate.salaryTierEstimate} />
                </td>
              </tr>

              {incumbentPlayersInPosition.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-6 text-center text-xs text-slate-500">
                    Nenhum atleta da posição {candidate.primaryPosition} encontrado no elenco atual
                    de {targetClub.name}.
                  </td>
                </tr>
              ) : (
                incumbentPlayersInPosition.map((inc) => {
                  const isSecondary =
                    inc.primaryPosition !== candidate.primaryPosition &&
                    inc.secondaryPosition === candidate.primaryPosition;
                  return (
                    <tr key={inc.playerId}>
                      <td className="px-3 py-3 font-medium text-slate-900">
                        {inc.name}{" "}
                        <span className="ml-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                          ELENCO
                        </span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                          {inc.primaryPosition}
                        </span>
                        {isSecondary && (
                          <span className="ml-1 text-[10px] text-amber-700">
                            (atua {inc.secondaryPosition})
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-slate-600">{targetClub.shortName}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{inc.age}</td>
                      <td className="px-3 py-3">
                        <MinutesBar pct={inc.minutesPct} />
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {inc.goalsPer90.toFixed(2)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {inc.assistsPer90.toFixed(2)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {inc.cardsPer90.toFixed(2)}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold tabular-nums text-slate-700">
                        {inc.consistencyScore.toFixed(1)}
                      </td>
                      <td className="px-3 py-3">
                        <SalaryTierPips tier={inc.salaryTierEstimate} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Shortlist Action Panel */}
      <Card className="p-5">
        <h3 className="text-base font-semibold text-slate-900">
          Decisão do Departamento de Futebol
        </h3>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <label className="block text-xs font-medium text-slate-600">
            Status na Shortlist
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as ShortlistStatus)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="WATCHING">Observando</option>
              <option value="CONTACTED">Contato com empresário</option>
              <option value="SUGGESTED">Sugerido para diretoria</option>
              <option value="DISCARDED">Descartado</option>
            </select>
          </label>

          <label className="block text-xs font-medium text-slate-600 md:col-span-2">
            Parecer / Notas do Analista
            <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex.: Boa regularidade na Série B; contrato acaba em junho."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-red-600 focus:outline-none"
              />
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="shrink-0 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-50 cursor-pointer"
              >
                {saving ? "Salvando..." : "Salvar Parecer"}
              </button>
            </div>
          </label>
        </div>

        {savedFeedback && (
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-4 w-4" /> Parecer salvo na shortlist do {targetClub.name}.
          </p>
        )}
      </Card>
    </div>
  );
}
