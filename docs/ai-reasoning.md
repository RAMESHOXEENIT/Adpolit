# AI Reasoning Rules

The single most important rule in the product:

> **The AI should not guess why advertising performance changed. It should first
> identify WHAT changed, collect EVIDENCE, check relevant CONTEXT, and only then
> provide a possible explanation and recommendation.**

## Enforced structure (Modules 22 & 24)

Every AI answer follows:

```
OBSERVATION      — the measured change (from the KPI engine, quoted exactly)
     ↓
EVIDENCE         — the numbers supporting it (CPC, CVR, CTR, spend, …)
     ↓
POSSIBLE CAUSES  — only causes tied to evidence; "insufficient evidence" is valid
     ↓
CONTEXT CHECK    — campaign changes, business events, observed history, seasonality
     ↓
CONFIDENCE       — High / Medium / Low (computed from available evidence)
     ↓
RECOMMENDATION   — what to INVESTIGATE or CONSIDER; never "I changed X"
```

## Hard rules

1. **Human decides.** The AI never claims to have changed budgets, campaigns,
   bids, or ads. Controlled actions (Module 41) require explicit human approval.
2. **No invented causes.** If the evidence pack doesn't support a cause, say so
   and lower confidence to Low.
3. **Metrics are computed by the app.** The model reads pre-calculated KPIs from
   the context pack; it never does arithmetic on raw rows.
4. **Seasonality labeling.** "Observed account history" (evidence) vs.
   "industry assumption" (weak prior) must always be distinguished.
5. **Tool whitelist only.** Nine read-only tools (`src/lib/ai/tools.ts`), each
   org-scoped by RLS and audited; unknown tool names are rejected.
6. **Business events first.** Check user-recorded closures/vacations/promotions
   before attributing a decline to advertising.

## Confidence scoring (`assessConfidence`)

Points: significant KPI mover (+1) · campaign changes found (+1) ·
anomalies found (+1) · business events found (+1) · seasonality found (+1)

- ≥ 3 points → **High**
- 1–2 points → **Medium**
- 0 points → **Low** → recommendation becomes "investigate before acting"

## Example output

```
OBSERVATION: CPL changed +42.0% ($58.20 → $82.60).
EVIDENCE:
  - CPL: 82.6 vs 58.2 previous period (+42.0%)
  - CPC: 4.85 vs 4.10 previous period (+18.3%)
  - CVR: 3.1% vs 3.9% previous period (-20.5%)
POSSIBLE CAUSES:
  - Higher traffic cost combined with lower conversion performance may have
    contributed to the CPL increase.
CONTEXT: A budget change was detected on Sep 20 ($50 → $80/day).
CONFIDENCE: Medium
RECOMMENDATION: Review search terms/targeting, landing-page conversion
performance, and recent campaign changes before adjusting budget or bids.
```

## System prompt location

The canonical prompt is `SYSTEM_PROMPT` in `src/lib/ai/client.ts`. UI rendering
of the sections lives in `src/app/(app)/chat/page.tsx` (`Explanation`).
