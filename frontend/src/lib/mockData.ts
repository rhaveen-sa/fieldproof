import type {
  CustomerCheckLinkResponse,
  EvalSummaryResponse,
  OverrideDiffRecord,
  VisitAuditResult,
} from "./types";

export interface DemoVisitMeta {
  id: string;
  label: string;
  summary: string;
}

export const DEMO_VISITS: DemoVisitMeta[] = [
  { id: "visit_01", label: "Visit 01", summary: "PV + HP: Diazed cabinet & hot-water conflict" },
  { id: "visit_02", label: "Visit 02", summary: "PV: Eternit 1984 asbestos & missing closeup" },
  { id: "visit_03", label: "Visit 03", summary: "PV + Wallbox: Blurry photo & sealed HAK glare" },
  { id: "visit_04", label: "Visit 04", summary: "Heat Pump: Narrow access & TA Laerm <5m" },
  { id: "visit_05", label: "Visit 05", summary: "PV + Battery: Clean modern SLS cabinet" },
];

export const REAL_REONIC_VISITS: Array<{ idx: number; id: string; label: string; summary: string }> = [
  { idx: 1, id: "reonic_1", label: "Reonic #1", summary: "Real Reonic 324-seg transcript + 48-photo pack (HP + PV)" },
  { idx: 2, id: "reonic_2", label: "Reonic #2", summary: "Real Reonic 334-seg transcript + 48-photo pack (PV + Battery + HP)" },
  { idx: 3, id: "reonic_3", label: "Reonic #3", summary: "Real Reonic 292-seg transcript + 48-photo pack (Oil -> HP)" },
];

const NOW = "2026-11-28T12:00:00Z";

function makeBaseVisit(
  visit_id: string,
  customer_name: string,
  address: string,
  trades_in_scope: VisitAuditResult["trades_in_scope"]
): VisitAuditResult {
  return {
    visit_id,
    customer_name,
    address,
    trades_in_scope,
    schema_id: "reonic-default",
    readiness_score: 68,
    total_active_items: 11,
    filled_count: 6,
    missing_count: 3,
    conflict_count: 1,
    needs_human_count: 1,
    pipeline_mode: "deterministic_fallback",
    updated_at: NOW,
    items: {
      project_timeline: {
        item_id: "project_timeline",
        label: "Project Timeline",
        type: "Radio",
        block_id: "general",
        segment_id: "general_basics",
        value: "In 2-3 months",
        status: "filled",
        confidence: 0.91,
        evidence: [{ type: "transcript", segment: 1, quote: "Idealerweise in zwei bis drei Monaten." }],
        human_locked: false,
      },
      property_ownership: {
        item_id: "property_ownership",
        label: "Property Ownership",
        type: "Radio",
        block_id: "general",
        segment_id: "general_basics",
        value: "Owner",
        status: "filled",
        confidence: 0.95,
        evidence: [{ type: "transcript", segment: 1, quote: "Das Einfamilienhaus gehoert uns." }],
        human_locked: false,
      },
      listed_building_status: {
        item_id: "listed_building_status",
        label: "Listed Building Status (Denkmalschutz)",
        type: "Radio",
        block_id: "general",
        segment_id: "general_basics",
        value: "No",
        status: "filled",
        confidence: 0.88,
        evidence: [{ type: "transcript", segment: 2, quote: "Kein Denkmalschutz." }],
        human_locked: false,
      },
      customer_signature: {
        item_id: "customer_signature",
        label: "Customer Signature",
        type: "Signature",
        block_id: "general",
        segment_id: "general_basics",
        value: null,
        status: "needs_human",
        confidence: null,
        evidence: [],
        note: "Human signature required; AI never auto-signs.",
        customer_question: "Please review the findings and sign below.",
        human_locked: false,
      },
      roof_tile_type: {
        item_id: "roof_tile_type",
        label: "Roof Tile Type",
        type: "Radio",
        block_id: "pv",
        segment_id: "pv_roof",
        value: visit_id === "visit_02" ? "Corrugated fibre cement" : "Frankfurt pan tile",
        status: "filled",
        confidence: 0.93,
        evidence: [{ type: "photo", file: visit_id === "visit_02" ? "06_roof_corrugated_eternit_1984.jpg" : "05_roof_tiles_frankfurt_pan.jpg" }],
        human_locked: false,
      },
      roof_build_year: {
        item_id: "roof_build_year",
        label: "Roof Build Year",
        type: "Freetext",
        block_id: "pv",
        segment_id: "pv_roof",
        value: visit_id === "visit_02" ? "1984" : "1998",
        status: "filled",
        confidence: 0.86,
        evidence: [{ type: "transcript", segment: 2, quote: visit_id === "visit_02" ? "Dach ist von 1984, Eternit." : "Dach 1998 neu eingedeckt." }],
        human_locked: false,
      },
      photos_meter_cabinet: {
        item_id: "photos_meter_cabinet",
        label: "Photos of Meter Cabinet",
        type: "Image",
        block_id: "pv",
        segment_id: "pv_electrical",
        value: "01_meter_cabinet_old_diazed.jpg",
        status: visit_id === "visit_03" ? "missing" : "filled",
        confidence: 0.94,
        evidence: [{ type: "photo", file: "01_meter_cabinet_old_diazed.jpg", detail: "Diazed fuses on wood backing, no SLS/APZ." }],
        customer_question: visit_id === "visit_03" ? "Please upload a sharp, glare-free photo of your open meter cabinet." : null,
        human_locked: false,
      },
      meter_cabinet_replacement_needed: {
        item_id: "meter_cabinet_replacement_needed",
        label: "Meter Cabinet Replacement Needed",
        type: "Radio",
        block_id: "pv",
        segment_id: "pv_electrical",
        value: visit_id === "visit_05" ? "No" : "Yes",
        status: "filled",
        confidence: 0.94,
        evidence: [{ type: "photo", file: "01_meter_cabinet_old_diazed.jpg", detail: "Legacy Diazed cabinet violates VDE-AR-N 4100." }],
        human_locked: false,
      },
      photo_house_connection_box: {
        item_id: "photo_house_connection_box",
        label: "Photo of House Connection Box (HAK)",
        type: "Image",
        block_id: "pv",
        segment_id: "pv_electrical",
        value: null,
        status: "missing",
        confidence: null,
        evidence: [],
        customer_question: "Please take one clear photo of the HAK main connection box.",
        human_locked: false,
      },
      photo_equipotential_bonding: {
        item_id: "photo_equipotential_bonding",
        label: "Photo of Main Equipotential Bonding (PAS)",
        type: "Image",
        block_id: "pv",
        segment_id: "pv_electrical",
        value: null,
        status: "missing",
        confidence: null,
        evidence: [],
        customer_question: "Please upload a clear photo of the main grounding rail (PAS).",
        human_locked: false,
      },
      hot_water_supply: {
        item_id: "hot_water_supply",
        label: "Hot Water Supply",
        type: "Checkbox",
        block_id: "heat_pump",
        segment_id: "hp_basics",
        value: null,
        status: "conflict",
        confidence: 0.96,
        evidence: [
          { type: "transcript", segment: 4, quote: "Wir haben nur einen kleinen Durchlauferhitzer unter der Spuele." },
          { type: "photo", file: "07_gas_boiler_with_tank.jpg", detail: "160L hot water storage cylinder next to gas boiler." },
        ],
        conflict_homeowner_claim: "Instantaneous water heater",
        conflict_photo_fact: "Hot water tank",
        customer_question: "Photo shows a standing 160L hot water tank, while notes mention an instantaneous heater. Which is active?",
        human_locked: false,
      },
    },
    flags: [
      {
        level: "high",
        code: "METER_CABINET_REPLACEMENT",
        rule: "VDE-AR-N-4100",
        risk_eur: 2500,
        text: "Legacy Diazed cabinet without SLS/APZ requires full VDE-AR-N 4100 upgrade.",
        citations: [
          {
            rule_code: "VDE-AR-N 4100",
            title: "VDE FNN Technical Connection Rules (Low Voltage)",
            summary: "Continuous-load PV + heat pump mandates SLS switch, SPD surge protection, and APZ field.",
            url: "https://www.vde.com/de/fnn/arbeitsgebiete/tar/tar-niederspannung-vde-ar-n-4100",
            source_mode: "offline_reference",
          },
        ],
      },
      ...(visit_id === "visit_02"
        ? [
            {
              level: "high" as const,
              code: "ASBESTOS_ROOF_RISK",
              rule: "TRGS 519",
              risk_eur: 4500,
              text: "Pre-1993 corrugated Eternit fibre cement roof triggers TRGS 519 prohibition.",
              citations: [
                {
                  rule_code: "TRGS 519",
                  title: "BAuA TRGS 519 Asbestos Demolition & Maintenance",
                  summary: "PV mounting on asbestos-containing fibre cement roofs is prohibited without certified remediation.",
                  url: "https://www.baua.de/DE/Angebote/Regelwerk/TRGS/TRGS-519.html",
                  source_mode: "offline_reference" as const,
                },
              ],
            },
          ]
        : []),
      ...(visit_id === "visit_03"
        ? [
            {
              level: "medium" as const,
              code: "CABLE_ROUTING_PENETRATION",
              rule: "DIN-18015",
              risk_eur: 1200,
              text: "Missing empty conduit or waterproof basement wall requires core-drilled sealed penetration.",
              citations: [
                {
                  rule_code: "DIN-18015",
                  title: "DIN 18015 Cable Conduits and Sealed Building Wall Penetrations",
                  summary:
                    "Defines protected DC/AC cable routing, reserve conduits (Leerrohr) and waterproof core-drilled wall penetrations.",
                  url: "https://www.din.de/de/mitwirken/normenausschuesse/dke",
                  source_mode: "offline_reference" as const,
                },
              ],
            },
            {
              level: "medium" as const,
              code: "INTERNET_CONTROL_BOX",
              rule: "ENWG-14A",
              risk_eur: 450,
              text: "Missing basement LAN or signal blocks inverter, HEMS and § 14a EnWG control box communication.",
              citations: [
                {
                  rule_code: "ENWG-14A",
                  title: "§ 14a EnWG Controllable Consumption Devices and Control Box (Steuerbox)",
                  summary:
                    "Heat pumps, wallboxes and home batteries above 4.2 kW require controllable grid integration (Steuerbox / HEMS) and reliable LAN/gateway signal.",
                  url: "https://www.bundesnetzagentur.de/DE/Vportal/Energie/SteuerbareVerbrauchseinrichtungen/start.html",
                  source_mode: "offline_reference" as const,
                },
              ],
            },
            {
              level: "medium" as const,
              code: "EXISTING_SYSTEM_CONFLICT",
              rule: "VDE-AR-N-4105",
              risk_eur: 900,
              text: "Existing PV, balcony solar or solar thermal system requires grid registration and roof layout check.",
              citations: [
                {
                  rule_code: "VDE-AR-N-4105",
                  title: "VDE-AR-N 4105 Generators Connected to the Low-Voltage Distribution Network",
                  summary:
                    "Existing PV or balcony solar units must be reconciled with total feed-in limits, inverter protection and VNB grid registration.",
                  url: "https://www.vde.com/de/fnn/arbeitsgebiete/tar/tar-erzeugung-niederspannung-vde-ar-n-4105",
                  source_mode: "offline_reference" as const,
                },
              ],
            },
          ]
        : []),
    ],
    photo_analyses: [
      {
        filename: "01_meter_cabinet_old_diazed.jpg",
        quality: { usable: true, issues: [] },
        matched_image_slots: ["photos_meter_cabinet"],
        visible_facts: [{ fact_key: "meter_cabinet_type", observed_value: "old_diazed_no_sls", confidence: 0.94 }],
        hazard_clues: ["VDE-AR-N 4100 upgrade required"],
      },
      {
        filename: "07_gas_boiler_with_tank.jpg",
        quality: { usable: true, issues: [] },
        matched_image_slots: ["photo_heating_system"],
        visible_facts: [{ fact_key: "hot_water_supply", observed_value: "Hot water tank", confidence: 0.96 }],
        hazard_clues: [],
      },
    ],
    transcript_claims: [
      {
        topic: "hot_water_supply",
        claim_value: "Instantaneous water heater",
        speaker: "homeowner",
        segment: 4,
        quote: "Wir haben nur einen kleinen Durchlauferhitzer unter der Spuele.",
        certainty: "homeowner_guess",
      },
    ],
  };
}

export function getMockVisit(visitId: string): VisitAuditResult {
  const map: Record<string, VisitAuditResult> = {
    visit_01: makeBaseVisit("visit_01", "Markus Weber", "Lindenstrasse 14, 86150 Augsburg", ["PV", "HEAT_PUMP", "HEMS"]),
    visit_02: makeBaseVisit("visit_02", "Sabine Keller", "Am Hang 8, 89075 Ulm", ["PV"]),
    visit_03: makeBaseVisit("visit_03", "Thomas Brandt", "Bergweg 22, 80331 Muenchen", [
      "PV",
      "WALLBOX",
      "HEMS",
      "GRID_REGISTRATION",
    ]),
    visit_04: makeBaseVisit("visit_04", "Elena Hoffmann", "Gartenallee 5, 70173 Stuttgart", ["HEAT_PUMP"]),
    visit_05: makeBaseVisit("visit_05", "Jonas Richter", "Sonnenring 19, 90402 Nuernberg", [
      "PV",
      "BATTERY",
      "GRID_REGISTRATION",
    ]),
  };
  return structuredClone(map[visitId] ?? map.visit_01);
}

export function getMockCustomerLink(visit: VisitAuditResult, token = "demo"): CustomerCheckLinkResponse {
  const pending = Object.values(visit.items)
    .filter((i) => i.type !== "Title" && i.type !== "Description" && i.type !== "Signature" && i.status !== "filled")
    .map((i) => ({
      item_id: i.item_id,
      label: i.label,
      type: i.type,
      status: i.status,
      question: i.customer_question ?? `Please confirm: ${i.label}`,
      options:
        i.item_id === "hot_water_supply"
          ? ["Hot water tank", "Instantaneous water heater", "Combi boiler"]
          : [],
      current_value: i.value,
    }));
  const sig = Object.values(visit.items).find((i) => i.type === "Signature");
  return {
    token,
    visit_id: visit.visit_id,
    verify_url: `/verify/${token}`,
    customer_name: visit.customer_name,
    address: visit.address,
    pending_items: pending,
    requires_signature: Boolean(sig),
    signed: sig?.status === "filled",
  };
}

export const MOCK_EVAL_SUMMARY: EvalSummaryResponse = {
  engine: "chdb_embedded_fallback",
  by_model: [
    {
      model_name: "fieldproof-qwen3.5-0.8b-iter2-q6_k",
      model_variant: "distilled",
      runs: 10,
      avg_slot_accuracy: 1.0,
      avg_hazard_recall: 1.0,
      avg_conflict_recall: 1.0,
      avg_json_valid_rate: 1.0,
      avg_latency_ms: 1087.87,
    },
    {
      model_name: "Qwen3.5-0.8B-base",
      model_variant: "base",
      runs: 10,
      avg_slot_accuracy: 0.61,
      avg_hazard_recall: 0.54,
      avg_conflict_recall: 0.48,
      avg_json_valid_rate: 0.82,
      avg_latency_ms: 1140.0,
    },
    {
      model_name: "gemini-4-neon",
      model_variant: "gemini_live",
      runs: 10,
      avg_slot_accuracy: 0.98,
      avg_hazard_recall: 0.97,
      avg_conflict_recall: 0.96,
      avg_json_valid_rate: 1.0,
      avg_latency_ms: 1420,
    },
  ],
  recent_runs: [
    {
      run_id: "eval-4165dfb6",
      visit_id: "visit_01",
      model_name: "fieldproof-qwen3.5-0.8b-iter2-q6_k",
      model_variant: "distilled",
      slot_accuracy: 1.0,
      hazard_recall: 1.0,
      conflict_recall: 1.0,
      json_valid_rate: 1.0,
      avg_latency_ms: 1087.87,
      created_at: NOW,
    },
  ],
  total_override_diffs: 3,
};

export const MOCK_OVERRIDES: OverrideDiffRecord[] = [
  {
    visit_id: "visit_01",
    item_id: "hot_water_supply",
    previous_value: "Instantaneous water heater",
    new_value: '["Hot water tank"]',
    previous_status: "conflict",
    new_status: "filled",
    editor: "planner",
    created_at: NOW,
  },
];
