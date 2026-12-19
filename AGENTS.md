# Guide for agents

本文件说明如何维护和修改 `humanizer-zh`，而不破坏它的多端插件包结构或核心提示词。

## 仓库定位

`humanizer-zh` 是一个以 Markdown 为核心的中文写作去 AI 味 Agent Skill / Plugin。根目录的 `SKILL.md` 是所有 Agent 读取的核心提示词，项目无构建步骤。

请保持技能的可移植性，不要在 `SKILL.md` 中写入仅适用于某一个特定客户端的指令。

## 关键文件

- `SKILL.md`：单一事实源（Source of Truth），包含 YAML 元数据、中文改写原则、自然中文节奏参考与 26 类中文 AI 味模式（A–F 六大类）。
- `skills/humanizer-zh/SKILL.md`：供 GitHub CLI 等读取 `skills/<name>/SKILL.md` 的工具使用。修改根目录 `SKILL.md` 后，必须执行 `cp SKILL.md skills/humanizer-zh/SKILL.md` 保持字节级一致。
- `references/ai-patterns-zh.md`：26 类中文 AI 味扩展词表与分体裁替换策略。
- `data/baseline.json`：自然中文句长、标点与语气词参考基线（纯数值）。
- `scripts/check_ai_flavor.mjs`：零依赖 Node.js 中文文本体检脚本，读取 `data/baseline.json`。
- `scripts/validate-package.py`：包结构、JSON 清单、YAML frontmatter 与 `SKILL.md` 同步校验脚本。
- `tests/edits.md`：中文改写回归测试集。
- `.claude-plugin/`、`.cursor-plugin/`、`.codex-plugin/`、`.agents/plugins/`、`agents/openai.yaml`、`package.json`：各端插件/技能清单，修改版本号时需同步更新。

## 修改后必做检查

```bash
cp SKILL.md skills/humanizer-zh/SKILL.md
python3 scripts/validate-package.py
node scripts/check_ai_flavor.mjs tests/edits.md
```
