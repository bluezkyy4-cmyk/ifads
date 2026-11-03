#!/usr/bin/env python3
"""Read-only validation of agent definitions and Proposal source readiness.

Does not spawn agents, certify human review, export DOCX or mutate task status.
Checks support the Coordinator's workflow; they do not enforce runtime isolation.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import re
import tomllib
from urllib.parse import unquote, urlsplit

from sync_agents import ROLES, adapter_drift


ROLE_HEADINGS = (
    "## หน้าที่", "## ข้อมูลรับเข้า", "## ผลลัพธ์",
    "## ขอบเขตการแก้ไข", "## การส่งต่องาน", "## เกณฑ์เสร็จงาน",
)
PROPOSAL_NAME = re.compile(r"I-FADs_Proposal_v([0-9]+(?:_[0-9]+)*)\.docx\Z")
LOCAL_LINK = re.compile(r"(?<!!)\[[^\]\n]*\]\((<[^>\n]+>|[^\s)]+)(?:\s+\"[^\"]*\")?\)")


def proposal_version(filename: str) -> tuple[int, ...] | None:
    """Recognize only deliverable filenames, never Word locks or QA snapshots."""
    match = PROPOSAL_NAME.fullmatch(filename)
    return tuple(int(part) for part in match[1].split("_")) if match else None


def latest_proposal(directory: Path) -> Path | None:
    candidates = [(proposal_version(p.name), p) for p in directory.iterdir() if p.is_file()]
    candidates = [(v, p) for v, p in candidates if v is not None]
    return max(candidates, key=lambda item: (item[0], item[1].name))[1] if candidates else None


def next_proposal_path(directory: Path) -> Path:
    """Suggest the next major filename; this does not reserve or create it."""
    latest = latest_proposal(directory)
    major = proposal_version(latest.name)[0] + 1 if latest else 1
    return directory / f"I-FADs_Proposal_v{major}.docx"


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def source_readiness(source: Path, expected_sha256: str, *, saved_source_confirmed: bool) -> list[str]:
    """Fail closed for unconfirmed saves, missing sources, hash drift or Word locks.

    Word may replace the first two characters with '~$' or prepend '~$'. A lock
    is a conservative blocker, not proof of unsaved edits. Never delete it here.
    Recheck immediately before writing a new output: this is not an atomic lock.
    """
    blockers = []
    if not saved_source_confirmed:
        blockers.append("waiting_source: saved source has not been confirmed")
    if not source.is_file():
        return blockers + ["waiting_source: source file is missing"]
    if not re.fullmatch(r"[0-9a-fA-F]{64}", expected_sha256):
        blockers.append("waiting_source: valid baseline SHA-256 is required")
    elif sha256_file(source) != expected_sha256.lower():
        blockers.append("stale_source: source SHA-256 changed; review affected content again")
    lock_names = {"~$" + source.name, "~$" + source.name[2:]}
    for name in sorted(lock_names):
        if (source.parent / name).exists():
            blockers.append(f"waiting_source: Word lock exists: {name}")
    return blockers


def local_link_errors(path: Path) -> list[str]:
    errors = []
    # Ignore illustrative links inside fenced code blocks.
    body = re.sub(r"```.*?```", "", path.read_text(encoding="utf-8"), flags=re.S)
    for raw in LOCAL_LINK.findall(body):
        target = raw.strip("<>")
        if target.startswith("#"):
            continue
        parts = urlsplit(target)
        if parts.scheme or parts.netloc:
            continue
        target_path = unquote(parts.path)
        if not target_path:
            continue
        candidate = Path(target_path)
        if candidate.is_absolute():
            errors.append(f"Non-portable absolute Markdown link in {path.name}: {target}")
        elif not (path.parent / candidate).exists():
            errors.append(f"Broken local link in {path.name}: {target}")
    return errors


def validate(root: Path) -> list[str]:
    errors = adapter_drift(root)
    for role in ROLES:
        source = root / "agents" / f"{role}.md"
        if not source.is_file():
            continue
        lines = source.read_text(encoding="utf-8").splitlines()
        for heading in ROLE_HEADINGS:
            if heading not in lines:
                errors.append(f"Missing required heading in {source.name}: {heading}")
    adapter_dir = root / ".codex" / "agents"
    actual = {p.stem for p in adapter_dir.glob("*.toml")}
    if actual != set(ROLES):
        errors.append(f"Adapter role set mismatch: missing={sorted(set(ROLES)-actual)}, extra={sorted(actual-set(ROLES))}")
    for path in adapter_dir.glob("*.toml"):
        try:
            data = tomllib.loads(path.read_text(encoding="utf-8"))
        except (OSError, tomllib.TOMLDecodeError) as exc:
            errors.append(f"Invalid TOML {path.name}: {exc}")
            continue
        if set(data) != {"name", "description", "developer_instructions"}:
            errors.append(f"Unexpected adapter fields/overrides: {path.name}")
        for key in ("name", "description", "developer_instructions"):
            if not isinstance(data.get(key), str) or not data[key].strip():
                errors.append(f"Missing/non-text field {key}: {path.name}")
        if data.get("name") != path.stem:
            errors.append(f"Role name/filename mismatch: {path.name}")
    for relative in ("agents/FOLDER.md", "agents/README.md", "agents/WORKFLOW.md", "agents/TEMPLATES.md",
                     ".codex/FOLDER.md", ".codex/agents/FOLDER.md"):
        if not (root / relative).is_file():
            errors.append(f"Missing team document: {relative}")
    for path in sorted((root / "agents").glob("*.md")):
        errors.extend(local_link_errors(path))
    for path in (root / ".codex/FOLDER.md", root / ".codex/agents/FOLDER.md"):
        if path.is_file():
            errors.extend(local_link_errors(path))
    config = root / ".codex/config.toml"
    try:
        settings = tomllib.loads(config.read_text(encoding="utf-8")).get("agents", {})
        if settings.get("enabled") is not True:
            errors.append("Project config must enable agents")
        limit = settings.get("max_concurrent_threads_per_session")
        if type(limit) is not int or not 1 <= limit <= 3:
            errors.append("Project config must cap helper concurrency at an integer from 1 to 3")
    except (OSError, tomllib.TOMLDecodeError) as exc:
        errors.append(f"Invalid project config: {exc}")
    try:
        registry = json.loads((root / "agents/tasks.json").read_text(encoding="utf-8"))
        if not isinstance(registry, dict) or registry.get("schema_version") != 1 or not isinstance(registry.get("tasks"), list):
            errors.append("Task registry must be an object with schema_version=1 and tasks list")
    except (OSError, ValueError) as exc:
        errors.append(f"Invalid task registry: {exc}")
    return errors


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--source", type=Path, help="Optional Proposal source readiness check")
    parser.add_argument("--expected-sha256")
    parser.add_argument("--saved-source-confirmed", action="store_true")
    args = parser.parse_args()
    if args.source and not args.expected_sha256:
        parser.error("--source requires --expected-sha256")
    errors = validate(args.root.resolve())
    if args.source:
        errors.extend(source_readiness(args.source, args.expected_sha256, saved_source_confirmed=args.saved_source_confirmed))
    print("\n".join(errors) if errors else "PASS: agent configuration, source parity, links and registry structure")
    print("Runtime loading, actual review, DOCX export and visual QA are separate checks; not certified here.")
    return bool(errors)


if __name__ == "__main__":
    raise SystemExit(main())
