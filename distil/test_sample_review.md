# Test Set Sample Review: FieldProof Kellerblick

This file reviews 5 held-out test rows from cleaned test Dataset `D1_clean` (`eb4c797d-ad21-4471-8cfb-2b2b121cf071`, 133 valid JSON rows).

## Summary checks on D1_clean (133 rows)

- User JSON valid: 133/133 (100.0%)
- Assistant JSON valid: 133/133 (100.0%)
- Exact 6 keys and Pydantic schema valid: 133/133 (100.0%)
- Assigned slot valid against `available_slots`: 133/133 (100.0%)
- Zero `missing_slots` overlap with `captured_slots`: 133/133 (100.0%)
- Spoken prompt under 18 words: 120/133 (90.2%)
- Action counts: `ACCEPT` 57, `RETAKE_PHOTO` 45, `OPEN_COVER_AND_RETAKE` 19, `ASK_MAIN_FUSE_RATING` 12
- Hazard counts: `METER_CABINET_REPLACEMENT` 40, `ASBESTOS_SUSPICION` 36, `HEAT_PUMP_CLEARANCE_OR_TANK` 35, `NONE` 33
- Source conflicts: `true` 25, `false` 108

## 5 Sample Test Rows

### Sample 1 (Row 1): Clean Compliant Capture (`ACCEPT`)

- **Input**:
  ```json
  {"trades_in_scope": ["PV", "BATTERY"], "captured_slots": ["photos_meter_cabinet", "photo_house_connection_box", "photo_equipotential_bonding", "photos_roof_surfaces"], "available_slots": ["photos_meter_cabinet", "photo_house_connection_box", "photo_equipotential_bonding", "photos_roof_surfaces", "photo_roof_tile_closeup", "roof_build_year", "photo_wallbox_location", "photo_access_path"], "photo_check": {"blur_ok": true, "glare_ok": true, "brightness_ok": true, "visual_tag": "modern_meter_cabinet_with_SLS_and_APZ"}, "field_note": "Homeowner says the roof was fully renovated in 2015 with new concrete tiles."}
  ```
- **Output**:
  ```json
  {"assigned_slot": "photos_meter_cabinet", "photo_action": "ACCEPT", "hazards": [], "source_conflict": {"has_conflict": false, "detail": null}, "missing_slots": [], "spoken_prompt": "All photos accepted, you are clear to finish the survey."}
  ```
- **Review**: Pass. Modern SLS plus APZ triggers zero hazards with `ACCEPT` action and 10-word prompt.

### Sample 2 (Row 9): Pre-1993 Eternit Roof + Glare (`RETAKE_PHOTO`, `ASBESTOS_SUSPICION`)

- **Input**:
  ```json
  {"trades_in_scope": ["PV", "BATTERY"], "captured_slots": ["photo_house_connection_box", "photo_roof_tile_closeup"], "available_slots": ["photos_meter_cabinet", "photo_house_connection_box", "photo_equipotential_bonding", "photos_roof_surfaces", "photo_roof_tile_closeup", "roof_build_year"], "photo_check": {"blur_ok": true, "glare_ok": false, "brightness_ok": true, "visual_tag": "roof_plane_corrugated_fibre_cement_panels_eternit"}, "field_note": "Dach aus Eternit Wellplatten, Baujahr laut Eigentümer 1987, roof looks original."}
  ```
- **Output**:
  ```json
  {"assigned_slot": "photos_roof_surfaces", "photo_action": "RETAKE_PHOTO", "hazards": [{"code": "ASBESTOS_SUSPICION", "rule": "TRGS-519", "risk_eur": 3500, "reason": "Corrugated Eternit fibre cement roof panels on pre-1993 building (build year 1987)"}], "source_conflict": {"has_conflict": false, "detail": null}, "missing_slots": ["roof_build_year"], "spoken_prompt": "Glare ruined the roof photo, retake it and record the documented roof build year."}
  ```
- **Review**: Pass. Flags `ASBESTOS_SUSPICION` at EUR 3,500 under `TRGS-519`, requests `RETAKE_PHOTO` for glare, omits already captured `photo_roof_tile_closeup` plus requests `roof_build_year`.

### Sample 3 (Row 10): Source Conflict + Heat Pump Clearance (`HEAT_PUMP_CLEARANCE_OR_TANK`)

- **Input**:
  ```json
  {"trades_in_scope": ["HEAT_PUMP", "WALLBOX"], "captured_slots": ["photo_heating_system", "photo_wallbox_location"], "available_slots": ["photos_meter_cabinet", "photo_heating_system", "photo_heat_pump_location", "photo_wallbox_location", "photo_access_path"], "photo_check": {"blur_ok": true, "glare_ok": true, "brightness_ok": true, "visual_tag": "heating_room_gas_boiler_with_tank"}, "field_note": "Homeowner claims they only have a small instantaneous under-sink heater for hot water. WP geplant, Abstand zum Nachbarn 2,5 m, access width 0,6 m."}
  ```
- **Output**:
  ```json
  {"assigned_slot": "photo_heating_system", "photo_action": "ACCEPT", "hazards": [{"code": "HEAT_PUMP_CLEARANCE_OR_TANK", "rule": "TA-LAERM", "risk_eur": 1800, "reason": "Neighbor distance 2.5 m under 3 m minimum and access width 0.6 m under 0.8 m for planned heat pump"}], "source_conflict": {"has_conflict": true, "detail": "Homeowner claims an instantaneous under-sink heater, but visual_tag shows a gas boiler with tank"}, "missing_slots": ["photo_heat_pump_location", "photo_access_path"], "spoken_prompt": "Confirm the actual hot water setup and photograph the planned heat pump location and access path."}
  ```
- **Review**: Pass. Detects `source_conflict` plus `HEAT_PUMP_CLEARANCE_OR_TANK` at EUR 1,800 under `TA-LAERM` with 15-word prompt.

### Sample 4 (Row 33): Sealed HAK Cover (`ASK_MAIN_FUSE_RATING`)

- **Input**:
  ```json
  {"trades_in_scope": ["PV", "BATTERY"], "captured_slots": ["photos_meter_cabinet"], "available_slots": ["photos_meter_cabinet", "photo_house_connection_box", "photo_equipotential_bonding", "photos_roof_surfaces", "photo_roof_tile_closeup", "roof_build_year"], "photo_check": {"blur_ok": true, "glare_ok": true, "brightness_ok": true, "visual_tag": "closed_cover on house_connection_box, sealed"}, "field_note": "Homeowner says the HAK cover is sealed by the utility and must not be opened."}
  ```
- **Output**:
  ```json
  {"assigned_slot": "photo_house_connection_box", "photo_action": "ASK_MAIN_FUSE_RATING", "hazards": [], "source_conflict": {"has_conflict": false, "detail": null}, "missing_slots": [], "spoken_prompt": "The house connection box cover is sealed, so ask the homeowner for the main fuse rating instead."}
  ```
- **Review**: Pass. Follows sealed cover rule with `ASK_MAIN_FUSE_RATING` and 16-word prompt.

### Sample 5 (Row 54): Unsealed HAK Cover + Neozed Fuses (`OPEN_COVER_AND_RETAKE`, `METER_CABINET_REPLACEMENT`)

- **Input**:
  ```json
  {"trades_in_scope": ["BATTERY", "WALLBOX"], "captured_slots": ["photo_wallbox_location", "photo_house_connection_box"], "available_slots": ["photo_house_connection_box", "photo_equipotential_bonding", "photo_wallbox_location", "photos_meter_cabinet", "photos_roof_surfaces"], "photo_check": {"blur_ok": true, "glare_ok": true, "brightness_ok": true, "visual_tag": "closed_cover on house_connection_box, unsealed, Neozed fuses, no SLS present"}, "field_note": "HAK zu, Siegel fehlt. Neozed im ZSK, SLS nicht vorhanden. BWWP im Keller, PAS vorhanden."}
  ```
- **Output**:
  ```json
  {"assigned_slot": "photo_house_connection_box", "photo_action": "OPEN_COVER_AND_RETAKE", "hazards": [{"code": "METER_CABINET_REPLACEMENT", "rule": "VDE-AR-N-4100", "risk_eur": 2500, "reason": "Neozed screw fuses and missing SLS switch in the house connection box"}], "source_conflict": {"has_conflict": false, "detail": null}, "missing_slots": ["photo_equipotential_bonding"], "spoken_prompt": "Open the unsealed HAK cover, retake the photo, then photograph the equipotential bonding."}
  ```
- **Review**: Pass. Applies `OPEN_COVER_AND_RETAKE` for unsealed cover plus `METER_CABINET_REPLACEMENT` at EUR 2,500 under `VDE-AR-N-4100` with `photo_equipotential_bonding` in `missing_slots`.
