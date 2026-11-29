"""Tavily compliance lookup attaching cited German VDE / TRGS / TA Laerm rules to hazards."""

from __future__ import annotations

import logging

from backend.app.config import settings
from contracts.schemas import ComplianceCitation

logger = logging.getLogger(__name__)

OFFLINE_RULE_CITATIONS: dict[str, ComplianceCitation] = {
    "VDE-AR-N-4100": ComplianceCitation(
        rule_code="VDE-AR-N-4100",
        title="VDE-AR-N 4100:2026 Technical Connection Rules (Low Voltage)",
        summary=(
            "Requires SLS main breaker in NAR, Type 1/2 surge protection (SPD), APZ and zRFZ/RfZ "
            "communication fields for iMSys/Steuerbox, main switch in AAR for 3-point meters, and "
            "equipotential bonding (PAS). Significant PV, battery, heat-pump or wallbox additions void "
            "older cabinet grandfathering; sealed (verplombt) HAK covers must remain closed."
        ),
        url="https://www.vde.com/de/fnn/arbeitsgebiete/tar/tar-niederspannung-vde-ar-n-4100",
        source_mode="offline_reference",
    ),
    "VDE-AR-N-4105": ComplianceCitation(
        rule_code="VDE-AR-N-4105",
        title="VDE-AR-N 4105 & Solarspitzengesetz (2025/2026) Grid-Feed Rules",
        summary=(
            "Governs inverter NA-Schutz, grid-parallel existing PV (Bestands-PV), balcony solar "
            "(Balkonkraftwerk up to 800 VA / 2,000 Wp) and solar thermal roof conflicts. Installations "
            "reaching >= 7 kW total require iMSys + Steuerbox (60% feed-in cap until controllable), "
            "MaStR update and VDE-AR-N 4100 meter-field compliance."
        ),
        url="https://www.vde.com/de/fnn/arbeitsgebiete/tar/tar-erzeugung-vde-ar-n-4105",
        source_mode="offline_reference",
    ),
    "TRGS-519": ComplianceCitation(
        rule_code="TRGS-519",
        title="TRGS 519 & GefStoffV Asbestos Demolition and PV Mounting Ban",
        summary=(
            "Strictly prohibits drilling, mounting or overbuilding PV racks on pre-October 1993 "
            "asbestos-containing corrugated fibre cement (Eternit). Certified TRGS-519 specialist "
            "dismantling and re-roofing are mandatory; violations risk immediate stop-work orders "
            "and fines up to 50,000 EUR."
        ),
        url="https://www.baua.de/DE/Angebote/Regelwerk/TRGS/TRGS-519.html",
        source_mode="offline_reference",
    ),
    "TA-LAERM": ComplianceCitation(
        rule_code="TA-LAERM",
        title="TA Laerm Acoustic Limits & DIN EN 378 R290 Safety Zone",
        summary=(
            "Caps nighttime (22:00-06:00) heat-pump noise 0.5 m before neighbor windows at 35 dB(A) "
            "(pure residential) / 40 dB(A) (general residential), flagging <3 m clearances. R290 "
            "propane monoblocks also enforce a 1.0 m Schutzbereich free of windows, doors, cellar "
            "shafts, drains, ignition sources and neighbor-lot overlap."
        ),
        url="https://www.bmuv.de/themen/luft-laerm-verkehr/laermschutz/ta-laerm",
        source_mode="offline_reference",
    ),
    "ENWG-14A": ComplianceCitation(
        rule_code="ENWG-14A",
        title="§ 14a EnWG Controllable Devices, iMSys & FNN Steuerbox (2025/2026)",
        summary=(
            "Heat pumps, wallboxes and batteries >4.2 kW must accept grid dimming down to min. 4.2 kW "
            "(max 2 h/day) in return for Module 1/2/3 grid-fee rebates. Requires iMSys + SMGW + FNN "
            "Steuerbox in RfZ wired via EEBUS (LAN/IP) or relay contacts; basement dead zones block HEMS."
        ),
        url="https://www.bundesnetzagentur.de/DE/Vportal/Energie/SteuerbareVerbrauchseinrichtungen/start.html",
        source_mode="offline_reference",
    ),
    "DIN-18015": ComplianceCitation(
        rule_code="DIN-18015",
        title="DIN 18015 Electrical Conduits & DIN 18533 Weisse Wanne Penetrations",
        summary=(
            "Requires protected DC/AC cable routing and reserve conduits (Leerrohr). Pressurized "
            "groundwater WU-concrete basements (Weisse Wanne) mandate core-drilled penetrations "
            "(Kernbohrung) or multi-utility entries (MSH) sealed with certified gas- and "
            "pressure-watertight Ringraumdichtung seals."
        ),
        url="https://www.din.de/de/mitwirken/normenausschuesse/dke",
        source_mode="offline_reference",
    ),
}

INSTALLER_EDGE_CASE_NOTES: dict[str, list[str]] = {
    "VDE-AR-N-4100": [
        "Sealed ('verplombt') utility HAK covers must NOT be opened by consultants; record fuse rating or ask homeowner.",
        "3-point meter cabinets require a dedicated main switch in AAR and zRFZ/APZ space under VDE-AR-N 4100:2026.",
    ],
    "VDE-AR-N-4105": [
        "Existing Balkonkraftwerk (800 VA / 2 kWp) + new rooftop PV >= 7 kW triggers Solarspitzengesetz iMSys + 60% cap until Steuerbox active.",
        "Solarthermie on south roof shares space and structural area with planned PV arrays.",
    ],
    "TRGS-519": [
        "Even clamp-on or overbuilt PV substructures are prohibited on pre-1993 Eternit corrugated sheets.",
        "Homeowner guess on roof build year ('maybe 1986') requires close-up tile/sheet edge photo and documented build year.",
    ],
    "TA-LAERM": [
        "R290 (propane, A3) requires 1.0 m clearance from light wells (Lichtschacht), cellar doors, windows and property lines.",
        "Indoor buffer/DHW tank delivery requires >= 0.80 m clear doorway/stairwell width.",
    ],
    "ENWG-14A": [
        "Utility rooms without LAN/Ethernet or cellular signal ('Funkloch') prevent EEBUS pairing between FNN Steuerbox, inverter and HEMS.",
        "Customers choose Module 1 (flat rebate) or Module 2 (percentage energy-rate rebate, separate meter) during grid registration.",
    ],
    "DIN-18015": [
        "Unsealed masonry drills in a Weisse Wanne void structural waterproofing warranties under DIN 18533.",
        "Both interior and exterior wall-penetration photos must be captured before quoting core drilling.",
    ],
}


def get_rule_edge_cases(rule_code: str) -> list[str]:
    """Return verified German field-installer edge cases for a compliance rule code."""
    return list(INSTALLER_EDGE_CASE_NOTES.get(rule_code.upper().strip(), []))


def lookup_rule_citations(rule_code: str, max_results: int = 2) -> list[ComplianceCitation]:
    """Query Tavily when TAVILY_API_KEY is set, otherwise return curated offline citations."""
    normalized = rule_code.upper().strip()
    fallback = OFFLINE_RULE_CITATIONS.get(normalized)

    if settings.tavily_api_key:
        try:
            from tavily import TavilyClient

            client = TavilyClient(api_key=settings.tavily_api_key)
            query_map = {
                "VDE-AR-N-4100": "VDE-AR-N 4100 2026 Zaehlerschrank SLS APZ zRFZ PV Waermepumpe Anforderungen",
                "VDE-AR-N-4105": "VDE-AR-N 4105 Solarspitzengesetz Bestands-PV Balkonkraftwerk Erweiterung Einspeisung",
                "TRGS-519": "TRGS 519 Asbest Eternit Dach Photovoltaik Montage Verbot GefStoffV",
                "TA-LAERM": "TA Laerm Waermepumpe R290 Schutzbereich Mindestabstand Nachbar Fenster Wohngebiet",
                "ENWG-14A": "Paragraph 14a EnWG Steuerbox iMSys EEBUS Relais HEMS Waermepumpe Wallbox",
                "DIN-18015": "DIN 18015 DIN 18533 Leerrohr Kernbohrung Mehrspartenhauseinfuehrung Weisse Wanne Photovoltaik",
            }
            query = query_map.get(normalized, f"{normalized} solar PV heat pump Germany requirements")
            res = client.search(query=query, max_results=max_results, search_depth="basic")
            citations: list[ComplianceCitation] = []
            for item in res.get("results", [])[:max_results]:
                citations.append(
                    ComplianceCitation(
                        rule_code=normalized,
                        title=str(item.get("title") or normalized),
                        summary=str(item.get("content") or "")[:320],
                        url=item.get("url"),
                        source_mode="tavily_live",
                    )
                )
            if citations:
                return citations
        except Exception as exc:  # noqa: BLE001
            logger.warning("Tavily lookup failed for %s; using offline reference: %s", normalized, exc)

    return [fallback] if fallback else []
