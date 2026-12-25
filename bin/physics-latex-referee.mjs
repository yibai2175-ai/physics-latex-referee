#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { auditPhysicsLatex, autoFixPhysicsLatex } from '../lib/latex-audit.mjs';

const VERSION = '1.0.0';
const IGNORE_DIRS = new Set(['.git', 'node_modules', '.github', 'dist', 'build', '.venv', '__pycache__']);

function printHelp() {
  const text = `physics-latex-referee v${VERSION}
Zero-dependency deterministic 9-check, 3-state (VERIFIED / REFUTED / UNDECIDED)
physics LaTeX linter & auto-fixer by Yibai Studio / ActionBridge Labs.

USAGE:
  physics-latex-referee [options] <file.tex | directory> [...]

OPTIONS:
  --fix         Run deterministic auto-fixer. For a single file without
                --in-place (and without --json/--markdown), writes fixed LaTeX
                to stdout and summary to stderr.
  --fix-preview Non-mutating dry-run outputting a unified diff preview of safe
                LaTeX/notation repairs without modifying source .tex files.
  --in-place    Write auto-fixed output back to source .tex file(s). Implies --fix.
  --json        Emit machine-readable JSON report.
  --markdown    Emit GitHub-flavored PR-comment Markdown report with shields.io badge.
  --strict      Exit with code 1 on UNDECIDED (warning-only) as well as REFUTED.
  --help, -h    Show this help message and exit.
  --version, -v Show version number and exit.

EXIT CODES:
  0  All files VERIFIED (or UNDECIDED without --strict)
  1  At least one file REFUTED (or UNDECIDED with --strict)
  2  CLI usage error or missing target path

EXAMPLES:
  physics-latex-referee paper.tex
  physics-latex-referee --strict --markdown manuscript/ >> "$GITHUB_STEP_SUMMARY"
  physics-latex-referee --fix-preview draft.tex
  physics-latex-referee --fix draft.tex > draft.fixed.tex
  physics-latex-referee --fix --in-place sections/
  physics-latex-referee --json paper.tex
`;
  process.stdout.write(text);
}

function parseArgs(argv) {
  const opts = {
    fix: false,
    fixPreview: false,
    inPlace: false,
    json: false,
    markdown: false,
    strict: false,
    help: false,
    version: false,
    targets: []
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--') {
      opts.targets.push(...argv.slice(i + 1));
      break;
    } else if (arg === '--fix') {
      opts.fix = true;
    } else if (arg === '--fix-preview') {
      opts.fix = true;
      opts.fixPreview = true;
    } else if (arg === '--in-place' || arg === '-i') {
      opts.inPlace = true;
      opts.fix = true;
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg === '--markdown' || arg === '--md') {
      opts.markdown = true;
    } else if (arg === '--strict') {
      opts.strict = true;
    } else if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--version' || arg === '-v') {
      opts.version = true;
    } else if (arg.startsWith('-')) {
      return { error: `Unknown option: ${arg}`, opts };
    } else {
      opts.targets.push(arg);
    }
  }

  return { error: null, opts };
}

function collectTexFiles(targets) {
  const files = [];
  const seen = new Set();

  const walk = (entryPath) => {
    const stat = fs.statSync(entryPath);
    if (stat.isFile()) {
      const resolved = path.resolve(entryPath);
      if (!seen.has(resolved)) {
        seen.add(resolved);
        files.push(resolved);
      }
      return;
    }
    if (stat.isDirectory()) {
      const entries = fs.readdirSync(entryPath, { withFileTypes: true })
        .sort((a, b) => a.name.localeCompare(b.name));
      for (const ent of entries) {
        if (ent.isDirectory()) {
          if (IGNORE_DIRS.has(ent.name)) continue;
          walk(path.join(entryPath, ent.name));
        } else if (ent.isFile() && ent.name.toLowerCase().endsWith('.tex')) {
          const resolved = path.resolve(entryPath, ent.name);
          if (!seen.has(resolved)) {
            seen.add(resolved);
            files.push(resolved);
          }
        }
      }
    }
  };

  for (const t of targets) {
    if (!fs.existsSync(t)) {
      throw new Error(`Path not found: ${t}`);
    }
    walk(t);
  }

  return files;
}

function aggregateVerdict(results) {
  if (results.length === 0) return 'VERIFIED';
  if (results.some((r) => r.verdict === 'REFUTED')) return 'REFUTED';
  if (results.some((r) => r.verdict === 'UNDECIDED')) return 'UNDECIDED';
  return 'VERIFIED';
}

function verdictIcon(verdict) {
  if (verdict === 'VERIFIED') return 'PASS';
  if (verdict === 'REFUTED') return 'FAIL';
  return 'WARN';
}

function mdCell(value) {
  return String(value ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ');
}

function displayRelPath(absPath) {
  const rel = path.relative(process.cwd(), absPath);
  if (!rel || rel.startsWith('..')) return absPath;
  return rel;
}

function splitLinesForDiff(text) {
  const normalized = String(text ?? '').replace(/\r\n?/g, '\n');
  if (normalized === '') return { lines: [], trailingNewline: true };
  const trailingNewline = normalized.endsWith('\n');
  const lines = normalized.split('\n');
  if (trailingNewline) lines.pop();
  return { lines, trailingNewline };
}

function buildUnifiedDiff(filePath, beforeText, afterText, contextLines = 3) {
  const aInfo = splitLinesForDiff(beforeText);
  const bInfo = splitLinesForDiff(afterText);
  const a = aInfo.lines;
  const b = bInfo.lines;

  if (
    a.length === b.length &&
    aInfo.trailingNewline === bInfo.trailingNewline &&
    a.every((line, idx) => line === b[idx])
  ) {
    return '';
  }

  // Trim identical prefix and suffix to keep LCS table small on large manuscripts
  let prefix = 0;
  const minLen = Math.min(a.length, b.length);
  while (prefix < minLen && a[prefix] === b[prefix]) prefix += 1;

  let suffix = 0;
  while (
    suffix < minLen - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const aMid = a.slice(prefix, a.length - suffix);
  const bMid = b.slice(prefix, b.length - suffix);
  const m = aMid.length;
  const n = bMid.length;

  const ops = [];
  for (let idx = 0; idx < prefix; idx += 1) {
    ops.push({ type: 'equal', text: a[idx], oldLine: idx + 1, newLine: idx + 1 });
  }

  if (m * n <= 4_000_000) {
    const stride = n + 1;
    const dp = new Int32Array((m + 1) * stride);
    for (let i = m - 1; i >= 0; i -= 1) {
      const row = i * stride;
      const nextRow = (i + 1) * stride;
      for (let j = n - 1; j >= 0; j -= 1) {
        if (aMid[i] === bMid[j]) {
          dp[row + j] = dp[nextRow + j + 1] + 1;
        } else {
          const down = dp[nextRow + j];
          const right = dp[row + j + 1];
          dp[row + j] = down >= right ? down : right;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (aMid[i] === bMid[j]) {
        ops.push({ type: 'equal', text: aMid[i], oldLine: prefix + i + 1, newLine: prefix + j + 1 });
        i += 1;
        j += 1;
      } else if (dp[(i + 1) * stride + j] >= dp[i * stride + j + 1]) {
        ops.push({ type: 'delete', text: aMid[i], oldLine: prefix + i + 1, newLine: null });
        i += 1;
      } else {
        ops.push({ type: 'insert', text: bMid[j], oldLine: null, newLine: prefix + j + 1 });
        j += 1;
      }
    }
    while (i < m) {
      ops.push({ type: 'delete', text: aMid[i], oldLine: prefix + i + 1, newLine: null });
      i += 1;
    }
    while (j < n) {
      ops.push({ type: 'insert', text: bMid[j], oldLine: null, newLine: prefix + j + 1 });
      j += 1;
    }
  } else {
    for (let i = 0; i < m; i += 1) {
      ops.push({ type: 'delete', text: aMid[i], oldLine: prefix + i + 1, newLine: null });
    }
    for (let j = 0; j < n; j += 1) {
      ops.push({ type: 'insert', text: bMid[j], oldLine: null, newLine: prefix + j + 1 });
    }
  }

  for (let idx = 0; idx < suffix; idx += 1) {
    const oldIdx = a.length - suffix + idx;
    const newIdx = b.length - suffix + idx;
    ops.push({ type: 'equal', text: a[oldIdx], oldLine: oldIdx + 1, newLine: newIdx + 1 });
  }

  const changedIndices = [];
  for (let idx = 0; idx < ops.length; idx += 1) {
    if (ops[idx].type !== 'equal') changedIndices.push(idx);
  }

  if (changedIndices.length === 0) {
    // Only trailing newline differed
    if (a.length > 0) {
      const last = a.length;
      const lines = [
        `--- a/${filePath}`,
        `+++ b/${filePath}`,
        `@@ -${last},1 +${last},1 @@`,
        `-${a[last - 1]}`,
        ...(aInfo.trailingNewline ? [] : ['\\ No newline at end of file']),
        `+${b[last - 1]}`,
        ...(bInfo.trailingNewline ? [] : ['\\ No newline at end of file'])
      ];
      return `${lines.join('\n')}\n`;
    }
    return '';
  }

  const hunks = [];
  let start = Math.max(0, changedIndices[0] - contextLines);
  let end = Math.min(ops.length - 1, changedIndices[0] + contextLines);

  for (let k = 1; k < changedIndices.length; k += 1) {
    const nextStart = Math.max(0, changedIndices[k] - contextLines);
    const nextEnd = Math.min(ops.length - 1, changedIndices[k] + contextLines);
    if (nextStart <= end + 1) {
      end = nextEnd;
    } else {
      hunks.push([start, end]);
      start = nextStart;
      end = nextEnd;
    }
  }
  hunks.push([start, end]);

  const out = [`--- a/${filePath}`, `+++ b/${filePath}`];
  for (const [hStart, hEnd] of hunks) {
    const slice = ops.slice(hStart, hEnd + 1);
    const oldLines = slice.filter((o) => o.type !== 'insert');
    const newLines = slice.filter((o) => o.type !== 'delete');
    const oldCount = oldLines.length;
    const newCount = newLines.length;
    const oldStart = oldCount > 0 ? oldLines[0].oldLine : (hStart > 0 ? ops[hStart - 1].oldLine || 0 : 0);
    const newStart = newCount > 0 ? newLines[0].newLine : (hStart > 0 ? ops[hStart - 1].newLine || 0 : 0);
    out.push(`@@ -${oldStart},${oldCount} +${newStart},${newCount} @@`);
    for (const op of slice) {
      if (op.type === 'equal') {
        out.push(` ${op.text}`);
      } else if (op.type === 'delete') {
        out.push(`-${op.text}`);
        if (!aInfo.trailingNewline && op.oldLine === a.length) {
          out.push('\\ No newline at end of file');
        }
      } else {
        out.push(`+${op.text}`);
        if (!bInfo.trailingNewline && op.newLine === b.length) {
          out.push('\\ No newline at end of file');
        }
      }
    }
  }

  return `${out.join('\n')}\n`;
}

function verdictBadgeColor(verdict) {
  if (verdict === 'VERIFIED') return 'brightgreen';
  if (verdict === 'REFUTED') return 'red';
  return 'yellow';
}

function formatMarkdownReport(results, summary) {
  const badgeLabel = verdictIcon(summary.verdict);
  const badgeColor = verdictBadgeColor(summary.verdict);
  const modeLabel = summary.fixPreview
    ? 'fix-preview (non-mutating)'
    : summary.fixMode
      ? (summary.inPlace ? 'fix (in-place)' : 'fix (dry-run)')
      : 'audit';
  const lines = [];
  lines.push(`## Physics LaTeX Referee Report`);
  lines.push('');
  lines.push(
    `![LaTeX Audit: ${badgeLabel}](https://img.shields.io/badge/LaTeX_Audit-${badgeLabel}-${badgeColor}) ![Score: ${summary.minScore}/100](https://img.shields.io/badge/Score-${summary.minScore}%2F100-${badgeColor})`
  );
  lines.push('');
  lines.push(
    `**Overall Verdict:** \`${summary.verdict}\` | **Files Scanned:** ${summary.filesScanned} | **Min Score:** ${summary.minScore}/100 | **Avg Score:** ${summary.avgScore}/100 | **Mode:** ${modeLabel}${summary.strict ? ' · strict' : ''}`
  );
  lines.push('');

  if (results.length === 0) {
    lines.push('_No `.tex` files found in target path(s)._');
    lines.push('');
    return lines.join('\n');
  }

  lines.push('| File | Verdict | Score | Equations | Symbols | Fixes |');
  lines.push('| :--- | :--- | :---: | :---: | :---: | :---: |');
  for (const r of results) {
    const scoreStr = r.fix ? `${r.fix.beforeScore} -> ${r.score}/100` : `${r.score}/100`;
    const verdictStr = r.fix && r.fix.beforeVerdict !== r.verdict
      ? `\`${r.fix.beforeVerdict}\` -> \`${r.verdict}\``
      : `\`${r.verdict}\``;
    const fixCount = r.fix ? r.fix.fixCount : 0;
    lines.push(
      `| \`${mdCell(r.file)}\` | ${verdictStr} | ${scoreStr} | ${r.audit.equationCount} | ${r.audit.symbolCount} | ${fixCount} |`
    );
  }
  lines.push('');

  for (const r of results) {
    lines.push(`### \`${r.file}\` — \`${r.verdict}\` (${r.score}/100)`);
    lines.push('');
    if (r.fix && r.fix.appliedFixes.length > 0) {
      lines.push(`**Applied Auto-Fixes (${r.fix.fixCount}${summary.inPlace ? ', written in-place' : ', preview'}):**`);
      for (const f of r.fix.appliedFixes) {
        lines.push(`- ${f}`);
      }
      lines.push('');
    }
    lines.push('| Check | Verdict | Finding | Fix Guidance |');
    lines.push('| :--- | :--- | :--- | :--- |');
    for (const c of r.audit.checks) {
      lines.push(
        `| \`${mdCell(c.id)}\` | \`${mdCell(c.verdict)}\` | ${mdCell(c.detail || c.title)} | ${mdCell(c.fix)} |`
      );
    }
    if (summary.fixPreview && r.fix && r.fix.diff) {
      lines.push('');
      lines.push('**Unified Diff Preview (non-mutating):**');
      lines.push('');
      lines.push('```diff');
      lines.push(r.fix.diff.trimEnd());
      lines.push('```');
    }
    lines.push('');
  }

  lines.push(
    '> Powered by [physics-latex-referee](https://github.com/yibai2175-ai/physics-latex-referee) · Guide: [EN](https://yibai2175-ai.github.io/tools/physics-latex-checker/) / [JP](https://yibai2175-ai.github.io/jp/tools/physics-latex-checker/) · Free browser sandbox: [/lab#linter](https://actionbridge-mcp-hf3mflzhvq-de.a.run.app/lab#linter) · Need SymPy Hamiltonian & Berry curvature verification? [Pack 02 v4.1 ($24)](https://yibai4.gumroad.com/l/lekie)'
  );
  lines.push('');
  return lines.join('\n');
}

function formatTextReport(results, summary) {
  const lines = [];
  if (results.length === 0) {
    return 'No .tex files found.\n';
  }

  for (const r of results) {
    const scoreTag = r.fix ? `${r.fix.beforeScore}->${r.score}/100` : `${r.score}/100`;
    const verdictTag = r.fix && r.fix.beforeVerdict !== r.verdict
      ? `${r.fix.beforeVerdict}->${r.verdict}`
      : r.verdict;
    lines.push(`[${verdictIcon(r.verdict)}] ${r.file} — ${verdictTag} (${scoreTag}, eq=${r.audit.equationCount}, sym=${r.audit.symbolCount})`);
    if (r.fix && r.fix.appliedFixes.length > 0) {
      const writeNote = summary.inPlace ? ' [written in-place]' : '';
      lines.push(`  Auto-fixes (${r.fix.fixCount})${writeNote}:`);
      for (const f of r.fix.appliedFixes) {
        lines.push(`    + ${f}`);
      }
    }
    for (const c of r.audit.checks) {
      if (c.verdict !== 'VERIFIED' || results.length === 1) {
        lines.push(`  - [${c.verdict}] ${c.id}: ${c.title}`);
        if (c.verdict !== 'VERIFIED') {
          lines.push(`      ${c.detail}`);
          lines.push(`      Fix: ${c.fix}`);
        }
      }
    }
  }

  if (results.length > 1) {
    lines.push('');
    lines.push(
      `Summary: ${summary.filesScanned} file(s) | verdict=${summary.verdict} | minScore=${summary.minScore}/100 | avgScore=${summary.avgScore}/100`
    );
  }

  return `${lines.join('\n')}\n`;
}

function main() {
  const { error, opts } = parseArgs(process.argv.slice(2));
  if (error) {
    process.stderr.write(`Error: ${error}\nRun with --help for usage.\n`);
    process.exit(2);
  }
  if (opts.help) {
    printHelp();
    process.exit(0);
  }
  if (opts.version) {
    process.stdout.write(`${VERSION}\n`);
    process.exit(0);
  }
  if (opts.targets.length === 0) {
    process.stderr.write('Error: Missing target .tex file or directory.\nRun with --help for usage.\n');
    process.exit(2);
  }
  if (opts.json && opts.markdown) {
    process.stderr.write('Error: Choose either --json or --markdown, not both.\n');
    process.exit(2);
  }
  if (opts.fixPreview && opts.inPlace) {
    process.stderr.write('Error: --fix-preview is non-mutating and cannot be combined with --in-place.\n');
    process.exit(2);
  }

  let files;
  try {
    files = collectTexFiles(opts.targets);
  } catch (err) {
    process.stderr.write(`Error: ${err.message}\n`);
    process.exit(2);
  }

  const results = [];
  for (const absPath of files) {
    const relPath = displayRelPath(absPath);
    const content = fs.readFileSync(absPath, 'utf8');
    if (opts.fix) {
      const fixRes = autoFixPhysicsLatex({ title: relPath, latexText: content });
      const shouldWrite = Boolean(opts.inPlace && !opts.fixPreview && fixRes.fixedLatex !== content);
      if (shouldWrite) {
        fs.writeFileSync(absPath, fixRes.fixedLatex, 'utf8');
      }
      const diff = opts.fixPreview
        ? buildUnifiedDiff(relPath, content, fixRes.fixedLatex)
        : null;
      results.push({
        file: relPath,
        verdict: fixRes.afterVerdict,
        score: fixRes.afterScore,
        audit: fixRes.audit,
        fix: {
          beforeScore: fixRes.beforeScore,
          afterScore: fixRes.afterScore,
          beforeVerdict: fixRes.beforeVerdict,
          afterVerdict: fixRes.afterVerdict,
          fixCount: fixRes.fixCount,
          appliedFixes: fixRes.appliedFixes,
          wroteInPlace: shouldWrite,
          fixedLatex: fixRes.fixedLatex,
          ...(opts.fixPreview ? { diff } : {})
        }
      });
    } else {
      const audit = auditPhysicsLatex({ title: relPath, latexText: content });
      results.push({
        file: relPath,
        verdict: audit.verdict,
        score: audit.score,
        audit,
        fix: null
      });
    }
  }

  const overallVerdict = aggregateVerdict(results);
  const scores = results.map((r) => r.score);
  const minScore = scores.length > 0 ? Math.min(...scores) : 100;
  const avgScore = scores.length > 0
    ? Math.round(scores.reduce((acc, s) => acc + s, 0) / scores.length)
    : 100;

  const summary = {
    version: VERSION,
    verdict: overallVerdict,
    filesScanned: results.length,
    verifiedCount: results.filter((r) => r.verdict === 'VERIFIED').length,
    undecidedCount: results.filter((r) => r.verdict === 'UNDECIDED').length,
    refutedCount: results.filter((r) => r.verdict === 'REFUTED').length,
    minScore,
    avgScore,
    fixMode: opts.fix,
    fixPreview: opts.fixPreview,
    inPlace: opts.inPlace && !opts.fixPreview,
    strict: opts.strict
  };

  if (opts.json) {
    const jsonPayload = {
      ...summary,
      results: results.map((r) => ({
        file: r.file,
        verdict: r.verdict,
        score: r.score,
        equationCount: r.audit.equationCount,
        symbolCount: r.audit.symbolCount,
        checks: r.audit.checks,
        ...(r.fix
          ? {
              fix: {
                beforeScore: r.fix.beforeScore,
                afterScore: r.fix.afterScore,
                beforeVerdict: r.fix.beforeVerdict,
                afterVerdict: r.fix.afterVerdict,
                fixCount: r.fix.fixCount,
                appliedFixes: r.fix.appliedFixes,
                wroteInPlace: r.fix.wroteInPlace,
                ...(opts.fixPreview ? { diff: r.fix.diff } : {}),
                ...(opts.inPlace ? {} : { fixedLatex: r.fix.fixedLatex })
              }
            }
          : {})
      }))
    };
    process.stdout.write(`${JSON.stringify(jsonPayload, null, 2)}\n`);
  } else if (opts.markdown) {
    process.stdout.write(formatMarkdownReport(results, summary));
  } else if (opts.fixPreview) {
    for (const r of results) {
      if (r.fix && r.fix.diff) {
        process.stdout.write(r.fix.diff);
        process.stderr.write(
          `[FIX-PREVIEW] ${r.file}: ${r.fix.beforeVerdict} (${r.fix.beforeScore}/100) -> ${r.verdict} (${r.score}/100), ${r.fix.fixCount} fix(es) previewed (source unchanged).\n`
        );
      } else {
        process.stderr.write(
          `[FIX-PREVIEW] ${r.file}: no changes needed (${r.verdict} ${r.score}/100, source unchanged).\n`
        );
      }
    }
  } else if (opts.fix && !opts.inPlace && results.length === 1) {
    const single = results[0];
    process.stdout.write(single.fix.fixedLatex);
    if (!single.fix.fixedLatex.endsWith('\n')) process.stdout.write('\n');
    process.stderr.write(
      `[FIX] ${single.file}: ${single.fix.beforeVerdict} (${single.fix.beforeScore}/100) -> ${single.verdict} (${single.score}/100), ${single.fix.fixCount} fix(es) applied.\n`
    );
  } else {
    process.stdout.write(formatTextReport(results, summary));
  }

  const shouldFail =
    overallVerdict === 'REFUTED' || (opts.strict && overallVerdict === 'UNDECIDED');
  process.exit(shouldFail ? 1 : 0);
}

main();
