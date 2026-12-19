#!/usr/bin/env node
/**
 * humanizer-zh — 零外部依赖的中文文本“AI 味”体检脚本
 *
 * 用法：
 *   node scripts/check_ai_flavor.mjs <文件路径.md|.txt> [--json]
 *
 * 动态读取 data/baseline.json 中的自然中文节奏与标点参考基线。
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASELINE_FILE = path.resolve(__dirname, "../data/baseline.json");

const FALLBACK_BASELINE = {
  meanSentLen: 23.95,
  cv: 0.732,
  adjDiff: 15.56,
  shortPct: 21.03,
  emDashPer10k: 9.0,
  semicolonPer10k: 7.84,
};

function loadBaseline() {
  try {
    if (fs.existsSync(BASELINE_FILE)) {
      const data = JSON.parse(fs.readFileSync(BASELINE_FILE, "utf-8"));
      return {
        meanSentLen: data.sentence_length?.mean_cjk ?? FALLBACK_BASELINE.meanSentLen,
        cv: data.sentence_length?.cv ?? FALLBACK_BASELINE.cv,
        adjDiff: data.sentence_length?.mean_adjacent_diff ?? FALLBACK_BASELINE.adjDiff,
        shortPct: data.sentence_length?.short_le10_pct ?? FALLBACK_BASELINE.shortPct,
        emDashPer10k: data.punctuation_per_10k_cjk?.["——"] ?? FALLBACK_BASELINE.emDashPer10k,
        semicolonPer10k: data.punctuation_per_10k_cjk?.["；"] ?? FALLBACK_BASELINE.semicolonPer10k,
        source: "data/baseline.json",
      };
    }
  } catch {
    // Fallback cleanly if baseline.json cannot be parsed
  }
  return { ...FALLBACK_BASELINE, source: "built-in default" };
}

const BASELINE = loadBaseline();

const PATTERNS = [
  { name: "不是……而是……", category: "A.假深刻对照", weight: 6, regex: /不是[^，。！？；\n]{1,25}而是/g },
  { name: "与其……不如……", category: "A.假深刻对照", weight: 6, regex: /与其[^，。！？；\n]{1,25}不如/g },
  { name: "不仅……而且……", category: "A.假深刻对照", weight: 4, regex: /不仅[^，。！？；\n]{1,30}而且/g },
  { name: "在这个……的时代", category: "A.宏大起手", weight: 8, regex: /在这个[^，。！？\n]{1,18}的时代|在如今[^，。！？\n]{1,18}的(今天|时代)|在当今[^，。！？\n]{1,15}(社会|时代)/g },
  { name: "随着……的发展", category: "A.宏大起手", weight: 5, regex: /随着[^，。！？\n]{1,18}的(飞速)?发展/g },
  { name: "不可否认 / 毋庸置疑", category: "A.虚空立靶", weight: 5, regex: /不可否认|毋庸置疑|显而易见|不言而喻|众所周知/g },
  { name: "总而言之 / 综上所述 / 归根结底", category: "E.八股总结", weight: 7, regex: /总而言之|综上所述|归根结底|总的来说|由此可见/g },
  { name: "值得注意的是 / 需要指出的是", category: "B.逻辑显摆", weight: 6, regex: /值得注意的是|需要指出的是|令人深思的是|换句话说|换言之/g },
  { name: "与此同时 / 此外 / 不仅如此", category: "B.连接词过密", weight: 3, regex: /与此同时|此外|不仅如此/g },
  { name: "高频 AI 大词动词", category: "C.拔高腔调", weight: 5, regex: /赋能|彰显|凸显|旨在|致力于|深度剖析|全面升级|擘画|重塑|焕发新生|至关重要|不可或缺|里程碑|深远意义|深刻影响/g },
  { name: "互联网黑话", category: "C.伪专业黑话", weight: 5, regex: /底层逻辑|抓手|闭环|颗粒度|生态协同|价值主张|范式转移|核心维度/g },
  { name: "自媒体情绪煽动腔", category: "C.煽动腔", weight: 6, regex: /说白了|扎心了|细思极恐|令人破防|99%的人|千万别再/g },
  { name: "宣传夸大修饰", category: "C.宣传腔", weight: 4, regex: /极致体验|前所未有|无与伦比|全方位护航|一站式|重磅来袭/g },
  { name: "聊天机器人残留", category: "E.对话残留", weight: 10, regex: /这是一个很好的问题|希望以上内容对您有所帮助|如有任何问题欢迎随时|下面为您(介绍|生成)/g },
];

function stripMarkdownNonProse(raw) {
  let text = raw.replace(/^---[\s\S]*?---\n/, "");
  text = text.replace(/```[\s\S]*?```/g, "");
  text = text.replace(/!\[[^\]]*\]\([^)]+\)/g, "");
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  return text;
}

function analyze(rawText) {
  const cleaned = stripMarkdownNonProse(rawText);
  const lines = cleaned.split(/\r?\n/);
  const totalCjk = (cleaned.match(/[\u4e00-\u9fff]/g) || []).length;

  const proseLines = lines
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#") && !l.startsWith(">") && !/^[-*+]\s/.test(l) && !/^\|/.test(l));

  const sentLengths = [];
  for (const para of proseLines) {
    for (const s of para.split(/[。！？!?]+/)) {
      const len = (s.match(/[\u4e00-\u9fff]/g) || []).length;
      if (len >= 2) sentLengths.push(len);
    }
  }

  const nSents = sentLengths.length;
  const meanSl = nSents ? sentLengths.reduce((a, b) => a + b, 0) / nSents : 0;
  const variance = nSents ? sentLengths.reduce((a, b) => a + (b - meanSl) ** 2, 0) / nSents : 0;
  const stdSl = Math.sqrt(variance);
  const cv = meanSl > 0 ? stdSl / meanSl : 0;

  let adjSum = 0;
  for (let i = 1; i < nSents; i++) adjSum += Math.abs(sentLengths[i] - sentLengths[i - 1]);
  const meanAdj = nSents > 1 ? adjSum / (nSents - 1) : 0;
  const shortPct = nSents ? (sentLengths.filter((x) => x <= 10).length / nSents) * 100 : 0;

  const emDashes = (cleaned.match(/——|--/g) || []).length;
  const semicolons = (cleaned.match(/；/g) || []).length;
  const boldSpans = (rawText.match(/\*\*[^*\n]{1,40}\*\*/g) || []).length;
  const emojiHeadings = (rawText.match(/^#{1,4}\s*[^\n]*[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gmu) || []).length;

  const emDashPer10k = totalCjk ? (emDashes / totalCjk) * 10000 : 0;
  const semicolonPer10k = totalCjk ? (semicolons / totalCjk) * 10000 : 0;
  const boldPer1k = totalCjk ? (boldSpans / totalCjk) * 1000 : 0;

  const hits = [];
  let patternPenalty = 0;
  for (const p of PATTERNS) {
    const locations = [];
    lines.forEach((line, idx) => {
      const m = line.match(p.regex);
      if (m) {
        for (const matchStr of m) {
          locations.push({ line: idx + 1, match: matchStr, snippet: line.trim().slice(0, 60) });
        }
      }
    });
    if (locations.length > 0) {
      const per10k = totalCjk ? (locations.length / totalCjk) * 10000 : 0;
      hits.push({
        name: p.name,
        category: p.category,
        count: locations.length,
        per10k: Number(per10k.toFixed(2)),
        samples: locations.slice(0, 3),
      });
      patternPenalty += Math.min(20, locations.length * p.weight * (totalCjk < 1500 ? 1.2 : 1000 / Math.max(1000, totalCjk) * 1.5));
    }
  }

  const notes = [];
  let rhythmPenalty = 0;
  if (nSents >= 8) {
    if (cv < 0.45) {
      rhythmPenalty += 18;
      notes.push(`句长过于均匀（CV = ${cv.toFixed(2)}，自然中文基线 ${BASELINE.cv}），建议打碎部分长句并穿插 10 字以内短句。`);
    } else if (cv < 0.55) {
      rhythmPenalty += 8;
      notes.push(`句长起伏略偏平（CV = ${cv.toFixed(2)}，自然中文基线 ${BASELINE.cv}）。`);
    }
    if (shortPct < 10) {
      rhythmPenalty += 10;
      notes.push(`短句占比偏低（${shortPct.toFixed(1)}%，自然中文基线 ${BASELINE.shortPct}%），可适当切出短促落地句。`);
    }
  }
  if (emDashPer10k > Math.max(25, BASELINE.emDashPer10k * 2.5) && emDashes >= 3) {
    rhythmPenalty += 10;
    notes.push(`破折号偏密（${emDashes} 次，折合 ${emDashPer10k.toFixed(1)} 次/万字；自然中文基线约 ${BASELINE.emDashPer10k} 次/万字）。`);
  }
  if (boldPer1k > 8 && boldSpans >= 5) {
    rhythmPenalty += 8;
    notes.push(`加粗偏多（${boldSpans} 处，折合 ${boldPer1k.toFixed(1)} 处/千字），容易显出“AI 划重点”感。`);
  }
  if (emojiHeadings > 0) {
    rhythmPenalty += 6;
    notes.push(`检测到 ${emojiHeadings} 个带 Emoji 的标题，叙事或严肃文章建议去掉。`);
  }

  const score = Math.min(100, Math.round(patternPenalty + rhythmPenalty));
  const verdict =
    score <= 15
      ? "自然度高（几乎无明显 AI 套话痕迹）"
      : score <= 35
      ? "轻度 AI 味（局部有套话或节奏略平，微调即可）"
      : score <= 60
      ? "中度 AI 味（建议用 humanizer-zh 做一轮去套话与句长打散）"
      : "明显 AI 味（套话密集或结构发平，建议完整改写）";

  return {
    totalCjk,
    sentences: nSents,
    rhythm: {
      meanSentLen: Number(meanSl.toFixed(1)),
      stdSentLen: Number(stdSl.toFixed(1)),
      cv: Number(cv.toFixed(3)),
      meanAdjDiff: Number(meanAdj.toFixed(1)),
      shortPct: Number(shortPct.toFixed(1)),
    },
    formatting: {
      emDashes,
      emDashPer10k: Number(emDashPer10k.toFixed(1)),
      semicolons,
      semicolonPer10k: Number(semicolonPer10k.toFixed(1)),
      boldSpans,
      emojiHeadings,
    },
    hits,
    notes,
    score,
    verdict,
  };
}

const args = process.argv.slice(2);
const jsonMode = args.includes("--json");
const fileArg = args.find((a) => !a.startsWith("--"));

if (!fileArg) {
  console.error("用法: node scripts/check_ai_flavor.mjs <文件路径.md|.txt> [--json]");
  process.exit(1);
}

const absPath = path.resolve(fileArg);
if (!fs.existsSync(absPath)) {
  console.error(`找不到文件: ${absPath}`);
  process.exit(1);
}

const raw = fs.readFileSync(absPath, "utf-8");
const report = analyze(raw);

if (jsonMode) {
  console.log(JSON.stringify({ file: absPath, baseline: BASELINE, ...report }, null, 2));
  process.exit(0);
}

console.log(`\n=== Humanizer-ZH 中文 AI 味体检报告 ===`);
console.log(`文件：${fileArg}`);
console.log(`汉字数：${report.totalCjk.toLocaleString()} 字 | 有效句子：${report.sentences.toLocaleString()} 句`);
console.log(`综合 AI 味指数：${report.score} / 100  →  ${report.verdict}\n`);

console.log(`【1. 节奏起伏 vs 自然中文参考基线（${BASELINE.source}）】`);
console.log(`  平均句长：${report.rhythm.meanSentLen} 字  （参考基线 ${BASELINE.meanSentLen} 字）`);
console.log(`  句长起伏 CV：${report.rhythm.cv}  （参考基线 ${BASELINE.cv}，越高起伏越自然）`);
console.log(`  相邻句长跳变：${report.rhythm.meanAdjDiff} 字  （参考基线 ${BASELINE.adjDiff} 字）`);
console.log(`  短句占比(≤10字)：${report.rhythm.shortPct}%  （参考基线 ${BASELINE.shortPct}%）`);
console.log(`  破折号：${report.formatting.emDashes} 次（${report.formatting.emDashPer10k}/万字，参考基线 ${BASELINE.emDashPer10k}） | 分号：${report.formatting.semicolons} 次 | 加粗：${report.formatting.boldSpans} 处\n`);

if (report.hits.length === 0) {
  console.log(`【2. 高频 AI 套话命中】无命中！`);
} else {
  console.log(`【2. 高频 AI 套话命中（共 ${report.hits.length} 类）】`);
  for (const h of report.hits) {
    console.log(`  - [${h.category}] ${h.name}：${h.count} 次（${h.per10k}/万字）`);
    for (const s of h.samples) {
      console.log(`      L${s.line}: 「${s.match}」 → ${s.snippet}`);
    }
  }
}

if (report.notes.length > 0) {
  console.log(`\n【3. 节奏与排版建议】`);
  for (const n of report.notes) console.log(`  - ${n}`);
}
console.log("");
