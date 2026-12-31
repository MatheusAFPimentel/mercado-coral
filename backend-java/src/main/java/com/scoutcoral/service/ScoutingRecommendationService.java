package com.scoutcoral.service;

import com.scoutcoral.domain.*;
import com.scoutcoral.dto.CareerSeasonDto;
import com.scoutcoral.dto.PositionGapDto;
import com.scoutcoral.dto.RecommendedPlayerDto;
import com.scoutcoral.dto.ScoreBreakdownDto;
import com.scoutcoral.dto.ScoutingRecommendationResponse;
import com.scoutcoral.exception.BusinessRuleException;
import com.scoutcoral.exception.ResourceNotFoundException;
import com.scoutcoral.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.Normalizer;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
public class ScoutingRecommendationService {

    private record CachedRecommendation(ScoutingRecommendationResponse response, long expiresAtMillis) {
        boolean isExpired(long nowMillis) {
            return nowMillis >= expiresAtMillis;
        }
    }

    private record MarketSnapshot(
            List<PlayerStint> clubSquadStints,
            List<PlayerStint> allMarketStints,
            Map<String, PlayerSeasonSummary> summaryIndex,
            Map<Long, HistoricalBacking> backingByPlayer,
            Map<Long, List<CareerSeasonDto>> careerByPlayer,
            long expiresAtMillis
    ) {
        boolean isExpired(long nowMillis) {
            return nowMillis >= expiresAtMillis;
        }
    }

    private static final int MAX_RECOMMENDATION_CACHE_ENTRIES = 64;

    /**
     * Lista oficial dos 24 clubes da Série C 2027 (normalizados sem acento).
     * Rebaixados B->C (4): América-MG, Avaí, Londrina, Ponte Preta.
     * Permanecem na C (14): Amazonas, Anápolis, Barra-SC, Botafogo-PB, Brusque, Caxias,
     *   Figueirense, Floresta, Guarani, Ituano, Maranhão, Paysandu, Volta Redonda, Ypiranga-RS.
     * Promovidos D->C (6): ABC, ASA, Gama, Goiatuba, Nacional-AM, Uberlândia.
     */
    /**
     * Clubes oficiais da Série A 2027 (20 clubes).
     */
    private static final Set<String> SERIE_A_2027_CLUB_NAMES = Set.of(
            "athletico paranaense", "atletico paranaense", "athletico-pr", "atletico-pr",
            "atletico-mg", "atletico mineiro", "atletico mg",
            "bahia",
            "corinthians",
            "coritiba",
            "cruzeiro",
            "flamengo",
            "fluminense",
            "fortaleza", "fortaleza ec",
            "gremio",
            "juventude",
            "mirassol",
            "novorizontino",
            "palmeiras",
            "red bull bragantino", "rb bragantino", "bragantino",
            "santos",
            "sao paulo",
            "vasco da gama", "vasco",
            "vila nova",
            "vitoria"
    );

    /**
     * Clubes oficiais da Série B 2027 (19 rivais; Santa Cruz é o clube-alvo).
     */
    private static final Set<String> SERIE_B_2027_CLUB_NAMES = Set.of(
            "athletic club",
            "atletico-go", "atletico goianiense", "atletico go",
            "botafogo",
            "botafogo-sp", "botafogo sp",
            "ceara",
            "chapecoense", "chapecoense-sc",
            "crb",
            "criciuma",
            "cuiaba",
            "ferroviaria",
            "goias",
            "internacional",
            "inter de limeira",
            "maringa",
            "nautico", "nautico recife",
            "operario-pr", "operario pr", "operario",
            "remo",
            "sao bernardo",
            "sport", "sport recife"
    );

    /**
     * Clubes oficiais da Série C 2027 (24 clubes).
     */
    /**
     * Clubes oficiais dos Estaduais permitidos em 2027:
     * Paulistão A1 (16) + Pernambucano (9 rivais; Santa Cruz excluído).
     */
    private static final Set<String> REGIONAL_2027_CLUB_NAMES = Set.of(
            // Paulistão 2027 - Série A1 (16)
            "botafogo-sp", "botafogo sp",
            "bragantino", "rb bragantino", "red bull bragantino",
            "capivariano",
            "corinthians",
            "ferroviaria",
            "guarani", "guarani campinas",
            "juventus-sp", "juventus",
            "mirassol",
            "noroeste",
            "novorizontino",
            "palmeiras",
            "portuguesa",
            "primavera", "primavera sp",
            "santos",
            "sao bernardo",
            "sao paulo",
            // Campeonato Pernambucano 2027 (9 rivais)
            "sport", "sport recife",
            "nautico", "nautico recife",
            "retro", "retro fc",
            "decisao",
            "maguary", "maguary pe",
            "vitoria das tabocas", "vitoria-pe",
            "central", "central sc",
            "ibis",
            "petrolina"
    );

    private static final Set<String> SERIE_C_2027_CLUB_NAMES = Set.of(
            "abc",
            "america mineiro", "america-mg", "america mg",
            "anapolis",
            "amazonas",
            "asa",
            "avai",
            "barra", "barra-sc",
            "botafogo pb", "botafogo-pb",
            "brusque",
            "caxias",
            "figueirense",
            "floresta",
            "gama",
            "goiatuba", "goiatuba ec",
            "guarani campinas", "guarani",
            "ituano",
            "londrina",
            "maranhao",
            "nacional-am", "nacional am",
            "paysandu",
            "ponte preta",
            "uberlandia",
            "volta redonda",
            "ypiranga-rs", "ypiranga"
    );

    private static final double RELIABLE_MINUTES_THRESHOLD = 45.0;
    private static final String LAST_DATA_SYNC_DATE = "2026-12-17";
    private static final int RECENT_TRANSFER_WINDOW_DAYS = 90;
    private static final DateTimeFormatter BR_DATE_FORMAT = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final Pattern COMBINING_DIACRITICS = Pattern.compile("\\p{M}+");

    public record SectorContext(
            int reliableCount,
            Double sectorAvgAge,
            boolean sectorHasLeftFooted,
            String benchmarkPlayerName,
            Double benchmarkMinutesPct,
            Double benchmarkProductionScore
    ) {
        public static SectorContext empty() {
            return new SectorContext(0, null, false, null, null, null);
        }
    }

    private final ClubRepository clubRepository;
    private final PlayerStintRepository stintRepository;
    private final PlayerSeasonSummaryRepository summaryRepository;
    private final ScoutingShortlistRepository shortlistRepository;
    private final PlayerCareerSeasonRepository careerSeasonRepository;
    private final FitScoreCalculator fitScoreCalculator;
    private final SquadAnalysisService squadAnalysisService;
    private final long cacheTtlMillis;
    private final Map<String, CachedRecommendation> recommendationCache = new ConcurrentHashMap<>();
    private final Map<Long, MarketSnapshot> marketSnapshotCache = new ConcurrentHashMap<>();

    public ScoutingRecommendationService(
            ClubRepository clubRepository,
            PlayerStintRepository stintRepository,
            PlayerSeasonSummaryRepository summaryRepository,
            ScoutingShortlistRepository shortlistRepository,
            PlayerCareerSeasonRepository careerSeasonRepository,
            FitScoreCalculator fitScoreCalculator,
            SquadAnalysisService squadAnalysisService
    ) {
        this(clubRepository, stintRepository, summaryRepository, shortlistRepository,
                careerSeasonRepository, fitScoreCalculator, squadAnalysisService, 0L);
    }

    @Autowired
    public ScoutingRecommendationService(
            ClubRepository clubRepository,
            PlayerStintRepository stintRepository,
            PlayerSeasonSummaryRepository summaryRepository,
            ScoutingShortlistRepository shortlistRepository,
            PlayerCareerSeasonRepository careerSeasonRepository,
            FitScoreCalculator fitScoreCalculator,
            SquadAnalysisService squadAnalysisService,
            @Value("${app.cache.market-ttl-seconds:0}") long cacheTtlSeconds
    ) {
        this.clubRepository = clubRepository;
        this.stintRepository = stintRepository;
        this.summaryRepository = summaryRepository;
        this.shortlistRepository = shortlistRepository;
        this.careerSeasonRepository = careerSeasonRepository;
        this.fitScoreCalculator = fitScoreCalculator;
        this.squadAnalysisService = squadAnalysisService;
        this.cacheTtlMillis = Math.max(0L, cacheTtlSeconds) * 1000L;
    }

    public void evictMarketCaches() {
        marketSnapshotCache.clear();
        recommendationCache.clear();
    }

    @Transactional(readOnly = true)
    public ScoutingRecommendationResponse recommendPlayers(
            Long targetClubId,
            Position position,
            Integer maxSalaryTier,
            Integer maxAge,
            Double minMinutesPct,
            AvailabilityStatus availabilityFilter,
            Foot preferredFoot,
            ScoutingProfile profile,
            Boolean preContractOnly,
            String competitionName,
            int limit,
            Long currentUserId
    ) {
        return recommendPlayers(
                targetClubId,
                position,
                maxSalaryTier,
                maxAge,
                minMinutesPct,
                availabilityFilter,
                preferredFoot,
                profile,
                preContractOnly,
                competitionName,
                MarketScope.ALL,
                limit,
                currentUserId
        );
    }

    @Transactional(readOnly = true)
    public ScoutingRecommendationResponse recommendPlayers(
            Long targetClubId,
            Position position,
            Integer maxSalaryTier,
            Integer maxAge,
            Double minMinutesPct,
            AvailabilityStatus availabilityFilter,
            Foot preferredFoot,
            ScoutingProfile profile,
            Boolean preContractOnly,
            String competitionName,
            MarketScope marketScope,
            int limit,
            Long currentUserId
    ) {
        return recommendPlayers(
                targetClubId,
                position,
                maxSalaryTier,
                maxAge,
                minMinutesPct,
                availabilityFilter,
                preferredFoot,
                profile,
                preContractOnly,
                competitionName,
                marketScope,
                false,
                limit,
                currentUserId
        );
    }

    @Transactional(readOnly = true)
    public ScoutingRecommendationResponse recommendPlayers(
            Long targetClubId,
            Position position,
            Integer maxSalaryTier,
            Integer maxAge,
            Double minMinutesPct,
            AvailabilityStatus availabilityFilter,
            Foot preferredFoot,
            ScoutingProfile profile,
            Boolean preContractOnly,
            String competitionName,
            MarketScope marketScope,
            Boolean onlyClubNeeds,
            int limit,
            Long currentUserId
    ) {
        return recommendPlayers(
                targetClubId,
                position,
                maxSalaryTier,
                maxAge,
                minMinutesPct,
                availabilityFilter,
                preferredFoot,
                profile,
                preContractOnly,
                competitionName,
                marketScope,
                onlyClubNeeds,
                null,
                limit,
                currentUserId
        );
    }

    @Transactional(readOnly = true)
    public ScoutingRecommendationResponse recommendPlayers(
            Long targetClubId,
            Position position,
            Integer maxSalaryTier,
            Integer maxAge,
            Double minMinutesPct,
            AvailabilityStatus availabilityFilter,
            Foot preferredFoot,
            ScoutingProfile profile,
            Boolean preContractOnly,
            String competitionName,
            MarketScope marketScope,
            Boolean onlyClubNeeds,
            String search,
            int limit,
            Long currentUserId
    ) {
        return recommendPlayers(
                targetClubId,
                position,
                maxSalaryTier,
                maxAge,
                minMinutesPct,
                availabilityFilter,
                preferredFoot,
                profile,
                preContractOnly,
                competitionName,
                marketScope,
                onlyClubNeeds,
                search,
                null,
                limit,
                currentUserId
        );
    }

    @Transactional(readOnly = true)
    public ScoutingRecommendationResponse recommendPlayers(
            Long targetClubId,
            Position position,
            Integer maxSalaryTier,
            Integer maxAge,
            Double minMinutesPct,
            AvailabilityStatus availabilityFilter,
            Foot preferredFoot,
            ScoutingProfile profile,
            Boolean preContractOnly,
            String competitionName,
            MarketScope marketScope,
            Boolean onlyClubNeeds,
            String search,
            Boolean realisticOnly,
            int limit,
            Long currentUserId
    ) {
        return recommendPlayers(
                targetClubId,
                position,
                maxSalaryTier,
                maxAge,
                minMinutesPct,
                availabilityFilter,
                preferredFoot,
                profile,
                preContractOnly,
                competitionName,
                marketScope,
                onlyClubNeeds,
                search,
                realisticOnly,
                null,
                RadarSortBy.FIT_SCORE,
                limit,
                currentUserId
        );
    }

    @Transactional(readOnly = true)
    public ScoutingRecommendationResponse recommendPlayers(
            Long targetClubId,
            Position position,
            Integer maxSalaryTier,
            Integer maxAge,
            Double minMinutesPct,
            AvailabilityStatus availabilityFilter,
            Foot preferredFoot,
            ScoutingProfile profile,
            Boolean preContractOnly,
            String competitionName,
            MarketScope marketScope,
            Boolean onlyClubNeeds,
            String search,
            Boolean realisticOnly,
            Double minRating,
            RadarSortBy sortBy,
            int limit,
            Long currentUserId
    ) {
        return recommendPlayers(
                targetClubId,
                position,
                maxSalaryTier,
                maxAge,
                minMinutesPct,
                availabilityFilter,
                preferredFoot,
                profile,
                preContractOnly,
                competitionName,
                marketScope,
                onlyClubNeeds,
                search,
                realisticOnly,
                minRating,
                sortBy,
                limit,
                0,
                currentUserId
        );
    }

    @Transactional(readOnly = true)
    public ScoutingRecommendationResponse recommendPlayers(
            Long targetClubId,
            Position position,
            Integer maxSalaryTier,
            Integer maxAge,
            Double minMinutesPct,
            AvailabilityStatus availabilityFilter,
            Foot preferredFoot,
            ScoutingProfile profile,
            Boolean preContractOnly,
            String competitionName,
            MarketScope marketScope,
            Boolean onlyClubNeeds,
            String search,
            Boolean realisticOnly,
            Double minRating,
            RadarSortBy sortBy,
            int limit,
            int page,
            Long currentUserId
    ) {
        return recommendPlayers(
                targetClubId,
                position,
                maxSalaryTier,
                maxAge,
                minMinutesPct,
                availabilityFilter,
                preferredFoot,
                profile,
                preContractOnly,
                competitionName,
                marketScope,
                onlyClubNeeds,
                search,
                realisticOnly,
                null,
                minRating,
                sortBy,
                limit,
                page,
                currentUserId
        );
    }

    @Transactional(readOnly = true)
    public ScoutingRecommendationResponse recommendPlayers(
            Long targetClubId,
            Position position,
            Integer maxSalaryTier,
            Integer maxAge,
            Double minMinutesPct,
            AvailabilityStatus availabilityFilter,
            Foot preferredFoot,
            ScoutingProfile profile,
            Boolean preContractOnly,
            String competitionName,
            MarketScope marketScope,
            Boolean onlyClubNeeds,
            String search,
            Boolean realisticOnly,
            Boolean hideRecentlyTransferred,
            Double minRating,
            RadarSortBy sortBy,
            int limit,
            int page,
            Long currentUserId
    ) {
        return recommendPlayers(
                targetClubId,
                position,
                maxSalaryTier,
                null,
                maxAge,
                minMinutesPct,
                availabilityFilter,
                preferredFoot,
                profile,
                preContractOnly,
                competitionName,
                null,
                marketScope,
                onlyClubNeeds,
                search,
                realisticOnly,
                hideRecentlyTransferred,
                null,
                minRating,
                sortBy,
                limit,
                page,
                currentUserId
        );
    }

    @Transactional(readOnly = true)
    public ScoutingRecommendationResponse recommendPlayers(
            Long targetClubId,
            Position position,
            Integer maxSalaryTier,
            Integer minAge,
            Integer maxAge,
            Double minMinutesPct,
            AvailabilityStatus availabilityFilter,
            Foot preferredFoot,
            ScoutingProfile profile,
            Boolean preContractOnly,
            String competitionName,
            String currentClubName,
            MarketScope marketScope,
            Boolean onlyClubNeeds,
            String search,
            Boolean realisticOnly,
            Boolean hideRecentlyTransferred,
            Boolean healthyOnly,
            Double minRating,
            RadarSortBy sortBy,
            int limit,
            int page,
            Long currentUserId
    ) {
        Club targetClub = clubRepository.findById(targetClubId)
                .orElseThrow(() -> new ResourceNotFoundException("Clube não encontrado com id: " + targetClubId));

        MarketScope effectiveScope = marketScope != null ? marketScope : MarketScope.ALL;
        int effectiveMaxSalary = maxSalaryTier != null ? maxSalaryTier : Math.min(5, targetClub.getBudgetTier() + 1);
        ScoutingProfile effectiveProfile = profile != null ? profile : ScoutingProfile.BALANCED;
        int rawMaxAge = maxAge != null ? maxAge : 45;
        final int effectiveMaxAge = effectiveProfile == ScoutingProfile.YOUTH_UPSIDE
                ? Math.min(rawMaxAge, 24)
                : rawMaxAge;
        double effectiveMinMinutes = minMinutesPct != null
                ? minMinutesPct
                : (effectiveProfile == ScoutingProfile.WIN_NOW ? 35.0 : 0.0);
        boolean onlyPreContract = Boolean.TRUE.equals(preContractOnly);
        boolean filterOnlyClubNeeds = Boolean.TRUE.equals(onlyClubNeeds);
        boolean onlyHealthy = Boolean.TRUE.equals(healthyOnly);
        String normalizedCompFilter = competitionName != null && !competitionName.isBlank()
                ? competitionName.trim().toLowerCase(Locale.ROOT)
                : null;
        String trimmedClubFilter = currentClubName != null && !currentClubName.isBlank()
                ? currentClubName.trim()
                : null;
        String normalizedSearch = normalizeSearchTerm(search);
        // Default true when browsing; when searching by name/club and realisticOnly is omitted, show all with realism badge
        boolean effectiveRealisticOnly = realisticOnly != null
                ? realisticOnly
                : (normalizedSearch == null);
        // Default true when browsing; when searching by name/club and hideRecentlyTransferred is omitted, show all with badge
        boolean effectiveHideRecentlyTransferred = hideRecentlyTransferred != null
                ? hideRecentlyTransferred
                : (normalizedSearch == null);

        if (effectiveMaxSalary < 1 || effectiveMaxSalary > 5) {
            throw new BusinessRuleException("maxSalaryTier deve estar entre 1 e 5.");
        }
        int effectiveLimit = Math.max(1, Math.min(50, limit));
        int effectivePage = Math.max(0, page);

        String cacheKey = null;
        long nowMillis = System.currentTimeMillis();
        if (cacheTtlMillis > 0 && currentUserId == null) {
            cacheKey = String.join("|",
                    String.valueOf(targetClubId),
                    String.valueOf(position),
                    String.valueOf(effectiveMaxSalary),
                    String.valueOf(minAge),
                    String.valueOf(effectiveMaxAge),
                    String.valueOf(effectiveMinMinutes),
                    String.valueOf(availabilityFilter),
                    String.valueOf(preferredFoot),
                    String.valueOf(effectiveProfile),
                    String.valueOf(onlyPreContract),
                    String.valueOf(normalizedCompFilter),
                    String.valueOf(trimmedClubFilter),
                    String.valueOf(effectiveScope),
                    String.valueOf(filterOnlyClubNeeds),
                    String.valueOf(normalizedSearch),
                    String.valueOf(effectiveRealisticOnly),
                    String.valueOf(effectiveHideRecentlyTransferred),
                    String.valueOf(onlyHealthy),
                    String.valueOf(minRating),
                    String.valueOf(sortBy),
                    String.valueOf(effectiveLimit),
                    String.valueOf(effectivePage)
            );
            CachedRecommendation cached = recommendationCache.get(cacheKey);
            if (cached != null && !cached.isExpired(nowMillis)) {
                return cached.response();
            }
        }

        Set<Position> clubNeedPositions = squadAnalysisService.analyzeClubSquad(targetClubId).positionGaps().stream()
                .filter(gap -> gap.gapSeverity() == Priority.HIGH)
                .map(PositionGapDto::position)
                .collect(Collectors.toSet());

        MarketSnapshot snapshot = getOrLoadMarketSnapshot(targetClubId, nowMillis);
        List<PlayerStint> clubSquadStints = snapshot.clubSquadStints();
        List<PlayerStint> allMarketStints = snapshot.allMarketStints();
        List<PlayerStint> marketStints = effectiveScope == MarketScope.ALL
                ? allMarketStints
                : filterByScope(allMarketStints, effectiveScope);

        Map<String, String> uniqueClubsByLower = new LinkedHashMap<>();
        for (PlayerStint stint : marketStints) {
            if (stint.getClub() != null && stint.getClub().getName() != null) {
                String trimmedName = stint.getClub().getName().trim();
                if (!trimmedName.isEmpty()) {
                    uniqueClubsByLower.putIfAbsent(trimmedName.toLowerCase(Locale.ROOT), trimmedName);
                }
            }
        }
        List<String> availableClubs = uniqueClubsByLower.values().stream()
                .sorted(Comparator.comparing(this::normalizeSearchTerm, Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(String.CASE_INSENSITIVE_ORDER))
                .toList();

        Map<String, PlayerSeasonSummary> summaryIndex = snapshot.summaryIndex();

        List<PlayerStint> positionMatches = marketStints.stream()
                .filter(stint -> matchesCurrentClub(stint, trimmedClubFilter))
                .filter(stint -> matchesPosition(stint, position, summaryIndex))
                .filter(stint -> !filterOnlyClubNeeds || matchesClubNeed(stint.getPlayer(), clubNeedPositions))
                .filter(stint -> matchesPreferredFoot(stint.getPlayer(), preferredFoot))
                .filter(stint -> availabilityFilter == null || stint.getAvailabilityStatus() == availabilityFilter)
                .filter(stint -> matchesCompetition(stint, normalizedCompFilter))
                .filter(stint -> matchesSearch(stint, normalizedSearch))
                .filter(stint -> !onlyPreContract || isPreContractStint(stint))
                .toList();

        Map<Long, ShortlistStatus> shortlistByPlayer = currentUserId == null
                ? Map.of()
                : shortlistRepository.findByUserIdAndClubId(currentUserId, targetClubId).stream()
                .collect(Collectors.toMap(
                        ss -> ss.getPlayer().getId(),
                        ScoutingShortlist::getStatus,
                        (a, b) -> a
                ));

        LocalDate today = LocalDate.now();
        Map<String, Integer> intentCounts = computeIntentCounts(allMarketStints, summaryIndex, clubNeedPositions, today);
        int targetClubTier = resolveTargetClubTier(targetClub, clubSquadStints);
        Map<Position, SectorContext> sectorCache = new EnumMap<>(Position.class);
        Map<Long, HistoricalBacking> backingByPlayer = snapshot.backingByPlayer();

        List<RecommendedPlayerDto> preTransferMatched = positionMatches.stream()
                .map(stint -> {
                    Position evalPos = position != null ? position : stint.getPlayer().getPrimaryPosition();
                    SectorContext sector = sectorCache.computeIfAbsent(
                            evalPos,
                            p -> buildSectorContext(p, clubSquadStints, summaryIndex, null, today)
                    );
                    HistoricalBacking backing = backingByPlayer.getOrDefault(
                            stint.getPlayer().getId(),
                            HistoricalBacking.EMPTY
                    );
                    return evaluateCandidate(
                            stint,
                            summaryIndex.get(PlayerMetricsMapper.summaryKey(
                                    stint.getPlayer().getId(), stint.getClub().getId(), stint.getSeason().getId()
                            )),
                            evalPos,
                            effectiveMaxSalary,
                            30,
                            effectiveProfile,
                            targetClubTier,
                            sector,
                            shortlistByPlayer.get(stint.getPlayer().getId()),
                            today,
                            backing.provenSeasons(),
                            backing.avgRating()
                    );
                })
                .filter(dto -> {
                    // Em Custo-Benefício (VALUE_MARKET), nunca sugerir perfis elite/complexos da Série A
                    // incompatíveis com uma folha de ~R$ 2M/mês, mesmo se o usuário desligar o toggle geral.
                    if (effectiveProfile == ScoutingProfile.VALUE_MARKET && normalizedSearch == null) {
                        return dto.marketRealism() == MarketRealism.REALISTIC;
                    }
                    if (!effectiveRealisticOnly) {
                        return true;
                    }
                    if (effectiveScope == MarketScope.SERIE_A_LOAN) {
                        return dto.marketRealism() != MarketRealism.UNREALISTIC;
                    }
                    return dto.marketRealism() == MarketRealism.REALISTIC;
                })
                .filter(dto -> minAge == null || (dto.age() != null && dto.age() >= minAge))
                .filter(dto -> dto.age() == null || dto.age() <= effectiveMaxAge)
                .filter(dto -> !onlyHealthy || dto.injuryCountRecent() < 2)
                .filter(dto -> effectiveMinMinutes <= 0.0 || (dto.minutesPct() != null && dto.minutesPct() >= effectiveMinMinutes))
                .filter(dto -> minRating == null || minRating <= 0.0 || (dto.avgRating() != null && dto.avgRating() >= minRating))
                .filter(dto -> {
                    if (dto.salaryTierEstimate() == null) {
                        return true;
                    }
                    int salaryCap = effectiveScope == MarketScope.SERIE_A_LOAN && dto.marketRealism() != MarketRealism.UNREALISTIC
                            ? Math.min(4, effectiveMaxSalary + 1)
                            : effectiveMaxSalary;
                    return dto.salaryTierEstimate() <= salaryCap;
                })
                .toList();

        int recentlyTransferredInFilter = (int) preTransferMatched.stream()
                .filter(RecommendedPlayerDto::recentlyTransferred)
                .count();
        Map<String, Integer> enrichedIntentCounts = new LinkedHashMap<>(intentCounts);
        enrichedIntentCounts.put("recentlyTransferred", recentlyTransferredInFilter);

        List<RecommendedPlayerDto> matched = preTransferMatched.stream()
                .filter(dto -> !effectiveHideRecentlyTransferred || !dto.recentlyTransferred() || dto.availabilityStatus() == AvailabilityStatus.FREE_AGENT)
                .sorted(buildComparator(sortBy))
                .toList();

        int totalMatched = matched.size();
        List<RecommendedPlayerDto> ranked = matched.stream()
                .skip((long) effectivePage * effectiveLimit)
                .limit(effectiveLimit)
                .toList();
        boolean hasMore = ((effectivePage + 1L) * effectiveLimit) < totalMatched;

        Map<Long, List<CareerSeasonDto>> careerByPlayer = snapshot.careerByPlayer();
        List<RecommendedPlayerDto> enrichedRanked = ranked.stream()
                .map(r -> {
                    List<CareerSeasonDto> hist = careerByPlayer.getOrDefault(r.playerId(), List.of());
                    if (hist.isEmpty() && r.hasOfficialStats() && r.seasonYear() != null) {
                        hist = List.of(new CareerSeasonDto(
                                r.seasonYear(),
                                r.currentClubName(),
                                r.competitionName(),
                                r.matchesPlayed() != null ? r.matchesPlayed() : 0,
                                r.totalMinutes() != null ? r.totalMinutes() : 0,
                                r.goals() != null ? r.goals() : 0,
                                r.assists() != null ? r.assists() : 0,
                                r.avgRating()
                        ));
                    }
                    return r.withCareerHistory(hist);
                })
                .toList();

        ScoutingRecommendationResponse response = new ScoutingRecommendationResponse(
                PlayerMetricsMapper.toClubSummary(targetClub),
                position,
                effectiveProfile,
                effectiveMaxSalary,
                effectiveMaxAge,
                effectiveMinMinutes,
                positionMatches.size(),
                enrichedRanked,
                enrichedIntentCounts,
                totalMatched,
                effectivePage,
                hasMore,
                LAST_DATA_SYNC_DATE,
                availableClubs
        );
        if (cacheKey != null) {
            if (recommendationCache.size() >= MAX_RECOMMENDATION_CACHE_ENTRIES) {
                recommendationCache.clear();
            }
            recommendationCache.put(cacheKey, new CachedRecommendation(response, nowMillis + cacheTtlMillis));
        }
        return response;
    }

    public int resolveTargetClubTier(Club targetClub, List<PlayerStint> clubSquadStints) {
        return clubSquadStints.stream()
                .map(s -> s.getSeason().getCompetition().getTierLevel())
                .filter(Objects::nonNull)
                .min(Integer::compareTo)
                .orElse(targetClub.getBudgetTier() >= 2 ? 2 : 4);
    }

    public SectorContext buildSectorContext(
            Position position,
            List<PlayerStint> clubSquadStints,
            Map<String, PlayerSeasonSummary> summaryIndex,
            Long excludePlayerId,
            LocalDate today
    ) {
        List<PlayerStint> primarySectorStints = clubSquadStints.stream()
                .filter(stint -> excludePlayerId == null || !stint.getPlayer().getId().equals(excludePlayerId))
                .filter(stint -> stint.getPlayer().getPrimaryPosition() == position)
                .toList();
        List<PlayerStint> sectorStints = !primarySectorStints.isEmpty()
                ? primarySectorStints
                : clubSquadStints.stream()
                .filter(stint -> excludePlayerId == null || !stint.getPlayer().getId().equals(excludePlayerId))
                .filter(stint -> stint.getPlayer().getSecondaryPosition() == position)
                .toList();

        if (sectorStints.isEmpty()) {
            return SectorContext.empty();
        }

        int reliableCount = 0;
        double ageSum = 0.0;
        int ageCount = 0;
        boolean hasLeftFooted = false;

        double minutesPctSum = 0.0;
        int minutesPctCount = 0;
        double weightedProdSum = 0.0;
        double totalWeightMinutes = 0.0;

        for (PlayerStint stint : sectorStints) {
            Player p = stint.getPlayer();
            Integer computedAge = PlayerMetricsMapper.computeAge(p.getBirthDate(), today);
            if (computedAge != null) {
                ageSum += computedAge;
                ageCount++;
            }
            if (p.getPreferredFoot() == Foot.LEFT || p.getPreferredFoot() == Foot.BOTH) {
                hasLeftFooted = true;
            }
            PlayerSeasonSummary summary = summaryIndex.get(PlayerMetricsMapper.summaryKey(
                    p.getId(), stint.getClub().getId(), stint.getSeason().getId()
            ));
            if (summary != null) {
                double minPct = summary.getMinutesPct() != null ? summary.getMinutesPct().doubleValue() : 0.0;
                int totalMins = summary.getTotalMinutes() != null ? summary.getTotalMinutes() : 0;
                if (minPct >= RELIABLE_MINUTES_THRESHOLD) {
                    reliableCount++;
                }
                if (totalMins > 0 || minPct > 0.0) {
                    minutesPctSum += minPct;
                    minutesPctCount++;

                    double g90 = summary.getGoalsPer90() != null ? summary.getGoalsPer90().doubleValue() : 0.0;
                    double a90 = summary.getAssistsPer90() != null ? summary.getAssistsPer90().doubleValue() : 0.0;
                    double c90 = summary.getCardsPer90() != null ? summary.getCardsPer90().doubleValue() : 0.0;
                    double consistency = summary.getConsistencyScore() != null ? summary.getConsistencyScore().doubleValue() : 5.0;
                    FitScoreCalculator.ModernKpis kpis = PlayerMetricsMapper.toModernKpis(summary);
                    double prod = fitScoreCalculator.calculateBaseProductionScore(position, g90, a90, c90, consistency, kpis);
                    double weight = Math.max(90.0, totalMins);
                    weightedProdSum += prod * weight;
                    totalWeightMinutes += weight;
                }
            }
        }

        Double sectorAvgAge = ageCount > 0 ? FitScoreCalculator.round2(ageSum / ageCount) : null;
        Double sectorAvgMinutesPct = minutesPctCount > 0 ? FitScoreCalculator.round2(minutesPctSum / minutesPctCount) : null;
        Double sectorAvgProd = totalWeightMinutes > 0.0 ? FitScoreCalculator.round2(weightedProdSum / totalWeightMinutes) : null;

        return new SectorContext(
                reliableCount,
                sectorAvgAge,
                hasLeftFooted,
                null,
                sectorAvgMinutesPct,
                sectorAvgProd
        );
    }

    @EventListener(ApplicationReadyEvent.class)
    public void warmUpOnStartup() {
        if (cacheTtlMillis <= 0) {
            return;
        }
        Thread warmupThread = new Thread(() -> {
            try {
                var focus = squadAnalysisService.getFocusClub();
                squadAnalysisService.analyzeClubSquad(focus.id());
                recommendPlayers(
                        focus.id(), null, null, null, 30, 30.0,
                        null, null, ScoutingProfile.BALANCED, false, null, null,
                        MarketScope.ALL, false, null, true, true, false, null,
                        RadarSortBy.FIT_SCORE, 20, 0, null
                );
            } catch (Exception ignored) {
                // Warmup é best-effort; falhas transitórias serão resolvidas na primeira requisição real.
            }
        }, "market-cache-warmup");
        warmupThread.setDaemon(true);
        warmupThread.start();
    }

    private MarketSnapshot getOrLoadMarketSnapshot(Long targetClubId, long nowMillis) {
        if (cacheTtlMillis > 0) {
            MarketSnapshot cached = marketSnapshotCache.get(targetClubId);
            if (cached != null && !cached.isExpired(nowMillis)) {
                return cached;
            }
        }
        List<PlayerStint> clubSquadStints = stintRepository.findCurrentSquadByClubId(targetClubId);
        List<PlayerStint> allMarketStints = loadMarketStints(targetClubId, MarketScope.ALL);

        Set<Long> relevantPlayerIds = new HashSet<>();
        for (PlayerStint s : clubSquadStints) {
            relevantPlayerIds.add(s.getPlayer().getId());
        }
        for (PlayerStint s : allMarketStints) {
            relevantPlayerIds.add(s.getPlayer().getId());
        }

        Map<String, PlayerSeasonSummary> summaryIndex = relevantPlayerIds.isEmpty()
                ? Map.of()
                : PlayerMetricsMapper.indexSummaries(summaryRepository.findByPlayerIdIn(relevantPlayerIds));

        Map<Long, List<CareerSeasonDto>> careerByPlayer = new HashMap<>();
        Map<Long, HistoricalBacking> backingByPlayer = new HashMap<>();
        if (!relevantPlayerIds.isEmpty()) {
            Map<Long, List<PlayerCareerSeason>> rawByPlayer = careerSeasonRepository
                    .findByPlayerIdInOrderBySeasonYearDesc(relevantPlayerIds).stream()
                    .collect(Collectors.groupingBy(cs -> cs.getPlayer().getId()));
            rawByPlayer.forEach((pid, seasons) -> {
                int provenCount = 0;
                double weightedSum = 0.0;
                long weightMinutes = 0L;
                List<CareerSeasonDto> dtos = new ArrayList<>(seasons.size());
                for (PlayerCareerSeason cs : seasons) {
                    dtos.add(new CareerSeasonDto(
                            cs.getSeasonYear(),
                            cs.getClubName(),
                            cs.getCompetitionName(),
                            cs.getMatchesPlayed(),
                            cs.getTotalMinutes(),
                            cs.getGoals(),
                            cs.getAssists(),
                            PlayerMetricsMapper.toDouble(cs.getAvgRating())
                    ));
                    if (cs.getSeasonYear() >= 2022 && cs.getSeasonYear() <= 2025
                            && cs.getTotalMinutes() >= 900
                            && cs.getAvgRating() != null
                            && cs.getAvgRating().doubleValue() >= 6.50) {
                        provenCount++;
                        weightedSum += cs.getAvgRating().doubleValue() * cs.getTotalMinutes();
                        weightMinutes += cs.getTotalMinutes();
                    }
                }
                Double avg = weightMinutes > 0 ? FitScoreCalculator.round2(weightedSum / weightMinutes) : null;
                backingByPlayer.put(pid, new HistoricalBacking(provenCount, avg));
                careerByPlayer.put(pid, Collections.unmodifiableList(dtos));
            });
        }

        MarketSnapshot snapshot = new MarketSnapshot(
                clubSquadStints,
                allMarketStints,
                summaryIndex,
                backingByPlayer,
                careerByPlayer,
                nowMillis + cacheTtlMillis
        );
        if (cacheTtlMillis > 0) {
            marketSnapshotCache.put(targetClubId, snapshot);
        }
        return snapshot;
    }

    record HistoricalBacking(int provenSeasons, Double avgRating) {
        static final HistoricalBacking EMPTY = new HistoricalBacking(0, null);
    }

    Map<Long, HistoricalBacking> buildHistoricalBackingMap(Set<Long> playerIds) {
        if (playerIds == null || playerIds.isEmpty()) {
            return Map.of();
        }
        Map<Long, List<PlayerCareerSeason>> byPlayer = careerSeasonRepository
                .findByPlayerIdInOrderBySeasonYearDesc(playerIds).stream()
                .collect(Collectors.groupingBy(cs -> cs.getPlayer().getId()));
        Map<Long, HistoricalBacking> result = new HashMap<>();
        byPlayer.forEach((pid, seasons) -> {
            int provenCount = 0;
            double weightedSum = 0.0;
            long weightMinutes = 0L;
            for (PlayerCareerSeason cs : seasons) {
                if (cs.getSeasonYear() >= 2022 && cs.getSeasonYear() <= 2025
                        && cs.getTotalMinutes() >= 900
                        && cs.getAvgRating() != null
                        && cs.getAvgRating().doubleValue() >= 6.50) {
                    provenCount++;
                    weightedSum += cs.getAvgRating().doubleValue() * cs.getTotalMinutes();
                    weightMinutes += cs.getTotalMinutes();
                }
            }
            Double avg = weightMinutes > 0 ? FitScoreCalculator.round2(weightedSum / weightMinutes) : null;
            result.put(pid, new HistoricalBacking(provenCount, avg));
        });
        return result;
    }

    public RecommendedPlayerDto evaluateCandidate(
            PlayerStint stint,
            PlayerSeasonSummary summary,
            Position targetPosition,
            int maxSalaryTier,
            int maxAge,
            ScoutingProfile profile,
            int targetClubTier,
            SectorContext sectorContext,
            ShortlistStatus shortlistStatus,
            LocalDate today
    ) {
        return evaluateCandidate(
                stint, summary, targetPosition, maxSalaryTier, maxAge, profile,
                targetClubTier, sectorContext, shortlistStatus, today, 0, null
        );
    }

    public RecommendedPlayerDto evaluateCandidate(
            PlayerStint stint,
            PlayerSeasonSummary summary,
            Position targetPosition,
            int maxSalaryTier,
            int maxAge,
            ScoutingProfile profile,
            int targetClubTier,
            SectorContext sectorContext,
            ShortlistStatus shortlistStatus,
            LocalDate today,
            int provenHistoricalSeasons,
            Double historicalAvgRating
    ) {
        Player player = stint.getPlayer();
        Integer age = PlayerMetricsMapper.computeAge(player.getBirthDate(), today);
        boolean hasOfficialStats = summary != null;
        Integer totalMinutes = hasOfficialStats ? summary.getTotalMinutes() : null;
        Double minutesPct = hasOfficialStats ? summary.getMinutesPct().doubleValue() : null;
        Double g90 = hasOfficialStats ? summary.getGoalsPer90().doubleValue() : null;
        Double a90 = hasOfficialStats ? summary.getAssistsPer90().doubleValue() : null;
        Double c90 = hasOfficialStats ? summary.getCardsPer90().doubleValue() : null;
        Double consistency = hasOfficialStats ? summary.getConsistencyScore().doubleValue() : null;
        FitScoreCalculator.ModernKpis modernKpis = PlayerMetricsMapper.toModernKpis(summary);

        int candidateCompTier = stint.getSeason().getCompetition().getTierLevel();
        boolean isSecondaryMatch = player.getPrimaryPosition() != targetPosition
                && player.getSecondaryPosition() == targetPosition;

        SectorContext ctx = sectorContext != null ? sectorContext : SectorContext.empty();
        Double candidateAdjustedProd25 = hasOfficialStats
                ? fitScoreCalculator.calculateAdjustedProduction25(
                        targetPosition, totalMinutes, g90, a90, c90, consistency, modernKpis, candidateCompTier, targetClubTier
                )
                : null;

        Double deltaMinutesPct = (minutesPct != null && ctx.benchmarkMinutesPct() != null)
                ? FitScoreCalculator.round2(minutesPct - ctx.benchmarkMinutesPct())
                : null;
        Double deltaProductionScore = (candidateAdjustedProd25 != null && ctx.benchmarkProductionScore() != null)
                ? FitScoreCalculator.round2(candidateAdjustedProd25 - ctx.benchmarkProductionScore())
                : null;
        Double deltaAge = (age != null && ctx.sectorAvgAge() != null)
                ? FitScoreCalculator.round2(age - ctx.sectorAvgAge())
                : null;

        FitScoreCalculator.FitScoreResult scoreResult = fitScoreCalculator.calculate(
                new FitScoreCalculator.FitScoreInput(
                        targetPosition,
                        age,
                        maxAge,
                        hasOfficialStats,
                        minutesPct,
                        totalMinutes,
                        g90,
                        a90,
                        c90,
                        consistency,
                        modernKpis,
                        stint.getAvailabilityStatus(),
                        stint.getContractUntil(),
                        stint.getSalaryTierEstimate(),
                        maxSalaryTier,
                        candidateCompTier,
                        targetClubTier,
                        profile,
                        isSecondaryMatch,
                        ctx.sectorAvgAge(),
                        ctx.sectorHasLeftFooted(),
                        player.getPreferredFoot(),
                        deltaProductionScore,
                        hasOfficialStats ? summary.getMatchesPlayed() : null,
                        hasOfficialStats ? summary.getMatchesStarted() : null,
                        hasOfficialStats ? summary.getGoals() : null,
                        hasOfficialStats ? summary.getAssists() : null,
                        stint.getSeason().getCompetition().getName(),
                        (summary != null
                                && Integer.valueOf(2025).equals(summary.getPrevSeasonYear())
                                && Integer.valueOf(2025).equals(stint.getSeason().getSeasonYear()))
                                ? 2026
                                : stint.getSeason().getSeasonYear(),
                        provenHistoricalSeasons,
                        historicalAvgRating
                )
        );

        SquadRoleTag squadRoleTag = classifySquadRole(
                ctx.reliableCount(),
                deltaProductionScore,
                minutesPct,
                scoreResult.totalScore(),
                modernKpis.avgRating(),
                stint.getSeason().getCompetition().getTierLevel(),
                totalMinutes,
                hasOfficialStats ? summary.getMatchesPlayed() : null
        );

        Integer contractMonthsRemaining = PlayerMetricsMapper.computeContractMonthsRemaining(stint.getContractUntil());
        boolean preContractEligible = PlayerMetricsMapper.isPreContractEligible(
                stint.getAvailabilityStatus(), contractMonthsRemaining
        );

        boolean refreshedTo2026 = summary != null
                && Integer.valueOf(2025).equals(summary.getPrevSeasonYear())
                && Integer.valueOf(2025).equals(stint.getSeason().getSeasonYear());
        Integer seasonYear = refreshedTo2026 ? 2026 : stint.getSeason().getSeasonYear();
        String opportunityTag = resolveOpportunityTag(
                candidateCompTier,
                seasonYear,
                age,
                stint.getSeason().getCompetition().getName(),
                stint.getSeason().getCompetition().getCountry()
        );
        MarketRealismClassifier.Classification realism = MarketRealismClassifier.classify(stint, summary, age);

        LocalDate lastTransferDate = stint.getLastTransferDate();
        String lastTransferClub = stint.getLastTransferClub();
        String lastTransferNote = stint.getLastTransferNote();
        boolean recentlyTransferred = lastTransferDate != null
                && !lastTransferDate.isBefore(today.minusDays(RECENT_TRANSFER_WINDOW_DAYS));

        int injuryCountRecent = player.getInjuryCountRecent();
        LocalDate lastInjuryDate = player.getLastInjuryDate();
        String lastInjuryReason = player.getLastInjuryReason();

        ScoreBreakdownDto breakdown = scoreResult.breakdown();
        boolean hasMedicalAlert = injuryCountRecent >= 2;
        if (recentlyTransferred || hasMedicalAlert) {
            List<String> updatedRiskAlerts = new ArrayList<>(breakdown.riskAlerts());
            if (recentlyTransferred) {
                String clubLabel = (lastTransferClub != null && !lastTransferClub.isBlank())
                        ? lastTransferClub
                        : stint.getClub().getName();
                updatedRiskAlerts.add(
                        "Recém-contratado por " + clubLabel + " (" + lastTransferDate.format(BR_DATE_FORMAT) + ") — baixa viabilidade no curto prazo"
                );
            }
            if (hasMedicalAlert) {
                String reasonLabel = (lastInjuryReason != null && !lastInjuryReason.isBlank())
                        ? lastInjuryReason
                        : "Lesão";
                if (lastInjuryDate != null) {
                    updatedRiskAlerts.add(
                            "Histórico recente de DM: " + injuryCountRecent
                                    + " registros na base oficial (último: " + reasonLabel
                                    + " em " + lastInjuryDate.format(BR_DATE_FORMAT) + ")"
                    );
                } else {
                    updatedRiskAlerts.add(
                            "Histórico recente de DM: " + injuryCountRecent + " registros na base oficial"
                    );
                }
            }
            breakdown = new ScoreBreakdownDto(
                    breakdown.minutesScore(),
                    breakdown.productionScore(),
                    breakdown.ageScore(),
                    breakdown.availabilityScore(),
                    breakdown.budgetFitScore(),
                    breakdown.squadFitAdjustment(),
                    breakdown.minutesMaxWeight(),
                    breakdown.productionMaxWeight(),
                    breakdown.ageMaxWeight(),
                    breakdown.availabilityMaxWeight(),
                    breakdown.budgetMaxWeight(),
                    breakdown.profile(),
                    breakdown.strengths(),
                    List.copyOf(updatedRiskAlerts),
                    breakdown.missingDataNotes(),
                    breakdown.explanation(),
                    breakdown.fitHeadline()
            );
        }

        return new RecommendedPlayerDto(
                player.getId(),
                player.getName(),
                age,
                player.getPrimaryPosition(),
                player.getSecondaryPosition(),
                player.getPreferredFoot(),
                player.getHeightCm(),
                stint.getClub().getName(),
                stint.getClub().getShortName(),
                stint.getSeason().getCompetition().getName(),
                candidateCompTier,
                stint.getAvailabilityStatus(),
                stint.getContractUntil(),
                contractMonthsRemaining,
                preContractEligible,
                stint.getSalaryTierEstimate(),
                hasOfficialStats,
                hasOfficialStats ? summary.getMatchesPlayed() : null,
                totalMinutes,
                minutesPct,
                hasOfficialStats ? summary.getGoals() : null,
                hasOfficialStats ? summary.getAssists() : null,
                g90,
                a90,
                c90,
                consistency,
                modernKpis.avgRating(),
                modernKpis.shotsOnTargetPer90(),
                modernKpis.keyPassesPer90(),
                modernKpis.passAccuracy(),
                modernKpis.tacklesPer90(),
                modernKpis.interceptionsPer90(),
                modernKpis.duelsWonPct(),
                modernKpis.dribblesPer90(),
                modernKpis.savesPer90(),
                PlayerMetricsMapper.resolveConfidence(stint, player),
                PlayerMetricsMapper.resolveDataSource(stint, player),
                PlayerMetricsMapper.resolveSourceNote(stint, player),
                scoreResult.totalScore(),
                breakdown,
                squadRoleTag,
                ctx.benchmarkPlayerName(),
                deltaMinutesPct,
                deltaProductionScore,
                deltaAge,
                shortlistStatus,
                seasonYear,
                opportunityTag,
                realism.realism(),
                realism.reason(),
                recentlyTransferred,
                lastTransferDate,
                lastTransferClub,
                lastTransferNote,
                injuryCountRecent,
                lastInjuryDate,
                lastInjuryReason,
                player.getPhotoUrl(),
                List.of()
        );
    }

    private List<PlayerStint> filterByScope(List<PlayerStint> allMarketStints, MarketScope scope) {
        return switch (scope) {
            case ALL -> allMarketStints;
            case SERIE_B -> allMarketStints.stream()
                    .filter(s -> isClubInDivisionSet(s.getClub(), SERIE_B_2027_CLUB_NAMES))
                    .toList();
            case SERIE_A_LOAN -> allMarketStints.stream()
                    .filter(s -> isClubInDivisionSet(s.getClub(), SERIE_A_2027_CLUB_NAMES))
                    .toList();
            case SERIE_C_STANDOUT -> allMarketStints.stream()
                    .filter(s -> isSerieC2027Club(s.getClub()))
                    .toList();
            case REGIONAL_2026 -> allMarketStints.stream()
                    .filter(s -> isClubInDivisionSet(s.getClub(), REGIONAL_2027_CLUB_NAMES))
                    .toList();
            case SOUTH_AMERICA -> allMarketStints.stream()
                    .filter(s -> isAllowedSouthAmericaCompetition(s.getSeason().getCompetition()))
                    .toList();
        };
    }

    private Map<String, Integer> computeIntentCounts(
            List<PlayerStint> allMarketStints,
            Map<String, PlayerSeasonSummary> summaryIndex,
            Set<Position> clubNeedPositions,
            LocalDate today
    ) {
        int clubNeeds = 0;
        int u23Gems = 0;
        int serieALoan = 0;
        int ironStarters = 0;
        int serieCStandouts = 0;
        int regional2026 = 0;
        int southAmerica = 0;

        for (PlayerStint stint : allMarketStints) {
            Player player = stint.getPlayer();
            if (matchesClubNeed(player, clubNeedPositions)) {
                clubNeeds++;
            }
            Integer age = PlayerMetricsMapper.computeAge(player.getBirthDate(), today);
            if (age != null && age <= 23) {
                u23Gems++;
            }
            PlayerSeasonSummary summary = summaryIndex.get(PlayerMetricsMapper.summaryKey(
                    player.getId(), stint.getClub().getId(), stint.getSeason().getId()
            ));
            Competition comp = stint.getSeason().getCompetition();
            boolean isSouthAmerica = isSouthAmericaCompetition(comp);
            Integer tier = comp.getTierLevel();
            Integer seasonYear = stint.getSeason().getSeasonYear();
            if (isSouthAmerica) {
                southAmerica++;
            } else {
                if (Integer.valueOf(1).equals(tier) && Integer.valueOf(2026).equals(seasonYear)) {
                    MarketRealismClassifier.Classification realism = MarketRealismClassifier.classify(stint, summary, age);
                    if (realism.realism() == MarketRealism.REALISTIC) {
                        serieALoan++;
                    }
                }
                if (Integer.valueOf(3).equals(tier) && Integer.valueOf(2025).equals(seasonYear)) {
                    serieCStandouts++;
                }
                if (Integer.valueOf(3).equals(tier) && Integer.valueOf(2026).equals(seasonYear)) {
                    regional2026++;
                }
            }
            if (summary != null && summary.getMinutesPct() != null && summary.getMinutesPct().doubleValue() >= 75.0) {
                ironStarters++;
            }
        }

        Map<String, Integer> counts = new LinkedHashMap<>();
        counts.put("clubNeeds", clubNeeds);
        counts.put("u23Gems", u23Gems);
        counts.put("serieALoan", serieALoan);
        counts.put("ironStarters", ironStarters);
        counts.put("serieCStandouts", serieCStandouts);
        counts.put("regional2026", regional2026);
        counts.put("southAmerica", southAmerica);
        return counts;
    }

    private boolean isSouthAmericaCompetition(Competition competition) {
        if (competition == null) {
            return false;
        }
        return MarketRealismClassifier.isForeignMarket(competition.getCountry());
    }

    private boolean isAllowedSouthAmericaCompetition(Competition competition) {
        if (competition == null || competition.getCountry() == null) {
            return false;
        }
        String normCountry = normalizeSearchTerm(competition.getCountry());
        return normCountry != null && (normCountry.contains("argentina")
                || normCountry.contains("uruguay")
                || normCountry.contains("uruguai"));
    }

    private boolean isAllowedStateCompetition(Competition competition) {
        if (competition == null || isSouthAmericaCompetition(competition)) {
            return false;
        }
        String normName = normalizeSearchTerm(competition.getName());
        if (normName == null) {
            return false;
        }
        return normName.contains("paulist")
                || normName.contains("pernambuc");
    }

    private boolean isSerieC2027Club(Club club) {
        return isClubInDivisionSet(club, SERIE_C_2027_CLUB_NAMES);
    }

    private boolean isClubInDivisionSet(Club club, Set<String> allowedNames) {
        if (club == null || "sta".equalsIgnoreCase(club.getExternalId())) {
            return false;
        }
        String normName = normalizeSearchTerm(club.getName());
        return normName != null && allowedNames.contains(normName);
    }

    private boolean matchesClubNeed(Player player, Set<Position> clubNeedPositions) {
        if (clubNeedPositions == null || clubNeedPositions.isEmpty()) {
            return false;
        }
        return clubNeedPositions.contains(player.getPrimaryPosition())
                || (player.getSecondaryPosition() != null && clubNeedPositions.contains(player.getSecondaryPosition()));
    }

    private List<PlayerStint> loadMarketStints(Long targetClubId, MarketScope scope) {
        return switch (scope) {
            case SERIE_B -> loadDeduplicatedAllMarketStints(targetClubId).stream()
                    .filter(s -> isClubInDivisionSet(s.getClub(), SERIE_B_2027_CLUB_NAMES))
                    .toList();
            case SERIE_A_LOAN -> loadDeduplicatedAllMarketStints(targetClubId).stream()
                    .filter(s -> isClubInDivisionSet(s.getClub(), SERIE_A_2027_CLUB_NAMES))
                    .toList();
            case SERIE_C_STANDOUT -> loadDeduplicatedAllMarketStints(targetClubId).stream()
                    .filter(s -> isSerieC2027Club(s.getClub()))
                    .toList();
            case REGIONAL_2026 -> {
                Map<Long, PlayerStint> byPlayerId = new LinkedHashMap<>();
                for (PlayerStint s : stintRepository.findByCompetitionTierAndSeasonYearExcludingClub(3, 2026, targetClubId)) {
                    if (isAllowedStateCompetition(s.getSeason().getCompetition())
                            && isClubInDivisionSet(s.getClub(), REGIONAL_2027_CLUB_NAMES)) {
                        byPlayerId.putIfAbsent(s.getPlayer().getId(), s);
                    }
                }
                for (PlayerStint s : loadDeduplicatedAllMarketStints(targetClubId)) {
                    if (isClubInDivisionSet(s.getClub(), REGIONAL_2027_CLUB_NAMES)) {
                        byPlayerId.putIfAbsent(s.getPlayer().getId(), s);
                    }
                }
                yield new ArrayList<>(byPlayerId.values());
            }
            case SOUTH_AMERICA -> {
                Map<Long, PlayerStint> byPlayerId = new LinkedHashMap<>();
                for (PlayerStint s : stintRepository.findByCompetitionTierAndSeasonYearExcludingClub(3, 2026, targetClubId)) {
                    if (isAllowedSouthAmericaCompetition(s.getSeason().getCompetition())) {
                        byPlayerId.putIfAbsent(s.getPlayer().getId(), s);
                    }
                }
                for (PlayerStint s : stintRepository.findByCompetitionTierAndSeasonYearExcludingClub(3, 2025, targetClubId)) {
                    if (isAllowedSouthAmericaCompetition(s.getSeason().getCompetition())) {
                        byPlayerId.putIfAbsent(s.getPlayer().getId(), s);
                    }
                }
                yield new ArrayList<>(byPlayerId.values());
            }
            case ALL -> loadDeduplicatedAllMarketStints(targetClubId);
        };
    }

    private List<PlayerStint> loadDeduplicatedAllMarketStints(Long targetClubId) {
        // Deduplica por playerId priorizando transferência mais recente, temporada mais recente (2026 > 2025) e tier (1 > 2 > 3)
        List<PlayerStint> combined = new ArrayList<>();
        combined.addAll(stintRepository.findByCompetitionTierAndSeasonYearExcludingClub(1, 2026, targetClubId));
        combined.addAll(stintRepository.findMarketCandidatesExcludingClub(targetClubId));
        combined.addAll(stintRepository.findByCompetitionTierAndSeasonYearExcludingClub(3, 2026, targetClubId));
        combined.addAll(stintRepository.findByCompetitionTierAndSeasonYearExcludingClub(3, 2025, targetClubId));
        combined.sort(Comparator
                .comparing((PlayerStint s) -> s.getLastTransferDate(), Comparator.nullsLast(Comparator.reverseOrder()))
                .thenComparing((PlayerStint s) -> s.getSeason().getSeasonYear(), Comparator.nullsLast(Comparator.reverseOrder()))
                .thenComparing((PlayerStint s) -> s.getSeason().getCompetition().getTierLevel(), Comparator.nullsLast(Comparator.naturalOrder()))
                .thenComparing(PlayerStint::getId, Comparator.nullsLast(Comparator.reverseOrder())));
        Map<Long, PlayerStint> byPlayerId = new LinkedHashMap<>();
        for (PlayerStint s : combined) {
            byPlayerId.putIfAbsent(s.getPlayer().getId(), s);
        }
        return new ArrayList<>(byPlayerId.values());
    }

    private String resolveOpportunityTag(
            int candidateCompTier,
            Integer seasonYear,
            Integer age,
            String competitionName,
            String competitionCountry
    ) {
        if (MarketRealismClassifier.isForeignMarket(competitionCountry)) {
            String marketLabel = resolveSouthAmericaMarketLabel(competitionCountry, competitionName);
            return seasonYear != null ? marketLabel + " " + seasonYear : marketLabel;
        }
        if (candidateCompTier == 1) {
            return (age != null && age <= 24) ? "Empréstimo Sub-24" : "Pouco espaço · Série A";
        }
        if (candidateCompTier == 3) {
            boolean isSerieC = competitionName != null
                    && (competitionName.equalsIgnoreCase("Brasileirão Série C")
                    || competitionName.toLowerCase(Locale.ROOT).contains("série c")
                    || competitionName.toLowerCase(Locale.ROOT).contains("serie c"));
            if (!isSerieC && Integer.valueOf(2026).equals(seasonYear)) {
                return resolveRegionalCompetitionShortName(competitionName) + " 2026";
            }
            return seasonYear != null ? "Destaque Série C " + seasonYear : "Destaque Série C";
        }
        return null;
    }

    private String resolveSouthAmericaMarketLabel(String country, String competitionName) {
        String normCountry = country != null ? country.trim().toLowerCase(Locale.ROOT) : "";
        String normComp = competitionName != null ? competitionName.trim().toLowerCase(Locale.ROOT) : "";
        if (normCountry.contains("argentina")) {
            if (normComp.contains("nacional") || normComp.contains("primera b")) {
                return "Argentina B";
            }
            return "Argentina";
        }
        if (normCountry.contains("uruguay") || normCountry.contains("uruguai")) {
            if (normComp.contains("segunda")) {
                return "Uruguai B";
            }
            return "Uruguai";
        }
        if (normCountry.contains("paraguay") || normCountry.contains("paraguai")) {
            return "Paraguai";
        }
        if (normCountry.contains("colombia")) {
            return "Colômbia";
        }
        if (normCountry.contains("ecuador") || normCountry.contains("equador")) {
            return "Equador";
        }
        return country != null && !country.isBlank() ? country.trim() : "Sul-América";
    }

    private String resolveRegionalCompetitionShortName(String competitionName) {
        if (competitionName == null || competitionName.isBlank()) {
            return "Regional";
        }
        String normalized = competitionName.toLowerCase(Locale.ROOT);
        if (normalized.contains("paulista") || normalized.contains("paulistão")) {
            return "Paulistão";
        }
        if (normalized.contains("nordeste")) {
            return "Nordestão";
        }
        if (normalized.contains("carioca")) {
            return "Carioca";
        }
        if (normalized.contains("mineiro")) {
            return "Mineiro";
        }
        if (normalized.contains("gaúcho") || normalized.contains("gaucho")) {
            return "Gauchão";
        }
        if (normalized.contains("pernambucano")) {
            return "Pernambucano";
        }
        if (normalized.contains("baiano")) {
            return "Baiano";
        }
        if (normalized.contains("cearense")) {
            return "Cearense";
        }
        return "Regional";
    }

    private SquadRoleTag classifySquadRole(
            int reliableCount,
            Double deltaProduction,
            Double minutesPct,
            double fitScore,
            Double avgRating,
            Integer competitionTier,
            Integer totalMinutes,
            Integer matchesPlayed
    ) {
        if (minutesPct == null) {
            return SquadRoleTag.DEPTH;
        }
        boolean provenNationalLeague = competitionTier != null && competitionTier <= 2;
        boolean sufficientSample = (totalMinutes != null && totalMinutes >= 1000)
                || (matchesPlayed != null && matchesPlayed >= 12);
        boolean solidRating = avgRating == null || avgRating >= 6.80;
        boolean eliteProductionOrFit = (fitScore >= 82.0 && (avgRating == null || avgRating >= 7.00))
                || (avgRating != null && avgRating >= 7.15 && fitScore >= 76.0);
        boolean clearsIncumbentBar = reliableCount == 0
                || (deltaProduction != null && deltaProduction >= 0.5)
                || (eliteProductionOrFit && (deltaProduction == null || deltaProduction >= -0.5));
        if (provenNationalLeague && sufficientSample
                && minutesPct >= 55.0 && fitScore >= 76.0 && solidRating && clearsIncumbentBar) {
            return SquadRoleTag.STARTER;
        }
        if ((minutesPct >= 40.0 && fitScore >= 65.0)
                || (reliableCount == 0 && minutesPct >= 30.0 && fitScore >= 62.0)) {
            return SquadRoleTag.CONTENDER;
        }
        return SquadRoleTag.DEPTH;
    }

    private Comparator<RecommendedPlayerDto> buildComparator(RadarSortBy sortBy) {
        RadarSortBy effective = sortBy != null ? sortBy : RadarSortBy.FIT_SCORE;
        Comparator<RecommendedPlayerDto> byFit = Comparator.comparingDouble(RecommendedPlayerDto::fitScore).reversed()
                .thenComparing(RecommendedPlayerDto::minutesPct, Comparator.nullsLast(Comparator.reverseOrder()));
        Comparator<RecommendedPlayerDto> byMarketPriorityThenFit = Comparator
                .comparingInt(ScoutingRecommendationService::resolveMarketPriorityRank)
                .thenComparing(byFit);
        return switch (effective) {
            case FIT_SCORE -> byMarketPriorityThenFit;
            case FIT_SCORE_PURE -> byFit;
            case AVG_RATING -> Comparator.comparing(RecommendedPlayerDto::avgRating, Comparator.nullsLast(Comparator.reverseOrder()))
                    .thenComparing(byMarketPriorityThenFit);
            case MINUTES -> Comparator.comparing(RecommendedPlayerDto::totalMinutes, Comparator.nullsLast(Comparator.reverseOrder()))
                    .thenComparing(byMarketPriorityThenFit);
            case GOAL_CONTRIBUTIONS -> Comparator.comparingInt((RecommendedPlayerDto dto) ->
                            (dto.goals() != null ? dto.goals() : 0) + (dto.assists() != null ? dto.assists() : 0))
                    .reversed()
                    .thenComparing(byMarketPriorityThenFit);
            case YOUNGEST -> Comparator.comparing(RecommendedPlayerDto::age, Comparator.nullsLast(Comparator.naturalOrder()))
                    .thenComparing(byMarketPriorityThenFit);
        };
    }

    /**
     * Prioridade de exibição no Radar de Mercado (padrão Santa Cruz na Série B):
     * 1 = Série B, 2 = Série A, 3 = Série C, 4 = Ligas alternativas (Estaduais e Sul-Americano).
     */
    static int resolveMarketPriorityRank(RecommendedPlayerDto dto) {
        Integer tier = dto.competitionTier();
        if (Integer.valueOf(2).equals(tier)) {
            return 1; // 1º: Brasileirão Série B
        }
        if (Integer.valueOf(1).equals(tier)) {
            return 2; // 2º: Brasileirão Série A
        }
        String comp = dto.competitionName() != null ? dto.competitionName().toLowerCase(Locale.ROOT) : "";
        if (Integer.valueOf(3).equals(tier) && (comp.contains("série c") || comp.contains("serie c"))) {
            return 3; // 3º: Brasileirão Série C
        }
        return 4; // 4º: Estaduais e Mercado Sul-Americano
    }

    private boolean matchesPosition(
            PlayerStint stint,
            Position position,
            Map<String, PlayerSeasonSummary> summaryIndex
    ) {
        if (position == null) {
            return true;
        }
        Player player = stint.getPlayer();
        if (player.getPrimaryPosition() == position || player.getSecondaryPosition() == position) {
            return true;
        }
        PlayerSeasonSummary summary = summaryIndex.get(PlayerMetricsMapper.summaryKey(
                player.getId(), stint.getClub().getId(), stint.getSeason().getId()
        ));
        if (position == Position.VOL && player.getPrimaryPosition() == Position.MEI) {
            return isDefensiveMidfielderProfile(summary);
        }
        if (position == Position.LAT && player.getPrimaryPosition() == Position.ZAG) {
            return isFullbackProfile(summary);
        }
        if (position == Position.PON
                && (player.getPrimaryPosition() == Position.ATA || player.getPrimaryPosition() == Position.MEI)) {
            return isWingerProfile(summary, player.getPrimaryPosition());
        }
        return false;
    }

    static boolean isDefensiveMidfielderProfile(PlayerSeasonSummary summary) {
        if (summary == null) {
            return false;
        }
        Double tackles = PlayerMetricsMapper.toDouble(summary.getTacklesPer90());
        Double interceptions = PlayerMetricsMapper.toDouble(summary.getInterceptionsPer90());
        double defensiveActions = (tackles != null ? tackles : 0.0) + (interceptions != null ? interceptions : 0.0);
        if ((tackles != null || interceptions != null) && defensiveActions >= 2.0) {
            return true;
        }
        Double duelsWonPct = PlayerMetricsMapper.toDouble(summary.getDuelsWonPct());
        return duelsWonPct != null && duelsWonPct >= 55.0;
    }

    static boolean isFullbackProfile(PlayerSeasonSummary summary) {
        if (summary == null) {
            return false;
        }
        Double keyPasses = PlayerMetricsMapper.toDouble(summary.getKeyPassesPer90());
        Double dribbles = PlayerMetricsMapper.toDouble(summary.getDribblesPer90());
        Double assistsPer90 = PlayerMetricsMapper.toDouble(summary.getAssistsPer90());
        if (keyPasses != null && keyPasses >= 0.50) {
            return true;
        }
        if (dribbles != null && dribbles >= 0.45) {
            return true;
        }
        return assistsPer90 != null && assistsPer90 >= 0.06;
    }

    static boolean isWingerProfile(PlayerSeasonSummary summary, Position primaryPos) {
        if (summary == null) {
            return false;
        }
        Double dribbles = PlayerMetricsMapper.toDouble(summary.getDribblesPer90());
        Double keyPasses = PlayerMetricsMapper.toDouble(summary.getKeyPassesPer90());
        if (dribbles != null && dribbles >= 1.10) {
            return true;
        }
        return primaryPos == Position.ATA && keyPasses != null && keyPasses >= 0.90;
    }

    private boolean matchesPreferredFoot(Player player, Foot preferredFoot) {
        if (preferredFoot == null) {
            return true;
        }
        if (player.getPreferredFoot() == null) {
            return false;
        }
        if (preferredFoot == Foot.BOTH) {
            return player.getPreferredFoot() == Foot.BOTH;
        }
        return player.getPreferredFoot() == preferredFoot || player.getPreferredFoot() == Foot.BOTH;
    }

    private boolean matchesCurrentClub(PlayerStint stint, String trimmedClubFilter) {
        if (trimmedClubFilter == null) {
            return true;
        }
        if (stint.getClub() == null || stint.getClub().getName() == null) {
            return false;
        }
        return stint.getClub().getName().trim().equalsIgnoreCase(trimmedClubFilter);
    }

    private boolean matchesCompetition(PlayerStint stint, String normalizedCompFilter) {
        if (normalizedCompFilter == null) {
            return true;
        }
        String compName = stint.getSeason().getCompetition().getName();
        if (compName == null) {
            return false;
        }
        String cleanComp = normalizeSearchTerm(compName);
        String cleanFilter = normalizeSearchTerm(normalizedCompFilter);
        return cleanComp != null && cleanFilter != null && cleanComp.contains(cleanFilter);
    }

    private boolean matchesSearch(PlayerStint stint, String normalizedSearch) {
        if (normalizedSearch == null) {
            return true;
        }
        String playerName = normalizeSearchTerm(stint.getPlayer().getName());
        if (playerName != null && playerName.contains(normalizedSearch)) {
            return true;
        }
        String clubName = normalizeSearchTerm(stint.getClub().getName());
        return clubName != null && clubName.contains(normalizedSearch);
    }

    private String normalizeSearchTerm(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String decomposed = Normalizer.normalize(raw.trim(), Normalizer.Form.NFD);
        return COMBINING_DIACRITICS.matcher(decomposed).replaceAll("").toLowerCase(Locale.ROOT);
    }

    private boolean isPreContractStint(PlayerStint stint) {
        Integer months = PlayerMetricsMapper.computeContractMonthsRemaining(stint.getContractUntil());
        return PlayerMetricsMapper.isPreContractEligible(stint.getAvailabilityStatus(), months);
    }
}
