# Physics LaTeX Referee — Repository Rules (`AGENTS.md`)

## 1. Architecture & Key Paths
- `bin/physics-latex-referee.mjs`: CLI entrypoint.
- `lib/latex-audit.mjs`: Deterministic 9-check 3-state (`VERIFIED` / `REFUTED` / `UNDECIDED`) physics LaTeX linter and auto-fixer.
- `action.yml`: GitHub Action definition.
- `examples/` & `test/selftest.mjs`: Reference `.tex` fixtures and self-test suite.

## 2. Verification Commands (Required Before Commit)
- Full test suite: `npm test` (`node test/selftest.mjs`) — must exit `0`.
- Library self-test: `npm run self-test` (`node lib/latex-audit.mjs --self-test`) — must exit `0`.
- Clean fixture smoke check: `npm run lint:examples` (`node bin/physics-latex-referee.mjs examples/clean_ssh_paper.tex`).

## 3. Non-Negotiable Invariants
1. **Zero Runtime Dependencies**: Keep `package.json` free of third-party runtime dependencies; target Node.js `>=20` built-ins only.
2. **Deterministic 3-State Output**: Preserve exact `VERIFIED` / `REFUTED` / `UNDECIDED` classification semantics and never silently weaken physics/unit checks.
3. **Backward-Compatible CLI & Action Contract**: Do not break `action.yml` inputs/outputs or CLI exit codes without an intentional major version bump.
4. **Public Privacy & Clean Fixtures**: Keep all example `.tex` files synthetic/generic; never commit unpublished private manuscripts, local paths, or personal identifying details.
