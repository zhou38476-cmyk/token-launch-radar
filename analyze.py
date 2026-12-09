import json, re
from collections import Counter, defaultdict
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

# parent groups by domain: if any member has a token, all members are products of a tokenized parent
by_domain = defaultdict(list)
for p in d:
    dm = domain(p.get('url'))
    if dm: by_domain[dm].append(p)
token_domains = {dm for dm, ps in by_domain.items() if any(has_token(x) for x in ps)}

WRAPPED_NAMES = re.compile(r'wbtc|usdt0|usdd|btcb|wrapped|coinbase bridge|kraken bitcoin|binance bitcoin|^unit$|renbtc|sbtc|tbtc', re.I)
STAKED_NAMES = re.compile(r'staked|staking', re.I)
EXCLUDE_CATS = {'CEX', 'Canonical Bridge', 'Liquid Staking', 'Staking Pool'}

def excluded_reason(p):
    if has_token(p): return 'has-token'
    if p['category'] in EXCLUDE_CATS: return f"category:{p['category']}"
    if domain(p.get('url')) in token_domains: return 'parent-has-token(domain)'
    if WRAPPED_NAMES.search(p['name'] or ''): return 'wrapped-asset'
    if STAKED_NAMES.search(p['name'] or ''): return 'staked-product'
    return None

elig = []
for p in d:
    r = excluded_reason(p)
    if r is None:
        elig.append(p)
print('eligible (no token, not derivative, not CEX/bridge/staking):', len(elig))
for th in [1e6, 5e6, 1e7, 5e7, 1e8]:
    print(f'  eligible tvl>={th/1e6:.0f}M:', sum(1 for p in elig if (p.get('tvl') or 0) >= th))
print('eligible categories:', Counter(p['category'] for p in elig if (p.get('tvl') or 0) >= 1e7).most_common(20))
print()
print('top 40 eligible by TVL:')
for p in sorted([p for p in elig if (p.get('tvl') or 0) > 0], key=lambda x: -x['tvl'])[:40]:
    print(f"  {p['name']} | {p['category']} | tvl={p['tvl']/1e6:.1f}M | 7d={p.get('change_7d')} | chains={','.join(p['chains'][:2])} | {p.get('url')}")
# category comps: median mcap/tvl among tokenized with mcap
print()
print('category FDV/TVL comps (tokenized, mcap present):')
by_cat = defaultdict(list)
for p in d:
    if has_token(p) and p.get('mcap') and (p.get('tvl') or 0) > 0:
        by_cat[p['category']].append(p['mcap']/p['tvl'])
import statistics
for c, vals in sorted(by_cat.items(), key=lambda kv: -len(kv[1]))[:20]:
    print(f'  {c}: n={len(vals)} median={statistics.median(vals):.3f}')
allv = [p['mcap']/p['tvl'] for p in d if has_token(p) and p.get('mcap') and (p.get('tvl') or 0) > 0]
print('global median mcap/tvl:', round(statistics.median(allv),3), 'n=', len(allv))
