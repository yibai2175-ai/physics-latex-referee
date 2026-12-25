import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ENGINE = path.join(ROOT, 'lib', 'latex-audit.mjs');
const CLI = path.join(ROOT, 'bin', 'physics-latex-referee.mjs');
const CLEAN_TEX = path.join(ROOT, 'examples', 'clean_ssh_paper.tex');
const FLAWED_TEX = path.join(ROOT, 'examples', 'flawed_quantum_draft.tex');

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function runNode(script, args = [], cwd = ROOT) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd,
    encoding: 'utf8'
  });
}

// 1. Engine self-test
{
  const out = execFileSync(process.execPath, [ENGINE, '--self-test'], {
    cwd: ROOT,
    encoding: 'utf8'
  });
  assert.match(out, /\[PASS\] latex-audit self-test OK/);
}

// 2. CLI lint on clean example -> exit 0, VERIFIED 100/100
{
  const res = runNode(CLI, [CLEAN_TEX]);
  assert.equal(res.status, 0, `Expected exit 0 for clean paper, got ${res.status}: ${res.stderr}`);
  assert.match(res.stdout, /VERIFIED \(100\/100/);
}

// 3. CLI lint on flawed example -> exit 1, REFUTED
{
  const res = runNode(CLI, [FLAWED_TEX]);
  assert.equal(res.status, 1, `Expected exit 1 for flawed draft, got ${res.status}`);
  assert.match(res.stdout, /REFUTED/);
  assert.match(res.stdout, /MATH_DELIMITERS/);
  assert.match(res.stdout, /VECTOR_NOTATION/);
  assert.match(res.stdout, /EQUATION_LABELS/);
}

// 4. --json on clean and flawed
{
  const cleanJson = runNode(CLI, ['--json', CLEAN_TEX]);
  assert.equal(cleanJson.status, 0);
  const cleanData = JSON.parse(cleanJson.stdout);
  assert.equal(cleanData.verdict, 'VERIFIED');
  assert.equal(cleanData.minScore, 100);
  assert.equal(cleanData.filesScanned, 1);
  assert.equal(cleanData.results[0].checks.length, 9);

  const flawedJson = runNode(CLI, ['--json', FLAWED_TEX]);
  assert.equal(flawedJson.status, 1);
  const flawedData = JSON.parse(flawedJson.stdout);
  assert.equal(flawedData.verdict, 'REFUTED');
  assert.ok(flawedData.minScore < 50, `Expected low score, got ${flawedData.minScore}`);
}

// 5. --markdown on clean (PASS badge) and flawed (FAIL badge) with EN/JP checker links
{
  const mdClean = runNode(CLI, ['--markdown', CLEAN_TEX]);
  assert.equal(mdClean.status, 0);
  assert.match(mdClean.stdout, /## Physics LaTeX Referee Report/);
  assert.match(mdClean.stdout, /img\.shields\.io\/badge\/LaTeX_Audit-PASS-brightgreen/);
  assert.match(mdClean.stdout, /\| Check \| Verdict \| Finding \| Fix Guidance \|/);
  assert.match(mdClean.stdout, /https:\/\/yibai2175-ai\.github\.io\/tools\/physics-latex-checker\//);
  assert.match(mdClean.stdout, /https:\/\/yibai2175-ai\.github\.io\/jp\/tools\/physics-latex-checker\//);

  const md = runNode(CLI, ['--markdown', FLAWED_TEX]);
  assert.equal(md.status, 1);
  assert.match(md.stdout, /## Physics LaTeX Referee Report/);
  assert.match(md.stdout, /img\.shields\.io\/badge\/LaTeX_Audit-FAIL-red/);
  assert.match(md.stdout, /\| Check \| Verdict \| Finding \| Fix Guidance \|/);
  assert.match(md.stdout, /`REFUTED`/);
  assert.match(md.stdout, /lab#linter/);
}

// 6. --fix (stdout) and --fix --in-place (temp copy)
{
  const fixStdout = runNode(CLI, ['--fix', FLAWED_TEX]);
  assert.equal(fixStdout.status, 0, `Expected exit 0 after auto-fix, got ${fixStdout.status}: ${fixStdout.stderr}`);
  assert.match(fixStdout.stdout, /\\label\{eq:chiral_sym\}/);
  assert.match(fixStdout.stdout, /\\mathrm\{d\}f/);
  assert.match(fixStdout.stderr, /REFUTED \(10\/100\) -> /);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'plr-test-'));
  try {
    const tmpFlawed = path.join(tmpDir, 'draft.tex');
    fs.copyFileSync(FLAWED_TEX, tmpFlawed);

    // 6b. --fix-preview outputs unified diff and preserves source SHA-256 identically
    const hashBefore = sha256File(tmpFlawed);
    const previewRes = runNode(CLI, ['--fix-preview', tmpFlawed]);
    const hashAfter = sha256File(tmpFlawed);
    assert.equal(previewRes.status, 0, `Expected exit 0 for --fix-preview, got ${previewRes.status}: ${previewRes.stderr}`);
    assert.equal(hashAfter, hashBefore, '--fix-preview must NOT mutate source .tex file');
    assert.match(previewRes.stdout, /^--- a\//m);
    assert.match(previewRes.stdout, /^\+\+\+ b\//m);
    assert.match(previewRes.stdout, /^@@ -\d+,\d+ \+\d+,\d+ @@$/m);
    assert.match(previewRes.stdout, /^-/m);
    assert.match(previewRes.stdout, /^\+.*\\mathrm\{d\}f/m);
    assert.match(previewRes.stderr, /\[FIX-PREVIEW\].*source unchanged/);

    // 6c. --fix-preview on clean file emits empty diff and leaves SHA-256 unchanged
    const tmpClean = path.join(tmpDir, 'clean.tex');
    fs.copyFileSync(CLEAN_TEX, tmpClean);
    const cleanHashBefore = sha256File(tmpClean);
    const cleanPreview = runNode(CLI, ['--fix-preview', tmpClean]);
    assert.equal(cleanPreview.status, 0);
    assert.equal(cleanPreview.stdout, '');
    assert.equal(sha256File(tmpClean), cleanHashBefore);
    assert.match(cleanPreview.stderr, /no changes needed/);

    // 6d. --fix-preview --markdown embeds diff block and preserves SHA-256
    const mdPreview = runNode(CLI, ['--fix-preview', '--markdown', tmpFlawed]);
    assert.equal(mdPreview.status, 0);
    assert.equal(sha256File(tmpFlawed), hashBefore);
    assert.match(mdPreview.stdout, /```diff/);
    assert.match(mdPreview.stdout, /fix-preview \(non-mutating\)/);

    // 6e. --fix-preview --json includes diff field and wroteInPlace=false
    const jsonPreview = runNode(CLI, ['--fix-preview', '--json', tmpFlawed]);
    assert.equal(jsonPreview.status, 0);
    assert.equal(sha256File(tmpFlawed), hashBefore);
    const previewJson = JSON.parse(jsonPreview.stdout);
    assert.equal(previewJson.fixPreview, true);
    assert.equal(previewJson.results[0].fix.wroteInPlace, false);
    assert.match(previewJson.results[0].fix.diff, /^@@ /m);

    // 6f. --fix-preview combined with --in-place exits with code 2
    const conflictRes = runNode(CLI, ['--fix-preview', '--in-place', tmpFlawed]);
    assert.equal(conflictRes.status, 2);
    assert.equal(sha256File(tmpFlawed), hashBefore);

    const fixInPlace = runNode(CLI, ['--fix', '--in-place', '--json', tmpFlawed]);
    assert.equal(fixInPlace.status, 0);
    const data = JSON.parse(fixInPlace.stdout);
    assert.equal(data.results[0].fix.wroteInPlace, true);
    assert.ok(data.results[0].fix.afterScore > data.results[0].fix.beforeScore);
    assert.ok(data.results[0].fix.fixCount >= 5);

    const rewritten = fs.readFileSync(tmpFlawed, 'utf8');
    assert.notEqual(rewritten, fs.readFileSync(FLAWED_TEX, 'utf8'));

    // 7. Recursive directory scan (mixed clean + flawed -> exit 1; clean only -> exit 0)
    const nestedClean = path.join(tmpDir, 'sections', 'clean');
    const nestedFlawed = path.join(tmpDir, 'sections', 'draft');
    fs.mkdirSync(nestedClean, { recursive: true });
    fs.mkdirSync(nestedFlawed, { recursive: true });
    fs.copyFileSync(CLEAN_TEX, path.join(nestedClean, 'ssh.tex'));
    fs.writeFileSync(path.join(nestedClean, 'notes.txt'), 'not a tex file', 'utf8');

    const cleanDirRes = runNode(CLI, ['--json', nestedClean]);
    assert.equal(cleanDirRes.status, 0);
    const cleanDirData = JSON.parse(cleanDirRes.stdout);
    assert.equal(cleanDirData.filesScanned, 1);
    assert.equal(cleanDirData.verdict, 'VERIFIED');

    fs.copyFileSync(FLAWED_TEX, path.join(nestedFlawed, 'flawed.tex'));
    const mixedDirRes = runNode(CLI, ['--json', path.join(tmpDir, 'sections')]);
    assert.equal(mixedDirRes.status, 1);
    const mixedDirData = JSON.parse(mixedDirRes.stdout);
    assert.equal(mixedDirData.filesScanned, 2);
    assert.equal(mixedDirData.verdict, 'REFUTED');

    // 8. --strict on warning-only UNDECIDED file (+ WARN shields.io badge)
    const warnFile = path.join(tmpDir, 'warn.tex');
    fs.writeFileSync(warnFile, '$\\frac{df}{dk}$\n', 'utf8');

    const warnDefault = runNode(CLI, [warnFile]);
    assert.equal(warnDefault.status, 0, 'UNDECIDED should exit 0 without --strict');
    assert.match(warnDefault.stdout, /UNDECIDED/);

    const warnMd = runNode(CLI, ['--markdown', warnFile]);
    assert.equal(warnMd.status, 0);
    assert.match(warnMd.stdout, /img\.shields\.io\/badge\/LaTeX_Audit-WARN-yellow/);

    const warnStrict = runNode(CLI, ['--strict', warnFile]);
    assert.equal(warnStrict.status, 1, 'UNDECIDED should exit 1 with --strict');
    assert.match(warnStrict.stdout, /UNDECIDED/);

    // 9. Deterministic contradiction stays REFUTED even with --fix
    const badMathFile = path.join(tmpDir, 'bad_math.tex');
    fs.writeFileSync(badMathFile, '$\\sin^2(\\theta) + \\cos^2(\\theta) = 2$\n', 'utf8');
    const badMathFix = runNode(CLI, ['--fix', '--json', badMathFile]);
    assert.equal(badMathFix.status, 1);
    const badMathData = JSON.parse(badMathFix.stdout);
    assert.equal(badMathData.verdict, 'REFUTED');

    // 10. Expanded Check #9 physics contradictions (strictly never auto-fixed)
    const physicsContradictions = [
      // Density-matrix trace & purity
      '$\\mathrm{Tr}(\\rho) = 1.5$',
      '$\\operatorname{Tr}(\\rho) = 0$',
      '$\\text{Tr}(\\rho) = -1$',
      '$\\mathrm{Tr}(\\rho) = 1.000002$',
      '$\\mathrm{Tr}(\\hat{\\rho}) = 2$',
      '$\\mathrm{Tr}(\\rho^2) = 1.2$',
      '$\\operatorname{Tr}(\\rho^2) = -0.1$',
      '$\\text{Tr}(\\rho^{2}) = \\frac{3}{2}$',
      // Relativistic kinematics
      '$\\gamma = 0.5$',
      '$\\gamma = -2$',
      '$\\gamma = 0.999998$',
      '$v/c = 1.3$',
      '$v/c = -1.2$',
      '$\\frac{v}{c} = 1.5$',
      '$\\frac{v}{c} = \\frac{4}{3}$',
      // Negative variance / squared uncertainty
      '$\\sigma^2 = -0.5$',
      '$\\sigma_x^2 = -1$',
      '$\\mathrm{Var}(X) = -2$',
      '$\\operatorname{Var}(X) = -0.25$',
      '$(\\Delta x)^2 = -1.2$'
    ];

    const physBadFile = path.join(tmpDir, 'phys_bad.tex');
    for (const expr of physicsContradictions) {
      fs.writeFileSync(physBadFile, `${expr}\n`, 'utf8');
      const rAudit = runNode(CLI, ['--json', physBadFile]);
      assert.equal(rAudit.status, 1, `Expected exit 1 (REFUTED) for ${expr}, got ${rAudit.status}`);
      const jAudit = JSON.parse(rAudit.stdout);
      assert.equal(jAudit.verdict, 'REFUTED', `Expected REFUTED overall for ${expr}`);
      const chk9 = jAudit.results[0].checks.find((c) => c.id === 'NUMERIC_IDENTITY_SANITY');
      assert.equal(chk9.verdict, 'REFUTED', `Expected Check #9 REFUTED for ${expr}`);
    }

    // Confirm --fix never alters or clears Check #9 physics contradictions
    const combinedBad = [
      '$\\mathrm{Tr}(\\rho) = 1.5$',
      '$\\mathrm{Tr}(\\rho^2) = 1.2$',
      '$\\gamma = 0.5$',
      '$v/c = 1.3$',
      '$\\sigma^2 = -0.5$',
      '$(\\Delta x)^2 = -1.2$'
    ].join('\n') + '\n';
    fs.writeFileSync(physBadFile, combinedBad, 'utf8');
    const physFix = runNode(CLI, ['--fix', '--json', physBadFile]);
    assert.equal(physFix.status, 1);
    const physFixData = JSON.parse(physFix.stdout);
    assert.equal(physFixData.verdict, 'REFUTED');
    assert.equal(physFixData.results[0].fix.fixCount, 0);
    assert.equal(physFixData.results[0].fix.fixedLatex, combinedBad);

    // 11. Clean valid boundary expressions must stay VERIFIED (exit 0, score 100)
    const physicsValidCases = [
      '$\\mathrm{Tr}(\\rho) = 1$',
      '$\\operatorname{Tr}(\\rho) = 1.000001$',
      '$\\mathrm{Tr}(\\rho^2) = 0.5$',
      '$\\mathrm{Tr}(\\rho^2) = 1$',
      '$\\mathrm{Tr}(\\rho^2) = 0$',
      '$\\gamma = 1.25$',
      '$\\gamma = 1$',
      '$v/c = 0.8$',
      '$v/c = 1$',
      '$\\frac{v}{c} = -1$',
      '$\\sigma^2 = 0.25$',
      '$\\sigma^2 = 0$',
      '$\\mathrm{Var}(X) = 0.5$',
      '$(\\Delta x)^2 = 1.2$',
      '$(\\Delta x)^2 = 0$',
      '$\\mathrm{Tr}(\\rho H) = 2.5$'
    ];

    const physOkFile = path.join(tmpDir, 'phys_ok.tex');
    for (const expr of physicsValidCases) {
      fs.writeFileSync(physOkFile, `${expr}\n`, 'utf8');
      const rOk = runNode(CLI, ['--json', physOkFile]);
      assert.equal(rOk.status, 0, `Expected exit 0 (VERIFIED) for ${expr}, got ${rOk.status}: ${rOk.stdout}`);
      const jOk = JSON.parse(rOk.stdout);
      assert.equal(jOk.verdict, 'VERIFIED', `Expected VERIFIED overall for ${expr}`);
      assert.equal(jOk.minScore, 100, `Expected 100/100 for ${expr}`);
      const chk9Ok = jOk.results[0].checks.find((c) => c.id === 'NUMERIC_IDENTITY_SANITY');
      assert.equal(chk9Ok.verdict, 'VERIFIED', `Expected Check #9 VERIFIED for ${expr}`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

console.log('[PASS] physics-latex-referee selftest OK: engine, clean, flawed, --json, --markdown (PASS/WARN/FAIL badges), --fix-preview (SHA-256 non-mutating unified diff), --fix, --in-place, dir-scan, --strict, contradiction-refute, expanded-physics-checks (20 refuted + 16 valid boundary)');
