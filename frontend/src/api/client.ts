import type {
  AvailabilityStatus,
  ClubNeed,
  ClubSummary,
  PlayerComparisonResponse,
  Position,
  Priority,
  ScoutingRecommendationResponse,
  ShortlistItem,
  ShortlistStatus,
  SquadAnalysisResponse,
} from "../types/scout";

const API_BASE = "/api/v1";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!response.ok) {
    let message = `Erro HTTP ${response.status}`;
    try {
      const problem = await response.json();
      message = problem.detail || problem.title || message;
    } catch {
      // Fallback to status message when body is not JSON
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export const scoutApi = {
  listClubs: () => request<ClubSummary[]>("/clubs"),

  getSquadAnalysis: (clubId: number) =>
    request<SquadAnalysisResponse>(`/clubs/${clubId}/squad-analysis`),

  createClubNeed: (
    clubId: number,
    payload: {
      position: Position;
      priority: Priority;
      minMinutesPct: number;
      maxAge: number;
      maxSalaryTier: number;
      notes?: string;
    }
  ) =>
    request<ClubNeed>(`/clubs/${clubId}/needs`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getRecommendations: (params: {
    clubId: number;
    position?: Position | "";
    maxSalaryTier?: number;
    maxAge?: number;
    minMinutesPct?: number;
    availability?: AvailabilityStatus | "";
    limit?: number;
  }) => {
    const query = new URLSearchParams({ clubId: String(params.clubId) });
    if (params.position) query.set("position", params.position);
    if (params.maxSalaryTier !== undefined)
      query.set("maxSalaryTier", String(params.maxSalaryTier));
    if (params.maxAge !== undefined) query.set("maxAge", String(params.maxAge));
    if (params.minMinutesPct !== undefined)
      query.set("minMinutesPct", String(params.minMinutesPct));
    if (params.availability) query.set("availability", params.availability);
    if (params.limit !== undefined) query.set("limit", String(params.limit));

    return request<ScoutingRecommendationResponse>(
      `/scouting/recommendations?${query.toString()}`
    );
  },

  comparePlayer: (playerId: number, clubId: number) =>
    request<PlayerComparisonResponse>(
      `/players/${playerId}/compare?clubId=${clubId}`
    ),

  listShortlist: (clubId: number) =>
    request<ShortlistItem[]>(`/scouting/shortlists?clubId=${clubId}`),

  upsertShortlist: (payload: {
    clubNeedId: number;
    playerId: number;
    status: ShortlistStatus;
    analystNotes?: string;
  }) =>
    request<ShortlistItem>("/scouting/shortlists", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
};
