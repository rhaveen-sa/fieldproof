import type { TradeType } from "./types";

export const ALL_TRADES: TradeType[] = [
  "PV",
  "BATTERY",
  "HEAT_PUMP",
  "WALLBOX",
  "HEMS",
  "GRID_REGISTRATION",
];

export interface TradeMeta {
  code: TradeType;
  label: string;
  shortLabel: string;
  description: string;
  accent?: boolean;
}

export const TRADE_META: Record<TradeType, TradeMeta> = {
  PV: {
    code: "PV",
    label: "PV",
    shortLabel: "PV",
    description: "Photovoltaic roof array, inverter & electrical cabinet",
  },
  BATTERY: {
    code: "BATTERY",
    label: "Battery",
    shortLabel: "Battery",
    description: "Home battery storage & installation clearance",
  },
  HEAT_PUMP: {
    code: "HEAT_PUMP",
    label: "Heat Pump",
    shortLabel: "Heat Pump",
    description: "Air-to-water heat pump, boiler room & outdoor clearance",
  },
  WALLBOX: {
    code: "WALLBOX",
    label: "Wallbox",
    shortLabel: "Wallbox",
    description: "EV charger location & load cabling",
  },
  HEMS: {
    code: "HEMS",
    label: "HEMS",
    shortLabel: "HEMS",
    description: "Home Energy Management System & § 14a EnWG Steuerbox",
    accent: true,
  },
  GRID_REGISTRATION: {
    code: "GRID_REGISTRATION",
    label: "Grid Reg.",
    shortLabel: "Grid Reg.",
    description: "Grid operator (VNB) registration, smart meter & feed-in compliance",
    accent: true,
  },
};

export function getTradeMeta(trade: string): TradeMeta {
  if (trade in TRADE_META) {
    return TRADE_META[trade as TradeType];
  }
  return {
    code: trade as TradeType,
    label: trade,
    shortLabel: trade,
    description: trade,
  };
}

export interface HazardMeta {
  code: string;
  ruleBadge: string;
  /** Plain-language title shown in the app. The rule code stays in the report. */
  shortTitle: string;
  /** One plain sentence: what this means for the installer. */
  meaning: string;
  category: string;
  isInfrastructure?: boolean;
}

const HAZARD_META_BY_CODE: Record<string, HazardMeta> = {
  METER_CABINET_REPLACEMENT: {
    code: "METER_CABINET_REPLACEMENT",
    ruleBadge: "VDE-AR-N-4100",
    shortTitle: "Old fuse box must be replaced",
    meaning: "The fuse box is too old for solar. The grid company will ask for a new one.",
    category: "Electrical",
  },
  METER_CABINET_UPGRADE: {
    code: "METER_CABINET_UPGRADE",
    ruleBadge: "VDE-AR-N-4100",
    shortTitle: "Fuse box needs an upgrade",
    meaning: "The fuse box needs more space or parts before solar can connect.",
    category: "Electrical",
  },
  ASBESTOS_ROOF_RISK: {
    code: "ASBESTOS_ROOF_RISK",
    ruleBadge: "TRGS-519",
    shortTitle: "Possible asbestos roof",
    meaning: "Roof sheets from before 1993 can contain asbestos. A specialist must check before anyone drills.",
    category: "Safety",
  },
  HEAT_PUMP_NOISE_CLEARANCE: {
    code: "HEAT_PUMP_NOISE_CLEARANCE",
    ruleBadge: "TA-LAERM",
    shortTitle: "Heat pump too close to the neighbours",
    meaning: "The outdoor unit may be too loud at night. It needs more distance.",
    category: "Acoustic",
  },
  CABLE_ROUTING_PENETRATION: {
    code: "CABLE_ROUTING_PENETRATION",
    ruleBadge: "DIN-18015",
    shortTitle: "Cables must go through a wall",
    meaning: "The installer must drill a sealed hole so no water gets in.",
    category: "Infrastructure",
    isInfrastructure: true,
  },
  INTERNET_CONTROL_BOX: {
    code: "INTERNET_CONTROL_BOX",
    ruleBadge: "ENWG-14A",
    shortTitle: "No internet for the control box",
    meaning: "The grid company needs a control box with internet. There is no signal at that spot.",
    category: "Connectivity",
    isInfrastructure: true,
  },
  EXISTING_SYSTEM_CONFLICT: {
    code: "EXISTING_SYSTEM_CONFLICT",
    ruleBadge: "VDE-AR-N-4105",
    shortTitle: "A solar system is already there",
    meaning: "The new system must work with the one that is already installed.",
    category: "Existing System",
    isInfrastructure: true,
  },
  ASBESTOS_SUSPICION: {
    code: "ASBESTOS_SUSPICION",
    ruleBadge: "TRGS-519",
    shortTitle: "Possible asbestos roof",
    meaning: "Roof sheets from before 1993 can contain asbestos. A specialist must check before anyone drills.",
    category: "Safety",
  },
  SOURCE_CONFLICT: {
    code: "SOURCE_CONFLICT",
    ruleBadge: "Owner vs photo",
    shortTitle: "Owner said something different from the photo",
    meaning: "Check which one is right before you plan the job.",
    category: "Mismatch",
  },
};

const HAZARD_META_BY_RULE: Record<string, HazardMeta> = {
  "DIN-18015": HAZARD_META_BY_CODE.CABLE_ROUTING_PENETRATION,
  "ENWG-14A": HAZARD_META_BY_CODE.INTERNET_CONTROL_BOX,
  "VDE-AR-N-4105": HAZARD_META_BY_CODE.EXISTING_SYSTEM_CONFLICT,
  "VDE-AR-N-4100": HAZARD_META_BY_CODE.METER_CABINET_UPGRADE,
  "TRGS-519": HAZARD_META_BY_CODE.ASBESTOS_ROOF_RISK,
  "TA-LAERM": HAZARD_META_BY_CODE.HEAT_PUMP_NOISE_CLEARANCE,
};

export function getHazardMeta(code: string, rule?: string): HazardMeta {
  const byCode = HAZARD_META_BY_CODE[code.toUpperCase()];
  if (byCode) return byCode;

  if (rule) {
    const normalizedRule = rule.trim().toUpperCase().replace(/\s+/g, "-");
    const byRule = HAZARD_META_BY_RULE[normalizedRule];
    if (byRule) return byRule;
  }

  return {
    code,
    ruleBadge: rule || code,
    shortTitle: code
      .toLowerCase()
      .split("_")
      .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
      .join(" "),
    meaning: "Check this before the install day.",
    category: "Compliance",
  };
}

/** Plain cost line for the screen, e.g. "Extra cost if missed: about EUR 2,500". */
export function plainRisk(riskEur: number): string {
  if (!riskEur) return "";
  return `Extra cost if missed: about €${riskEur.toLocaleString("en-US")}`;
}
