# Changelog

## 1.0.0 — 2026-12-19

- 首发中文去 AI 味技能与多端插件（兼容 Claude Code、Cursor、Codex、GitHub CLI、pi 及通用 Agent）。
- 参考 `blader/humanizer` 架构，建立面向中文写作的 **26 类 AI 味诊断与改写模式**（A–F 六大类）。
- 内置自然中文节奏参考基线 `data/baseline.json` 与零外部依赖的命令行体检脚本 `scripts/check_ai_flavor.mjs`。
- 新增包结构校验脚本 `scripts/validate-package.py` 与中文回归测试集 `tests/edits.md`。
