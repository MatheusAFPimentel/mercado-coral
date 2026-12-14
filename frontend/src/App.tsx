import { useCallback, useEffect, useState } from "react";
import { Bookmark, Compass, Shield, Users } from "lucide-react";
import { scoutApi } from "./api/client";
import type {
  ClubSummary,
  Position,
  ShortlistItem,
  SquadAnalysisResponse,
} from "./types/scout";
import { SquadAnalysisPage } from "./pages/SquadAnalysisPage";
import { ScoutingRadarPage } from "./pages/ScoutingRadarPage";
import { PlayerComparePage } from "./pages/PlayerComparePage";
import { Card, ShortlistBadge } from "./components/UiPrimitives";

type Tab = "squad" | "radar" | "compare" | "shortlist";

export function App() {
  const [clubs, setClubs] = useState<ClubSummary[]>([]);
  const [selectedClubId, setSelectedClubId] = useState<number>(1);
  const [analysis, setAnalysis] = useState<SquadAnalysisResponse | null>(null);
  const [shortlist, setShortlist] = useState<ShortlistItem[]>([]);
  const [activeTab, setActiveTab] = useState<Tab>("squad");
  const [radarPosition, setRadarPosition] = useState<Position | "">("LAT");
  const [comparePlayerId, setComparePlayerId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadClubContext = useCallback((clubId: number) => {
    setError(null);
    Promise.all([
      scoutApi.getSquadAnalysis(clubId),
      scoutApi.listShortlist(clubId),
    ])
      .then(([squadRes, shortlistRes]) => {
        setAnalysis(squadRes);
        setShortlist(shortlistRes);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  useEffect(() => {
    scoutApi
      .listClubs()
      .then((list) => {
        setClubs(list);
        const santa = list.find((c) => c.shortName === "STA") ?? list[0];
        if (santa) {
          setSelectedClubId(santa.id);
        }
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  useEffect(() => {
    if (selectedClubId) {
      loadClubContext(selectedClubId);
    }
  }, [selectedClubId, loadClubContext]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navigation */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-600 text-white shadow-xs">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-slate-900">
                  ScoutCoral
                </h1>
                <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                  MVP 2027
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Recrutamento por dados · Pernambucano &amp; Série B
              </p>
            </div>
          </div>

          <nav className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setActiveTab("squad")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                activeTab === "squad"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Raio-X do Elenco
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("radar")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                activeTab === "radar" || activeTab === "compare"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
              Radar de Contratações
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("shortlist")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                activeTab === "shortlist"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              Shortlist ({shortlist.length})
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500">Clube-alvo:</span>
            <select
              value={selectedClubId}
              onChange={(e) => {
                setSelectedClubId(Number(e.target.value));
                setActiveTab("squad");
              }}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-red-600 focus:outline-none"
            >
              {clubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.state})
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            Não foi possível conectar ao backend Spring Boot (`http://localhost:8080`): {error}
          </div>
        )}

        {activeTab === "squad" && analysis && (
          <SquadAnalysisPage
            analysis={analysis}
            onExplorePosition={(pos) => {
              setRadarPosition(pos);
              setActiveTab("radar");
            }}
          />
        )}

        {activeTab === "radar" && (
          <ScoutingRadarPage
            clubId={selectedClubId}
            initialPosition={radarPosition}
            configuredNeeds={analysis?.configuredNeeds ?? []}
            onComparePlayer={(pid) => {
              setComparePlayerId(pid);
              setActiveTab("compare");
            }}
            onShortlistChanged={() => loadClubContext(selectedClubId)}
          />
        )}

        {activeTab === "compare" && comparePlayerId !== null && (
          <PlayerComparePage
            clubId={selectedClubId}
            playerId={comparePlayerId}
            configuredNeeds={analysis?.configuredNeeds ?? []}
            onBack={() => setActiveTab("radar")}
            onShortlistChanged={() => loadClubContext(selectedClubId)}
          />
        )}

        {activeTab === "shortlist" && (
          <Card className="overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Shortlist de Mercado — {analysis?.club.name}
              </h2>
              <p className="text-xs text-slate-500">
                Alvos monitorados e avaliados pelo departamento de futebol.
              </p>
            </div>
            {shortlist.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Nenhum atleta salvo ainda. Vá até o Radar de Contratações e clique em "Salvar na Shortlist".
              </div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Atleta</th>
                    <th className="px-4 py-3">Posição</th>
                    <th className="px-4 py-3 text-right">FitScore</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Parecer</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {shortlist.map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => {
                        setComparePlayerId(item.playerId);
                        setActiveTab("compare");
                      }}
                      className="cursor-pointer hover:bg-slate-50"
                    >
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {item.playerName}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold">
                          {item.position}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-900">
                        {item.fitScore.toFixed(1)}
                      </td>
                      <td className="px-4 py-3">
                        <ShortlistBadge status={item.status} />
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {item.analystNotes || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        )}
      </main>
    </div>
  );
}

export default App;
