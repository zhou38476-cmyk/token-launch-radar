// Token Launch Radar — token-radar-01 entry (Node 22+, standard library only, no network).
//
// Reads the sealed DefiLlama snapshot (default /input/snapshot.json), scores every
// pre-token protocol with the model in MODEL.md, and writes to the output directory:
//   board.json     the ranked board, {"rows": [...]}
//   data.js        window.RADAR = {...};  — the dashboard's whole dataset, no fetch
//   dashboard/    a copy of this repository's dashboard/
//   screenshots/  a copy of this repository's screenshots/ (3 images)
//   dossier.json   buildDossier() of the dashboard + screenshots, written last
//
// Usage:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
//   node main.ts --input <snapshot.json|directory> --output <dir>
// --input defaults to /input (a .json path is a file, anything else gets snapshot.json
// appended); --output defaults to $MAKEFUN_OUTPUT_DIR, else /output. Both flags also
// accept the --name=value spelling. A missing snapshot exits 2; a board that fails the
// pre-write self-check exits 1. Two runs on the same input are byte-identical.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-board.ts';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PLANS_FILE = join(ROOT, 'research', 'farm-plans.json');

const MODEL_VERSION = 'radar-2';
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const DASHBOARD_CAPS = { max_files: 400, max_bytes: 4_194_304 };
const LIVE_ROWS = 24;
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;
const DAY_MS = 86_400_000;

// ---------------------------------------------------------------- arguments

/** --name <value>, --name=<value>, or the fallback. */
function flag(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

const inputArg = flag('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory>\n`);
  process.exit(2);
}
const outDir = flag('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

// ---------------------------------------------------------------- snapshot

interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

function asNumber(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function asText(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot has no as_of date');
  if (typeof o.source !== 'string' || o.source.length === 0) throw new SnapshotError('snapshot has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot has no watchlist of slugs');
  const protocols: SnapshotProtocol[] = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || p.slug.length === 0 || typeof p.name !== 'string' || p.name.length === 0) {
      throw new SnapshotError(`protocol ${i} lacks a slug or a name`);
    }
    const tvl = asNumber(p.tvl_usd);
    if (tvl === null || tvl < 0) throw new SnapshotError(`protocol ${i} lacks a TVL`);
    return {
      slug: p.slug,
      name: p.name,
      category: asText(p.category),
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: tvl,
      change_7d: asNumber(p.change_7d),
      mcap_usd: asNumber(p.mcap_usd),
      listed_at: asText(p.listed_at),
      gecko_id: asText(p.gecko_id),
      symbol: asText(p.symbol),
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

// ---------------------------------------------------------------- model

/** A protocol records no token when DefiLlama carries no market cap, no Gecko id and no symbol. */
function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whole days from `listedAt` to `asOf`, clamped at zero; null when either date is absent or bad. */
function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/**
 * One category multiple per category: the median mcap/TVL of that category's listed
 * protocols (five or more samples), else the median over every listed protocol.
 * Winsorized to [0.3, 3.0] and rounded to four decimals. Computed once per snapshot,
 * never per protocol, so the same input always scores the same way.
 */
function categoryMultiples(protocols: SnapshotProtocol[]): Map<string | null, number> {
  const listed = protocols.filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const byCategory = new Map<string | null, number[]>();
  const all: number[] = [];
  for (const p of listed) {
    const ratio = p.mcap_usd! / p.tvl_usd;
    all.push(ratio);
    const bucket = byCategory.get(p.category) ?? [];
    bucket.push(ratio);
    byCategory.set(p.category, bucket);
  }
  const global = all.length > 0 ? median(all) : 1;
  const out = new Map<string | null, number>();
  const categories = new Set<string | null>(protocols.map((p) => p.category));
  for (const c of categories) {
    const sample = byCategory.get(c) ?? [];
    const raw = sample.length >= 5 ? median(sample) : global;
    out.set(c, round4(clamp(raw, 0.3, 3.0)));
  }
  return out;
}

interface Scored {
  p: SnapshotProtocol;
  implied: number;
  categoryMultiple: number;
  momentum: number;
  maturity: number;
  age: number | null;
  ageForModel: number;
}

/**
 * implied = max(1, round(tvl x category_multiple x momentum x maturity))
 *   momentum = clamp(1 + 0.003 x change_7d, 0.85, 1.15); a missing change_7d counts as 0.
 *   maturity = 0.6 + min(age_days, 1095) / 1095 x 0.4; a missing listed_at counts as 365 days.
 */
function score(p: SnapshotProtocol, asOf: string, multiples: Map<string | null, number>): Scored {
  const age = ageDays(asOf, p.listed_at);
  const ageForModel = age ?? 365;
  const categoryMultiple = multiples.get(p.category) ?? 0.3;
  const momentum = round4(clamp(1 + 0.003 * (p.change_7d ?? 0), 0.85, 1.15));
  const maturity = round4(0.6 + (Math.min(ageForModel, 1095) / 1095) * 0.4);
  const implied = Math.max(1, Math.round(p.tvl_usd * categoryMultiple * momentum * maturity));
  return { p, implied, categoryMultiple, momentum, maturity, age, ageForModel };
}

// ---------------------------------------------------------------- row choice

/**
 * The house watchlist rule's exclusions, applied only to protocols beyond the
 * watchlist (the watchlist itself is unconditional): a wrapped, staked or bridged
 * product of a token that already trades is not a pre-token protocol in any sense
 * the radar can use — WBTC, Binance staked ETH and USDT0 are the snapshot's own
 * examples — nor is an exchange's own product, a versioned pool, or a CEX.
 */
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const VERSIONED_NAME = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_NAME = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_NAME = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

function isHouseExcluded(p: SnapshotProtocol): boolean {
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return true;
  if (VERSIONED_NAME.test(p.name)) return true;
  if (WRAPPED_NAME.test(p.name)) return true;
  if (EXCHANGE_NAME.test(p.name)) return true;
  return false;
}

/**
 * The board: every watchlist slug, plus pre-token protocols at or above the TVL
 * floor that pass the house exclusions. Below 120 rows the floor drops to $5M;
 * still below 100, the board fills up to the 100 highest-TVL pre-token protocols.
 * Ranked by implied value descending, ties broken by slug, ranks 1..N.
 */
function chooseRows(snapshot: Snapshot): SnapshotProtocol[] {
  const bySlug = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = bySlug.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  const fill = (floor: number): void => {
    for (const p of snapshot.protocols) {
      if (!chosen.has(p.slug) && isPreToken(p) && p.tvl_usd >= floor && !isHouseExcluded(p)) chosen.set(p.slug, p);
    }
  };
  fill(10_000_000);
  if (chosen.size < 120) fill(5_000_000);
  if (chosen.size < 100) {
    const top = snapshot.protocols
      .filter((p) => !chosen.has(p.slug) && isPreToken(p))
      .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
      .slice(0, 100 - chosen.size);
    for (const p of top) chosen.set(p.slug, p);
  }
  return [...chosen.values()];
}

// ---------------------------------------------------------------- farm plans

interface ResearchedPlan {
  name: string;
  points_program: string;
  farm_steps: string[];
  evidence_urls: string[];
}

/** The researched plans, keyed by protocol name; only a name the snapshot carries is used. */
function loadPlans(): Map<string, ResearchedPlan> {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(PLANS_FILE, 'utf8'));
  } catch {
    throw new SnapshotError(`cannot read the researched farm plans at ${PLANS_FILE}`);
  }
  if (!Array.isArray(raw)) throw new SnapshotError('the researched farm plans are not an array');
  const out = new Map<string, ResearchedPlan>();
  for (const v of raw) {
    if (typeof v !== 'object' || v === null) continue;
    const p = v as Record<string, unknown>;
    if (typeof p.name !== 'string') continue;
    out.set(p.name, {
      name: p.name,
      points_program: typeof p.points_program === 'string' ? p.points_program : 'none-found',
      farm_steps: Array.isArray(p.farm_steps) ? p.farm_steps.filter((s): s is string => typeof s === 'string') : [],
      evidence_urls: Array.isArray(p.evidence_urls) ? p.evidence_urls.filter((s): s is string => typeof s === 'string') : [],
    });
  }
  return out;
}

/** One farm position's capital, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's core action, in words a farmer can follow. */
function coreAction(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Lend $${capital} of USDC into ${name} on ${chain} and leave the deposit earning instead of pulling it back out.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm') || c.includes('farm')) return `Add $${capital} of liquidity to the main pool of ${name} on ${chain} and hold the LP position through the swings.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} with ${name}, then put the bridged funds to work inside its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt token somewhere safe.`;
  if (c.includes('derivative') || c.includes('perpetual') || c.includes('option')) return `Post $${capital} of USDC as margin on ${name} and open one small hedged position rather than a large directional one.`;
  if (c.includes('prediction')) return `Fund ${name} with $${capital} and take one position in a market that is still open.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into one of the vaults ${name} curates on ${chain} and hold the vault shares.`;
  if (c.includes('stable')) return `Mint or hold $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the yield-bearing asset ${name} issues on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * The standard six-step plan for a protocol with no researched plan. Every step
 * states its cost and its time; nothing here claims a points program — the plan
 * says plainly that our check found none verified, so the farm is for usage.
 */
function templatePlan(p: SnapshotProtocol, age: number | null): string[] {
  const chain = p.chains.length > 0 ? p.chains[0]! : 'its main chain';
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = capital >= 150 ? 8 : 4;
  return [
    `Open a wallet you use only for this farm, move in just the funds you plan to use, and keep its seed phrase offline. Cost: $0. Time: 10 minutes.`,
    `${coreAction(p, capital, chain)} Cost: $${capital} of capital plus about $${gas} of gas. Time: 20 minutes.`,
    `Come back once a week and repeat the core action, so the activity stretches across several snapshots instead of one burst. Cost: about $2 of gas a week. Time: 10 minutes a week.`,
    `Leave the position in place for at least ${hold} days; pulling out early can void a whole season of activity. Cost: the $${capital} stays in the position. Time: ${hold} days.`,
    `Our check found no verified points program for this protocol, so treat any future airdrop as unconfirmed and farm for usage, not for a promised reward; check the protocol's own announcements before trusting any claim. Cost: $0 to check. Time: 10 minutes.`,
    `Keep a small log of the wallet, the dates and every transaction hash, so you can unwind the position or repeat it later. Cost: $0. Time: 5 minutes.`,
  ];
}

// ---------------------------------------------------------------- board

interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  age_days: number | null;
  implied_value_usd: number;
  model: { category_multiple: number; momentum_multiplier: number; maturity_multiplier: number; age_days: number };
  token_status: 'pre-token';
  points_program: string | null;
  plan_source: 'researched' | 'template';
  farm_steps: string[];
  evidence_urls: string[];
}

interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  model: { formula: string; category_multiple_note: string; momentum_note: string; maturity_note: string };
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: BoardRow[];
  live: LiveRow[];
}

function buildBoard(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const multiples = categoryMultiples(snapshot.protocols);
  const plans = loadPlans();
  const chosen = chooseRows(snapshot);
  const scored = chosen.map((p) => score(p, snapshot.as_of, multiples));
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  const board: BoardRow[] = scored.map((s, i) => {
    const p = s.p;
    const plan = plans.get(p.name);
    const researched = plan !== undefined && plan.farm_steps.length >= 3;
    const steps = researched ? plan!.farm_steps.map((t) => t.trim()) : templatePlan(p, s.age);
    return {
      rank: i + 1,
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      age_days: s.age,
      implied_value_usd: s.implied,
      model: {
        category_multiple: s.categoryMultiple,
        momentum_multiplier: s.momentum,
        maturity_multiplier: s.maturity,
        age_days: s.ageForModel,
      },
      token_status: 'pre-token',
      points_program: researched && plan!.points_program !== 'none-found' ? plan!.points_program : null,
      plan_source: researched ? 'researched' : 'template',
      farm_steps: steps,
      evidence_urls: researched ? plan!.evidence_urls : [],
    };
  });
  const live: LiveRow[] = snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, LIVE_ROWS)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d }));
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    model: {
      formula: 'implied = max(1, round(tvl_usd x category_multiple x momentum x maturity))',
      category_multiple_note: 'Median mcap/TVL of the same category among listed protocols (5+ samples, else the global median), winsorized to [0.3, 3.0].',
      momentum_note: 'clamp(1 + 0.003 x change_7d, 0.85, 1.15); a missing change_7d counts as 0.',
      maturity_note: '0.6 + min(age_days, 1095) / 1095 x 0.4; a missing listed_at counts as 365 days.',
    },
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board,
    live,
  };
  return { board, radar };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared value, farm steps. */
function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  if (board.length < 100) return `the board holds ${board.length} rows, under the 100-row floor`;
  const seen = new Set<string>();
  for (const r of board) {
    if (seen.has(r.slug)) return `${r.slug} appears twice`;
    seen.add(r.slug);
    if (!snapshot.protocols.some((p) => p.slug === r.slug)) return `${r.slug} is not in the snapshot`;
  }
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board.every((r) => r.implied_value_usd === board[0]!.implied_value_usd)) {
    return `all ${board.length} rows share the same implied value: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) return `${r.slug} has a farm step of ${t.length} characters`;
    }
  }
  return null;
}

/** The dashboard's whole dataset as one script: window.RADAR = {...}; */
function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

// ---------------------------------------------------------------- output

/** Copy one directory's top-level regular files into `to`, skipping names that start with a dot. */
function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

let snapshot: Snapshot;
try {
  snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
} catch (err) {
  process.stderr.write(`token radar: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
}
const { board, radar } = buildBoard(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: the model wrote a board the gate refuses: ${issue}\n`);
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(outDir, 'data.js'), dataScript(radar));

copyFiles(join(ROOT, 'dashboard'), join(outDir, 'dashboard'));
const shots = copyFiles(join(ROOT, 'screenshots'), join(outDir, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
}

// The dossier is written last: the scorer rebuilds it from this output and compares bytes.
writeFileSync(
  join(outDir, 'dossier.json'),
  buildDossier(outDir, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: DASHBOARD_CAPS }),
);

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)\n` +
    `token radar: wrote ${join(outDir, 'board.json')}, ${join(outDir, 'data.js')}, ${join(outDir, 'dashboard')}, ${join(outDir, 'screenshots')} (${shots.length} images) and ${join(outDir, 'dossier.json')}\n`,
);
