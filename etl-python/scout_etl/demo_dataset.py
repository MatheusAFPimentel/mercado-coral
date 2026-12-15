from __future__ import annotations

from dataclasses import dataclass

from scout_etl.models import (
    Club,
    ClubNeed,
    Competition,
    Player,
    PlayerSeasonSummary,
    PlayerStint,
    Season,
)
from scout_etl.normalizer import compute_consistency_score, compute_per_90


@dataclass(frozen=True)
class DemoDataset:
    competitions: list[Competition]
    seasons: list[Season]
    clubs: list[Club]
    players: list[Player]
    stints: list[PlayerStint]
    summaries: list[PlayerSeasonSummary]
    club_needs: list[ClubNeed]


def _make_summary(
    player_ext: str,
    club_ext: str,
    season_ext: str,
    matches_played: int,
    matches_started: int,
    total_minutes: int,
    team_possible_minutes: int,
    goals: int,
    assists: int,
    cards: int,
) -> PlayerSeasonSummary:
    minutes_pct = round(min(100.0, (total_minutes / team_possible_minutes) * 100.0), 2)
    starter_ratio = (matches_started / matches_played) if matches_played > 0 else 0.0
    g90 = compute_per_90(goals, total_minutes)
    a90 = compute_per_90(assists, total_minutes)
    c90 = compute_per_90(cards, total_minutes)
    consistency = compute_consistency_score(minutes_pct, starter_ratio, c90)
    return PlayerSeasonSummary(
        player_external_id=player_ext,
        club_external_id=club_ext,
        season_external_id=season_ext,
        matches_played=matches_played,
        matches_started=matches_started,
        total_minutes=total_minutes,
        minutes_pct=minutes_pct,
        goals=goals,
        assists=assists,
        goals_per_90=g90,
        assists_per_90=a90,
        cards_per_90=c90,
        consistency_score=consistency,
    )


def build_santa_cruz_2027_dataset() -> DemoDataset:
    """Build a realistic Pernambucano + Série B 2027 dataset centered on Santa Cruz FC."""
    competitions = [
        Competition("comp-pe", "Campeonato Pernambucano", "Brasil", tier_level=4),
        Competition("comp-sb", "Brasileirão Série B", "Brasil", tier_level=2),
    ]
    seasons = [
        Season("sea-pe-2027", "comp-pe", 2027, True),
        Season("sea-sb-2027", "comp-sb", 2027, True),
    ]

    clubs = [
        Club("club-sta", "Santa Cruz FC", "STA", "PE", budget_tier=2),
        Club("club-nau", "Náutico", "NAU", "PE", budget_tier=2),
        Club("club-ret", "Retrô FC", "RET", "PE", budget_tier=2),
        Club("club-cen", "Central SC", "CEN", "PE", budget_tier=1),
        Club("club-pet", "Petrolina", "PET", "PE", budget_tier=1),
        Club("club-spo", "Sport Recife", "SPO", "PE", budget_tier=3),
        Club("club-crb", "CRB", "CRB", "AL", budget_tier=3),
        Club("club-ope", "Operário-PR", "OPE", "PR", budget_tier=2),
        Club("club-cha", "Chapecoense", "CHA", "SC", budget_tier=3),
        Club("club-bot", "Botafogo-SP", "BOT", "SP", budget_tier=2),
        Club("club-fer", "Ferroviária", "FER", "SP", budget_tier=2),
        Club("club-ath", "Athletic Club", "ATH", "MG", budget_tier=2),
        Club("club-rem", "Remo", "REM", "PA", budget_tier=2),
        Club("club-pay", "Paysandu", "PAY", "PA", budget_tier=3),
        Club("club-cea", "Ceará", "CEA", "CE", budget_tier=4),
        Club("club-goi", "Goiás", "GOI", "GO", budget_tier=4),
    ]

    # (ext_id, name, birth_date, pos, sec_pos, foot, height, club_ext, season_ext, shirt, contract_until, status, tier, mp, ms, mins, poss_mins, g, a, cards)
    records = [
        # --- SANTA CRUZ (Target Squad: Série B + Pernambucano 2027) ---
        ("p-sta-1", "Thiago Coelho", "1995-05-26", "GOL", None, "RIGHT", 188, "club-sta", "sea-sb-2027", 40, "2027-11-30", "ACTIVE", 2, 20, 20, 1800, 1980, 0, 0, 1),
        ("p-sta-2", "Matheus Albino", "1995-02-04", "GOL", None, "RIGHT", 190, "club-sta", "sea-pe-2027", 1, "2027-11-30", "ACTIVE", 2, 8, 8, 720, 990, 0, 0, 0),
        ("p-sta-3", "William Alves", "1991-12-07", "ZAG", None, "RIGHT", 186, "club-sta", "sea-sb-2027", 4, "2027-07-31", "EXPIRING", 2, 18, 17, 1510, 1980, 1, 0, 5),
        ("p-sta-4", "Ricardo Graça", "1997-02-16", "ZAG", "LAT", "LEFT", 184, "club-sta", "sea-sb-2027", 3, "2027-12-31", "ACTIVE", 2, 16, 15, 1340, 1980, 0, 1, 4),
        ("p-sta-5", "Ricardo Silva", "1992-08-13", "ZAG", None, "RIGHT", 187, "club-sta", "sea-sb-2027", 14, "2027-06-30", "EXPIRING", 2, 11, 9, 820, 1980, 0, 0, 3),
        ("p-sta-6", "Thiago Ennes", "1996-03-05", "LAT", None, "RIGHT", 175, "club-sta", "sea-sb-2027", 2, "2027-11-30", "ACTIVE", 2, 19, 18, 1580, 1980, 1, 4, 4),
        ("p-sta-7", "Guilherme Sityá", "1990-04-01", "LAT", None, "LEFT", 178, "club-sta", "sea-sb-2027", 6, "2027-07-30", "EXPIRING", 2, 7, 4, 410, 1980, 0, 0, 2),
        ("p-sta-8", "Barthel", "1994-11-12", "VOL", "MEI", "RIGHT", 180, "club-sta", "sea-sb-2027", 5, "2027-11-30", "ACTIVE", 2, 15, 13, 1150, 1980, 1, 1, 6),
        ("p-sta-9", "Jhonatan Brow", "2001-04-18", "VOL", None, "RIGHT", 179, "club-sta", "sea-sb-2027", 15, "2027-12-31", "ACTIVE", 2, 8, 3, 390, 1980, 0, 0, 2),
        ("p-sta-10", "Robinho", "1997-07-21", "MEI", "PON", "LEFT", 174, "club-sta", "sea-sb-2027", 10, "2028-06-30", "ACTIVE", 2, 19, 18, 1530, 1980, 4, 5, 3),
        ("p-sta-11", "Kauan Lindes", "2003-09-09", "MEI", "VOL", "RIGHT", 176, "club-sta", "sea-sb-2027", 8, "2028-12-31", "ACTIVE", 2, 17, 14, 1210, 1980, 2, 3, 2),
        ("p-sta-12", "Vini Hora", "2000-02-14", "PON", "ATA", "RIGHT", 177, "club-sta", "sea-sb-2027", 33, "2027-11-30", "ACTIVE", 2, 18, 15, 1290, 1980, 3, 2, 3),
        ("p-sta-13", "Hélio Borges", "2000-05-15", "PON", None, "LEFT", 173, "club-sta", "sea-sb-2027", 11, "2027-07-15", "EXPIRING", 2, 12, 5, 520, 1980, 1, 1, 1),
        ("p-sta-14", "Anselmo Ramon", "1988-06-23", "ATA", None, "RIGHT", 185, "club-sta", "sea-sb-2027", 9, "2027-07-31", "EXPIRING", 3, 18, 16, 1360, 1980, 7, 2, 3),
        ("p-sta-15", "Renato", "1999-03-11", "ATA", "PON", "RIGHT", 181, "club-sta", "sea-sb-2027", 19, "2027-06-30", "EXPIRING", 2, 9, 3, 340, 1980, 1, 0, 1),

        # --- MARKET CANDIDATES (Pernambucano + Série B 2027) ---
        # Note: for FREE_AGENT players, club_ext represents their last club in the season;
        # shirt_number and contract_until are deterministically None.
        # LAT candidates
        ("p-mkt-1", "Igor Cariús Jr.", "2000-08-19", "LAT", "PON", "LEFT", 177, "club-ret", "sea-pe-2027", 6, "2027-06-30", "EXPIRING", 2, 11, 11, 955, 990, 1, 4, 2),
        ("p-mkt-2", "Matheus Ludke", "2001-04-29", "LAT", None, "RIGHT", 179, "club-ope", "sea-sb-2027", 2, "2027-07-31", "EXPIRING", 2, 19, 18, 1620, 1980, 1, 5, 3),
        ("p-mkt-3", "Felipinho Silva", "2002-01-14", "LAT", "ZAG", "LEFT", 180, "club-bot", "sea-sb-2027", None, None, "FREE_AGENT", 2, 17, 15, 1380, 1980, 0, 3, 3),
        ("p-mkt-4", "Danilo Barcelos", "1991-08-17", "LAT", None, "LEFT", 184, "club-cea", "sea-sb-2027", 14, "2027-12-31", "ACTIVE", 4, 6, 3, 310, 1980, 0, 1, 2),

        # VOL candidates
        ("p-mkt-5", "Caio Vinícius", "1999-01-11", "VOL", "ZAG", "RIGHT", 184, "club-rem", "sea-sb-2027", 5, "2027-06-30", "EXPIRING", 2, 20, 19, 1710, 1980, 2, 2, 5),
        ("p-mkt-6", "Pedro Bicalho", "2001-04-23", "VOL", "MEI", "RIGHT", 178, "club-fer", "sea-sb-2027", None, None, "FREE_AGENT", 2, 18, 17, 1520, 1980, 2, 3, 4),
        ("p-mkt-7", "Alisson Farias", "2003-03-08", "VOL", None, "RIGHT", 181, "club-cen", "sea-pe-2027", 5, "2027-05-30", "EXPIRING", 1, 10, 10, 880, 990, 1, 1, 2),
        ("p-mkt-8", "Ralf Teles", "1986-06-09", "VOL", None, "RIGHT", 181, "club-pay", "sea-sb-2027", 15, "2027-12-31", "ACTIVE", 3, 5, 2, 240, 1980, 0, 0, 2),

        # PON candidates
        ("p-mkt-9", "Wellynton Matheus", "2002-07-04", "PON", "ATA", "LEFT", 174, "club-ath", "sea-sb-2027", 7, "2027-06-30", "EXPIRING", 2, 20, 18, 1590, 1980, 6, 4, 2),
        ("p-mkt-10", "Thalyson Henrique", "2001-10-12", "PON", "MEI", "RIGHT", 175, "club-pet", "sea-pe-2027", None, None, "FREE_AGENT", 1, 11, 10, 890, 990, 4, 3, 1),
        ("p-mkt-11", "Cléber Santana Jr.", "2003-05-19", "PON", None, "LEFT", 172, "club-nau", "sea-pe-2027", 27, "2027-12-31", "LOAN", 2, 9, 8, 710, 990, 3, 2, 1),
        ("p-mkt-12", "Biel Fonseca", "2001-03-22", "PON", "MEI", "RIGHT", 174, "club-goi", "sea-sb-2027", 17, "2028-12-31", "ACTIVE", 4, 21, 20, 1790, 1980, 7, 6, 3),

        # ATA candidates
        ("p-mkt-13", "Daniel Amorim", "1999-09-15", "ATA", None, "RIGHT", 187, "club-fer", "sea-sb-2027", 9, "2027-06-30", "EXPIRING", 2, 20, 19, 1680, 1980, 9, 2, 3),
        ("p-mkt-14", "Kauã Elias Rocha", "2003-02-28", "ATA", "PON", "LEFT", 182, "club-ath", "sea-sb-2027", None, None, "FREE_AGENT", 2, 18, 16, 1430, 1980, 7, 3, 2),
        ("p-mkt-15", "Léo Gamalho Neto", "2000-11-03", "ATA", None, "RIGHT", 186, "club-ret", "sea-pe-2027", 9, "2027-05-15", "EXPIRING", 2, 11, 10, 870, 990, 6, 1, 2),
        ("p-mkt-16", "Jônatas Obina", "1997-04-07", "ATA", None, "RIGHT", 184, "club-crb", "sea-sb-2027", 99, "2027-12-31", "LOAN", 3, 8, 2, 260, 1980, 2, 0, 1),
        ("p-mkt-17", "Erick Pulga", "2000-10-02", "ATA", "PON", "RIGHT", 173, "club-cea", "sea-sb-2027", 11, "2028-12-31", "ACTIVE", 4, 21, 21, 1850, 1980, 11, 4, 2),

        # ZAG & MEI & GOL market depth
        ("p-mkt-18", "Lucas Cunha", "2001-01-23", "ZAG", None, "LEFT", 186, "club-ope", "sea-sb-2027", 3, "2027-06-30", "EXPIRING", 2, 19, 19, 1700, 1980, 1, 1, 4),
        ("p-mkt-19", "Wallyson Baiano", "2002-06-14", "ZAG", "VOL", "RIGHT", 185, "club-rem", "sea-sb-2027", None, None, "FREE_AGENT", 2, 16, 14, 1290, 1980, 1, 0, 3),
        ("p-mkt-20", "Giovanni Augusto Jr.", "2001-08-30", "MEI", None, "LEFT", 178, "club-cha", "sea-sb-2027", 10, "2027-07-15", "EXPIRING", 2, 18, 16, 1410, 1980, 3, 6, 2),
        ("p-mkt-21", "Yago Ferreira", "2002-07-26", "MEI", "PON", "RIGHT", 175, "club-bot", "sea-sb-2027", 20, "2027-12-31", "LOAN", 2, 17, 14, 1220, 1980, 3, 4, 2),
        ("p-mkt-22", "Gabriel Gasparotto", "1998-12-10", "GOL", None, "RIGHT", 191, "club-cha", "sea-sb-2027", 1, "2027-06-30", "EXPIRING", 2, 19, 19, 1710, 1980, 0, 0, 1),
    ]

    players: list[Player] = []
    stints: list[PlayerStint] = []
    summaries: list[PlayerSeasonSummary] = []

    for row in records:
        (
            ext_id,
            name,
            birth_date,
            pos,
            sec_pos,
            foot,
            height,
            club_ext,
            season_ext,
            shirt,
            contract_until,
            status,
            tier,
            mp,
            ms,
            mins,
            poss_mins,
            g,
            a,
            cards,
        ) = row
        players.append(
            Player(
                external_id=ext_id,
                name=name,
                birth_date=birth_date,
                nationality="Brasil",
                primary_position=pos,
                secondary_position=sec_pos,
                preferred_foot=foot,
                height_cm=height,
            )
        )
        stints.append(
            PlayerStint(
                player_external_id=ext_id,
                club_external_id=club_ext,
                season_external_id=season_ext,
                shirt_number=shirt,
                contract_until=contract_until,
                availability_status=status,
                salary_tier_estimate=tier,
            )
        )
        summaries.append(
            _make_summary(ext_id, club_ext, season_ext, mp, ms, mins, poss_mins, g, a, cards)
        )

    club_needs = [
        ClubNeed(
            club_external_id="club-sta",
            season_external_id="sea-sb-2027",
            position="LAT",
            priority="HIGH",
            min_minutes_pct=55.0,
            max_age=27,
            max_salary_tier=2,
            notes="Apenas Thiago Ennes tem regularidade; lateral esquerda carente com Guilherme Sityá em fim de contrato.",
        ),
        ClubNeed(
            club_external_id="club-sta",
            season_external_id="sea-sb-2027",
            position="VOL",
            priority="HIGH",
            min_minutes_pct=60.0,
            max_age=28,
            max_salary_tier=2,
            notes="Falta volante marcador com alta minutagem para sustentar ritmo da Série B.",
        ),
        ClubNeed(
            club_external_id="club-sta",
            season_external_id="sea-sb-2027",
            position="ATA",
            priority="HIGH",
            min_minutes_pct=55.0,
            max_age=28,
            max_salary_tier=3,
            notes="Anselmo Ramon está com 38 anos e contrato expirando; precisa de centroavante em pico físico.",
        ),
        ClubNeed(
            club_external_id="club-sta",
            season_external_id="sea-sb-2027",
            position="PON",
            priority="MEDIUM",
            min_minutes_pct=50.0,
            max_age=26,
            max_salary_tier=2,
            notes="Buscar ponta de velocidade com produção de gols e assistências por 90 minutos.",
        ),
    ]

    return DemoDataset(
        competitions=competitions,
        seasons=seasons,
        clubs=clubs,
        players=players,
        stints=stints,
        summaries=summaries,
        club_needs=club_needs,
    )
