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
  shortTitle: string;
  category: string;
  isInfrastructure?: boolean;
}

const HAZARD_META_BY_CODE: Record<string, HazardMeta> = {
  METER_CABINET_REPLACEMENT: {
    code: "METER_CABINET_REPLACEMENT",
    ruleBadge: "VDE-AR-N-4100",
    shortTitle: "Meter Cabinet Replacement",
    category: "Electrical",
  },
  METER_CABINET_UPGRADE: {
    code: "METER_CABINET_UPGRADE",
    ruleBadge: "VDE-AR-N-4100",
    shortTitle: "Meter Cabinet Upgrade",
    category: "Electrical",
  },
  ASBESTOS_ROOF_RISK: {
    code: "ASBESTOS_ROOF_RISK",
    ruleBadge: "TRGS-519",
    shortTitle: "Asbestos Roof Risk",
    category: "Safety",
  },
  HEAT_PUMP_NOISE_CLEARANCE: {
    code: "HEAT_PUMP_NOISE_CLEARANCE",
    ruleBadge: "TA-LAERM",
    shortTitle: "Heat Pump Noise Clearance",
    category: "Acoustic",
  },
  CABLE_ROUTING_PENETRATION: {
    code: "CABLE_ROUTING_PENETRATION",
    ruleBadge: "DIN-18015",
    shortTitle: "Cable / Conduit / Wall Penetration",
    category: "Infrastructure",
    isInfrastructure: true,
  },
  INTERNET_CONTROL_BOX: {
    code: "INTERNET_CONTROL_BOX",
    ruleBadge: "ENWG-14A",
    shortTitle: "LAN / Wi-Fi / Steuerbox",
    category: "Connectivity",
    isInfrastructure: true,
  },
  EXISTING_SYSTEM_CONFLICT: {
    code: "EXISTING_SYSTEM_CONFLICT",
    ruleBadge: "VDE-AR-N-4105",
    shortTitle: "Existing PV / Balcony Solar / Thermal",
    category: "Existing System",
    isInfrastructure: true,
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
    category: "Compliance",
  };
}
