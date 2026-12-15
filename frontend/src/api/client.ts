import type {
  AvailabilityStatus,
  ClubNeed,
  ClubNeedPayload,
  ClubSummary,
  Foot,
  PlayerComparisonResponse,
  Position,
  ScoutingProfile,
  ScoutingRecommendationResponse,
  ShortlistItem,
  ShortlistStatus,
  SquadAnalysisResponse,
} from "../types/scout";

const API_BASE = "/api/v1";

export class ApiError extends Error {
  readonly status: number | null;
  readonly isNetworkError: boolean;
  readonly detail: string;

  constructor(message: string, status: number | null, isNetworkError: boolean) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.isNetworkError = isNetworkError;
    this.detail = message;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new ApiError(
      "Não foi possível conectar ao servidor. Verifique se a API está em execução.",
      null,
      true
    );
  }

  if (!response.ok) {
    let message = `Erro HTTP ${response.status}`;
    try {
      const problem = await response.json();
      message = problem.detail || problem.title || message;
    } catch {
      // Fallback to status message when body is not JSON
    }
    throw new ApiError(message, response.status, false);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export const scoutApi = {
  listClubs: () => request<ClubSummary[]>("/clubs"),

  getSquadAnalysis: (clubId: number, signal?: AbortSignal) =>
    request<SquadAnalysisResponse>(`/clubs/${clubId}/squad-analysis`, { signal }),

  createClubNeed: (clubId: number, payload: ClubNeedPayload) =>
    request<ClubNeed>(`/clubs/${clubId}/needs`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateClubNeed: (clubId: number, needId: number, payload: ClubNeedPayload) =>
    request<ClubNeed>(`/clubs/${clubId}/needs/${needId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  deleteClubNeed: (clubId: number, needId: number) =>
    request<void>(`/clubs/${clubId}/needs/${needId}`, {
      method: "DELETE",
    }),

  getRecommendations: (
    params: {
      clubId: number;
      position?: Position | "";
      maxSalaryTier?: number;
      maxAge?: number;
      minMinutesPct?: number;
      availability?: AvailabilityStatus | "";
      preferredFoot?: Foot | "";
      profile?: ScoutingProfile;
      preContractOnly?: boolean;
      competitionName?: string;
      limit?: number;
    },
    signal?: AbortSignal
  ) => {
    const query = new URLSearchParams({ clubId: String(params.clubId) });
    if (params.position) query.set("position", params.position);
    if (params.maxSalaryTier !== undefined)
      query.set("maxSalaryTier", String(params.maxSalaryTier));
    if (params.maxAge !== undefined) query.set("maxAge", String(params.maxAge));
    if (params.minMinutesPct !== undefined)
      query.set("minMinutesPct", String(params.minMinutesPct));
    if (params.availability) query.set("availability", params.availability);
    if (params.preferredFoot) query.set("preferredFoot", params.preferredFoot);
    if (params.profile) query.set("profile", params.profile);
    if (params.preContractOnly) query.set("preContractOnly", "true");
    if (params.competitionName) query.set("competitionName", params.competitionName);
    if (params.limit !== undefined) query.set("limit", String(params.limit));

    return request<ScoutingRecommendationResponse>(
      `/scouting/recommendations?${query.toString()}`,
      { signal }
    );
  },

  comparePlayer: (playerId: number, clubId: number, profile?: ScoutingProfile) => {
    const query = new URLSearchParams({ clubId: String(clubId) });
    if (profile) query.set("profile", profile);
    return request<PlayerComparisonResponse>(
      `/players/${playerId}/compare?${query.toString()}`
    );
  },

  listShortlist: (clubId: number, signal?: AbortSignal) =>
    request<ShortlistItem[]>(`/scouting/shortlists?clubId=${clubId}`, { signal }),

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

  deleteShortlistEntry: (id: number, clubId: number) =>
    request<void>(`/scouting/shortlists/${id}?clubId=${clubId}`, {
      method: "DELETE",
    }),
};
