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
- **Interactive Physics LaTeX Checker & Guide:** [EN](https://yibai2175-ai.github.io/tools/physics-latex-checker/) · [JP](https://yibai2175-ai.github.io/jp/tools/physics-latex-checker/) · [Full Reference](https://yibai2175-ai.github.io/physics-latex-checker/)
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
| 9 | `NUMERIC_IDENTITY_SANITY` | Deterministic contradictions including `2 + 2 = 5`, `\sin^2(\theta) + \cos^2(\theta) = 2`, `P(x) = -0.3`, `\|v\|^2 = -4`, `\langle\psi\|\psi\rangle = -1`, density-matrix trace/purity (`\mathrm{Tr}(\rho) \neq 1`, `\mathrm{Tr}(\rho^2) \notin [0,1]`), relativistic limits (`\gamma < 1`, `\|v/c\| > 1`), and negative variance/uncertainty (`\sigma^2 < 0`, `\mathrm{Var}(X) < 0`, `(\Delta x)^2 < 0`) | Never (refuses to guess math) |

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

# Preview non-mutating unified diff of safe LaTeX/notation repairs
node bin/physics-latex-referee.mjs --fix-preview examples/flawed_quantum_draft.tex

# Preview auto-fixes to stdout (writes summary to stderr)
node bin/physics-latex-referee.mjs --fix examples/flawed_quantum_draft.tex > fixed.tex

# Rewrite .tex files in-place across a whole manuscript directory
node bin/physics-latex-referee.mjs --fix --in-place sections/

# Emit JSON or GitHub PR-comment Markdown reports (with shields.io badge)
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
| `--fix-preview` | Strictly non-mutating dry-run outputting a unified diff preview of safe LaTeX/notation repairs without modifying source `.tex` files (cannot be combined with `--in-place`). Embeds a fenced diff block when combined with `--markdown`, or `fix.diff` with `--json`. |
| `--in-place`, `-i` | Write auto-fixed output back to source `.tex` file(s). Implies `--fix`. |
| `--json` | Emit structured JSON with per-file verdicts, scores, checks, and fix summaries. |
| `--markdown` | Emit a GitHub-flavored PR-comment Markdown report with shields.io `PASS`/`WARN`/`FAIL` badge and check breakdown table, ready for `$GITHUB_STEP_SUMMARY` or PR comments. |
| `--strict` | Fail with exit code `1` on `UNDECIDED` (warning-only) verdicts as well as `REFUTED`. |
| `--help`, `-h` | Show usage help. |
| `--version`, `-v` | Show version (`1.0.0`). |

### Sample Output (Executed Verbatim)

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

#### `--markdown` PR-Comment Report

````markdown
$ node bin/physics-latex-referee.mjs --markdown examples/flawed_quantum_draft.tex
## Physics LaTeX Referee Report

![LaTeX Audit: FAIL](https://img.shields.io/badge/LaTeX_Audit-FAIL-red) ![Score: 10/100](https://img.shields.io/badge/Score-10%2F100-red)

**Overall Verdict:** `REFUTED` | **Files Scanned:** 1 | **Min Score:** 10/100 | **Avg Score:** 10/100 | **Mode:** audit

| File | Verdict | Score | Equations | Symbols | Fixes |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `examples/flawed_quantum_draft.tex` | `REFUTED` | 10/100 | 2 | 50 | 0 |

### `examples/flawed_quantum_draft.tex` — `REFUTED` (10/100)

| Check | Verdict | Finding | Fix Guidance |
| :--- | :--- | :--- | :--- |
| `MATH_DELIMITERS` | `REFUTED` | Line 13: Unclosed math delimiter $ | Balance every $...$, $$...$$, \(...\), \[...\], and \begin{...}/\end{...} pair. |
| `SYMBOL_DRIFT` | `REFUTED` | Subscript drift: E (tot): E_{tot} vs E_{\mathrm{tot}} \| Greek variant drift: \varphi vs \phi | Standardize multi-letter subscripts to \mathrm{...} and pick one Greek glyph form (e.g. \phi vs \varphi) manuscript-wide. |
| `VECTOR_NOTATION` | `REFUTED` | Mixed arrow (\vec{k}) and boldface (\mathbf{k} / \bm) notation for the same physical vector. | Standardize every vector symbol to a single convention (APS/PRB prefers \mathbf{k} or \bm{k}). |
| `DIFFERENTIAL_OPERATOR` | `UNDECIDED` | Found italic differentials (\frac{df}{dk}) inside integrals or ordinary derivatives instead of upright \mathrm{d}. | Use \,\mathrm{d}x (with thin space \,) and \frac{\mathrm{d}f}{\mathrm{d}t} so differentials stay distinct from variable d. |
| `BRACKET_COMMUTATOR` | `REFUTED` | Line 9: Unclosed '[' (missing ']') | Ensure every \left has a matching \right (use \right. for invisible closures) and close all [A, B] commutators. |
| `EQUATION_LABELS` | `REFUTED` | Missing \label{eq:...} in Line 5 (\begin{equation}), Line 9 (\begin{align}) \| Undefined \ref/\eqref target(s): eq:chiral_sym | Add \label{eq:name} to every numbered equation/align row (or \notag for intermediate algebraic steps). |
| `COLUMN_OVERFLOW` | `REFUTED` | Row exceeds 75-token single-column budget without split/multline: Line 9 (133 tokens, numerator 103 tokens). | Break wide numerators/chains with \begin{split} or \begin{multline}, or factor out an auxiliary dimensionless symbol. |
| `PHYSICAL_UNITS` | `UNDECIDED` | Missing \hbar in quantum time-evolution/commutator without explicit \hbar = 1 declaration; Thermal ratio E/T or \beta=1/T omits k_B without declaring k_B = 1; Italic physical unit(s) inside math mode (15 meV) | State natural-unit conventions explicitly (\hbar = 1, k_B = 1) and wrap units in \mathrm{...} or \text{...}. |
| `NUMERIC_IDENTITY_SANITY` | `VERIFIED` | Scanned 7 math block(s) with zero deterministic arithmetic, trig, probability, norm, density-matrix, relativistic, or variance contradictions. | No action needed. |

> Powered by [physics-latex-referee](https://github.com/yibai2175-ai/physics-latex-referee) · Guide: [EN](https://yibai2175-ai.github.io/tools/physics-latex-checker/) / [JP](https://yibai2175-ai.github.io/jp/tools/physics-latex-checker/) · Free browser sandbox: [/lab#linter](https://actionbridge-mcp-hf3mflzhvq-de.a.run.app/lab#linter) · Need SymPy Hamiltonian & Berry curvature verification? [Pack 02 v4.1 ($24)](https://yibai4.gumroad.com/l/lekie)
````

#### `--fix-preview` Unified Diff (Non-Mutating)

```diff
$ node bin/physics-latex-referee.mjs --fix-preview examples/flawed_quantum_draft.tex
[FIX-PREVIEW] examples/flawed_quantum_draft.tex: REFUTED (10/100) -> UNDECIDED (94/100), 9 fix(es) previewed (source unchanged).
--- a/examples/flawed_quantum_draft.tex
+++ b/examples/flawed_quantum_draft.tex
@@ -1,14 +1,16 @@
 \documentclass[aps,prb,twocolumn]{revtex4-2}
 \begin{document}
-We analyze a perturbed Bloch Hamiltonian $H(\mathbf{k})$ with phase $\phi$, energy $E_{\mathrm{tot}}$, gap parameter $\Delta = 15 meV$, and temperature $T$.
+We analyze a perturbed Bloch Hamiltonian $H(\mathbf{k})$ with phase $\phi$, energy $E_{\mathrm{tot}}$, gap parameter $\Delta = 15\,\mathrm{meV}$, and temperature $T$.
 First, the chiral symmetry and Berry phase satisfy Eq.~\eqref{eq:chiral_sym}:
 \begin{equation}
-  \sigma_z H(\vec{k}) \sigma_z = -H(\mathbf{k}) + E_{tot} + \varphi
+  \sigma_z H(\mathbf{k}) \sigma_z = -H(\mathbf{k}) + E_{\mathrm{tot}} + \phi \label{eq:chiral_sym}
 \end{equation}
 The winding integral and thermal propagator are written as
 \begin{align}
-  W &= \int_0^{2\pi} \left( \frac{df}{dk} dk + [H, \sigma_z \right. \\
-  Z &= e^{-E/T} + i\partial_t \psi + \sum_{n=1}^{N} \frac{a_n b_n c_n d_n + e_n f_n g_n h_n + p_n q_n r_n s_n + u_n v_n w_n x_n + y_n z_n \alpha_n \beta_n + \gamma_n \delta_n \epsilon_n \zeta_n + \eta_n \theta_n \kappa_n \lambda_n + \mu_n \nu_n \xi_n \rho_n}{1 + \lambda_n^2}
+  W &= \int_0^{2\pi} \left( \frac{\mathrm{d}f}{\mathrm{d}k} \,\mathrm{d}k + [H, \sigma_z] \right. \label{eq:auto_1} \\
+  Z &= e^{-E/(k_{\mathrm{B}} T)} + \mathrm{i}\hbar\partial_t \psi + \sum_{n=1}^{N} \frac{1}{1 + \lambda_n^2} \left( a_n b_n c_n d_n \right. \notag \\
+  &\quad \left. + e_n f_n g_n h_n + p_n q_n r_n s_n + u_n v_n w_n x_n + y_n z_n \alpha_n \beta_n \notag \\
+  &\quad + \gamma_n \delta_n \epsilon_n \zeta_n + \eta_n \theta_n \kappa_n \lambda_n + \mu_n \nu_n \xi_n \rho_n \right) \label{eq:auto_2}
 \end{align}
-Finally, an unclosed inline dispersion remains: $E = \hbar \omega
+Finally, an unclosed inline dispersion remains: $E = \hbar \omega$
 \end{document}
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

`physics-latex-referee` handles deterministic **LaTeX notation, typography, structural, and elementary physics/identity contradiction checks**. Pair it with the open-source [`sympy-physics-verifier` (`c08d273`)](https://github.com/yibai2175-ai/sympy-physics-verifier) 3-state residual engine or companion research packs from Yibai Studio:

| Resource | What You Get | Price | Link |
| :--- | :--- | :---: | :--- |
| **Browser Linter (`/lab#linter`)** | Instant zero-login 9-check audit + 1-click Auto-Fix in any browser (`actionbridge-mcp-00077-zzk` live) | **Free** | [Open `/lab#linter`](https://actionbridge-mcp-hf3mflzhvq-de.a.run.app/lab#linter) |
| **SymPy Physics Verifier (`c08d273`)** | Open-source 3-state (`VERIFIED`/`REFUTED`/`UNDECIDED`) symbolic residual engine for physics claims | **Free / OSS** | [sympy-physics-verifier](https://github.com/yibai2175-ai/sympy-physics-verifier) |
| **Interactive Checker (EN / JP)** | Instant arXiv, APS/PRB, and Nature Physics notation & referee checks | **Free** | [EN](https://yibai2175-ai.github.io/tools/physics-latex-checker/) / [JP](https://yibai2175-ai.github.io/jp/tools/physics-latex-checker/) |
| **SEO Verification Guide** | Full checklist for arXiv, APS/PRB, and Nature Physics notation & referee checks | **Free** | [Read Guide](https://yibai2175-ai.github.io/physics-latex-checker/) |
| **Pack 02 v4.1 — AI Physics Referee Cross-Audit & SymPy Suite** | Full SymPy Hamiltonian hermiticity, chiral/TRS/PHS symmetry, Berry curvature & residual verification workflows | **`$24`** | [Get Pack 02 v4.1](https://yibai4.gumroad.com/l/lekie) |
| **Pack 04 — Symbolic Calculus & Verification Kit** | Automated analytical derivation, unit consistency, and SymPy verification notebooks | **`$14 w/ CALC14`** | [Get Pack 04](https://yibai4.gumroad.com/l/evgdqu) |
| **All-Access Bundle v6.5 (Packs 01-06)** | Complete research + STEM visualization + SymPy verification + MCP suite across Packs 01–06 (`67% OFF`, reg. `$59`) | **`$135 → $45 w/ BUNDLE45` (`67% OFF`, reg. `$59`)** | [Get All-Access Bundle v6.5](https://yibai4.gumroad.com/l/hrtmnw) |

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

## Live 24-Model Interactive Physics Lab, 22-Tool MCP Playground & Storefront

Explore 24 deterministic, browser-native 60fps physics and math simulations (zero install, dark cinema & lecture paper themes, `1920x1080` PNG & WebM export), **`22` live read-only `/mcp` tools (`actionbridge-mcp v2.2.0`, revision `actionbridge-mcp-00077-zzk` live, `44` presets + 1-click Markdown Audit Report + shareable `?tool=&preset=&autorun=1` deep links; `5,883` tok / `95/100 PASS`, `BURIED_NORMATIVE_CONSTRAINT`)**, and **`30/30` EN/JP free browser tools (`60` localized pages, `135` sitemap routes, `60/60` reciprocal `hreflang`)**:

| Resource | Link |
| :--- | :--- |
| **Live 24-Model Interactive Physics Lab (`/lab`)** | [actionbridge-mcp-hf3mflzhvq-de.a.run.app/lab](https://actionbridge-mcp-hf3mflzhvq-de.a.run.app/lab) |
| **Live 22-Tool MCP Playground (`/playground`, `v2.2.0`, `actionbridge-mcp-00077-zzk`)** (`44` presets + 1-click Markdown Audit Report + `?tool=&preset=&autorun=1` deep links) | [actionbridge-mcp-hf3mflzhvq-de.a.run.app/playground](https://actionbridge-mcp-hf3mflzhvq-de.a.run.app/playground) · [Dogfood Audit (`5,883` tok / `95/100 PASS`)](https://actionbridge-mcp-hf3mflzhvq-de.a.run.app/playground?tool=audit_mcp_token_budget&preset=dogfood) |
| **Glama MCP Connector (`TDQS 4.2/5.0`)** | [glama.ai/mcp/connectors/io.github.yibai2175-ai/actionbridge-mcp](https://glama.ai/mcp/connectors/io.github.yibai2175-ai/actionbridge-mcp) |
| **Live 1080p Showcase (`/showcase`)** | [actionbridge-mcp-hf3mflzhvq-de.a.run.app/showcase](https://actionbridge-mcp-hf3mflzhvq-de.a.run.app/showcase) |
| **Free Browser Tools Hub (`30/30` EN/JP, `60` localized pages, `135` sitemap routes, `60/60` reciprocal `hreflang`)** | [EN](https://yibai2175-ai.github.io/tools/) · [JP](https://yibai2175-ai.github.io/jp/tools/) |
| **Tool #23: RFC 9728 PRM JSON & `WWW-Authenticate` Generator** | [EN](https://yibai2175-ai.github.io/tools/rfc9728-prm-json-generator/) · [JP](https://yibai2175-ai.github.io/jp/tools/rfc9728-prm-json-generator/) |
| **Tool #24: OAuth 2.1 JWT `aud`/`iss`/`scope` & PKCE Inspector** | [EN](https://yibai2175-ai.github.io/tools/mcp-jwt-aud-pkce-inspector/) · [JP](https://yibai2175-ai.github.io/jp/tools/mcp-jwt-aud-pkce-inspector/) |
| **Tool #25: `stdio` → Streamable HTTP + OAuth 2.1 Migrator** | [EN](https://yibai2175-ai.github.io/tools/mcp-stdio-to-streamable-http-migrator/) · [JP](https://yibai2175-ai.github.io/jp/tools/mcp-stdio-to-streamable-http-migrator/) |
| **Tool #26: `307/308` Redirect, CORS & JSON-RPC Simulator** (`7` scenarios + Caddy, `HTTPS_DOWNGRADE_REDIRECT`, `BROWSER_ORIGIN_BLOCKED`) | [EN](https://yibai2175-ai.github.io/tools/mcp-error-cors-redirect-simulator/) · [JP](https://yibai2175-ai.github.io/jp/tools/mcp-error-cors-redirect-simulator/) |
| **Tool #27: Legacy HTTP+SSE → Streamable HTTP Migrator** | [EN](https://yibai2175-ai.github.io/tools/mcp-sse-to-streamable-http-migrator/) · [JP](https://yibai2175-ai.github.io/jp/tools/mcp-sse-to-streamable-http-migrator/) |
| **Tool #28: OAuth 2.1 Least-Privilege Scope & Step-Up Auth Designer** | [EN](https://yibai2175-ai.github.io/tools/mcp-oauth-scope-matrix-designer/) · [JP](https://yibai2175-ai.github.io/jp/tools/mcp-oauth-scope-matrix-designer/) |
| **Tool #29: DCR vs CIMD Client Registration Advisor** | [EN](https://yibai2175-ai.github.io/tools/mcp-dcr-cimd-registration-advisor/) · [JP](https://yibai2175-ai.github.io/jp/tools/mcp-dcr-cimd-registration-advisor/) |
| **Tool #30: MCP Compliance Readiness Scorecard** | [EN](https://yibai2175-ai.github.io/tools/mcp-compliance-readiness-scorecard/) · [JP](https://yibai2175-ai.github.io/jp/tools/mcp-compliance-readiness-scorecard/) |
| **Pack 06 `v6.0` — Production MCP & OAuth 2.1 Kit (`$19` w/ `MCP19`)** | [yibai4.gumroad.com/l/wzhtph](https://yibai4.gumroad.com/l/wzhtph) |
| **All-Access Bundle v6.5 (Packs 01-06)** (`$135 → $45` w/ `BUNDLE45`, `67% OFF`, reg. `$59`) | [yibai4.gumroad.com/l/hrtmnw](https://yibai4.gumroad.com/l/hrtmnw) |
| **48h Done-For-You MCP Migration Sprint (`$149`)** | [yibai4.gumroad.com/l/tzjabr](https://yibai4.gumroad.com/l/tzjabr) |

---

## License

MIT © 2026 **Yibai Studio / ActionBridge Labs** (`yibai2175@gmail.com`).
