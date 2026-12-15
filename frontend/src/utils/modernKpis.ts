import type { Position } from "../types/scout";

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
