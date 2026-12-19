#!/usr/bin/env python3
"""Validate humanizer-zh package manifests, SKILL.md sync, and baseline schema."""

import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
errors = []


def check(cond, msg):
    if not cond:
        errors.append(msg)


required_files = [
    "SKILL.md",
    "skills/humanizer-zh/SKILL.md",
    "README.md",
    "AGENTS.md",
    "CHANGELOG.md",
    "LICENSE",
    ".gitattributes",
    ".gitignore",
    "package.json",
    ".claude-plugin/plugin.json",
    ".claude-plugin/marketplace.json",
    ".cursor-plugin/plugin.json",
    ".codex-plugin/plugin.json",
    ".agents/plugins/marketplace.json",
    "agents/openai.yaml",
    "data/baseline.json",
    "references/ai-patterns-zh.md",
    "scripts/check_ai_flavor.mjs",
    "scripts/validate-package.py",
    "tests/edits.md",
]
for rel in required_files:
    check((ROOT / rel).is_file(), f"Missing required file: {rel}")

root_skill = (ROOT / "SKILL.md").read_text(encoding="utf-8")
copy_skill = (ROOT / "skills/humanizer-zh/SKILL.md").read_text(encoding="utf-8")
check(root_skill == copy_skill, "skills/humanizer-zh/SKILL.md is out of sync with root SKILL.md")

m = re.match(r"^---\n(.*?)\n---\n", root_skill, re.S)
check(m is not None, "SKILL.md missing YAML frontmatter")
if m:
    fm = m.group(1)
    check("name: humanizer-zh" in fm, "SKILL.md frontmatter must declare name: humanizer-zh")
    ver_m = re.search(r'version:\s*"([^"]+)"', fm)
    check(ver_m is not None, "SKILL.md frontmatter missing metadata.version")
    skill_version = ver_m.group(1) if ver_m else None
else:
    skill_version = None

json_files = [
    "package.json",
    ".claude-plugin/plugin.json",
    ".claude-plugin/marketplace.json",
    ".cursor-plugin/plugin.json",
    ".codex-plugin/plugin.json",
    ".agents/plugins/marketplace.json",
    "data/baseline.json",
]
for jf in json_files:
    p = ROOT / jf
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
    except Exception as e:
        errors.append(f"Invalid JSON in {jf}: {e}")
        continue
    if jf == "package.json":
        check("version" not in data, "package.json should not include version (pi installs from git)")
        check(data.get("pi", {}).get("skills") == ["./"], "package.json pi.skills must be ['./']")
    if jf in (".claude-plugin/plugin.json", ".cursor-plugin/plugin.json", ".codex-plugin/plugin.json"):
        check(data.get("name") == "humanizer-zh", f"{jf} name must be humanizer-zh")
        if skill_version:
            check(data.get("version") == skill_version, f"{jf} version ({data.get('version')}) != SKILL.md ({skill_version})")
    if jf == "data/baseline.json":
        sl = data.get("sentence_length", {})
        check(sl.get("mean_cjk", 0) > 0 and sl.get("cv", 0) > 0, "data/baseline.json missing valid sentence_length metrics")

if errors:
    print("Package validation FAILED:")
    for e in errors:
        print(f"  - {e}")
    sys.exit(1)

print(f"Package validation PASSED (version {skill_version}, {len(required_files)} required files verified).")
