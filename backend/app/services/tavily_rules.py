"""Tavily compliance lookup attaching cited German VDE / TRGS / TA Laerm rules to hazards."""

from __future__ import annotations

import logging

from backend.app.config import settings
from contracts.schemas import ComplianceCitation

logger = logging.getLogger(__name__)

OFFLINE_RULE_CITATIONS: dict[str, ComplianceCitation] = {
    "VDE-AR-N-4100": ComplianceCitation(
        rule_code="VDE-AR-N-4100",
        title="VDE-AR-N 4100 Technical Connection Rules (Low Voltage)",
        summary=(
            "Requires SLS main breaker, surge protection (SPD), APZ communication field and "
            "equipotential bonding when adding continuous-load PV, battery, heat pump or wallbox systems."
        ),
        url="https://www.vde.com/de/fnn/arbeitsgebiete/tar/tar-niederspannung-vde-ar-n-4100",
        source_mode="offline_reference",
    ),
    "VDE-AR-N-4105": ComplianceCitation(
        rule_code="VDE-AR-N-4105",
        title="VDE-AR-N 4105 Generators Connected to the Low-Voltage Network",
        summary=(
            "Defines inverter grid-feed protection, power-factor compliance and meter-field sizing "
            "for residential solar PV and battery storage."
        ),
        url="https://www.vde.com/de/fnn/arbeitsgebiete/tar/tar-erzeugung-vde-ar-n-4105",
        source_mode="offline_reference",
    ),
    "TRGS-519": ComplianceCitation(
        rule_code="TRGS-519",
        title="TRGS 519 Asbestos Demolition, Renovation and Maintenance Rules",
        summary=(
            "Prohibits drilling or mounting solar racks onto asbestos-containing corrugated fibre cement "
            "(pre-1993 Eternit) without certified specialist remediation."
        ),
        url="https://www.baua.de/DE/Angebote/Regelwerk/TRGS/TRGS-519.html",
        source_mode="offline_reference",
    ),
    "TA-LAERM": ComplianceCitation(
        rule_code="TA-LAERM",
        title="TA Laerm Technical Instructions on Noise Protection",
        summary=(
            "Caps nighttime outdoor heat-pump noise at neighboring windows (typically 35-40 dB(A) in "
            "residential zones), requiring careful placement when boundary clearance is under 3m."
        ),
        url="https://www.bmuv.de/themen/luft-laerm-verkehr/laermschutz/ta-laerm",
        source_mode="offline_reference",
    ),
    "ENWG-14A": ComplianceCitation(
        rule_code="ENWG-14A",
        title="§ 14a EnWG Controllable Consumption Devices and Control Box (Steuerbox)",
        summary=(
            "Heat pumps, wallboxes and home batteries above 4.2 kW require controllable grid integration "
            "(Steuerbox / HEMS) and reliable LAN or smart-meter gateway communication in the utility room."
        ),
        url="https://www.bundesnetzagentur.de/DE/Vportal/Energie/SteuerbareVerbrauchseinrichtungen/start.html",
        source_mode="offline_reference",
    ),
    "DIN-18015": ComplianceCitation(
        rule_code="DIN-18015",
        title="DIN 18015 Cable Conduits and Sealed Building Wall Penetrations",
        summary=(
            "Defines protected DC/AC cable routing, reserve conduits (Leerrohr) and waterproof core-drilled "
            "wall penetrations (especially for pressurized groundwater / Weisse Wanne basements)."
        ),
        url="https://www.din.de/de/mitwirken/normenausschuesse/dke",
        source_mode="offline_reference",
    ),
}


def lookup_rule_citations(rule_code: str, max_results: int = 2) -> list[ComplianceCitation]:
    """Query Tavily when TAVILY_API_KEY is set, otherwise return curated offline citations."""
    normalized = rule_code.upper().strip()
    fallback = OFFLINE_RULE_CITATIONS.get(normalized)

    if settings.tavily_api_key:
        try:
            from tavily import TavilyClient

            client = TavilyClient(api_key=settings.tavily_api_key)
            query_map = {
                "VDE-AR-N-4100": "VDE-AR-N 4100 Zaehlerschrank SLS APZ PV Waermepumpe Anforderungen",
                "VDE-AR-N-4105": "VDE-AR-N 4105 Bestands-PV Balkonkraftwerk Erweiterung Einspeisung",
                "TRGS-519": "TRGS 519 Asbest Eternit Dach Photovoltaik Montage Verbot",
                "TA-LAERM": "TA Laerm Waermepumpe Mindestabstand Nachbar Wohngebiet",
                "ENWG-14A": "Paragraph 14a EnWG Steuerbox HEMS Waermepumpe Wallbox Netzwerk Anforderung",
                "DIN-18015": "DIN 18015 Leerrohr Kabelweg Wanddurchfuehrung Weisse Wanne Photovoltaik",
            }
            query = query_map.get(normalized, f"{normalized} solar PV heat pump Germany requirements")
            res = client.search(query=query, max_results=max_results, search_depth="basic")
            citations: list[ComplianceCitation] = []
            for item in res.get("results", [])[:max_results]:
                citations.append(
                    ComplianceCitation(
                        rule_code=normalized,
                        title=str(item.get("title") or normalized),
                        summary=str(item.get("content") or "")[:280],
                        url=item.get("url"),
                        source_mode="tavily_live",
                    )
                )
            if citations:
                return citations
        except Exception as exc:  # noqa: BLE001
            logger.warning("Tavily lookup failed for %s; using offline reference: %s", normalized, exc)

    return [fallback] if fallback else []
