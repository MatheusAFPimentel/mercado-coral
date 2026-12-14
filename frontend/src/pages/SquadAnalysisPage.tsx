import { AlertTriangle, ArrowRight, Clock, ShieldAlert, Users } from "lucide-react";
import type { Position, SquadAnalysisResponse } from "../types/scout";
import { POSITION_LABELS } from "../types/scout";
import {
  AvailabilityBadge,
  Card,
  MinutesBar,
  PriorityBadge,
  SalaryTierPips,
} from "../components/UiPrimitives";

interface Props {
  analysis: SquadAnalysisResponse;
  onExplorePosition: (position: Position) => void;
}

export function SquadAnalysisPage({ analysis, onExplorePosition }: Props) {
  const highGaps = analysis.positionGaps.filter((g) => g.gapSeverity === "HIGH").length;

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
            {analysis.averageAge.toFixed(1)} <span className="text-base font-normal">anos</span>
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

        <Card className="p-5 border-red-200 bg-red-50/40">
          <div className="flex items-center justify-between text-red-700">
            <span className="text-xs font-medium uppercase tracking-wider">Carências Críticas</span>
            <ShieldAlert className="h-4 w-4 text-red-600" />
          </div>
          <p className="mt-2 text-3xl font-bold tabular-nums text-red-700">{highGaps}</p>
          <p className="mt-1 text-xs text-red-600">Setores com baixa minutagem ou reposição</p>
        </Card>
      </div>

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
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Elenco Atual — {analysis.club.name}
          </h2>
          <p className="text-xs text-slate-500">
            Ordenado por setor e % de minutos disputados na temporada.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Atleta</th>
                <th className="px-4 py-3">Pos</th>
                <th className="px-4 py-3">Idade</th>
                <th className="px-4 py-3">Minutagem</th>
                <th className="px-4 py-3 text-right">Jogos</th>
                <th className="px-4 py-3 text-right">G/90</th>
                <th className="px-4 py-3 text-right">A/90</th>
                <th className="px-4 py-3">Prateleira</th>
                <th className="px-4 py-3">Contrato</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {analysis.players.map((player) => (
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
                  <td className="px-4 py-3 tabular-nums text-slate-700">{player.age}</td>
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
                    <AvailabilityBadge status={player.availabilityStatus} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
