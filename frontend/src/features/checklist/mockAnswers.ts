/**
 * Mock answers for the Reonic example checklist (data/reonic-challenge/checklist/checklist.example.en.json).
 *
 * Scenario: on-site visit at the Pfeiffer household (1978 single-family house) for a PV + heat pump offer.
 * Answers are keyed by checklist item id. Radio / Checkbox answers reference part *texts* so the file stays
 * readable; the renderer resolves them against the template's parts.
 */

export type AnswerSource = "transcript" | "photo" | "manual" | "ai";

export type PhotoMotif =
  | "roof"
  | "tile"
  | "meter"
  | "cabinet"
  | "scaffold"
  | "heating"
  | "nameplate"
  | "wall"
  | "outdoor"
  | "document"
  | "room";

export interface MockPhoto {
  caption: string;
  motif: PhotoMotif;
}

export type MockAnswer =
  | { kind: "radio"; option: string; source: AnswerSource; note?: string }
  | { kind: "checkbox"; checked: string[]; source: AnswerSource }
  | { kind: "text"; value: string; source: AnswerSource }
  | { kind: "images"; byPart: Record<string, MockPhoto[] | "na">; source: AnswerSource }
  | { kind: "signature"; name: string; signedAt: string }
  | { kind: "na"; reason: string }
  | { kind: "pending"; reason: string };

export const MOCK_VISIT = {
  customer: "Familie Pfeiffer",
  address: "Lindenstraße 14, 79098 Freiburg",
  consultant: "Jonas Weber",
  visitDate: "2026-11-26",
  projectId: "H360-OFFER-2026-0417",
};

export const MOCK_ANSWERS: Record<string, MockAnswer> = {
  // ---------- PV: Basic customer information
  "6c27d96c-a094-4a04-a792-66b929c22029": { kind: "radio", option: "7-10 kWp", source: "transcript" },
  "b5e75f13-f2fc-4213-8877-e749616d3f8e": { kind: "radio", option: "Yes", source: "transcript" },
  "9e6950c6-70b7-4121-acb7-f4a348826585": { kind: "radio", option: "In 2-3 months", source: "transcript" },
  "b9ff8b42-c19f-4c29-977e-0a5eaaf41984": {
    kind: "radio",
    option: "Yes",
    source: "transcript",
    note: "Competitor offer: 8.8 kWp, €17,900 incl. 10 kWh battery",
  },
  "3a610b58-00e9-4a9f-8250-dfde30075803": {
    kind: "text",
    value:
      "Wants a wallbox in 2027 (EV planned). Prefers all-black modules for the street-facing roof. Battery should cover evening load (~6 kWh).",
    source: "transcript",
  },

  // ---------- PV: Building and scaffolding
  "e38f2040-5ad2-462f-8bc6-6a44b1dc9762": { kind: "radio", option: "No", source: "manual" },
  "f2e029d6-2700-460b-b79b-1c1789c52e39": { kind: "radio", option: "Owner and primary residence", source: "transcript" },
  "bd6aa2b7-d067-4bd8-8f8b-f002d9411e13": { kind: "radio", option: "Yes", source: "photo" },
  "b3d365c5-3e1b-44f1-a790-d3f8cb089a81": {
    kind: "images",
    source: "photo",
    byPart: {
      "Scaffolding area on every side of the house that needs it": [
        { caption: "South side, lawn, level ground", motif: "scaffold" },
        { caption: "East side, driveway (car must move)", motif: "scaffold" },
      ],
    },
  },
  "c492d8da-7a50-4054-b0ee-6a3420847abf": {
    kind: "text",
    value: "Built 1978, roof re-tiled 2009. Gutter on east side partly damaged. Attic accessible via pull-down ladder.",
    source: "transcript",
  },
  "e0d8bd3b-0d3e-4a17-b804-9d4e11145ecd": { kind: "signature", name: "Jonas Weber", signedAt: "2026-11-26T10:42" },

  // ---------- PV: Roof planning
  "1aa2942f-cf3c-4dbc-bd41-354d75390a11": {
    kind: "images",
    source: "photo",
    byPart: {
      "Roof surfaces to cover": [
        { caption: "South roof, 62 m², no shading", motif: "roof" },
        { caption: "West roof, 38 m², chimney", motif: "roof" },
        { caption: "Drone overview", motif: "roof" },
      ],
      "Roof surfaces not to cover": [{ caption: "North roof, dormer + skylights", motif: "roof" }],
    },
  },
  "faf31360-166e-49e0-b2e1-0448c2138fc5": { kind: "text", value: "38° (measured with inclinometer app)", source: "photo" },
  "d9a11fbf-48f0-41ce-a06a-4ff3ad12a64b": { kind: "radio", option: "Frankfurt pan tile", source: "ai" },
  "8386b490-4831-4fd2-b8b1-2b2029872d15": {
    kind: "images",
    source: "photo",
    byPart: { "Roof tile": [{ caption: "Braas Frankfurter Pfanne, anthracite", motif: "tile" }] },
  },
  "b14c6c6c-7d71-40de-8909-6c2b4ff99954": { kind: "signature", name: "Jonas Weber", signedAt: "2026-11-26T11:05" },

  // ---------- PV: Meter cabinet
  "9b1143a1-f60c-4c6a-8344-c20a9f6817ee": {
    kind: "images",
    source: "photo",
    byPart: {
      "Open meter cabinet": [
        { caption: "Cabinet open, Diazed fuses on wood board", motif: "cabinet" },
        { caption: "Detail: no APZ field, no SLS switch", motif: "cabinet" },
      ],
    },
  },
  "9e18fc3f-02f8-4064-bc94-9179ee9393de": {
    kind: "radio",
    option: "Yes",
    source: "ai",
    note: "Diazed fuses on wooden board, no SLS / APZ field → not VDE-AR-N 4100 compliant",
  },
  "adf45a2f-3f33-4c4f-a737-c1ea25e40034": { kind: "text", value: "ZS-1978-04412", source: "photo" },
  "68c09b71-848e-4ce9-aa6e-0ef8574accba": { kind: "signature", name: "Jonas Weber", signedAt: "2026-11-26T11:31" },

  // ---------- HP: Basic planning information
  "b4da743f-5a00-4b3f-b8d5-2a2760ad8a3a": { kind: "checkbox", checked: ["Hot water storage tank"], source: "photo" },
  "1de0a7b5-efbc-484b-8b99-b7894753754a": { kind: "radio", option: "No", source: "transcript" },
  "4a8e978c-35ba-49ef-b311-dc0b423a03d7": { kind: "na", reason: "No solar thermal system present" },
  "aeea755f-d220-41f8-9175-f22d35fbc349": {
    kind: "text",
    value: "160 L indirect tank (Viessmann Vitocell 100), approx. 2004. 4 persons, showers mostly in the morning.",
    source: "transcript",
  },
  "b410e00a-2258-4c9b-b1a6-9a1f691150fe": { kind: "signature", name: "Jonas Weber", signedAt: "2026-11-26T11:48" },

  // ---------- HP: Indoor technical feasibility
  "1c1070c9-1532-4fcd-bc3c-a12f0ea383b0": {
    kind: "images",
    source: "photo",
    byPart: {
      "Current heating system": [{ caption: "Oil boiler, basement", motif: "heating" }],
      "Nameplate of the current heating system": [{ caption: "Buderus G115, 28 kW, 1998", motif: "nameplate" }],
    },
  },
  "4de79312-09c1-4786-af04-56ff91d32a12": {
    kind: "text",
    value: "Basement stairs: 82 cm wide, 1.94 m clearance at lowest beam. Boiler room door: 78 × 198 cm.",
    source: "transcript",
  },
  "7715652d-e2de-475b-9653-781ce74620f3": {
    kind: "images",
    source: "photo",
    byPart: { "Location of the heat pump indoor unit": [{ caption: "Former oil tank room, 2.1 × 1.8 m", motif: "room" }] },
  },
  "409f7ad8-414c-4014-9461-a28450eae8d7": {
    kind: "images",
    source: "photo",
    byPart: { "Wall penetration, inside": [{ caption: "Planned core hole, 30 cm above floor", motif: "wall" }] },
  },
  "f2efc498-c270-4a19-8943-9f390c5c98c6": {
    kind: "text",
    value: "Oil tanks (2 × 1,500 L) must be removed and cleaned before installation. Some asbestos suspicion on old pipe insulation, needs to be checked (TRGS 519).",
    source: "transcript",
  },
  "44085697-ac56-4715-9bed-c58b9f3d4d1e": { kind: "pending", reason: "Waiting for customer signature" },
  "11344ad3-ca3c-4a8e-b027-a62e2f5d6549": { kind: "signature", name: "Jonas Weber", signedAt: "2026-11-26T12:20" },

  // ---------- HP: Outdoor technical feasibility
  "aaa8f15f-fa0b-41ec-bb58-486e92a2e8d9": {
    kind: "images",
    source: "photo",
    byPart: {
      "Location, showing some of the surroundings": [
        { caption: "Garden, west façade, paved base", motif: "outdoor" },
        { caption: "Distance to neighbour fence", motif: "outdoor" },
      ],
    },
  },
  "5dd345d5-89fc-4db5-a60c-31599a7fdf5c": {
    kind: "images",
    source: "photo",
    byPart: { "Wall penetration, outside": [{ caption: "Core hole position, outside", motif: "wall" }] },
  },
  "a2aa5384-bca5-49f5-8528-3055955fa440": {
    kind: "radio",
    option: "5-10 m",
    source: "ai",
    note: "Check TA Lärm night-time limits (35 dB(A)) for the neighbour's bedroom window",
  },
  "ba7ef50f-a44a-41ce-8ed4-09bac0bfbce0": {
    kind: "text",
    value: "Condensate drain into the gravel bed possible. Pipe run 4 m. Customer prefers the unit not visible from the terrace.",
    source: "transcript",
  },
  "a49dbd1c-c3b1-4a27-a88f-fb47e616b0e3": { kind: "signature", name: "Jonas Weber", signedAt: "2026-11-26T12:44" },

  // ---------- Step 1 - Grid operator registration: PV system
  "04111cdb-40ae-4417-a193-33ded8e28e7d": { kind: "text", value: "14.03.1971", source: "manual" },
  "5b22bc4f-0c46-4db2-acca-80a4c1ad48a5": { kind: "radio", option: "Module 2", source: "transcript" },
  "f44ea8c2-194d-4f0a-acb8-e9c93513b6d4": { kind: "radio", option: "EEBUS (digital)", source: "manual" },
  "0c08e347-ba0f-481b-875a-622e45450818": { kind: "radio", option: "No", source: "transcript" },
  "f730f804-c238-4e42-aa2e-a58745297225": { kind: "na", reason: "No existing PV system" },
  "02312763-1094-45f4-89a8-7df62a843f2e": { kind: "text", value: "1EBZ0100458213", source: "ai" },
  "28e68255-1c6f-4cec-93a1-f13444060f26": { kind: "text", value: "Basement, hallway next to the boiler room", source: "transcript" },
  "4e92c68d-178d-421d-bfe0-e730784e6feb": { kind: "na", reason: "Meters are not merged" },
  "95a7efc3-2acd-4307-a42a-d973f618f6bc": { kind: "radio", option: "Single-family house", source: "manual" },
  "bbb6898c-dffd-44d9-8e06-a42e5643d9de": { kind: "radio", option: "No", source: "manual" },
  "c72e7218-9c14-4299-84a9-f85a80aee8dc": { kind: "radio", option: "Yes", source: "ai" },
  "2541a74d-d6fb-4c29-b866-1a159bdac688": {
    kind: "images",
    source: "photo",
    byPart: { "Meter 1.8.0 (readable meter number and reading)": [{ caption: "1.8.0 = 048 213.6 kWh", motif: "meter" }] },
  },
  "05b94107-b12a-45c5-9682-a538d7f8a6e4": { kind: "images", source: "photo", byPart: { "Meter 2.8.0": "na" } },
  "2dd18f63-5bfd-474b-81d0-f7a8f4ebc287": {
    kind: "images",
    source: "photo",
    byPart: { "Service connection box": [{ caption: "HAK sealed, closed", motif: "cabinet" }] },
  },
  "c53e0089-f574-4d16-87e6-12e4046ac946": {
    kind: "images",
    source: "photo",
    byPart: { "Power of attorney": [{ caption: "Vollmacht_Pfeiffer.pdf", motif: "document" }] },
  },
  "148134d0-069e-402e-8098-3799af32c279": {
    kind: "checkbox",
    checked: [
      "No distracting reflections",
      "Correct brightness (adjust the brightness settings)",
      "No fingers, shadows or other objects in the picture",
      "Important areas photographed from different angles",
    ],
    source: "ai",
  },

  // ---------- Step 1 - Grid operator registration: Heat pump
  "6e3005da-1499-4a57-91de-79d6f15719b5": { kind: "pending", reason: "Not asked yet" },
  "493519fa-c6eb-463f-bc3b-1585317f8716": { kind: "radio", option: "Module 2", source: "transcript" },
  "562091a5-de37-4c4a-93a9-500f85b53a52": { kind: "radio", option: "EEBUS (digital)", source: "manual" },
  "8d990f28-3dc4-43fc-9476-e34b06c5bb4f": { kind: "text", value: "1EBZ0100458213", source: "ai" },
  "56a5c6e3-8b48-4181-9015-1ba7b54b6282": { kind: "text", value: "Basement, hallway next to the boiler room", source: "transcript" },
  "3f99f655-a4fe-4fc8-87d0-411c9d5083c7": { kind: "radio", option: "Yes", source: "transcript" },
  "8725cdfd-dd2a-4a6f-8de6-a927291132ab": {
    kind: "images",
    source: "photo",
    byPart: { "Meter 1.8.0 (readable meter number and reading)": [{ caption: "1.8.0 = 048 213.6 kWh", motif: "meter" }] },
  },
  "ddae4772-80e2-452f-b0a7-d32d8fc084e9": {
    kind: "images",
    source: "photo",
    byPart: { "Power of attorney": [{ caption: "Vollmacht_Pfeiffer.pdf", motif: "document" }] },
  },
  "025b3032-678d-4113-828c-ac733e37f1cf": {
    kind: "checkbox",
    checked: ["No distracting reflections", "Correct brightness (adjust the brightness settings)"],
    source: "ai",
  },
};
