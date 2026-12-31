export type Position = "GOL" | "ZAG" | "LAT" | "VOL" | "MEI" | "PON" | "ATA";
export type AvailabilityStatus = "ACTIVE" | "LOAN" | "EXPIRING" | "FREE_AGENT";
export type Priority = "HIGH" | "MEDIUM" | "LOW";
export type ShortlistStatus = "SUGGESTED" | "WATCHING" | "CONTACTED" | "DISCARDED";
export type Foot = "RIGHT" | "LEFT" | "BOTH";
export type ScoutingProfile = "BALANCED" | "WIN_NOW" | "VALUE_MARKET" | "YOUTH_UPSIDE";
export type SquadRoleTag = "STARTER" | "CONTENDER" | "DEPTH";
export type DataConfidence = "OFFICIAL" | "NEWS_RUMOR" | "ESTIMATE" | "UNAVAILABLE";
export type MarketScope =
  | "ALL"
  | "SERIE_B"
  | "SERIE_A_LOAN"
  | "SERIE_C_STANDOUT"
  | "REGIONAL_2026";
export type OpportunityTier = "SERIE_A_LOAN" | "SERIE_C_STANDOUT";
export type MarketRealism = "REALISTIC" | "STRETCH" | "UNREALISTIC";
export type RadarSortBy =
  | "FIT_SCORE"
  | "FIT_SCORE_PURE"
  | "AVG_RATING"
  | "MINUTES"
  | "GOAL_CONTRIBUTIONS"
  | "YOUNGEST";

export const NEGOTIATION_STAGES = [
  "Não iniciado",
  "Sondagem",
  "Proposta enviada",
  "Em negociação",
  "Travado",
] as const;

export type NegotiationStage = (typeof NEGOTIATION_STAGES)[number];

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role?: string;
}

export interface AuthResponse {
  token: string;
  expiresInSeconds: number;
  user: AuthUser;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
}

export const POSITION_LABELS: Record<Position, string> = {
  GOL: "Goleiro",
  ZAG: "Zagueiro",
  LAT: "Lateral",
  VOL: "Volante",
  MEI: "Meia",
  PON: "Ponta",
  ATA: "Atacante",
};

export const POSITION_PLURAL_LABELS: Record<Position, string> = {
  GOL: "Goleiros",
  ZAG: "Zagueiros",
  LAT: "Laterais",
  VOL: "Volantes",
  MEI: "Meias",
  PON: "Pontas",
  ATA: "Atacantes",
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
  { label: string; shortLabel: string; weightsLabel: string; description: string }
> = {
  BALANCED: {
    label: "Equilibrado",
    shortLabel: "Equilibrado",
    weightsLabel: "55% Em campo · 25% Minutagem · 20% Idade",
    description: "55% Em campo · 25% Minutagem · 20% Idade — equilíbrio entre desempenho, ritmo e faixa etária",
  },
  WIN_NOW: {
    label: "Titular Imediato",
    shortLabel: "Titular Imediato",
    weightsLabel: "65% Em campo · 30% Minutagem · 5% Idade",
    description: "65% Em campo · 30% Minutagem · 5% Idade — prioriza quem já joga muito e resolve a posição agora",
  },
  VALUE_MARKET: {
    label: "Custo-Benefício",
    shortLabel: "Custo-Benefício",
    weightsLabel: "50% Em campo · 25% Minutagem · 25% Orçamento",
    description: "Foco em atletas acessíveis, com bom retorno esportivo dentro do orçamento",
  },
  YOUTH_UPSIDE: {
    label: "Revenda / Juventude",
    shortLabel: "Revenda / Juventude",
    weightsLabel: "45% Em campo · 20% Minutagem · 35% Idade",
    description: "45% Em campo · 20% Minutagem · 35% Idade — valoriza jovens com entrega e potencial de revenda",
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
  photoUrl?: string | null;
  age: number | null;
  primaryPosition: Position;
  secondaryPosition: Position | null;
  preferredFoot: Foot | null;
  heightCm: number | null;
  shirtNumber: number | null;
  contractUntil: string | null;
  contractMonthsRemaining: number | null;
  preContractEligible: boolean;
  availabilityStatus: AvailabilityStatus;
  salaryTierEstimate: number | null;
  competitionName: string;
  seasonYear?: number | null;
  statsSeasonYear?: number | null;
  statsCompetitionName?: string | null;
  hasOfficialStats: boolean;
  matchesPlayed: number | null;
  matchesStarted: number | null;
  totalMinutes: number | null;
  minutesPct: number | null;
  goals: number | null;
  assists: number | null;
  goalsPer90: number | null;
  assistsPer90: number | null;
  cardsPer90: number | null;
  consistencyScore: number | null;
  avgRating?: number | null;
  shotsOnTargetPer90?: number | null;
  keyPassesPer90?: number | null;
  passAccuracy?: number | null;
  tacklesPer90?: number | null;
  interceptionsPer90?: number | null;
  duelsWonPct?: number | null;
  dribblesPer90?: number | null;
  savesPer90?: number | null;
  prevSeasonYear?: number | null;
  prevSeasonMatches?: number | null;
  prevSeasonMinutes?: number | null;
  dataConfidence: DataConfidence;
  dataSource: string | null;
  sourceNote: string | null;
  youthPromoted?: boolean;
  injuryCountRecent?: number;
  lastInjuryDate?: string | null;
  lastInjuryReason?: string | null;
  careerHistory?: CareerSeason[];
}

export interface PositionGap {
  position: Position;
  positionLabel: string;
  totalPlayers: number;
  reliablePlayers: number;
  expiringContracts: number;
  averageAge: number | null;
  averageMinutesPct: number | null;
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

export interface CareerSeason {
  seasonYear: number;
  clubName: string | null;
  competitionName: string | null;
  matchesPlayed: number;
  totalMinutes: number;
  goals: number;
  assists: number;
  avgRating: number | null;
}

export interface SquadAnalysisResponse {
  club: ClubSummary;
  squadSize: number;
  averageAge: number | null;
  averageRating?: number | null;
  averageRatingSampleCount?: number;
  expiringContractsCount: number;
  officialStatsCount: number;
  positionGaps: PositionGap[];
  players: SquadPlayer[];
  configuredNeeds: ClubNeed[];
  readyXiCount?: number;
  youthCount?: number;
  medicalAlertCount?: number;
}

export interface ScoreBreakdown {
  minutesScore: number;
  productionScore: number;
  ageScore: number;
  availabilityScore: number | null;
  budgetFitScore: number | null;
  squadFitAdjustment: number;
  minutesMaxWeight: number;
  productionMaxWeight: number;
  ageMaxWeight: number;
  availabilityMaxWeight: number;
  budgetMaxWeight: number;
  profile: ScoutingProfile;
  strengths?: string[];
  riskAlerts: string[];
  missingDataNotes?: string[];
  explanation: string;
  fitHeadline?: string | null;
}

export interface RecommendedPlayer {
  playerId: number;
  name: string;
  photoUrl?: string | null;
  age: number | null;
  primaryPosition: Position;
  secondaryPosition: Position | null;
  preferredFoot: Foot | null;
  heightCm: number | null;
  currentClubName: string;
  currentClubShortName: string;
  competitionName: string;
  competitionTier: number;
  seasonYear?: number | null;
  opportunityTag?: string | null;
  availabilityStatus: AvailabilityStatus;
  contractUntil: string | null;
  contractMonthsRemaining: number | null;
  preContractEligible: boolean;
  salaryTierEstimate: number | null;
  hasOfficialStats: boolean;
  matchesPlayed: number | null;
  matchesStarted?: number | null;
  totalMinutes: number | null;
  minutesPct: number | null;
  goals: number | null;
  assists: number | null;
  goalsPer90: number | null;
  assistsPer90: number | null;
  cardsPer90: number | null;
  consistencyScore: number | null;
  avgRating?: number | null;
  shotsOnTargetPer90?: number | null;
  keyPassesPer90?: number | null;
  passAccuracy?: number | null;
  tacklesPer90?: number | null;
  interceptionsPer90?: number | null;
  duelsWonPct?: number | null;
  dribblesPer90?: number | null;
  savesPer90?: number | null;
  dataConfidence: DataConfidence;
  dataSource: string | null;
  sourceNote: string | null;
  fitScore: number;
  breakdown: ScoreBreakdown;
  squadRoleTag: SquadRoleTag;
  benchmarkPlayerName: string | null;
  deltaMinutesPct: number | null;
  deltaProductionScore: number | null;
  deltaAge: number | null;
  shortlistStatus: ShortlistStatus | null;
  marketRealism?: MarketRealism;
  realismReason?: string | null;
  recentlyTransferred?: boolean;
  lastTransferDate?: string | null;
  lastTransferClub?: string | null;
  lastTransferNote?: string | null;
  injuryCountRecent?: number;
  lastInjuryDate?: string | null;
  lastInjuryReason?: string | null;
  careerHistory?: CareerSeason[];
}

export interface MetricPercentile {
  key: string;
  label: string;
  percentile: number;
  summaryText: string;
}

export interface TacticalArchetype {
  primaryLabel: string;
  primaryScore: number;
  secondaryLabel: string;
  secondaryScore: number;
  summary: string;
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
  intentCounts?: {
    clubNeeds?: number;
    recentlyTransferred?: number;
    u23Gems?: number;
    serieALoan?: number;
    ironStarters?: number;
    serieCStandouts?: number;
    regional2026?: number;
    southAmerica?: number;
    [key: string]: number | undefined;
  };
  totalMatched: number;
  page: number;
  hasMore: boolean;
  lastDataSyncDate: string;
  availableClubs?: string[];
}

export interface PlayerComparisonResponse {
  targetClub: ClubSummary;
  candidate: RecommendedPlayer;
  incumbentPlayersInPosition: SquadPlayer[];
  existingAnalystNotes: string | null;
  existingVideoUrl?: string | null;
  metricPercentiles?: MetricPercentile[];
  tacticalArchetype?: TacticalArchetype | null;
}

export interface HeadToHeadComparisonResponse {
  targetClub: ClubSummary;
  profile: ScoutingProfile;
  playerA: PlayerComparisonResponse;
  playerB: PlayerComparisonResponse;
  executiveVerdict: string;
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
  consultedSalaryRange?: string | null;
  negotiationStage?: string | null;
  videoUrl?: string | null;
  updatedAt: string;
}

export interface ShortlistUpsertRequest {
  clubNeedId?: number;
  clubId?: number;
  playerId: number;
  status: ShortlistStatus;
  analystNotes?: string;
  consultedSalaryRange?: string | null;
  negotiationStage?: string | null;
  videoUrl?: string | null;
}

export type ShortlistUpsertPayload = ShortlistUpsertRequest;

export interface OpportunityPlayer {
  playerId: number;
  name: string;
  age: number | null;
  primaryPosition: Position;
  secondaryPosition: Position | null;
  currentClubName: string;
  currentClubShortName: string;
  competitionName: string;
  seasonYear: number;
  matchesPlayed: number | null;
  matchesStarted: number | null;
  totalMinutes: number | null;
  minutesPct: number | null;
  goals: number | null;
  assists: number | null;
  goalsPer90: number | null;
  assistsPer90: number | null;
  avgRating: number | null;
  shotsOnTargetPer90: number | null;
  keyPassesPer90: number | null;
  passAccuracy: number | null;
  tacklesPer90: number | null;
  interceptionsPer90: number | null;
  duelsWonPct: number | null;
  dribblesPer90: number | null;
  savesPer90: number | null;
  opportunityScore: number;
  opportunityTag: string;
  opportunityReason: string;
  fitsClubNeed: boolean;
  dataConfidence: DataConfidence;
  dataSource: string | null;
  sourceNote: string | null;
  shortlistStatus: ShortlistStatus | null;
}

export interface OpportunityResponse {
  targetClub: ClubSummary;
  tier: OpportunityTier;
  tierLabel: string;
  seasonLabel: string;
  totalEvaluated: number;
  opportunities: OpportunityPlayer[];
}

export type DiagnosisIssueCode =
  | "QUANTITATIVE_GAP"
  | "QUALITATIVE_GAP"
  | "DEPTH_GAP"
  | "INSUFFICIENT_DATA";

export type DiagnosisMetricTier =
  | "SOLID"
  | "REGULAR"
  | "BELOW"
  | "INSUFFICIENT_SAMPLE"
  | "UNAVAILABLE";

export type DiagnosisHierarchyRole =
  | "STARTER"
  | "STARTER_CANDIDATE_PREV_SEASON"
  | "ROTATION"
  | "RESERVE_OR_YOUTH";

export interface DiagnosisIssue {
  code: DiagnosisIssueCode;
  label: string;
  severity: Priority;
  detail: string;
}

export interface DiagnosisMetric {
  key: string;
  label: string;
  value: number | null;
  decimals: number;
  suffix: string;
  tier: DiagnosisMetricTier;
}

export interface QuantitativeCoverage {
  idealCount: number;
  totalPrimaryPlayers: number;
  professionalCount: number;
  youthCount: number;
  versatileCoverCount: number;
  hasGap: boolean;
  summary: string;
}

export interface SportQuality {
  minimumMinutesThreshold: number;
  evaluablePlayersCount: number;
  solidOrRegularStarterLevelCount: number;
  weightedAvgRating: number | null;
  metrics: DiagnosisMetric[];
  hasGap: boolean;
  summary: string;
}

export interface DepthHierarchy {
  requiredStarters: number;
  requiredReadyDepth: number;
  starterCount: number;
  starterCandidatePrevSeasonCount: number;
  rotationCount: number;
  reserveOrYouthCount: number;
  hasGap: boolean;
  summary: string;
}

export interface AvailabilityRisk {
  averageAge: number | null;
  unknownContractCount: number;
  expiringContractCount: number;
  medicalAlertCount: number;
  ageMonitorCount: number;
  alerts: string[];
  summary: string;
}

export interface DataReliability {
  currentSeasonYear: number;
  prevSeasonYear: number;
  totalPlayers: number;
  officialStatsCount: number;
  validTechnicalSampleCount: number;
  officialRosterSourceCount: number;
  newsRumorRosterSourceCount: number;
  allContractsUnknown: boolean;
  hasInsufficientDataAlert: boolean;
  missingDataItems: string[];
  summary: string;
}

export interface DiagnosedPlayer {
  playerId: number;
  name: string;
  photoUrl: string | null;
  shirtNumber: number | null;
  age: number | null;
  preferredFoot: Foot | null;
  heightCm: number | null;
  secondaryPosition: Position | null;
  youthPromoted: boolean;
  hierarchyRole: DiagnosisHierarchyRole;
  hierarchyLabel: string;
  hierarchyReason: string;
  competitionName: string | null;
  seasonYear: number | null;
  statsSeasonYear?: number | null;
  statsCompetitionName?: string | null;
  hasOfficialStats: boolean;
  hasValidTechnicalSample: boolean;
  matchesPlayed: number | null;
  matchesStarted: number | null;
  totalMinutes: number | null;
  minutesPct: number | null;
  prevSeasonYear: number | null;
  prevSeasonMatches: number | null;
  prevSeasonMinutes: number | null;
  avgRating: number | null;
  metrics: DiagnosisMetric[];
  availabilityStatus: AvailabilityStatus;
  contractUntil: string | null;
  contractMonthsRemaining: number | null;
  contractDisplayLabel: string;
  injuryCountRecent: number;
  lastInjuryDate: string | null;
  lastInjuryReason: string | null;
  medicalAlert: boolean;
  ageLoadMonitor: boolean;
  dataConfidence: DataConfidence;
  dataSource: string | null;
  sourceNote: string | null;
  careerHistory?: CareerSeason[];
}

export interface VersatilePlayer {
  playerId: number;
  name: string;
  primaryPosition: Position;
  age: number | null;
  preferredFoot: Foot | null;
  totalMinutes: number | null;
  minutesPct: number | null;
}

export interface SuggestedNeedPreset {
  position: Position;
  priority: Priority;
  minMinutesPct: number;
  maxAge: number;
  maxSalaryTier: number;
  notes: string;
}

export interface PositionDiagnosisResponse {
  club: ClubSummary;
  position: Position;
  positionLabel: string;
  overallSeverity: Priority;
  headlineVerdict: string;
  issues: DiagnosisIssue[];
  quantitativeCoverage: QuantitativeCoverage;
  sportQuality: SportQuality;
  depthHierarchy: DepthHierarchy;
  availabilityRisk: AvailabilityRisk;
  dataReliability: DataReliability;
  players: DiagnosedPlayer[];
  versatileCoverPlayers: VersatilePlayer[];
  suggestedNeed: SuggestedNeedPreset;
  existingNeed: ClubNeed | null;
}

export interface RadarSearchPreset {
  position: Position;
  maxAge?: number;
  minMinutesPct?: number;
}

export type FreeAgentSuggestionStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface FreeAgentSuggestion {
  id: number;
  playerName: string;
  position: Position;
  lastClubName: string;
  sourceUrl: string;
  notes: string | null;
  status: FreeAgentSuggestionStatus;
  submittedByName: string;
  reviewNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface SubmitFreeAgentSuggestionPayload {
  playerName: string;
  position: Position;
  lastClubName: string;
  sourceUrl: string;
  notes?: string;
}
