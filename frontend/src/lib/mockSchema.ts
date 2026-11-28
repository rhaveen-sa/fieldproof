import type { ChecklistSchema, ShowIfCondition, TradeType } from "./types";

/** Mirrors data/sample-reonic-challenge/checklist/schema.json for offline fallback. */
export const MOCK_SCHEMA: ChecklistSchema = {
  schema_id: "reonic-default",
  version: "1.0",
  title: "Reonic Site Visit Checklist",
  blocks: [
    {
      id: "general",
      title: "Customer and project basics",
      trade: null,
      show_if: [],
      segments: [
        {
          id: "general_basics",
          title: "General Basics",
          show_if: [],
          items: [
            {
              id: "title_customer_basics",
              label: "Customer and Project Basics",
              type: "Title",
              description: null,
              options: [],
              required: false,
              show_if: [],
              tags: ["general"],
            },
            {
              id: "desc_customer_basics",
              label: "Basic project parameters and customer property ownership",
              type: "Description",
              description:
                "Please verify ownership, project timeline and heritage status before technical planning.",
              options: [],
              required: false,
              show_if: [],
              tags: ["general"],
            },
            {
              id: "project_timeline",
              label: "Project Timeline",
              type: "Radio",
              description: "Target timeline for system installation",
              options: ["ASAP", "In 2-3 months", "In 3-6 months", "Later"],
              required: false,
              show_if: [],
              tags: ["general", "timeline"],
            },
            {
              id: "property_ownership",
              label: "Property Ownership",
              type: "Radio",
              description: "Ownership structure of the installation property",
              options: ["Owner", "Tenant", "Co-owner"],
              required: false,
              show_if: [],
              tags: ["general", "ownership"],
            },
            {
              id: "listed_building_status",
              label: "Listed Building Status (Denkmalschutz)",
              type: "Radio",
              description: "Is the building under historical conservation protection?",
              options: ["No", "Yes", "Not sure"],
              required: false,
              show_if: [],
              tags: ["general", "heritage"],
            },
            {
              id: "photo_quality_check_ok",
              label: "Photo Quality Check OK",
              type: "Radio",
              description: "Confirmation that all required photos meet quality standards",
              options: ["Yes", "No"],
              required: false,
              show_if: [],
              tags: ["general", "qa"],
            },
            {
              id: "customer_signature",
              label: "Customer Signature",
              type: "Signature",
              description: "Digital or on-site customer signature confirming visit findings",
              options: [],
              required: true,
              show_if: [],
              tags: ["general", "signature"],
            },
          ],
        },
      ],
    },
    {
      id: "pv",
      title: "PV",
      trade: "PV",
      show_if: [{ trade_in: ["PV"] }],
      segments: [
        {
          id: "pv_roof",
          title: "PV: Roof planning",
          show_if: [],
          items: [
            {
              id: "roof_tile_type",
              label: "Roof Tile Type",
              type: "Radio",
              description: "Tile material and construction profile",
              options: [
                "Beaver tail",
                "Flat tile",
                "Hollow pan tile",
                "Frankfurt pan tile",
                "Corrugated fibre cement",
                "Other",
              ],
              required: true,
              show_if: [],
              tags: ["pv", "roof"],
            },
            {
              id: "roof_build_year",
              label: "Roof Build Year",
              type: "Freetext",
              description: "Year of roof construction or last major refurbishment",
              options: [],
              required: false,
              show_if: [],
              tags: ["pv", "roof", "age"],
            },
            {
              id: "photos_roof_surfaces",
              label: "Photos of Roof Surfaces",
              type: "Image",
              description: "Overview photos of all planned roof installation planes",
              options: [],
              required: true,
              show_if: [],
              tags: ["pv", "roof", "photo"],
            },
            {
              id: "photo_roof_tile_closeup",
              label: "Photo of Roof Tile Close-up",
              type: "Image",
              description: "Close-up photo of roof tile to determine hook type and material integrity",
              options: [],
              required: true,
              show_if: [],
              tags: ["pv", "roof", "photo"],
            },
            {
              id: "can_scaffolding_be_set_up",
              label: "Can Scaffolding Be Set Up",
              type: "Radio",
              description: "Is surrounding terrain and clearance suitable for scaffolding?",
              options: ["Yes", "No"],
              required: true,
              show_if: [],
              tags: ["pv", "scaffolding"],
            },
          ],
        },
        {
          id: "pv_electrical",
          title: "PV: Meter cabinet and electrical",
          show_if: [],
          items: [
            {
              id: "photos_meter_cabinet",
              label: "Photos of Meter Cabinet",
              type: "Image",
              description: "Interior overview of main electricity meter distribution cabinet",
              options: [],
              required: true,
              show_if: [],
              tags: ["pv", "electrical", "photo"],
            },
            {
              id: "meter_cabinet_replacement_needed",
              label: "Meter Cabinet Replacement Needed",
              type: "Radio",
              description: "Does the cabinet require full replacement according to VDE-AR-N-4100?",
              options: ["Yes", "No", "Not sure"],
              required: true,
              show_if: [],
              tags: ["pv", "electrical", "compliance"],
            },
            {
              id: "photo_house_connection_box",
              label: "Photo of House Connection Box (HAK)",
              type: "Image",
              description: "Main service connection box (Hausanschlusskasten)",
              options: [],
              required: true,
              show_if: [],
              tags: ["pv", "electrical", "photo"],
            },
            {
              id: "photo_equipotential_bonding",
              label: "Photo of Main Equipotential Bonding (PAS)",
              type: "Image",
              description: "Main grounding rail and bonding bar (Potentialausgleichsschiene)",
              options: [],
              required: false,
              show_if: [{ item_id: "meter_cabinet_replacement_needed", equals: "Yes" }],
              tags: ["pv", "electrical", "photo"],
            },
          ],
        },
      ],
    },
    {
      id: "battery",
      title: "Battery",
      trade: "BATTERY",
      show_if: [{ trade_in: ["BATTERY"] }],
      segments: [
        {
          id: "battery_setup",
          title: "Battery Setup",
          show_if: [],
          items: [
            {
              id: "battery_location_notes",
              label: "Battery Location Notes",
              type: "Freetext",
              description: "Planned battery storage installation site and clearances",
              options: [],
              required: true,
              show_if: [],
              tags: ["battery", "location"],
            },
          ],
        },
      ],
    },
    {
      id: "heat_pump",
      title: "Heat pump",
      trade: "HEAT_PUMP",
      show_if: [{ trade_in: ["HEAT_PUMP"] }],
      segments: [
        {
          id: "hp_basics",
          title: "Heat pump: Basics",
          show_if: [],
          items: [
            {
              id: "photo_heating_system",
              label: "Photo of Existing Heating System",
              type: "Image",
              description: "Central boiler, piping, valves and existing hot water storage",
              options: [],
              required: true,
              show_if: [],
              tags: ["heat_pump", "photo"],
            },
            {
              id: "hot_water_supply",
              label: "Hot Water Supply",
              type: "Checkbox",
              description: "Existing domestic hot water heating configuration",
              options: ["Hot water tank", "Instantaneous water heater", "Combi boiler"],
              required: true,
              show_if: [],
              tags: ["heat_pump", "hot_water"],
            },
            {
              id: "indoor_access_width",
              label: "Indoor Access Width",
              type: "Freetext",
              description: "Narrowest door or corridor clearance to heating room (in meters)",
              options: [],
              required: true,
              show_if: [],
              tags: ["heat_pump", "clearance"],
            },
          ],
        },
        {
          id: "hp_outdoor",
          title: "Heat pump: Outdoor area",
          show_if: [],
          items: [
            {
              id: "photo_heat_pump_location",
              label: "Photo of Heat Pump Location",
              type: "Image",
              description: "Planned outdoor installation position for heat pump external unit",
              options: [],
              required: true,
              show_if: [],
              tags: ["heat_pump", "outdoor", "photo"],
            },
            {
              id: "distance_to_neighbors",
              label: "Distance to Neighbors",
              type: "Radio",
              description: "Clearance distance from outdoor unit to nearest neighboring boundary",
              options: [">50 m", "20-50 m", "10-20 m", "5-10 m", "<5 m"],
              required: true,
              show_if: [],
              tags: ["heat_pump", "outdoor", "acoustic"],
            },
          ],
        },
      ],
    },
    {
      id: "wallbox",
      title: "Wallbox",
      trade: "WALLBOX",
      show_if: [{ trade_in: ["WALLBOX"] }],
      segments: [
        {
          id: "wallbox_setup",
          title: "Wallbox Setup",
          show_if: [],
          items: [
            {
              id: "photo_wallbox_location",
              label: "Photo of Wallbox Location",
              type: "Image",
              description: "Wall or post location in garage, carport or driveway for EV charger",
              options: [],
              required: true,
              show_if: [],
              tags: ["wallbox", "photo"],
            },
          ],
        },
      ],
    },
  ],
};

export function evaluateShowIf(
  conditions: ShowIfCondition[],
  trades: TradeType[],
  values: Record<string, unknown>
): boolean {
  if (!conditions || conditions.length === 0) return true;
  return conditions.every((cond) => {
    if (cond.trade_in && cond.trade_in.length > 0) {
      if (!cond.trade_in.some((t) => trades.includes(t as TradeType))) {
        return false;
      }
    }
    if (cond.item_id) {
      const actual = values[cond.item_id];
      if (cond.equals !== undefined && cond.equals !== null && actual !== cond.equals) {
        return false;
      }
      if (cond.not_equals !== undefined && cond.not_equals !== null && actual === cond.not_equals) {
        return false;
      }
      if (cond.in_values && cond.in_values.length > 0 && !cond.in_values.includes(actual)) {
        return false;
      }
    }
    return true;
  });
}
