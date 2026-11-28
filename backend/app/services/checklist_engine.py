"""Dynamic Reonic checklist engine supporting any Block -> Segment -> Item schema.json."""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

from pydantic import ValidationError

from contracts.schemas import (
    ChecklistBlock,
    ChecklistItem,
    ChecklistPart,
    ChecklistSchema,
    ChecklistSegment,
    FilledChecklistItem,
    ItemStatus,
    ItemType,
    ShowIfCondition,
    TradeType,
    TranscriptSegment,
)


def _normalize_item_type(raw_type: str) -> ItemType:
    cleaned = raw_type.strip().lower().replace("_", "").replace("-", "").replace(" ", "")
    mapping = {
        "title": ItemType.TITLE,
        "heading": ItemType.TITLE,
        "description": ItemType.DESCRIPTION,
        "hint": ItemType.DESCRIPTION,
        "plannedlayout": ItemType.DESCRIPTION,
        "datasheets": ItemType.DESCRIPTION,
        "componentlist": ItemType.DESCRIPTION,
        "circuitplan": ItemType.DESCRIPTION,
        "radio": ItemType.RADIO,
        "singleselect": ItemType.RADIO,
        "select": ItemType.RADIO,
        "checkbox": ItemType.CHECKBOX,
        "multiselect": ItemType.CHECKBOX,
        "freetext": ItemType.FREETEXT,
        "text": ItemType.FREETEXT,
        "textarea": ItemType.FREETEXT,
        "number": ItemType.FREETEXT,
        "image": ItemType.IMAGE,
        "photo": ItemType.IMAGE,
        "images": ItemType.IMAGE,
        "signature": ItemType.SIGNATURE,
    }
    return mapping.get(cleaned, ItemType.FREETEXT)


def _normalize_conditions(
    raw: Any,
    part_label_by_id: dict[str, str] | None = None,
) -> list[ShowIfCondition]:
    if not raw:
        return []
    if isinstance(raw, list):
        out: list[ShowIfCondition] = []
        for entry in raw:
            if isinstance(entry, ShowIfCondition):
                out.append(entry)
            elif isinstance(entry, dict):
                out.extend(_normalize_conditions(entry, part_label_by_id))
        return out
    if isinstance(raw, dict):
        # Native Reonic conditionalAction: {action: "show"|"hide", condition: {type: "partFilled", filled, itemId, partId}}
        if "condition" in raw and isinstance(raw["condition"], dict):
            cond = raw["condition"]
            action = "hide" if str(raw.get("action", "show")).lower() == "hide" else "show"
            part_id = cond.get("partId") or cond.get("part_id")
            item_id = cond.get("itemId") or cond.get("item_id")
            part_label = (part_label_by_id or {}).get(str(part_id)) if part_id else None
            return [
                ShowIfCondition(
                    item_id=str(item_id) if item_id is not None else None,
                    part_id=str(part_id) if part_id is not None else None,
                    part_label=part_label,
                    filled=bool(cond.get("filled", True)),
                    action=action,
                )
            ]

        # Adapt common external Reonic show_if shapes (e.g. {"field": "...", "equals": "..."})
        adapted: dict[str, Any] = {}
        if "trade_in" in raw:
            adapted["trade_in"] = raw["trade_in"]
        if "item_id" in raw or "field" in raw or "itemId" in raw:
            adapted["item_id"] = raw.get("item_id") or raw.get("field") or raw.get("itemId")
        if "equals" in raw or "value" in raw:
            adapted["equals"] = raw.get("equals", raw.get("value"))
        if "in_values" in raw or "in" in raw:
            adapted["in_values"] = raw.get("in_values") or raw.get("in")
        if "not_equals" in raw:
            adapted["not_equals"] = raw["not_equals"]
        if "part_id" in raw or "partId" in raw:
            pid = str(raw.get("part_id") or raw.get("partId"))
            adapted["part_id"] = pid
            if "part_label" in raw:
                adapted["part_label"] = raw["part_label"]
            elif part_label_by_id and pid in part_label_by_id:
                adapted["part_label"] = part_label_by_id[pid]
        if "filled" in raw:
            adapted["filled"] = bool(raw["filled"])
        if "action" in raw:
            adapted["action"] = "hide" if str(raw["action"]).lower() == "hide" else "show"
        return [ShowIfCondition.model_validate(adapted)]
    return []


def _parse_parts(raw_parts: list[Any], part_label_by_id: dict[str, str]) -> list[ChecklistPart]:
    parsed: list[ChecklistPart] = []
    for idx, p in enumerate(raw_parts):
        if not isinstance(p, dict):
            continue
        pid = str(p.get("id") or f"part_{idx}")
        label = str(p.get("text") or p.get("title") or p.get("label") or pid).strip()
        part_label_by_id[pid] = label
        parsed.append(
            ChecklistPart(
                id=pid,
                label=label,
                required=bool(p.get("required", False)),
                description=(str(p["description"]).strip() or None) if p.get("description") else None,
                max_attachments=int(p["maxAttachments"]) if p.get("maxAttachments") is not None else None,
                allowed_attachment_type=(
                    str(p["allowedAttachmentType"]) if p.get("allowedAttachmentType") else None
                ),
            )
        )
    return parsed


def load_schema_from_dict(raw: dict[str, Any]) -> ChecklistSchema:
    """Parse native FieldProof schema.json or adapt real Reonic checklist.types.ts JSON."""
    if "schema_id" in raw and "blocks" in raw:
        try:
            return ChecklistSchema.model_validate(raw)
        except ValidationError as exc:
            logging.getLogger(__name__).debug("Adapting non-native schema shape: %s", exc)

    raw_blocks = raw.get("blocks") or raw.get("sections") or []
    blocks: list[ChecklistBlock] = []
    part_label_by_id: dict[str, str] = {}

    for b_idx, b in enumerate(raw_blocks):
        block_conds = _normalize_conditions(
            b.get("show_if") or b.get("condition") or b.get("conditionalAction"),
            part_label_by_id,
        )
        segments: list[ChecklistSegment] = []
        raw_segments = b.get("segments") or b.get("groups") or []
        for s_idx, s in enumerate(raw_segments):
            seg_conds = _normalize_conditions(
                s.get("show_if") or s.get("condition") or s.get("conditionalAction"),
                part_label_by_id,
            )
            items: list[ChecklistItem] = []
            raw_items = s.get("items") or s.get("fields") or []
            for i_idx, it in enumerate(raw_items):
                raw_type = str(it.get("type") or "Freetext")
                item_type = _normalize_item_type(raw_type)
                item_id = str(it.get("id") or it.get("key") or f"item_{b_idx}_{s_idx}_{i_idx}")
                item_label = str(it.get("label") or it.get("title") or it.get("name") or "Field")
                item_desc = (str(it.get("description") or it.get("hint") or "").strip()) or None
                item_conds = _normalize_conditions(
                    it.get("show_if") or it.get("condition") or it.get("conditionalAction"),
                    part_label_by_id,
                )
                tags = list(it.get("tags") or [])
                if raw_type in {"PlannedLayout", "Datasheets", "ComponentList", "CircuitPlan"}:
                    tags.append(f"reonic_display:{raw_type}")
                if it.get("signingPersonType"):
                    tags.append(f"signer:{str(it['signingPersonType']).lower()}")

                raw_parts = it.get("parts") or []
                parsed_parts = _parse_parts(raw_parts, part_label_by_id)

                # Expand multi-part Reonic Image items into distinct upload slots (1 part = 1 upload task)
                if item_type == ItemType.IMAGE and len(parsed_parts) > 1:
                    for part in parsed_parts:
                        slot_label = (
                            part.label
                            if part.label.lower() == item_label.lower()
                            else f"{item_label}: {part.label}"
                        )
                        items.append(
                            ChecklistItem(
                                id=part.id,
                                label=slot_label,
                                type=ItemType.IMAGE,
                                description=part.description or item_desc,
                                options=[],
                                required=bool(it.get("required", False)) or part.required,
                                show_if=item_conds,
                                tags=[*tags, f"parent:{item_id}"],
                                parts=[part],
                            )
                        )
                    continue

                raw_options = it.get("options") or it.get("choices") or []
                norm_opts = [
                    opt["label"] if isinstance(opt, dict) and "label" in opt else str(opt)
                    for opt in raw_options
                ]
                if not norm_opts and item_type in {ItemType.RADIO, ItemType.CHECKBOX} and parsed_parts:
                    norm_opts = [p.label for p in parsed_parts if p.label]

                item_required = bool(it.get("required", False)) or any(p.required for p in parsed_parts)
                if item_type == ItemType.IMAGE and len(parsed_parts) == 1 and not item_desc:
                    item_desc = parsed_parts[0].description or parsed_parts[0].label

                items.append(
                    ChecklistItem(
                        id=item_id,
                        label=item_label,
                        type=item_type,
                        description=item_desc,
                        options=norm_opts,
                        required=item_required,
                        show_if=item_conds,
                        tags=tags,
                        parts=parsed_parts,
                    )
                )
            segments.append(
                ChecklistSegment(
                    id=str(s.get("id") or f"segment_{b_idx}_{s_idx}"),
                    title=str(s.get("title") or s.get("name") or f"Segment {s_idx + 1}"),
                    show_if=seg_conds,
                    items=items,
                )
            )
        blocks.append(
            ChecklistBlock(
                id=str(b.get("id") or f"block_{b_idx}"),
                title=str(b.get("title") or b.get("name") or f"Block {b_idx + 1}"),
                trade=b.get("trade"),
                show_if=block_conds,
                segments=segments,
            )
        )

    parent_type = raw.get("type")
    default_title = f"Reonic Site Visit Checklist ({parent_type})" if parent_type else "Reonic Site Visit Checklist"
    return ChecklistSchema(
        schema_id=str(raw.get("schema_id") or raw.get("id") or parent_type or "reonic-dynamic"),
        version=str(raw.get("version") or "1.0"),
        title=str(raw.get("title") or raw.get("name") or default_title),
        blocks=blocks,
    )


def load_schema_from_dir(data_dir: Path) -> ChecklistSchema:
    """Load checklist/schema.json or Reonic checklist.example.en.json from a data directory."""
    candidates = [
        data_dir / "checklist" / "schema.json",
        data_dir / "checklist" / "checklist.example.en.json",
        data_dir / "schema.json",
        data_dir / "checklist.example.en.json",
    ]
    for path in candidates:
        if path.exists():
            raw = json.loads(path.read_text(encoding="utf-8"))
            return load_schema_from_dict(raw)
    raise FileNotFoundError(f"No schema.json or checklist.example.en.json found under {data_dir}")


def load_reonic_transcript(path: Path) -> tuple[str, list[TranscriptSegment], list[TradeType]]:
    """Convert Reonic real transcript JSON into FieldProof TranscriptSegment list and inferred trades."""
    raw = json.loads(path.read_text(encoding="utf-8"))
    meeting_name = str(raw.get("meetingName") or path.stem)
    raw_segments = raw.get("segments") or []

    # Detect which speaker label is the energy consultant (defaults to Speaker 1)
    consultant_speaker = "Speaker 1"
    consultant_clues = ("energy consultant", "team lead", "my team does", "what we're doing today")
    for seg in raw_segments[:40]:
        text_low = str(seg.get("text") or "").lower()
        if any(clue in text_low for clue in consultant_clues):
            consultant_speaker = str(seg.get("speaker") or "Speaker 1")
            break

    segments: list[TranscriptSegment] = []
    for idx, seg in enumerate(raw_segments, start=1):
        sec = float(seg.get("timeSeconds") or 0.0)
        timestamp = f"{int(sec // 60):02d}:{int(sec % 60):02d}"
        raw_speaker = str(seg.get("speaker") or "Speaker 2")
        speaker = "consultant" if raw_speaker == consultant_speaker else "homeowner"
        text = str(seg.get("text") or "").strip()
        if not text:
            continue
        segments.append(
            TranscriptSegment(
                segment=idx,
                speaker=speaker,
                timestamp=timestamp,
                text=text,
            )
        )

    meeting_low = meeting_name.lower()
    transcript_sample = " ".join(seg.text.lower() for seg in segments[:120])
    trades: list[TradeType] = []
    if "pv" in meeting_low or "solar" in meeting_low:
        trades.append(TradeType.PV)
    if "battery" in meeting_low or "storage" in meeting_low:
        trades.append(TradeType.BATTERY)
    if "heat pump" in meeting_low or "heating" in meeting_low:
        trades.append(TradeType.HEAT_PUMP)
    if "wallbox" in meeting_low or "charger" in meeting_low:
        trades.append(TradeType.WALLBOX)
    if any(k in meeting_low or k in transcript_sample for k in ("hems", "smart energy management", "steuerbox", "control box")):
        trades.append(TradeType.HEMS)
    if any(k in meeting_low or k in transcript_sample for k in ("grid operator", "14a", "meter registration")):
        trades.append(TradeType.GRID_REGISTRATION)
    if not trades:
        trades = [TradeType.PV, TradeType.HEAT_PUMP]

    return meeting_name, segments, trades


def evaluate_conditions(
    conditions: list[ShowIfCondition],
    trades_in_scope: list[TradeType],
    current_values: dict[str, Any],
) -> bool:
    """Return True only when all show_if / Reonic conditionalAction conditions hold."""
    if not conditions:
        return True
    active_trades = {t.value for t in trades_in_scope}
    for cond in conditions:
        if cond.trade_in is not None and not (active_trades & set(cond.trade_in)):
            return False

        # Reonic conditionalAction: partFilled (show / hide)
        if cond.part_id is not None or cond.filled is not None:
            if cond.part_id and cond.part_id in current_values:
                val = current_values.get(cond.part_id)
                is_part_filled = bool(val)
            else:
                val = current_values.get(cond.item_id) if cond.item_id else None
                if isinstance(val, list):
                    is_part_filled = bool(
                        (cond.part_id and cond.part_id in val)
                        or (cond.part_label and cond.part_label in val)
                    )
                elif val is not None and val != "":
                    is_part_filled = bool(
                        (cond.part_id and val == cond.part_id)
                        or (cond.part_label and val == cond.part_label)
                    )
                else:
                    is_part_filled = False

            expected_filled = cond.filled if cond.filled is not None else True
            condition_holds = is_part_filled == expected_filled
            if cond.action == "show" and not condition_holds:
                return False
            if cond.action == "hide" and condition_holds:
                return False
            continue

        if cond.item_id is not None:
            val = current_values.get(cond.item_id)
            if cond.equals is not None and val != cond.equals:
                return False
            if cond.not_equals is not None and val == cond.not_equals:
                return False
            if cond.in_values is not None:
                if isinstance(val, list):
                    if not (set(val) & set(cond.in_values)):
                        return False
                elif val not in cond.in_values:
                    return False
    return True


def collect_active_items(
    schema: ChecklistSchema,
    trades_in_scope: list[TradeType],
    current_values: dict[str, Any] | None = None,
) -> list[tuple[ChecklistBlock, ChecklistSegment, ChecklistItem]]:
    """Evaluate Block -> Segment -> Item visibility rules dynamically (hidden items count as unfilled)."""
    raw_values = current_values or {}
    visible_values: dict[str, Any] = {}
    active: list[tuple[ChecklistBlock, ChecklistSegment, ChecklistItem]] = []

    for block in schema.blocks:
        if not evaluate_conditions(block.show_if, trades_in_scope, visible_values):
            continue
        for segment in block.segments:
            if not evaluate_conditions(segment.show_if, trades_in_scope, visible_values):
                continue
            for item in segment.items:
                if not evaluate_conditions(item.show_if, trades_in_scope, visible_values):
                    continue
                active.append((block, segment, item))
                if item.id in raw_values:
                    visible_values[item.id] = raw_values[item.id]
    return active


def list_image_slot_ids(
    schema: ChecklistSchema,
    trades_in_scope: list[TradeType],
    current_values: dict[str, Any] | None = None,
) -> list[str]:
    """Return active Image item IDs for slot assignment."""
    return [
        item.id
        for _, _, item in collect_active_items(schema, trades_in_scope, current_values)
        if item.type == ItemType.IMAGE
    ]


def list_fillable_slot_ids(
    schema: ChecklistSchema,
    trades_in_scope: list[TradeType],
    current_values: dict[str, Any] | None = None,
) -> list[str]:
    """Return active non-decorative slot IDs (excludes Title, Description and Signature)."""
    excluded = {ItemType.TITLE, ItemType.DESCRIPTION, ItemType.SIGNATURE}
    return [
        item.id
        for _, _, item in collect_active_items(schema, trades_in_scope, current_values)
        if item.type not in excluded
    ]


def build_empty_filled_items(
    schema: ChecklistSchema,
    trades_in_scope: list[TradeType],
    current_values: dict[str, Any] | None = None,
) -> dict[str, FilledChecklistItem]:
    """Initialize every active item respecting all 7 Reonic item types."""
    items: dict[str, FilledChecklistItem] = {}
    for block, segment, item in collect_active_items(schema, trades_in_scope, current_values):
        if item.type in {ItemType.TITLE, ItemType.DESCRIPTION}:
            items[item.id] = FilledChecklistItem(
                item_id=item.id,
                label=item.label,
                type=item.type,
                block_id=block.id,
                segment_id=segment.id,
                value=item.description or item.label,
                status=ItemStatus.UNTOUCHED,
            )
        elif item.type == ItemType.SIGNATURE:
            items[item.id] = FilledChecklistItem(
                item_id=item.id,
                label=item.label,
                type=item.type,
                block_id=block.id,
                segment_id=segment.id,
                value=None,
                status=ItemStatus.NEEDS_HUMAN,
                note="Human signature required. Never auto-filled by AI.",
                customer_question="Please review the checklist summary and sign below.",
            )
        else:
            default_val: Any = [] if item.type in {ItemType.IMAGE, ItemType.CHECKBOX} else None
            items[item.id] = FilledChecklistItem(
                item_id=item.id,
                label=item.label,
                type=item.type,
                block_id=block.id,
                segment_id=segment.id,
                value=default_val,
                status=ItemStatus.MISSING,
            )
    return items


def compute_readiness_metrics(items: dict[str, FilledChecklistItem]) -> dict[str, int]:
    """Compute Site Readiness percentage (0-100) and status counts across fillable items."""
    fillable = [
        it
        for it in items.values()
        if it.type not in {ItemType.TITLE, ItemType.DESCRIPTION}
    ]
    total = len(fillable)
    filled = sum(1 for it in fillable if it.status == ItemStatus.FILLED)
    missing = sum(1 for it in fillable if it.status == ItemStatus.MISSING)
    conflict = sum(1 for it in fillable if it.status == ItemStatus.CONFLICT)
    needs_human = sum(1 for it in fillable if it.status == ItemStatus.NEEDS_HUMAN)

    score = round((filled / total) * 100) if total > 0 else 100
    # Penalize unresolved conflicts so readiness visibly reflects blocking issues.
    score = max(0, min(100, score - conflict * 10))
    return {
        "readiness_score": score,
        "total_active_items": total,
        "filled_count": filled,
        "missing_count": missing,
        "conflict_count": conflict,
        "needs_human_count": needs_human,
    }
