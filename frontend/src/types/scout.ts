export type Position = "GOL" | "ZAG" | "LAT" | "VOL" | "MEI" | "PON" | "ATA";
export type AvailabilityStatus = "ACTIVE" | "LOAN" | "EXPIRING" | "FREE_AGENT";
export type Priority = "HIGH" | "MEDIUM" | "LOW";
export type ShortlistStatus = "SUGGESTED" | "WATCHING" | "CONTACTED" | "DISCARDED";
export type Foot = "RIGHT" | "LEFT" | "BOTH";
export type ScoutingProfile = "BALANCED" | "WIN_NOW" | "VALUE_MARKET" | "YOUTH_UPSIDE";
export type SquadRoleTag = "STARTER" | "CONTENDER" | "DEPTH";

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

export const SQUAD_ROLE_LABELS: Record<SquadRoleTag, string> = {
  STARTER: "Chega para ser Titular",
  CONTENDER: "Disputa Posição",
  DEPTH: "Aposta / Composição",
};

export const SCOUTING_PROFILE_META: Record<
  ScoutingProfile,
  { label: string; shortLabel: string; description: string }
> = {
  BALANCED: {
    label: "Equilibrado",
    shortLabel: "Equilibrado",
    description: "Equilíbrio entre minutos em campo, entrega, idade e custo",
  },
  WIN_NOW: {
    label: "Titular Imediato",
    shortLabel: "Titular Imediato",
    description: "Prioriza quem já joga muito e resolve a posição agora",
  },
  VALUE_MARKET: {
    label: "Oportunidade / Pré-Contrato",
    shortLabel: "Pré-Contrato",
    description: "Foco em atletas livres, fim de contrato e custo baixo",
  },
  YOUTH_UPSIDE: {
    label: "Potencial Sub-25",
    shortLabel: "Sub-25",
    description: "Valoriza atletas jovens com regularidade e margem de evolução",
  },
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
  contractMonthsRemaining: number | null;
  preContractEligible: boolean;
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
  squadFitAdjustment: number;
  minutesMaxWeight: number;
  productionMaxWeight: number;
  ageMaxWeight: number;
  availabilityMaxWeight: number;
  budgetMaxWeight: number;
  profile: ScoutingProfile;
  riskAlerts: string[];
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
  contractMonthsRemaining: number | null;
  preContractEligible: boolean;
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
  squadRoleTag: SquadRoleTag;
  benchmarkPlayerName: string | null;
  deltaMinutesPct: number | null;
  deltaProductionScore: number | null;
  deltaAge: number | null;
  shortlistStatus: ShortlistStatus | null;
}

export interface ScoutingRecommendationResponse {
  targetClub: ClubSummary;
  position: Position | null;
  profile: ScoutingProfile;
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
