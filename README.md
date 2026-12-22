# physics-latex-referee

> **Zero-dependency deterministic 9-check, 3-state (`VERIFIED` / `REFUTED` / `UNDECIDED`) physics LaTeX linter, auto-fixer CLI, and reusable GitHub Action.**

Catch broken math delimiters, subscript/Greek/vector notation drift, italic differentials, unclosed commutators, missing `\label{eq:...}` tags, APS/PRB two-column overflows, unit mistakes, and deterministic arithmetic/identity contradictions **before** submitting to arXiv, PRB, PRL, or Nature Physics.

[![CI](https://github.com/yibai2175-ai/physics-latex-referee/actions/workflows/ci.yml/badge.svg)](https://github.com/yibai2175-ai/physics-latex-referee/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B%20%7C%2022-339933.svg)](https://nodejs.org/)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](package.json)
[![Checks](https://img.shields.io/badge/checks-9%20deterministic-0ea5e9.svg)](#the-9-deterministic-checks)
[![Verdict](https://img.shields.io/badge/verdict-VERIFIED%20%7C%20REFUTED%20%7C%20UNDECIDED-6366f1.svg)](#3-state-verdict-semantics)

- **Free Browser Sandbox (no login, no API key):** [https://actionbridge-mcp-hf3mflzhvq-de.a.run.app/lab#linter](https://actionbridge-mcp-hf3mflzhvq-de.a.run.app/lab#linter)
- **Complete Physics LaTeX Verification Guide:** [https://yibai2175-ai.github.io/physics-latex-checker/](https://yibai2175-ai.github.io/physics-latex-checker/)
- **Remote MCP Server (Claude Code / Agents):** `claude mcp add --transport http actionbridge https://actionbridge-mcp-hf3mflzhvq-de.a.run.app/mcp`

---

## Visual Preview & Case Study

![9 Deterministic LaTeX Checks + SymPy Lindblad & Euler Proofs in GitHub Actions](https://yibai2175-ai.github.io/assets/devto/fig_5333160.png)

> **See this verification & visual pipeline in production:** [SymPy-Verified STEM Physics Explainer Reel Case Study](https://yibai2175-ai.github.io/case-studies/stem-physics-explainer-reel/)

---

## Why Deterministic Referee Linting?

LLMs hallucinate when reviewing equations. `physics-latex-referee` runs **100% deterministically** in Node.js with **zero external packages**, **zero API calls**, and **zero network access**—making it fast enough for pre-commit hooks and trustworthy enough for CI gates.

### 3-State Verdict Semantics

| Verdict | Meaning | Default Exit Code | `--strict` Exit Code |
| :--- | :--- | :---: | :---: |
| **`VERIFIED`** | All 9 deterministic checks passed with zero issues | `0` | `0` |
| **`UNDECIDED`** | Warnings only (e.g., italic `df/dk` or undefined prose symbols) | `0` | `1` |
| **`REFUTED`** | One or more critical errors or mathematical contradictions | `1` | `1` |

### The 9 Deterministic Checks

| # | Check ID | What It Catches | Auto-Fixable? |
| :-: | :--- | :--- | :---: |
| 1 | `MATH_DELIMITERS` | Unclosed `$`, `$$`, `\(`, `\[`, or mismatched `\begin`/`\end` environments | Partial (dangling `$`, `\end{document}`) |
| 2 | `SYMBOL_DRIFT` | Mixed `E_{tot}` vs `E_{\mathrm{tot}}`, `\phi` vs `\varphi`, `\epsilon` vs `\varepsilon`, mixed `\mathrm`/`\text` subscripts, undefined prose symbols | Yes |
| 3 | `VECTOR_NOTATION` | Mixed `\vec{k}` and `\mathbf{k}` / `\bm{k}` notation across a manuscript | Yes |
| 4 | `DIFFERENTIAL_OPERATOR` | Italic `dx`/`dk` in integrals or `\frac{df}{dk}` instead of upright `\mathrm{d}` | Yes |
| 5 | `BRACKET_COMMUTATOR` | Unbalanced `\left`/`\right` pairs or unclosed `[H, \sigma_z` commutators | Yes |
| 6 | `EQUATION_LABELS` | Numbered `equation`/`align`/`gather`/`multline` rows missing `\label{eq:...}` or broken `\ref`/`\eqref` targets | Yes |
| 7 | `COLUMN_OVERFLOW` | Narrow APS/PRB two-column rows exceeding the 75-token width budget without `split`/`multline` | Yes |
| 8 | `PHYSICAL_UNITS` | Missing `\hbar` or `k_{\mathrm{B}}` (without explicit natural-unit declaration) and italic units (`15 meV`) | Yes |
| 9 | `NUMERIC_IDENTITY_SANITY` | Deterministic contradictions like `2 + 2 = 5`, `\sin^2(\theta) + \cos^2(\theta) = 2`, `P(x) = -0.3`, `\|v\|^2 = -4`, `\langle\psi\|\psi\rangle = -1` | Never (refuses to guess math) |

---

## CLI Quickstart

Requires Node.js `>= 20` (tested on Node 22). Zero `npm install` dependencies required.

```bash
# Clone and run directly
git clone https://github.com/yibai2175-ai/physics-latex-referee.git
cd physics-latex-referee

# Lint a clean paper (exit 0 -> VERIFIED 100/100)
node bin/physics-latex-referee.mjs examples/clean_ssh_paper.tex

# Lint a flawed draft (exit 1 -> REFUTED 10/100)
node bin/physics-latex-referee.mjs examples/flawed_quantum_draft.tex

# Preview auto-fixes to stdout (writes summary to stderr)
node bin/physics-latex-referee.mjs --fix examples/flawed_quantum_draft.tex > fixed.tex

# Rewrite .tex files in-place across a whole manuscript directory
node bin/physics-latex-referee.mjs --fix --in-place sections/

# Emit JSON or GitHub-flavored Markdown reports
node bin/physics-latex-referee.mjs --json examples/clean_ssh_paper.tex
node bin/physics-latex-referee.mjs --markdown --strict manuscript/ >> "$GITHUB_STEP_SUMMARY"

# Run the built-in test suite
npm test
```

Or run from anywhere with `npm link` or `npx`:

```bash
npx github:yibai2175-ai/physics-latex-referee paper.tex
```

### CLI Options

| Flag | Description |
| :--- | :--- |
| `--fix` | Run the deterministic auto-fixer. For a single file without `--in-place` (and without `--json`/`--markdown`), prints fixed LaTeX to `stdout` and summary to `stderr`. |
| `--in-place`, `-i` | Write auto-fixed output back to source `.tex` file(s). Implies `--fix`. |
| `--json` | Emit structured JSON with per-file verdicts, scores, checks, and fix summaries. |
| `--markdown` | Emit a GitHub-flavored Markdown report ready for `$GITHUB_STEP_SUMMARY` or PR comments. |
| `--strict` | Fail with exit code `1` on `UNDECIDED` (warning-only) verdicts as well as `REFUTED`. |
| `--help`, `-h` | Show usage help. |
| `--version`, `-v` | Show version (`1.0.0`). |

### Sample Output

```text
$ node bin/physics-latex-referee.mjs examples/clean_ssh_paper.tex
[PASS] examples/clean_ssh_paper.tex — VERIFIED (100/100, eq=2, sym=13)
  - [VERIFIED] MATH_DELIMITERS: Math Delimiters & Environments Balanced
  - [VERIFIED] SYMBOL_DRIFT: Physics Symbols & Subscript Styles Consistent
  - [VERIFIED] VECTOR_NOTATION: Consistent Vector Style (\mathbf{...} / \bm{...})
  - [VERIFIED] DIFFERENTIAL_OPERATOR: Upright Differential Operators Verified (\mathrm{d})
  - [VERIFIED] BRACKET_COMMUTATOR: All \left/\right & Commutator Brackets Balanced
  - [VERIFIED] EQUATION_LABELS: Equation Labels & Cross-References Clean
  - [VERIFIED] COLUMN_OVERFLOW: Two-Column (PRB/APS) Width Budget OK
  - [VERIFIED] PHYSICAL_UNITS: Physical Constants & Dimensional Sanity Clean
  - [VERIFIED] NUMERIC_IDENTITY_SANITY: Numeric & Identity Sanity Verified (1 claim(s))

$ node bin/physics-latex-referee.mjs --fix examples/flawed_quantum_draft.tex > /dev/null
[FIX] examples/flawed_quantum_draft.tex: REFUTED (10/100) -> UNDECIDED (94/100), 9 fix(es) applied.
```

---

## Reusable GitHub Action

Drop this workflow into `.github/workflows/latex-referee.yml` to automatically lint every push and pull request containing `.tex` files and publish a Markdown audit table straight to `$GITHUB_STEP_SUMMARY`:

```yaml
name: Physics LaTeX Referee

on:
  push:
    paths:
      - '**.tex'
  pull_request:
    paths:
      - '**.tex'

jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Audit LaTeX manuscript
        id: referee
        uses: yibai2175-ai/physics-latex-referee@v1.0.0
        with:
          path: '.'            # File or directory to scan recursively
          strict: 'false'      # Set 'true' to fail on UNDECIDED warnings too
          fix: 'false'         # Set 'true' to preview auto-fix score delta
          in-place: 'false'    # Set 'true' to overwrite files in-place
          fail-on-refuted: 'true'
```

### Action Outputs

- `outputs.verdict` — Aggregate verdict (`VERIFIED`, `UNDECIDED`, or `REFUTED`)
- `outputs.score` — Minimum score across scanned `.tex` files (`10`–`100`)
- `outputs.files-scanned` — Total `.tex` files scanned

---

## Use with Claude Code / MCP

Add the live ActionBridge remote MCP server to run `audit_physics_latex` and `autofix_physics_latex` directly inside Claude Code or any Streamable HTTP MCP client:

```bash
claude mcp add --transport http actionbridge https://actionbridge-mcp-hf3mflzhvq-de.a.run.app/mcp
```

Or test immediately in your browser at [/lab#linter](https://actionbridge-mcp-hf3mflzhvq-de.a.run.app/lab#linter) with zero setup.

---

## Go Deeper: SymPy Verification & Research Kits

`physics-latex-referee` handles deterministic **LaTeX notation, typography, structural, and elementary identity checks**. When you need full **symbolic SymPy Hamiltonian proofs, Berry curvature / Chern number residual checks, and publication-grade STEM kits**, upgrade with the companion packs from Yibai Studio:

| Resource | What You Get | Price | Link |
| :--- | :--- | :---: | :--- |
| **Browser Linter (`/lab#linter`)** | Instant zero-login 9-check audit + 1-click Auto-Fix in any browser | **Free** | [Open `/lab#linter`](https://actionbridge-mcp-hf3mflzhvq-de.a.run.app/lab#linter) |
| **SEO Verification Guide** | Full checklist for arXiv, APS/PRB, and Nature Physics notation & referee checks | **Free** | [Read Guide](https://yibai2175-ai.github.io/physics-latex-checker/) |
| **Pack 02 v2.0 — AI Physics Referee Cross-Audit & SymPy Suite** | Full SymPy Hamiltonian hermiticity, chiral/TRS/PHS symmetry, Berry curvature & residual verification workflows | **`$24`** | [Get Pack 02 v2.0](https://yibai4.gumroad.com/l/lekie) |
| **Pack 04 — Symbolic Calculus & Verification Kit** | Automated analytical derivation, unit consistency, and SymPy verification notebooks | **`$14 w/ CALC14`** | [Get Pack 04](https://yibai4.gumroad.com/l/evgdqu) |
| **Mega-Bundle v2.0 — All-Access Suite** | Complete research + STEM visualization + SymPy verification bundle across Packs 01–05 | **`$45 w/ BUNDLE45`** | [Get Mega-Bundle v2.0](https://yibai4.gumroad.com/l/hrtmnw) |

---

## Library API

Import directly in Node.js ESM:

```js
import { auditPhysicsLatex, autoFixPhysicsLatex } from 'physics-latex-referee';

const report = auditPhysicsLatex({
  title: 'SSH Chain',
  latexText: '\\begin{equation} H = v + w \\label{eq:h} \\end{equation}'
});
console.log(report.verdict, report.score); // VERIFIED 100

const fixed = autoFixPhysicsLatex({ latexText: 'E_{tot} = 15 meV' });
console.log(fixed.beforeScore, '->', fixed.afterScore, fixed.fixedLatex);
```

---

## Live 24-Model Interactive Physics Lab & STEM Kits

Explore 24 deterministic, browser-native 60fps physics and math simulations (zero install, dark cinema & lecture paper themes, `1920x1080` PNG & WebM export) alongside our production STEM kits:

| Resource | Link |
| :--- | :--- |
| **Live 24-Model Interactive Physics Lab (`/lab`)** | [actionbridge-mcp-hf3mflzhvq-de.a.run.app/lab](https://actionbridge-mcp-hf3mflzhvq-de.a.run.app/lab) |
| **Live 1080p Showcase (`/showcase`)** | [actionbridge-mcp-hf3mflzhvq-de.a.run.app/showcase](https://actionbridge-mcp-hf3mflzhvq-de.a.run.app/showcase) |
| **All-Access STEM & MCP Mega-Bundle (Packs 01-06)** | [yibai4.gumroad.com/l/hrtmnw](https://yibai4.gumroad.com/l/hrtmnw) |

---

## License

MIT © 2026 **Yibai Studio / ActionBridge Labs** (`yibai2175@gmail.com`).
