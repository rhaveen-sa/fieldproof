#!/usr/bin/env python3
"""Verify a Reonic site-visit challenge data pack for FieldProof AI.

Usage:
    uv run python scripts/verify_reonic_pack.py [PATH]
    REONIC_DATA_DIR=/path/to/reonic-challenge uv run python scripts/verify_reonic_pack.py
    uv run python scripts/verify_reonic_pack.py --json
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from collections import Counter
from dataclasses import asdict, dataclass
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from pydantic import ValidationError

from backend.app.services.checklist_engine import (
    build_empty_filled_items,
    collect_active_items,
    load_schema_from_dir,
)
from contracts.schemas import ChecklistSchema, ItemStatus, ItemType, TradeType

IMAGE_EXTENSIONS = {
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".heic",
    ".heif",
    ".bmp",
    ".tif",
    ".tiff",
    ".gif",
}
TRANSCRIPT_EXTENSIONS = {
    ".json",
    ".jsonl",
    ".txt",
    ".md",
    ".vtt",
    ".srt",
    ".csv",
    ".tsv",
    ".yaml",
    ".yml",
    ".mp3",
    ".wav",
    ".m4a",
    ".ogg",
    ".webm",
}
ARCHIVE_SUFFIXES = (".zip", ".tar.gz", ".tgz", ".tar.bz2", ".tar.xz", ".tar")


@dataclass
class PackVerificationReport:
    pack_dir: str
    schema_file: str
    schema_id: str
    schema_version: str
    schema_title: str
    is_sample_pack: bool
    blocks_count: int
    segments_count: int
    items_count: int
    image_slots_count: int
    signature_slots_count: int
    conditional_items_count: int
    item_type_counts: dict[str, int]
    image_slot_ids: list[str]
    images_dir_exists: bool
    photos_count: int
    transcripts_dir_exists: bool
    transcripts_count: int
    extra_top_level_dirs: list[str]
    env_line: str
    warnings: list[str]


def _is_hidden_or_resource_fork(path: Path) -> bool:
    return any(part.startswith(".") for part in path.parts)


def _find_schema_file(directory: Path) -> Path | None:
    for candidate in (
        directory / "checklist" / "schema.json",
        directory / "checklist" / "checklist.example.en.json",
        directory / "data_reonic_big_hack" / "checklist.example.en.json",
        directory / "checklist.example.en.json",
        directory / "schema.json",
    ):
        if candidate.is_file():
            return candidate
    return None


def _resolve_pack_root(directory: Path) -> Path:
    """Resolve nested single-folder archives (e.g. reonic-challenge/reonic-challenge)."""
    if _find_schema_file(directory) is not None:
        return directory
    if directory.is_dir():
        subdirs = [
            child
            for child in sorted(directory.iterdir())
            if child.is_dir() and not child.name.startswith(".") and child.name != "__MACOSX"
        ]
        for subdir in subdirs:
            if _find_schema_file(subdir) is not None:
                return subdir
    return directory


def _read_dotenv_var(var_name: str) -> str | None:
    env_path = REPO_ROOT / ".env"
    if not env_path.is_file():
        return None
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        if key.strip() == var_name:
            cleaned = value.strip().strip('"').strip("'")
            return cleaned or None
    return None


def _resolve_user_path(raw: str) -> Path:
    expanded = Path(os.path.expanduser(raw))
    if expanded.is_absolute():
        return expanded.resolve()
    cwd_candidate = (Path.cwd() / expanded).resolve()
    if cwd_candidate.exists():
        return cwd_candidate
    return (REPO_ROOT / expanded).resolve()


def _is_archive(path: Path) -> bool:
    lower = path.name.lower()
    return path.is_file() and any(lower.endswith(suffix) for suffix in ARCHIVE_SUFFIXES)


def discover_drop_locations() -> tuple[list[Path], list[Path]]:
    """Scan common local drop locations for unpacked dirs and archives."""
    found_dirs: list[Path] = []
    found_archives: list[Path] = []
    seen: set[Path] = set()

    search_roots: list[Path] = []
    data_dir = REPO_ROOT / "data"
    if data_dir.is_dir():
        search_roots.append(data_dir / "reonic-challenge")
        search_roots.extend(
            sorted(
                p
                for p in data_dir.glob("reonic-challenge*")
                if p.name != "sample-reonic-challenge"
            )
        )

    for base in (Path.home() / "Downloads", Path.home() / "Desktop"):
        if base.is_dir():
            search_roots.append(base / "reonic-challenge")
            search_roots.extend(sorted(base.glob("reonic-challenge*")))
            search_roots.extend(sorted(base.glob("Reonic*")))

    for candidate in search_roots:
        if not candidate.exists():
            continue
        resolved = candidate.resolve()
        if resolved in seen:
            continue
        seen.add(resolved)
        if resolved.is_dir():
            found_dirs.append(_resolve_pack_root(resolved))
        elif _is_archive(resolved):
            found_archives.append(resolved)

    # Prefer directories that actually contain a schema.json.
    found_dirs.sort(key=lambda p: (0 if _find_schema_file(p) is not None else 1, str(p)))
    return found_dirs, found_archives


def select_target_dir(cli_path: str | None) -> tuple[Path | None, str, list[Path]]:
    """Choose the data pack directory using CLI arg, REONIC_DATA_DIR, or local scans."""
    found_dirs, found_archives = discover_drop_locations()

    if cli_path:
        resolved = _resolve_user_path(cli_path)
        if _is_archive(resolved):
            return None, f"CLI argument points to an archive, not an unpacked directory: {resolved}", [resolved]
        if not resolved.exists():
            return None, f"CLI path does not exist: {resolved}", found_archives
        return _resolve_pack_root(resolved), "cli", found_archives

    env_val = os.environ.get("REONIC_DATA_DIR", "").strip()
    if env_val:
        resolved = _resolve_user_path(env_val)
        if resolved.is_dir():
            return _resolve_pack_root(resolved), "env:REONIC_DATA_DIR", found_archives
        return (
            None,
            f"REONIC_DATA_DIR is set to '{env_val}' ({resolved}) which does not exist.",
            found_archives,
        )

    if found_dirs:
        return found_dirs[0], "auto-scan", found_archives

    dotenv_val = _read_dotenv_var("REONIC_DATA_DIR")
    if dotenv_val:
        resolved = _resolve_user_path(dotenv_val)
        if resolved.is_dir():
            return _resolve_pack_root(resolved), ".env:REONIC_DATA_DIR", found_archives

    return None, "No Reonic data pack found in REONIC_DATA_DIR, data/reonic-challenge, or ~/Downloads/reonic-challenge*.", found_archives


def _count_files(directory: Path, allowed_extensions: set[str]) -> tuple[int, int]:
    """Return (matching_files_count, other_files_count) recursively under directory."""
    if not directory.is_dir():
        return 0, 0
    matching = 0
    other = 0
    for path in directory.rglob("*"):
        if not path.is_file():
            continue
        rel = path.relative_to(directory)
        if _is_hidden_or_resource_fork(rel):
            continue
        if path.suffix.lower() in allowed_extensions:
            matching += 1
        else:
            other += 1
    return matching, other


def _format_env_value(pack_dir: Path) -> str:
    resolved = pack_dir.resolve()
    try:
        rel = resolved.relative_to(REPO_ROOT.resolve())
        return rel.as_posix()
    except ValueError:
        return str(resolved)


def verify_pack(pack_dir: Path) -> PackVerificationReport:
    """Validate schema loading, engine compatibility, images and transcripts."""
    schema_file = _find_schema_file(pack_dir)
    if schema_file is None:
        raise FileNotFoundError(
            f"No checklist/schema.json or schema.json found under {pack_dir}"
        )

    schema: ChecklistSchema = load_schema_from_dir(pack_dir)

    blocks_count = len(schema.blocks)
    segments_count = sum(len(block.segments) for block in schema.blocks)
    all_items = [
        item
        for block in schema.blocks
        for segment in block.segments
        for item in segment.items
    ]
    items_count = len(all_items)

    if blocks_count == 0 or items_count == 0:
        raise ValueError(
            f"Loaded schema '{schema.schema_id}' is empty "
            f"(blocks={blocks_count}, items={items_count})."
        )

    type_counter = Counter(item.type.value for item in all_items)
    image_slot_ids = [item.id for item in all_items if item.type == ItemType.IMAGE]
    signature_slots = [item.id for item in all_items if item.type == ItemType.SIGNATURE]
    conditional_items_count = sum(1 for item in all_items if item.show_if)

    # Smoke-test checklist_engine dynamic evaluation across all trades.
    all_trades = list(TradeType)
    active_all_trades = collect_active_items(schema, all_trades, {})
    empty_items = build_empty_filled_items(schema, all_trades, {})
    for sig_id in signature_slots:
        if sig_id in empty_items:
            sig_item = empty_items[sig_id]
            if sig_item.value is not None or sig_item.status != ItemStatus.NEEDS_HUMAN:
                raise AssertionError(
                    f"Signature item '{sig_id}' must remain value=None and status=needs_human."
                )

    warnings: list[str] = []
    if not active_all_trades:
        warnings.append("collect_active_items returned 0 items with all trades enabled.")

    # Detect Reonic native parts[] adapter gaps (Radio/Checkbox options, Image multi-part slots).
    raw_schema = json.loads(schema_file.read_text(encoding="utf-8"))
    raw_items = [
        raw_it
        for raw_b in raw_schema.get("blocks") or raw_schema.get("sections") or []
        for raw_s in raw_b.get("segments") or raw_b.get("groups") or []
        for raw_it in raw_s.get("items") or raw_s.get("fields") or []
    ]
    raw_by_id = {str(it.get("id")): it for it in raw_items if it.get("id") is not None}
    empty_option_choices = [
        item.id
        for item in all_items
        if item.type in {ItemType.RADIO, ItemType.CHECKBOX}
        and not item.options
        and raw_by_id.get(item.id, {}).get("parts")
    ]
    if empty_option_choices:
        warnings.append(
            f"Schema adapter gap: {len(empty_option_choices)} Radio/Checkbox item(s) have "
            "`parts[]` in raw JSON but parsed with empty `options` in checklist_engine."
        )
    raw_image_parts = sum(
        len(it.get("parts") or []) for it in raw_items if str(it.get("type", "")).lower() == "image"
    )
    if raw_image_parts > len(image_slot_ids):
        warnings.append(
            f"Multi-part Image items detected: {len(image_slot_ids)} Image items expand to "
            f"{raw_image_parts} distinct `parts[]` upload slots in raw JSON."
        )
    raw_req_images = sum(
        1
        for it in raw_items
        if str(it.get("type", "")).lower() == "image"
        and any(bool(p.get("required")) for p in it.get("parts") or [])
    )
    parsed_req_images = sum(
        1 for item in all_items if item.type == ItemType.IMAGE and item.required
    )
    if raw_req_images > parsed_req_images:
        warnings.append(
            f"Image `required` lives on `parts[]` ({raw_req_images} required in raw JSON vs "
            f"{parsed_req_images} parsed as required=True)."
        )

    images_dir = pack_dir / "images"
    if not images_dir.is_dir() and (pack_dir / "Hackathon Images").is_dir():
        images_dir = pack_dir / "Hackathon Images"
    images_dir_exists = images_dir.is_dir()
    photos_count, other_image_files = _count_files(images_dir, IMAGE_EXTENSIONS)
    if not images_dir_exists:
        warnings.append("images/ directory not found in data pack.")
    elif photos_count == 0:
        warnings.append("images/ directory exists but contains 0 recognized image files.")
    if other_image_files:
        warnings.append(f"images/ also contains {other_image_files} non-image file(s).")

    transcripts_dir = pack_dir / "transcripts"
    transcripts_dir_exists = transcripts_dir.is_dir()
    transcripts_count, other_transcript_files = _count_files(
        transcripts_dir, TRANSCRIPT_EXTENSIONS
    )
    if not transcripts_dir_exists:
        warnings.append(
            "transcripts/ directory not found (expected for sample-reonic-challenge; verify for full Reonic pack)."
        )
    elif transcripts_count == 0:
        warnings.append("transcripts/ directory exists but contains 0 recognized transcript files.")
    if other_transcript_files:
        warnings.append(
            f"transcripts/ also contains {other_transcript_files} unrecognized file(s)."
        )

    known_dirs = {"checklist", "images", "transcripts", "_archives", "__pycache__", "__MACOSX"}
    extra_dirs = sorted(
        child.name
        for child in pack_dir.iterdir()
        if child.is_dir() and not child.name.startswith(".") and child.name not in known_dirs
    )

    is_sample = pack_dir.resolve() == (REPO_ROOT / "data" / "sample-reonic-challenge").resolve()
    env_line = f"REONIC_DATA_DIR={_format_env_value(pack_dir)}"

    return PackVerificationReport(
        pack_dir=str(pack_dir.resolve()),
        schema_file=str(schema_file.resolve()),
        schema_id=schema.schema_id,
        schema_version=schema.version,
        schema_title=schema.title,
        is_sample_pack=is_sample,
        blocks_count=blocks_count,
        segments_count=segments_count,
        items_count=items_count,
        image_slots_count=len(image_slot_ids),
        signature_slots_count=len(signature_slots),
        conditional_items_count=conditional_items_count,
        item_type_counts=dict(sorted(type_counter.items())),
        image_slot_ids=image_slot_ids,
        images_dir_exists=images_dir_exists,
        photos_count=photos_count,
        transcripts_dir_exists=transcripts_dir_exists,
        transcripts_count=transcripts_count,
        extra_top_level_dirs=extra_dirs,
        env_line=env_line,
        warnings=warnings,
    )


def _print_human_report(report: PackVerificationReport, source: str) -> None:
    pack_label = "SAMPLE PACK" if report.is_sample_pack else "REONIC DATA PACK"
    print(f"[OK] Verified {pack_label} (source: {source})")
    print(f"  Path:         {report.pack_dir}")
    print(f"  Schema file:  {report.schema_file}")
    print(
        f"  Schema meta:  id={report.schema_id} | version={report.schema_version} | title={report.schema_title}"
    )
    print(
        f"  Structure:    {report.blocks_count} blocks | "
        f"{report.segments_count} segments | "
        f"{report.items_count} items | "
        f"{report.image_slots_count} image slots"
    )
    type_summary = ", ".join(f"{k}={v}" for k, v in report.item_type_counts.items())
    print(
        f"  Item types:   {type_summary} "
        f"(conditional show_if={report.conditional_items_count})"
    )
    if report.image_slot_ids:
        print(f"  Image slots:  {', '.join(report.image_slot_ids)}")
    images_status = "present" if report.images_dir_exists else "missing"
    transcripts_status = "present" if report.transcripts_dir_exists else "missing"
    print(f"  Photos:       {report.photos_count} in images/ ({images_status})")
    print(
        f"  Transcripts:  {report.transcripts_count} in transcripts/ ({transcripts_status})"
    )
    if report.extra_top_level_dirs:
        print(f"  Extra dirs:   {', '.join(report.extra_top_level_dirs)}")
    if report.warnings:
        print("  Notes:")
        for warning in report.warnings:
            print(f"    - {warning}")
    print()
    print("# Ready-to-paste .env line:")
    print(report.env_line)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Validate a Reonic starter pack against FieldProof's dynamic checklist engine."
    )
    parser.add_argument(
        "path",
        nargs="?",
        default=None,
        help="Optional path to Reonic data directory (overrides REONIC_DATA_DIR and auto-scan).",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        dest="as_json",
        help="Output verification summary as JSON.",
    )
    args = parser.parse_args(argv)

    target_dir, source_or_err, found_archives = select_target_dir(args.path)
    if target_dir is None:
        print(f"[MISSING] {source_or_err}", file=sys.stderr)
        if found_archives:
            print("Found archive(s) that may need extracting first:", file=sys.stderr)
            for archive in found_archives:
                print(f"  - {archive}", file=sys.stderr)
            print(
                f"Tip: unzip \"{found_archives[0]}\" -d \"{REPO_ROOT / 'data' / 'reonic-challenge'}\"",
                file=sys.stderr,
            )
        sample_dir = REPO_ROOT / "data" / "sample-reonic-challenge"
        if sample_dir.is_dir():
            print(
                "Tip: To verify the built-in mock pack, run: "
                "uv run python scripts/verify_reonic_pack.py data/sample-reonic-challenge",
                file=sys.stderr,
            )
        return 1

    try:
        report = verify_pack(target_dir)
    except (FileNotFoundError, ValueError, AssertionError, OSError, ValidationError) as exc:
        print(f"[ERROR] Failed to verify Reonic data pack at {target_dir}: {exc}", file=sys.stderr)
        return 1

    if args.as_json:
        print(json.dumps(asdict(report), indent=2))
    else:
        _print_human_report(report, source_or_err)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
