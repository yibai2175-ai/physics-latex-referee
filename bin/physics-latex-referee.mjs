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
  --in-place    Write auto-fixed output back to source .tex file(s). Implies --fix.
  --json        Emit machine-readable JSON report.
  --markdown    Emit GitHub-flavored Markdown report (great for $GITHUB_STEP_SUMMARY).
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
  physics-latex-referee --fix draft.tex > draft.fixed.tex
  physics-latex-referee --fix --in-place sections/
  physics-latex-referee --json paper.tex
`;
  process.stdout.write(text);
}

function parseArgs(argv) {
  const opts = {
    fix: false,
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

function formatMarkdownReport(results, summary) {
  const lines = [];
  lines.push(`## Physics LaTeX Referee Report`);
  lines.push('');
  lines.push(
    `**Overall Verdict:** \`${summary.verdict}\` | **Files Scanned:** ${summary.filesScanned} | **Min Score:** ${summary.minScore}/100 | **Avg Score:** ${summary.avgScore}/100 | **Mode:** ${summary.fixMode ? (summary.inPlace ? 'fix (in-place)' : 'fix (dry-run)') : 'audit'}${summary.strict ? ' · strict' : ''}`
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
    lines.push('');
  }

  lines.push(
    '> Powered by [physics-latex-referee](https://github.com/yibai2175-ai/physics-latex-referee) · Free browser sandbox: [/lab#linter](https://actionbridge-mcp-hf3mflzhvq-de.a.run.app/lab#linter) · Need SymPy Hamiltonian & Berry curvature verification? [Pack 02 v2.0 ($24)](https://yibai4.gumroad.com/l/lekie)'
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
      if (opts.inPlace && fixRes.fixedLatex !== content) {
        fs.writeFileSync(absPath, fixRes.fixedLatex, 'utf8');
      }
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
          wroteInPlace: Boolean(opts.inPlace && fixRes.fixedLatex !== content),
          fixedLatex: fixRes.fixedLatex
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
    inPlace: opts.inPlace,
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
                ...(opts.inPlace ? {} : { fixedLatex: r.fix.fixedLatex })
              }
            }
          : {})
      }))
    };
    process.stdout.write(`${JSON.stringify(jsonPayload, null, 2)}\n`);
  } else if (opts.markdown) {
    process.stdout.write(formatMarkdownReport(results, summary));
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
