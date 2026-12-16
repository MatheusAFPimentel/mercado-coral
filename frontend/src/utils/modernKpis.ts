import type { Position, RecommendedPlayer } from "../types/scout";

export interface ModernKpiSource {
  hasOfficialStats: boolean;
  avgRating?: number | null;
  shotsOnTargetPer90?: number | null;
  keyPassesPer90?: number | null;
  passAccuracy?: number | null;
  tacklesPer90?: number | null;
  interceptionsPer90?: number | null;
  duelsWonPct?: number | null;
  dribblesPer90?: number | null;
  savesPer90?: number | null;
}

type ModernKpiKey =
  | "avgRating"
  | "shotsOnTargetPer90"
  | "keyPassesPer90"
  | "passAccuracy"
  | "tacklesPer90"
  | "interceptionsPer90"
  | "duelsWonPct"
  | "dribblesPer90"
  | "savesPer90";

type KpiFormat = "rating" | "per90" | "pct";

interface KpiDefinition {
  key: ModernKpiKey;
  label: string;
  shortLabel: string;
  format: KpiFormat;
}

const KPI_DEFS: Record<ModernKpiKey, KpiDefinition> = {
  avgRating: {
    key: "avgRating",
    label: "Nota Média",
    shortLabel: "Nota",
    format: "rating",
  },
  duelsWonPct: {
    key: "duelsWonPct",
    label: "% Duelos",
    shortLabel: "Duelos",
    format: "pct",
  },
  tacklesPer90: {
    key: "tacklesPer90",
    label: "Desarmes/90",
    shortLabel: "Desarmes",
    format: "per90",
  },
  interceptionsPer90: {
    key: "interceptionsPer90",
    label: "Interceptações/90",
    shortLabel: "Intercep.",
    format: "per90",
  },
  keyPassesPer90: {
    key: "keyPassesPer90",
    label: "Passes-Chave/90",
    shortLabel: "Passes-chave",
    format: "per90",
  },
  passAccuracy: {
    key: "passAccuracy",
    label: "% Passe",
    shortLabel: "Passe",
    format: "pct",
  },
  dribblesPer90: {
    key: "dribblesPer90",
    label: "Dribles/90",
    shortLabel: "Dribles",
    format: "per90",
  },
  shotsOnTargetPer90: {
    key: "shotsOnTargetPer90",
    label: "Chutes no Alvo/90",
    shortLabel: "Chutes alvo",
    format: "per90",
  },
  savesPer90: {
    key: "savesPer90",
    label: "Defesas/90",
    shortLabel: "Defesas",
    format: "per90",
  },
};

const DOSSIER_KPI_KEYS_BY_POSITION: Record<Position, ModernKpiKey[]> = {
  GOL: ["avgRating", "savesPer90", "passAccuracy", "duelsWonPct"],
  ZAG: ["avgRating", "duelsWonPct", "tacklesPer90", "interceptionsPer90", "passAccuracy"],
  LAT: ["avgRating", "duelsWonPct", "tacklesPer90", "interceptionsPer90", "keyPassesPer90"],
  VOL: ["avgRating", "duelsWonPct", "tacklesPer90", "interceptionsPer90", "passAccuracy"],
  MEI: ["avgRating", "keyPassesPer90", "passAccuracy", "dribblesPer90", "shotsOnTargetPer90"],
  PON: ["avgRating", "dribblesPer90", "keyPassesPer90", "shotsOnTargetPer90", "duelsWonPct"],
  ATA: ["avgRating", "shotsOnTargetPer90", "duelsWonPct", "keyPassesPer90", "dribblesPer90"],
};

const RADAR_KPI_KEYS_BY_POSITION: Record<Position, ModernKpiKey[]> = {
  GOL: ["savesPer90"],
  ZAG: ["duelsWonPct", "tacklesPer90"],
  LAT: ["duelsWonPct", "tacklesPer90"],
  VOL: ["duelsWonPct", "tacklesPer90"],
  MEI: ["keyPassesPer90", "dribblesPer90"],
  PON: ["keyPassesPer90", "dribblesPer90"],
  ATA: ["shotsOnTargetPer90", "duelsWonPct"],
};

function formatKpiValue(value: number | null | undefined, format: KpiFormat, compact = false): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "—";
  }
  if (format === "rating") {
    return value.toFixed(2);
  }
  if (format === "pct") {
    return `${value.toFixed(0)}%`;
  }
  return compact ? `${value.toFixed(1)}/90` : value.toFixed(2);
}

export interface DossierKpiItem {
  key: ModernKpiKey;
  label: string;
  formattedValue: string;
  rawValue: number | null;
  benchmarkFormattedValue: string | null;
}

export function getDossierModernKpis(
  position: Position,
  candidate: ModernKpiSource,
  benchmark?: ModernKpiSource | null
): DossierKpiItem[] {
  const keys = DOSSIER_KPI_KEYS_BY_POSITION[position];
  return keys.map((key) => {
    const def = KPI_DEFS[key];
    const rawValue = candidate.hasOfficialStats ? (candidate[key] ?? null) : null;
    const benchRaw = benchmark?.hasOfficialStats ? (benchmark[key] ?? null) : null;
    return {
      key,
      label: def.label,
      formattedValue: formatKpiValue(rawValue, def.format, false),
      rawValue,
      benchmarkFormattedValue:
        benchRaw !== null ? formatKpiValue(benchRaw, def.format, false) : null,
    };
  });
}

export interface RadarModernKpiSummary {
  avgRatingFormatted: string | null;
  positionKpis: Array<{ key: ModernKpiKey; label: string; value: string }>;
}

export function getRadarModernKpis(
  position: Position,
  player: ModernKpiSource
): RadarModernKpiSummary {
  if (!player.hasOfficialStats) {
    return { avgRatingFormatted: null, positionKpis: [] };
  }

  const avgRating = player.avgRating ?? null;
  const avgRatingFormatted =
    avgRating !== null && !Number.isNaN(avgRating) ? avgRating.toFixed(2) : null;

  const keys = RADAR_KPI_KEYS_BY_POSITION[position];
  const positionKpis: Array<{ key: ModernKpiKey; label: string; value: string }> = [];

  for (const key of keys) {
    const raw = player[key] ?? null;
    if (raw === null || Number.isNaN(raw)) continue;
    const def = KPI_DEFS[key];
    positionKpis.push({
      key,
      label: def.shortLabel,
      value: formatKpiValue(raw, def.format, true),
    });
  }

  return { avgRatingFormatted, positionKpis };
}

export type PositionCardMetricTone = "emerald" | "slate" | "amber";

export interface PositionCardMetric {
  label: string;
  value: string;
  subtext: string;
  tone: PositionCardMetricTone;
}

function isValidNumber(value: number | null | undefined): value is number {
  return value !== null && value !== undefined && !Number.isNaN(value);
}

function buildRatingTile(player: RecommendedPlayer): PositionCardMetric {
  const rating = player.hasOfficialStats ? player.avgRating : null;
  if (!isValidNumber(rating)) {
    return {
      label: "Nota Média",
      value: "—",
      subtext: "Sem nota oficial",
      tone: "slate",
    };
  }

  let subtext = "Regular";
  let tone: PositionCardMetricTone = "slate";
  if (rating >= 7.1) {
    subtext = "Elite na posição";
    tone = "emerald";
  } else if (rating >= 6.85) {
    subtext = "Acima da média";
    tone = "emerald";
  } else if (rating < 6.6) {
    subtext = "Atenção";
    tone = "amber";
  }

  return {
    label: "Nota Média",
    value: rating.toFixed(2),
    subtext,
    tone,
  };
}

function buildPassAccuracyTile(
  player: RecommendedPlayer,
  thresholds: { elite: number; regular: number; eliteLabel?: string }
): PositionCardMetric {
  const acc = player.hasOfficialStats ? player.passAccuracy : null;
  if (!isValidNumber(acc)) {
    return {
      label: "Acerto de Passe",
      value: "—",
      subtext: "Sem registro",
      tone: "slate",
    };
  }

  let subtext = "Regular";
  let tone: PositionCardMetricTone = "slate";
  if (acc >= thresholds.elite) {
    subtext = thresholds.eliteLabel ?? "Acima da média";
    tone = "emerald";
  } else if (acc < thresholds.regular) {
    subtext = "Atenção";
    tone = "amber";
  }

  return {
    label: "Acerto de Passe",
    value: `${Math.round(acc)}%`,
    subtext,
    tone,
  };
}

function buildDuelsTile(
  player: RecommendedPlayer,
  thresholds: { elite: number; good: number; regular: number }
): PositionCardMetric {
  const duels = player.hasOfficialStats ? player.duelsWonPct : null;
  if (!isValidNumber(duels)) {
    return {
      label: "Duelos Ganhos",
      value: "—",
      subtext: "Sem registro",
      tone: "slate",
    };
  }

  let subtext = "Regular";
  let tone: PositionCardMetricTone = "slate";
  if (duels >= thresholds.elite) {
    subtext = "Elite na posição";
    tone = "emerald";
  } else if (duels >= thresholds.good) {
    subtext = "Acima da média";
    tone = "emerald";
  } else if (duels < thresholds.regular) {
    subtext = "Atenção";
    tone = "amber";
  }

  return {
    label: "Duelos Ganhos",
    value: `${Math.round(duels)}%`,
    subtext,
    tone,
  };
}

function buildGoalInvolvementsTile(
  player: RecommendedPlayer,
  label: string
): PositionCardMetric {
  if (!player.hasOfficialStats || (!isValidNumber(player.goals) && !isValidNumber(player.assists))) {
    return {
      label,
      value: "—",
      subtext: "Sem registro",
      tone: "slate",
    };
  }

  const goals = player.goals ?? 0;
  const assists = player.assists ?? 0;
  const total = goals + assists;
  const per90 = (player.goalsPer90 ?? 0) + (player.assistsPer90 ?? 0);

  let subtext = "Regular";
  let tone: PositionCardMetricTone = "slate";
  if (total >= 8 || per90 >= 0.42) {
    subtext = "Decisivo";
    tone = "emerald";
  } else if (total >= 4 || per90 >= 0.22) {
    subtext = "Acima da média";
    tone = "emerald";
  } else if (total === 0) {
    subtext = "Atenção";
    tone = "amber";
  }

  return {
    label,
    value: `${total} (${goals}G ${assists}A)`,
    subtext,
    tone,
  };
}

export function getPositionCardMetrics(player: RecommendedPlayer): PositionCardMetric[] {
  const pos = player.primaryPosition;
  const ratingTile = buildRatingTile(player);

  if (pos === "GOL") {
    const saves = player.hasOfficialStats ? player.savesPer90 : null;
    const savesTile: PositionCardMetric = isValidNumber(saves)
      ? {
          label: "Defesas / jogo",
          value: `${saves.toFixed(1)}/90`,
          subtext:
            saves >= 3.0
              ? "Elite na posição"
              : saves >= 2.0
                ? "Acima da média"
                : saves >= 1.0
                  ? "Regular"
                  : "Pouco exigido",
          tone: saves >= 2.0 ? "emerald" : saves >= 1.0 ? "slate" : "amber",
        }
      : {
          label: "Defesas / jogo",
          value: "—",
          subtext: "Sem registro",
          tone: "slate",
        };

    const pct = player.hasOfficialStats ? player.minutesPct : null;
    const played = player.hasOfficialStats ? player.matchesPlayed : null;
    const started = player.hasOfficialStats ? (player.matchesStarted ?? null) : null;
    let starterValue = "—";
    if (isValidNumber(started) && isValidNumber(played) && isValidNumber(pct)) {
      starterValue = `${started}/${played} · ${Math.round(pct)}%`;
    } else if (isValidNumber(played) && isValidNumber(pct)) {
      starterValue = `${played} jogos · ${Math.round(pct)}%`;
    } else if (isValidNumber(pct)) {
      starterValue = `${Math.round(pct)}% min`;
    }
    const starterTile: PositionCardMetric = {
      label: "Titularidade",
      value: starterValue,
      subtext: !isValidNumber(pct)
        ? "Sem registro"
        : pct >= 80
          ? "Titular absoluto"
          : pct >= 55
            ? "Titular frequente"
            : pct >= 30
              ? "Regular"
              : "Atenção",
      tone: !isValidNumber(pct)
        ? "slate"
        : pct >= 55
          ? "emerald"
          : pct >= 30
            ? "slate"
            : "amber",
    };

    const consistency = player.hasOfficialStats ? player.consistencyScore : null;
    const consistencyTile: PositionCardMetric = isValidNumber(consistency)
      ? {
          label: "Regularidade",
          value: `${Math.round(consistency)}/100`,
          subtext:
            consistency >= 80
              ? "Elite na posição"
              : consistency >= 60
                ? "Regular"
                : "Atenção",
          tone: consistency >= 80 ? "emerald" : consistency >= 60 ? "slate" : "amber",
        }
      : {
          label: "Regularidade",
          value: "—",
          subtext: "Sem registro",
          tone: "slate",
        };

    return [ratingTile, savesTile, starterTile, consistencyTile];
  }

  if (pos === "ZAG" || pos === "VOL") {
    const duelsTile = buildDuelsTile(player, { elite: 62, good: 54, regular: 46 });

    const tackles = player.hasOfficialStats ? player.tacklesPer90 : null;
    const interceptions = player.hasOfficialStats ? player.interceptionsPer90 : null;
    const hasDefActions = isValidNumber(tackles) || isValidNumber(interceptions);
    const defSum = (isValidNumber(tackles) ? tackles : 0) + (isValidNumber(interceptions) ? interceptions : 0);
    const defActionsTile: PositionCardMetric = hasDefActions
      ? {
          label: "Ações Def. / 90",
          value: `${defSum.toFixed(1)}/90`,
          subtext:
            defSum >= 4.0
              ? "Elite na posição"
              : defSum >= 2.8
                ? "Acima da média"
                : defSum >= 1.8
                  ? "Regular"
                  : "Atenção",
          tone: defSum >= 2.8 ? "emerald" : defSum >= 1.8 ? "slate" : "amber",
        }
      : {
          label: "Ações Def. / 90",
          value: "—",
          subtext: "Sem registro",
          tone: "slate",
        };

    const passTile = buildPassAccuracyTile(player, {
      elite: 85,
      regular: 77,
      eliteLabel: "Saída qualificada",
    });

    return [ratingTile, duelsTile, defActionsTile, passTile];
  }

  if (pos === "LAT" || pos === "MEI") {
    const keyPasses = player.hasOfficialStats ? player.keyPassesPer90 : null;
    const keyPassesTile: PositionCardMetric = isValidNumber(keyPasses)
      ? {
          label: "Passes-Chave / 90",
          value: `${keyPasses.toFixed(1)}/90`,
          subtext:
            keyPasses >= 1.6
              ? "Elite na criação"
              : keyPasses >= 1.0
                ? "Acima da média"
                : keyPasses >= 0.5
                  ? "Regular"
                  : "Atenção",
          tone: keyPasses >= 1.0 ? "emerald" : keyPasses >= 0.5 ? "slate" : "amber",
        }
      : {
          label: "Passes-Chave / 90",
          value: "—",
          subtext: "Sem registro",
          tone: "slate",
        };

    const involvementsTile = buildGoalInvolvementsTile(player, "Participações em Gol");
    const passTile = buildPassAccuracyTile(player, {
      elite: 84,
      regular: 75,
      eliteLabel: "Acima da média",
    });

    return [ratingTile, keyPassesTile, involvementsTile, passTile];
  }

  if (pos === "PON") {
    const dribbles = player.hasOfficialStats ? player.dribblesPer90 : null;
    const dribblesTile: PositionCardMetric = isValidNumber(dribbles)
      ? {
          label: "Dribles / 90",
          value: `${dribbles.toFixed(1)}/90`,
          subtext:
            dribbles >= 2.2
              ? "Elite no 1x1"
              : dribbles >= 1.3
                ? "Acima da média"
                : dribbles >= 0.7
                  ? "Regular"
                  : "Atenção",
          tone: dribbles >= 1.3 ? "emerald" : dribbles >= 0.7 ? "slate" : "amber",
        }
      : {
          label: "Dribles / 90",
          value: "—",
          subtext: "Sem registro",
          tone: "slate",
        };

    const keyPasses = player.hasOfficialStats ? player.keyPassesPer90 : null;
    const keyPassesTile: PositionCardMetric = isValidNumber(keyPasses)
      ? {
          label: "Passes-Chave / 90",
          value: `${keyPasses.toFixed(1)}/90`,
          subtext:
            keyPasses >= 1.5
              ? "Elite na criação"
              : keyPasses >= 0.9
                ? "Acima da média"
                : keyPasses >= 0.5
                  ? "Regular"
                  : "Atenção",
          tone: keyPasses >= 0.9 ? "emerald" : keyPasses >= 0.5 ? "slate" : "amber",
        }
      : {
          label: "Passes-Chave / 90",
          value: "—",
          subtext: "Sem registro",
          tone: "slate",
        };

    const gaTile = buildGoalInvolvementsTile(player, "Gols + Assist.");

    return [ratingTile, dribblesTile, keyPassesTile, gaTile];
  }

  // ATA
  const goals = player.hasOfficialStats ? player.goals : null;
  const goalsPer90 = player.hasOfficialStats ? player.goalsPer90 : null;
  const goalsTile: PositionCardMetric = isValidNumber(goals)
    ? {
        label: "Gols",
        value: isValidNumber(goalsPer90)
          ? `${goals} · ${goalsPer90.toFixed(2)}/90`
          : `${goals}`,
        subtext:
          (isValidNumber(goalsPer90) && goalsPer90 >= 0.45) || goals >= 10
            ? "Elite na posição"
            : (isValidNumber(goalsPer90) && goalsPer90 >= 0.25) || goals >= 5
              ? "Acima da média"
              : goals >= 1
                ? "Regular"
                : "Atenção",
        tone:
          (isValidNumber(goalsPer90) && goalsPer90 >= 0.25) || goals >= 5
            ? "emerald"
            : goals >= 1
              ? "slate"
              : "amber",
      }
    : {
        label: "Gols",
        value: "—",
        subtext: "Sem registro",
        tone: "slate",
      };

  const shots = player.hasOfficialStats ? player.shotsOnTargetPer90 : null;
  const shotsTile: PositionCardMetric = isValidNumber(shots)
    ? {
        label: "Chutes no Alvo / 90",
        value: `${shots.toFixed(1)}/90`,
        subtext:
          shots >= 1.3
            ? "Elite na posição"
            : shots >= 0.8
              ? "Acima da média"
              : shots >= 0.4
                ? "Regular"
                : "Atenção",
        tone: shots >= 0.8 ? "emerald" : shots >= 0.4 ? "slate" : "amber",
      }
    : {
        label: "Chutes no Alvo / 90",
        value: "—",
        subtext: "Sem registro",
        tone: "slate",
      };

  const duelsTile = buildDuelsTile(player, { elite: 55, good: 48, regular: 40 });

  return [ratingTile, goalsTile, shotsTile, duelsTile];
}
