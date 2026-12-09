import json, re
d = json.load(open('defillama-protocols.json'))
def has_token(p):
    return bool(p.get('gecko_id')) or bool(p.get('cmcId')) or (p.get('symbol') not in (None,'','-')) or bool(p.get('address'))
STRIP = {'v1','v2','v3','bridge','stake','staked','staking','finance','defi','hub','dex','perps','perpetual','lending','lend','vaults','vault','earn','spot','swap','markets','market','exchange','protocol','app','labs','capital','fund','one','international','us','global','chain','network','core','plus','max','prime','lite','pro','curator','curation','saving','savings','card','issuer','prelaunch','pre','launch','family','ybtc','gateway','bitcoin','btc','solana','ethereum','arbitrum','base','ink','monad','sui','aptos','avalanche','polygon','bnb','tron','stellar','plume','sei','berachain','sonic','mantle','optimism','zksync','linea','scroll','blast','mode','fraxtal','hyperliquid','katana','morph','starknet','celo','gnosis','fantom','near','osmosis','injective','movement','abstract','unichain','world','corn','bob','botanix','citrea','hemi','plasma','xion','noble','flare','ripple','zcash','dogecoin','litecoin','cardano','polkadot','cosmos','algorand','tezos','hedera','klaytn','ronin','kava','chiliz','manta','zetachain','saga','dydx','thorchain'}
def base(name):
    toks = re.split(r'[^a-z0-9]+', (name or '').lower())
    toks = [t for t in toks if t and t not in STRIP]
    return ''.join(toks)
tok_bases = {}
for p in d:
    if has_token(p):
        b = base(p['name'])
        if len(b) >= 3: tok_bases.setdefault(b, p['name'])
# check specific suspects
for n in ['GMX Solana','XION Finance','Plasma One','Plasma Saving Vaults','Stellar DeFi Hub','Stellar DEX','Bitlayer YBTC Family','Noble','Circle Gateway','FAssets','Bitget bgBTC','Vishwa','ObeliskBTC','Function FBTC','Katana Pre-Launch']:
    p = next((x for x in d if x['name']==n), None)
    if p: print(f"{n}: base={base(n)!r} tokenized_match={tok_bases.get(base(n))} url={p.get('url')} sym={p.get('symbol')}")
print()
print('tokenized base examples:', {k:tok_bases[k] for k in ['gmx','xion','plasma','stellar','bitlayer','flare','circle','bitget','plume','symbiotic'] if k in tok_bases})
# how many watchlist rows would name-based parent check remove?
rows = json.load(open('watchlist.json'))
hit = [(r['name'], tok_bases.get(base(r['name']))) for r in rows if base(r['name']) in tok_bases]
print('watchlist rows caught by name-based parent check:', len(hit))
for n, m in hit: print(' ', n, '-> tokenized parent:', m)
