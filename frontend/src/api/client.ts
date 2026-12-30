import type {
  AuthResponse,
  AuthUser,
  AvailabilityStatus,
  ClubNeed,
  ClubNeedPayload,
  ClubSummary,
  Foot,
  FreeAgentSuggestion,
  HeadToHeadComparisonResponse,
  LoginPayload,
  MarketScope,
  OpportunityResponse,
  OpportunityTier,
  PlayerComparisonResponse,
  Position,
  PositionDiagnosisResponse,
  RadarSortBy,
  RegisterPayload,
  ScoutingProfile,
  ScoutingRecommendationResponse,
  ShortlistItem,
  ShortlistUpsertRequest,
  SquadAnalysisResponse,
  SubmitFreeAgentSuggestionPayload,
} from "../types/scout";

const rawApiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, "");
const API_BASE = rawApiBaseUrl ? `${rawApiBaseUrl}/api/v1` : "/api/v1";
const AUTH_TOKEN_KEY = "scoutcoral_auth_token";

let unauthorizedHandler: (() => void) | null = null;

export function getAuthToken(): string | null {
  try {
    return window.localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    // Ignore storage failures in restricted contexts
  }
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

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

async function request<T>(
  path: string,
  init?: RequestInit,
  options?: { skipUnauthorizedHandler?: boolean }
): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  if (init?.headers) {
    const incoming = new Headers(init.headers);
    incoming.forEach((value, key) => {
      headers[key] = value;
    });
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers,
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
    if (
      response.status === 401 &&
      !options?.skipUnauthorizedHandler &&
      !path.startsWith("/auth/login") &&
      !path.startsWith("/auth/register") &&
      !path.startsWith("/auth/google")    ) {
      setAuthToken(null);
      unauthorizedHandler?.();
    }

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
  getFocusClub: (signal?: AbortSignal) => request<ClubSummary>("/clubs/focus", { signal }),

  listClubs: () => request<ClubSummary[]>("/clubs"),

  authRegister: (payload: RegisterPayload) =>
    request<AuthResponse>(
      "/auth/register",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      { skipUnauthorizedHandler: true }
    ),

  authLogin: (payload: LoginPayload) =>
    request<AuthResponse>(
      "/auth/login",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      { skipUnauthorizedHandler: true }
    ),

  authGoogle: (credential: string) =>
    request<AuthResponse>(
      "/auth/google",
      {
        method: "POST",
        body: JSON.stringify({ credential }),
      },
      { skipUnauthorizedHandler: true }
    ),

  authMe: (signal?: AbortSignal, skipUnauthorizedHandler = false) =>
    request<AuthUser>("/auth/me", { signal }, { skipUnauthorizedHandler }),

  getSquadAnalysis: (clubId: number, signal?: AbortSignal) =>
    request<SquadAnalysisResponse>(`/clubs/${clubId}/squad-analysis`, { signal }),

  getPositionDiagnosis: (clubId: number, position: Position, signal?: AbortSignal) =>
    request<PositionDiagnosisResponse>(`/clubs/${clubId}/positions/${position}/diagnosis`, {
      signal,
    }),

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
      minAge?: number;
      maxAge?: number;
      minMinutesPct?: number;
      availability?: AvailabilityStatus | "";
      preferredFoot?: Foot | "";
      profile?: ScoutingProfile;
      preContractOnly?: boolean;
      onlyClubNeeds?: boolean;
      competitionName?: string;
      currentClubName?: string;
      marketScope?: MarketScope;
      search?: string;
      realisticOnly?: boolean;
      hideRecentlyTransferred?: boolean;
      healthyOnly?: boolean;
      minRating?: number;
      sortBy?: RadarSortBy;
      limit?: number;
      page?: number;
    },
    signal?: AbortSignal
  ) => {
    const query = new URLSearchParams({ clubId: String(params.clubId) });
    if (params.position) query.set("position", params.position);
    if (params.maxSalaryTier !== undefined)
      query.set("maxSalaryTier", String(params.maxSalaryTier));
    if (params.minAge !== undefined) query.set("minAge", String(params.minAge));
    if (params.maxAge !== undefined) query.set("maxAge", String(params.maxAge));
    if (params.minMinutesPct !== undefined)
      query.set("minMinutesPct", String(params.minMinutesPct));
    if (params.availability) query.set("availability", params.availability);
    if (params.preferredFoot) query.set("preferredFoot", params.preferredFoot);
    if (params.profile) query.set("profile", params.profile);
    if (params.preContractOnly) query.set("preContractOnly", "true");
    if (params.onlyClubNeeds) query.set("onlyClubNeeds", "true");
    if (params.competitionName) query.set("competitionName", params.competitionName);
    if (params.currentClubName && params.currentClubName.trim().length > 0)
      query.set("currentClubName", params.currentClubName.trim());
    if (params.marketScope) query.set("marketScope", params.marketScope);
    if (params.search && params.search.trim().length > 0)
      query.set("search", params.search.trim());
    if (params.realisticOnly !== undefined)
      query.set("realisticOnly", String(params.realisticOnly));
    if (params.hideRecentlyTransferred !== undefined)
      query.set("hideRecentlyTransferred", String(params.hideRecentlyTransferred));
    if (params.healthyOnly)
      query.set("healthyOnly", "true");
    if (params.minRating !== undefined && params.minRating > 0)
      query.set("minRating", String(params.minRating));
    if (params.sortBy && params.sortBy !== "FIT_SCORE")
      query.set("sortBy", params.sortBy);
    if (params.limit !== undefined) query.set("limit", String(params.limit));
    if (params.page !== undefined) query.set("page", String(params.page));

    return request<ScoutingRecommendationResponse>(
      `/scouting/recommendations?${query.toString()}`,
      { signal }
    );
  },

  getOpportunities: (
    params: {
      clubId: number;
      tier: OpportunityTier;
      position?: Position | "";
      maxAge?: number;
      onlyClubNeeds?: boolean;
      limit?: number;
    },
    signal?: AbortSignal
  ) => {
    const query = new URLSearchParams({
      clubId: String(params.clubId),
      tier: params.tier,
    });
    if (params.position) query.set("position", params.position);
    if (params.maxAge !== undefined) query.set("maxAge", String(params.maxAge));
    if (params.onlyClubNeeds) query.set("onlyClubNeeds", "true");
    if (params.limit !== undefined) query.set("limit", String(params.limit));

    return request<OpportunityResponse>(
      `/scouting/opportunities?${query.toString()}`,
      { signal }
    );
  },

  comparePlayer: (
    playerId: number,
    clubId: number,
    profile?: ScoutingProfile,
    position?: Position | "",
    signal?: AbortSignal
  ) => {
    const query = new URLSearchParams({ clubId: String(clubId) });
    if (profile) query.set("profile", profile);
    if (position) query.set("position", position);
    return request<PlayerComparisonResponse>(
      `/players/${playerId}/compare?${query.toString()}`,
      { signal }
    );
  },

  compareHeadToHead: (
    params: {
      clubId: number;
      playerAId: number;
      playerBId: number;
      profile?: ScoutingProfile;
      position?: Position | "";
    },
    signal?: AbortSignal
  ) => {
    const query = new URLSearchParams({
      clubId: String(params.clubId),
      playerAId: String(params.playerAId),
      playerBId: String(params.playerBId),
    });
    if (params.profile) query.set("profile", params.profile);
    if (params.position) query.set("position", params.position);
    return request<HeadToHeadComparisonResponse>(
      `/players/compare-head-to-head?${query.toString()}`,
      { signal }
    );
  },

  listShortlist: (clubId: number, signal?: AbortSignal) =>
    request<ShortlistItem[]>(`/scouting/shortlists?clubId=${clubId}`, { signal }),

  upsertShortlist: (payload: ShortlistUpsertRequest) =>
    request<ShortlistItem>("/scouting/shortlists", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  deleteShortlistEntry: (id: number, clubId: number) =>
    request<void>(`/scouting/shortlists/${id}?clubId=${clubId}`, {
      method: "DELETE",
    }),

  submitFreeAgentSuggestion: (payload: SubmitFreeAgentSuggestionPayload) =>
    request<FreeAgentSuggestion>("/scouting/free-agent-suggestions", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listMyFreeAgentSuggestions: (signal?: AbortSignal) =>
    request<FreeAgentSuggestion[]>("/scouting/free-agent-suggestions/mine", { signal }),

  listPendingFreeAgentSuggestions: (signal?: AbortSignal) =>
    request<FreeAgentSuggestion[]>("/admin/free-agent-suggestions", { signal }),

  approveFreeAgentSuggestion: (id: number, reviewNote?: string) =>
    request<FreeAgentSuggestion>(`/admin/free-agent-suggestions/${id}/approve`, {
      method: "POST",
      body: JSON.stringify({ reviewNote }),
    }),

  rejectFreeAgentSuggestion: (id: number, reviewNote?: string) =>
    request<FreeAgentSuggestion>(`/admin/free-agent-suggestions/${id}/reject`, {
      method: "POST",
      body: JSON.stringify({ reviewNote }),
    }),
};
