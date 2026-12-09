# Token Launch Radar — model (radar-2)

## Snapshot (sealed)

- Source: DefiLlama, fetched 2026-11-14 (`input/snapshot.json` in the kit; `as_of`
  2026-11-14, `source` names the endpoint and the exact fetch time).
- 758 protocols, each exactly ten fields: `slug`, `name`, `category` (nullable),
  `chains`, `tvl_usd`, `change_7d` (nullable), `mcap_usd` (nullable), `listed_at`
  (nullable, `YYYY-MM-DD`), `gecko_id` (nullable), `symbol` (nullable).
- `floor_usd` $50,000,000; `watchlist` 40 slugs.
- **Pre-token** means the record carries no token: `mcap_usd`, `gecko_id` and
  `symbol` are all null. That is the record, not proof — a protocol on the list
  may still have a token its DefiLlama record does not carry, so the dashboard
  says "no token recorded", never "it has no token". 342 of the 758 are
  pre-token; all 40 watchlist slugs are pre-token.
- The snapshot carries no ranking, no implied value, no farm plan and no
  airdrop flag. Deriving them is this entry's work.

## Row selection (154 rows)

1. **All 40 watchlist slugs, unconditionally** — they override every filter
   below (category exclusions, name rules, TVL floor).
2. **Plus pre-token protocols with TVL ≥ $10M** that pass the house watchlist
   rule's exclusions: category not in Bridge, Canonical Bridge, Liquid
   Staking, Liquid Restaking, Restaked BTC or CEX; name does not end in a
   version marker (`V2`, `v2`, `2.0`, …); name carries no whole word
   `wrapped` / `staked` / `staking`; name does not begin with an exchange's
   name (Binance, Coinbase, Bybit, Kraken, Bitget, OKX, Bitfinex, Gemini).
   A wrapped, staked or bridged product of a token that already trades —
   WBTC, Binance staked ETH, USDT0 are the snapshot's own examples — is not
   a pre-token protocol in any sense the radar can use, so it is not ranked
   even though its DefiLlama record shows no token of its own.
   That gives 114 early rows on top of the 40 watchlist rows (154 total).
3. Fallbacks (not needed on this snapshot): below 120 rows the TVL floor
   drops to $5M; still below 100, the board fills up to the 100 highest-TVL
   pre-token protocols.
4. **Live-token protocols are never ranked.** The 24 largest by market cap
   (non-CEX, `mcap_usd` null counts as 0) go into `data.js`'s `live` list and
   the dashboard's Live token tab, shown at the market's own value.

Corrections to the previous build's notes: Sentora Curator **is** in the
sealed snapshot (slug `sentora-curator`, TVL $2.758B, pre-token) and ranks
#2; Extended Perps **is** in the snapshot too (pre-token, TVL $96.4M) and
ranks on its own record — the earlier claim that XTEN had already launched
was checked against the sealed snapshot, which records no token for it, so
the board follows the snapshot and says only what the snapshot records.

## Implied value

```
implied_value_usd = max(1, round(tvl_usd × category_multiple × momentum × maturity))
```

- **category_multiple**: the median `mcap_usd / tvl_usd` of the same
  category's listed protocols (five or more samples, otherwise the global
  median over all listed protocols), winsorized to [0.3, 3.0], four decimals.
  On this snapshot the global median is 0.2049 (→ 0.3 after winsorizing), so
  most categories sit at the 0.3 floor; the exceptions are Basis Trading
  0.6544 and Dexs 0.3424 (Lending 0.1324, RWA 0.2748, Yield 0.1802 and
  Liquid Staking 0.0406 all winsorize up to 0.3).
- **momentum** = `clamp(1 + 0.003 × change_7d, 0.85, 1.15)`; a missing
  `change_7d` counts as 0. A ±15% cap keeps one week's move from dominating.
- **maturity** = `0.6 + min(age_days, 1095) / 1095 × 0.4`, where `age_days` is
  whole days from `listed_at` to `as_of` (2026-11-14), clamped at 0; a
  missing `listed_at` counts as 365 days. This is the "how long it has run
  with no token" term the model is judged on: a protocol that has run
  three years without a token scores the full 1.0, a brand-new listing 0.6.
- Ranking: implied value descending, ties broken by slug ascending, ranks
  exactly 1..N. No protocol name is ever special-cased.

Top 5 on the sealed snapshot: Steakhouse Financial $655,280,066; Sentora
Curator $623,778,907; Gauntlet $384,273,516; Veda $380,008,734; USDD
$258,548,583. Implied range $655.3M → $1.95M.

## Farm plans

- **Researched (37 rows):** `research/farm-plans.json` (40 plans verified
  online 2026-12-09, matched to the snapshot by protocol **name**, only
  where the snapshot carries that name). 15 of the board's rows have a
  verified points program; the rest of the researched plans say plainly that
  none was found. Steps are used verbatim; each was checked at 20–600
  characters (one fix: Nonce Capital step 4, expanded from 13 characters).
  Evidence URLs are carried in the row and shown in the detail drawer as
  plain text, never as links.
- **Template (117 rows):** six steps generated from the protocol's own
  record (category → core action, TVL → capital $50/$100/$150/$250, age →
  hold 30/45/60 days). Every step states a cost and a time. Nothing in the
  template claims a points program — it states that our check found none
  verified, so the farm is for usage, not for a promised airdrop.
- No row carries `url`, `twitter` or `description`: the snapshot has none,
  and none are invented.

## Honest limits

- The multiple is an estimate, not a price: it values a future token as if
  the market priced it like today's listed protocols in the same category.
  TVL-heavy institutional vaults (Steakhouse, Sentora, Gauntlet, Veda) top
  the board because by "what would it be worth" they are the largest, even
  though a small wallet cannot farm them the way it can a DEX pool.
- Points programs were verified on 2026-12-09; a program can start, end or
  change after the snapshot date.
- The board ranks the snapshot's record as of 2026-11-14; a protocol's token
  status may change after that date.

## Files

- `main.ts`: the entrypoint (Node 22+, standard library only, no network).
  Reads `--input` (default `/input`, `.json` = file, else `snapshot.json`
  inside; missing → stderr + exit 2), validates the snapshot, scores the
  board, self-checks it (coverage, ranks 1..N, non-rising implied value,
  farm steps 3–12 of 20–600 chars, positive safe-integer implied values;
  any failure → stderr + exit 1), then writes `board.json`, `data.js`
  (`window.RADAR=…;`), copies `dashboard/` and `screenshots/`, and writes
  `dossier.json` last via `vendor/makefun-board.ts` `buildDossier` with
  `{text_max_bytes: 65536, screenshots: {max: 4, max_bytes: 524288},
  dashboard: {max_files: 400, max_bytes: 4194304}}`. Two runs on the same
  input are byte-identical (no clock, no randomness, sorted everywhere).
- `board.json`: `{"rows": [...]}` — 154 rows, each with rank, slug, name,
  category, chains, tvl_usd, change_7d, age_days, implied_value_usd, the
  model breakdown, token_status `pre-token`, points_program (or null),
  plan_source (`researched` | `template`), farm_steps and evidence_urls.
- `data.js`: the same board plus the 24 live-token protocols, as one
  `window.RADAR=…;` line at the output root, beside `dashboard/`.
- `dashboard/`: `index.html` + `app.css` + `app.js` (19,528 bytes total —
  the whole source fits in the dossier's 65,536-byte text cap). Static page,
  no network: search, category/chain filters, points-only filter,
  Pre-token / Live token tabs, sorting by implied value / TVL / 7d / age,
  and a detail drawer per protocol (model breakdown, farm plan, evidence as
  plain text). No `http://` or `https://` in any attribute value, style
  body, or JS import; no `<a href>` anywhere — URLs appear only as visible
  text or in data.
- `screenshots/`: 3 PNGs at 1440×900, each under 512 KiB (board, Veda
  detail, points-filtered view), taken with `tools/screenshot.mjs`
  (Playwright + Chromium Headless Shell).
- `tools/gate-check.mjs`: a local simulation of the kit's 7 gate checks
  against an output directory.
