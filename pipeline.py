"""Token launch radar pipeline.
Snapshot: DefiLlama /protocols fetched 2026-12-09 09:35 CST (01:35 UTC), saved as defillama-protocols.json (9,207 protocols).
Rules (documented in MODEL.md):
- has_token: symbol not in (null,'','-') OR gecko_id OR cmcId OR token address.
- parent-has-token: any protocol sharing the same URL registrable domain with a tokenized protocol is a product of it.
- category exclusions: CEX, Canonical Bridge, Liquid Staking, Staking Pool, Stablecoin Wrapper, Dual-Token Stablecoin, OTC Marketplace.
- wrapped/stablecoin name exclusions: wbtc, usdt0, usdd, btcb, fbtc, nexus btc, circle bitcoin, coinbase bridge, kraken bitcoin, wrapped, lightning network, unit.
- staked-product name exclusions: names containing staked/staking.
- data-quality: entries with no URL are excluded (unverifiable, unfarmable).
Watchlist: eligible AND tvl >= $10M.
"""
import json, re, statistics
from collections import defaultdict
from urllib.parse import urlparse

d = json.load(open('defillama-protocols.json'))

def has_token(p):
    return bool(p.get('gecko_id')) or bool(p.get('cmcId')) or (p.get('symbol') not in (None,'','-')) or bool(p.get('address'))

def domain(url):
    try:
        h = urlparse(url or '').netloc.lower()
        h = h[4:] if h.startswith('www.') else h
        parts = h.split('.')
        return '.'.join(parts[-2:]) if len(parts) >= 2 else h
    except Exception:
        return ''

by_domain = defaultdict(list)
for p in d:
    dm = domain(p.get('url'))
    if dm: by_domain[dm].append(p)
token_domains = {dm for dm, ps in by_domain.items() if any(has_token(x) for x in ps)}

WRAPPED = re.compile(r'wbtc|usdt0|usdd|btcb|fbtc|nexus btc|circle bitcoin|coinbase bridge|kraken bitcoin|wrapped|lightning network|^unit$', re.I)
STAKED = re.compile(r'staked|staking', re.I)
EXCLUDE_CATS = {'CEX','Canonical Bridge','Liquid Staking','Staking Pool','Stablecoin Wrapper','Dual-Token Stablecoin','OTC Marketplace','Anchor BTC'}
MANUAL_EXCLUDE = {'GMX Solana','XION Finance','Plasma One','Plasma Saving Vaults','Stellar DeFi Hub','Stellar DEX','Circle Gateway','FAssets','Bitget bgBTC','ObeliskBTC','Extended Perps'}  # verified manually: chain entries whose parent token trades, wrapped-asset infra, or token already launched (Extended Perps: XTEN TGE 2026-11-30, snapshot lag)

def reason(p):
    if has_token(p): return 'has-token'
    if p['category'] in EXCLUDE_CATS: return 'category:'+p['category']
    if p['name'] in MANUAL_EXCLUDE: return 'manual:'+p['name']
    if not (p.get('url') or '').strip(): return 'no-url'
    if domain(p.get('url')) in token_domains: return 'parent-has-token'
    if WRAPPED.search(p['name'] or ''): return 'wrapped-asset'
    if STAKED.search(p['name'] or ''): return 'staked-product'
    return None

# category multiples: median mcap/tvl among tokenized protocols, winsorized [0.3, 3.0]; fallback global median
by_cat = defaultdict(list)
for p in d:
    if has_token(p) and p.get('mcap') and (p.get('tvl') or 0) > 0:
        by_cat[p['category']].append(p['mcap']/p['tvl'])
allv = [v for vals in by_cat.values() for v in vals]
GLOBAL_MED = statistics.median(allv)
def multiple(cat):
    vals = by_cat.get(cat, [])
    if len(vals) >= 5:
        return max(0.3, min(3.0, statistics.median(vals)))
    return GLOBAL_MED

FARMABILITY = {  # prior 0-1: how farmable a launch is for a retail user (documented in MODEL.md)
 'Prediction Market':1.0,'Dexs':0.9,'Lending':0.9,'Derivatives':0.9,'Restaking':0.9,'Farm':0.9,
 'Perps':0.9,'Options':0.8,'Yield':0.8,'Yield Aggregator':0.8,'CDP':0.8,'Bridge':0.7,
 'Uncollateralized Lending':0.8,'Leveraged Farming':0.8,'Basis Trading':0.8,'Launchpad':0.8,
 'Risk Curators':0.6,'Onchain Capital Allocator':0.6,'Liquidity Manager':0.7,'Indexes':0.7,
 'RWA':0.5,'CDP Manager':0.7,'Payments':0.4,'Privacy':0.6,'SoFi':0.7,'Gaming':0.7,
}
def farmability(cat): return FARMABILITY.get(cat, 0.6)

rows = []
excluded_counts = defaultdict(int)
for p in d:
    r = reason(p)
    if r:
        excluded_counts[r] += 1
        continue
    tvl = p.get('tvl') or 0
    if tvl < 1e7: continue
    mult = multiple(p['category'])
    ch7 = p.get('change_7d') or 0
    momentum = max(0.85, min(1.15, 1 + 0.003*ch7))
    implied = tvl * mult * momentum
    rows.append({
        'name': p['name'], 'slug': p['slug'], 'category': p['category'],
        'tvl': tvl, 'tvl_7d_change_pct': round(ch7,2),
        'chains': p['chains'][:5], 'url': p.get('url'), 'twitter': p.get('twitter'),
        'description': (p.get('description') or '')[:500],
        'multiple': round(mult,3), 'momentum': round(momentum,3),
        'implied_value_usd': round(implied),
        'farmability': farmability(p['category']),
        'listed_at': p.get('listedAt'),
    })
rows.sort(key=lambda x: -x['implied_value_usd'])
for i, r in enumerate(rows, 1): r['rank'] = i
json.dump(rows, open('watchlist.json','w'), indent=1)
print('watchlist rows:', len(rows))
print('excluded:', dict(excluded_counts))
print('global median multiple:', round(GLOBAL_MED,3))
print('top 20 by implied value:')
for r in rows[:20]:
    print(f"  #{r['rank']} {r['name']} | {r['category']} | tvl={r['tvl']/1e6:.0f}M | mult={r['multiple']} | implied=${r['implied_value_usd']/1e6:.0f}M | farm={r['farmability']}")
