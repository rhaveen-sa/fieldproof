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
    ChecklistSchema,
    ChecklistSegment,
    FilledChecklistItem,
    ItemStatus,
    ItemType,
    ShowIfCondition,
    TradeType,
)


def _normalize_item_type(raw_type: str) -> ItemType:
    cleaned = raw_type.strip().lower().replace("_", "").replace("-", "").replace(" ", "")
    mapping = {
        "title": ItemType.TITLE,
        "heading": ItemType.TITLE,
        "description": ItemType.DESCRIPTION,
        "hint": ItemType.DESCRIPTION,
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


def _normalize_conditions(raw: Any) -> list[ShowIfCondition]:
    if not raw:
        return []
    if isinstance(raw, list):
        out: list[ShowIfCondition] = []
        for entry in raw:
            if isinstance(entry, ShowIfCondition):
                out.append(entry)
            elif isinstance(entry, dict):
                out.append(ShowIfCondition.model_validate(entry))
        return out
    if isinstance(raw, dict):
        # Adapt common external Reonic show_if shapes (e.g. {"field": "...", "equals": "..."})
        adapted: dict[str, Any] = {}
        if "trade_in" in raw:
            adapted["trade_in"] = raw["trade_in"]
        if "item_id" in raw or "field" in raw:
            adapted["item_id"] = raw.get("item_id") or raw.get("field")
        if "equals" in raw or "value" in raw:
            adapted["equals"] = raw.get("equals", raw.get("value"))
        if "in_values" in raw or "in" in raw:
            adapted["in_values"] = raw.get("in_values") or raw.get("in")
        if "not_equals" in raw:
            adapted["not_equals"] = raw["not_equals"]
        return [ShowIfCondition.model_validate(adapted)]
    return []


def load_schema_from_dict(raw: dict[str, Any]) -> ChecklistSchema:
    """Parse native FieldProof schema.json or adapt alternative Reonic starter shapes."""
    if "blocks" in raw:
        try:
            return ChecklistSchema.model_validate(raw)
        except ValidationError as exc:
            logging.getLogger(__name__).debug("Adapting non-native schema shape: %s", exc)

    raw_blocks = raw.get("blocks") or raw.get("sections") or []
    blocks: list[ChecklistBlock] = []
    for b_idx, b in enumerate(raw_blocks):
        segments: list[ChecklistSegment] = []
        raw_segments = b.get("segments") or b.get("groups") or []
        for s_idx, s in enumerate(raw_segments):
            items: list[ChecklistItem] = []
            raw_items = s.get("items") or s.get("fields") or []
            for i_idx, it in enumerate(raw_items):
                options = it.get("options") or it.get("choices") or []
                norm_opts = [
                    opt["label"] if isinstance(opt, dict) and "label" in opt else str(opt)
                    for opt in options
                ]
                items.append(
                    ChecklistItem(
                        id=str(it.get("id") or it.get("key") or f"item_{b_idx}_{s_idx}_{i_idx}"),
                        label=str(it.get("label") or it.get("title") or it.get("name") or "Field"),
                        type=_normalize_item_type(str(it.get("type") or "Freetext")),
                        description=it.get("description") or it.get("hint"),
                        options=norm_opts,
                        required=bool(it.get("required", False)),
                        show_if=_normalize_conditions(it.get("show_if") or it.get("condition")),
                        tags=list(it.get("tags") or []),
                    )
                )
            segments.append(
                ChecklistSegment(
                    id=str(s.get("id") or f"segment_{b_idx}_{s_idx}"),
                    title=str(s.get("title") or s.get("name") or f"Segment {s_idx + 1}"),
                    show_if=_normalize_conditions(s.get("show_if") or s.get("condition")),
                    items=items,
                )
            )
        blocks.append(
            ChecklistBlock(
                id=str(b.get("id") or f"block_{b_idx}"),
                title=str(b.get("title") or b.get("name") or f"Block {b_idx + 1}"),
                trade=b.get("trade"),
                show_if=_normalize_conditions(b.get("show_if") or b.get("condition")),
                segments=segments,
            )
        )

    return ChecklistSchema(
        schema_id=str(raw.get("schema_id") or raw.get("id") or "reonic-dynamic"),
        version=str(raw.get("version") or "1.0"),
        title=str(raw.get("title") or raw.get("name") or "Reonic Site Visit Checklist"),
        blocks=blocks,
    )


def load_schema_from_dir(data_dir: Path) -> ChecklistSchema:
    """Load checklist/schema.json from the configured Reonic data directory."""
    candidates = [
        data_dir / "checklist" / "schema.json",
        data_dir / "schema.json",
    ]
    for path in candidates:
        if path.exists():
            raw = json.loads(path.read_text(encoding="utf-8"))
            return load_schema_from_dict(raw)
    raise FileNotFoundError(f"No schema.json found under {data_dir}")


def evaluate_conditions(
    conditions: list[ShowIfCondition],
    trades_in_scope: list[TradeType],
    current_values: dict[str, Any],
) -> bool:
    """Return True only when all show_if conditions hold."""
    if not conditions:
        return True
    active_trades = {t.value for t in trades_in_scope}
    for cond in conditions:
        if cond.trade_in is not None and not (active_trades & set(cond.trade_in)):
            return False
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
    """Evaluate Block -> Segment -> Item visibility rules dynamically."""
    values = current_values or {}
    active: list[tuple[ChecklistBlock, ChecklistSegment, ChecklistItem]] = []

    for block in schema.blocks:
        if not evaluate_conditions(block.show_if, trades_in_scope, values):
            continue
        for segment in block.segments:
            if not evaluate_conditions(segment.show_if, trades_in_scope, values):
                continue
            for item in segment.items:
                if not evaluate_conditions(item.show_if, trades_in_scope, values):
                    continue
                active.append((block, segment, item))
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
