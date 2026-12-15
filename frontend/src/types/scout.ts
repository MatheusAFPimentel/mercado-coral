export type Position = "GOL" | "ZAG" | "LAT" | "VOL" | "MEI" | "PON" | "ATA";
export type AvailabilityStatus = "ACTIVE" | "LOAN" | "EXPIRING" | "FREE_AGENT";
export type Priority = "HIGH" | "MEDIUM" | "LOW";
export type ShortlistStatus = "SUGGESTED" | "WATCHING" | "CONTACTED" | "DISCARDED";
export type Foot = "RIGHT" | "LEFT" | "BOTH";

export const POSITION_LABELS: Record<Position, string> = {
  GOL: "Goleiro",
  ZAG: "Zagueiro",
  LAT: "Lateral",
  VOL: "Volante",
  MEI: "Meia",
  PON: "Ponta",
  ATA: "Atacante",
};

export const FOOT_LABELS: Record<Foot, string> = {
  RIGHT: "Destro",
  LEFT: "Canhoto",
  BOTH: "Ambidestro",
};

export const SHORTLIST_STATUS_LABELS: Record<ShortlistStatus, string> = {
  SUGGESTED: "Sugerido",
  WATCHING: "Observando",
  CONTACTED: "Contatado",
  DISCARDED: "Descartado",
};

export interface ClubNeedPayload {
  position: Position;
  priority: Priority;
  minMinutesPct: number;
  maxAge: number;
  maxSalaryTier: number;
  notes?: string;
}

export interface ClubSummary {
  id: number;
  externalId: string;
  name: string;
  shortName: string;
  state: string;
  budgetTier: number;
}

export interface SquadPlayer {
  playerId: number;
  name: string;
  age: number;
  primaryPosition: Position;
  secondaryPosition: Position | null;
  preferredFoot: Foot | null;
  heightCm: number | null;
  shirtNumber: number | null;
  contractUntil: string | null;
  availabilityStatus: AvailabilityStatus;
  salaryTierEstimate: number;
  competitionName: string;
  matchesPlayed: number;
  matchesStarted: number;
  totalMinutes: number;
  minutesPct: number;
  goals: number;
  assists: number;
  goalsPer90: number;
  assistsPer90: number;
  cardsPer90: number;
  consistencyScore: number;
}

export interface PositionGap {
  position: Position;
  positionLabel: string;
  totalPlayers: number;
  reliablePlayers: number;
  expiringContracts: number;
  averageAge: number;
  averageMinutesPct: number;
  gapSeverity: Priority;
  diagnosis: string;
}

export interface ClubNeed {
  id: number;
  clubId: number;
  seasonId: number;
  position: Position;
  priority: Priority;
  minMinutesPct: number;
  maxAge: number;
  maxSalaryTier: number;
  notes: string | null;
}

export interface SquadAnalysisResponse {
  club: ClubSummary;
  squadSize: number;
  averageAge: number;
  expiringContractsCount: number;
  positionGaps: PositionGap[];
  players: SquadPlayer[];
  configuredNeeds: ClubNeed[];
}

export interface ScoreBreakdown {
  minutesScore: number;
  productionScore: number;
  ageScore: number;
  availabilityScore: number;
  budgetFitScore: number;
  explanation: string;
}

export interface RecommendedPlayer {
  playerId: number;
  name: string;
  age: number;
  primaryPosition: Position;
  secondaryPosition: Position | null;
  preferredFoot: Foot | null;
  heightCm: number | null;
  currentClubName: string;
  currentClubShortName: string;
  competitionName: string;
  competitionTier: number;
  availabilityStatus: AvailabilityStatus;
  contractUntil: string | null;
  salaryTierEstimate: number;
  matchesPlayed: number;
  totalMinutes: number;
  minutesPct: number;
  goals: number;
  assists: number;
  goalsPer90: number;
  assistsPer90: number;
  cardsPer90: number;
  consistencyScore: number;
  fitScore: number;
  breakdown: ScoreBreakdown;
  shortlistStatus: ShortlistStatus | null;
}

export interface ScoutingRecommendationResponse {
  targetClub: ClubSummary;
  position: Position | null;
  maxSalaryTier: number;
  maxAge: number;
  minMinutesPct: number;
  totalCandidatesEvaluated: number;
  recommendations: RecommendedPlayer[];
}

export interface PlayerComparisonResponse {
  targetClub: ClubSummary;
  candidate: RecommendedPlayer;
  incumbentPlayersInPosition: SquadPlayer[];
  existingAnalystNotes: string | null;
}

export interface ShortlistItem {
  id: number;
  clubNeedId: number;
  position: Position;
  playerId: number;
  playerName: string;
  fitScore: number;
  status: ShortlistStatus;
  analystNotes: string | null;
  updatedAt: string;
}
