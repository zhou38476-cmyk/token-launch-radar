# Merge the four researched farm-plan batches into research/farm-plans.json.
# Batch B was delivered in English; its farm_steps/notes are translated to
# Chinese here (faithful translation, no new claims) to match batches A/C/D.
# Extended Perps keeps its researched plan in this file, but main.ts excludes
# it from the board (XTEN already launched 2026-11-30 — see MODEL.md).
import json

a = json.load(open('research/farm-plans-a.json'))
b = json.load(open('research/farm-plans-b.json'))
c = json.load(open('research/farm-plans-c.json'))
d = json.load(open('research/farm-plans-d.json'))

B_ZH = {
  "Symbiotic": (
    ["在 https://symbiotic.fi（app.symbiotic.fi）连接钱包，浏览开放的抵押金库（wstETH、cbETH、sUSDe、WBTC 等）；只有金库有额度时再存入",
     "优先选择已委托的活跃金库而非闲置的预存金库——Season 2 / Core V2 对已委托抵押品支付更高积分（V2：每小时积分 = 已分配 TVL × 0.001）",
     "也可以通过接入 Symbiotic 的 LRT 存入（如 Mellow 或 Ether.fi），同时叠加 Symbiotic 积分 + LRT 积分；存入前先确认倍率",
     "长期持有仓位，用同一钱包在 https://symbiotic.fi 查看积分；积分按金额与持有时长按小时/天累积",
     "关注 Symbiotic 官方 X 与文档的代币公告；不要通过私信里的链接连接钱包——搜索中发现的 symbioticfi.info 领取站是仿冒网站"],
    "积分项目真实存在且有文档，但团队约两年以来从未承诺积分会兑换成代币；再质押抵押品有罚没/智能合约风险，金库额度很快会被存满。除了存款本金外只有 gas 成本。"),
  "CIAN Yield Layer": (
    ["在 https://yieldlayer.cian.app/ 的策略/金库中存入资产——CIAN 积分按存款的非杠杆价值累积",
     "在积分门户（point.cian.app/point，Gate Learn 指南引用）追踪 Voyage 积分，留意倍率活动（如过去的 Sonic/Berachain 金库提供 2 倍 CIAN 积分）",
     "完成 Galxe 任务领取 OAT，计入 Voyage 积分（Voyage 积分 = 等级积分 × 奖励倍率）",
     "加入 CIAN 大使计划 / Discord 提案频道，赚取大使积分与提案反馈积分；白名单名额在 Twitter Space 与社区电话会议中发放",
     "把存款放在同时能刷合作方积分的策略里（如 Babylon、PumpBTC、Pendle），一笔存款叠加多套奖励"],
    "积分系统真实存在，Gate Learn 指南引用 CIAN 官方来源有据可查，但代币承诺只来自白名单/奖励措辞，并无注明日期的 TGE 公告。过去的合作金库（如 Sonic Eco.Earn）曾在活动中途停办，金库专属倍率可能消失。存款/智能合约风险适用。"),
  "Extended Perps": (
    ["如果已持有 Xpoints：用赚取积分的钱包登录 Extended 应用 https://app.extended.exchange，在 2026 年 12 月 31 日 23:59 UTC 之前接受 XTEN 社区分配条款——未签署的分配将划入生态基金",
     "如果积分是通过 Starknet 账户赚取的，签署前先在应用内提名一个有活跃 Extended 账户的自托管 EVM 钱包",
     "签署后 XTEN 会记入 Extended 账户（首批 2026 年 11 月 29 日；之后签署者按日滚动发放）；像其他资产一样提现，只认 Arc 链上官方 XTEN 合约 0x10DEDcBc9601aeC2A941EDbB4D13FcA7Fc820f38",
     "可选：在应用内质押 XTEN，每日从排放储备中获得奖励（自 2026 年 11 月 30 日起上线），或在 Extended 上交易 XTEN/USDC 现货",
     "为未来赛季准备：在 Extended 上交易永续合约积累交易量/手续费历史，但注意目前未宣布新的积分赛季——不要假设会有 Season 2 而去刷"],
    "关键：积分挖矿已结束——快照为 2026 年 11 月 6 日 00:00 UTC，7000 万积分已全部分发（每分约 4.29 XTEN）。新用户无法再为这次空投赚取 Xpoints；现在只剩已有持有者在 2026 年 12 月 31 日前领取。美国/英国/加拿大及受制裁地区不可领取。谨防假冒 XTEN 领取网站；签署只在官方应用内进行，不花钱。"),
  "Mellow Core": (
    ["在 https://app.mellow.finance/vaults 将 (w)stETH、(W)ETH、wBTC、tBTC、ENA 或 sUSDe 存入 LRT/再质押金库，获得 LRT 份额代币",
     "持有 LRT：Mellow 积分按每小时 0.00025 × 美元价值累积（例如每 1 万美元每天约 60 分），每小时更新，记在持有 LRT 的地址上",
     "同时领取合作方积分传递：Mellow 按比例分发 Symbiotic 积分，去中心化验证者金库还有 Obol/SSV 激励（持有 ≥3 天经过快照；不要通过 unstake 再 stake stETH 来刷）",
     "可选：在 https://app.mellow.finance/defi 列出的 DeFi 集成中使用 LRT（如 Pendle），获得额外收益/倍率，注意各池积分发放速率不同",
     "在 Mellow 应用/文档中查看积分，关注 @mellowprotocol 的代币公告；不要默认积分等于代币"],
    "积分公式有官方文档，但没有代币、没有兑换比例、没有日期——积分可能最终一文不值。金库满额时会暂停新存款；存在托管方/智能合约与再质押（罚没）风险。反刷分规则可能作废积分。"),
  "R25": (
    ["在 https://www.r25.xyz/ 浏览 R25 金库/产品，存款前先确认各金库的 KYC/最低金额——产品为 RWA 收益币（rcUSD、rcUSDp、rcHY、ibUSD）与 Pharos/Sui 上的 VRPC 私人信贷池",
     "按风险偏好存入金库（保守的货币市场基金支持 rcUSD，或高收益私人信贷 rcHY/VRPC），持有以赚取金库标明的收益（DefiLlama 池数据显示平均 APY 约 8.3%；TopNod 合作宣传约 12% 基础 + 2% 奖励，为期 1 年）",
     "如果用 Sui，通过 TopNod 钱包 / Bluefin/Ember 金库合作使用 rcUSD/rcUSDp；在 Pharos 上使用 VRPC 系列（周/半年/季度）",
     "关注 R25 的 X 并加入社区，以便未来若有积分/代币公告能第一时间看到；在官方 r25.xyz 确认之前，任何'R25 空投'领取页面都视为未经证实",
     "定期复查：R25 2026 年 4 月才在 DefiLlama 上线，未来可能出现积分项目，但不要为预期中的项目付费"],
    "未发现积分项目——只有通用存款。额外提醒：DefiLlama 未列出 R25 的审计报告，费用未公开，各金库的收益来源也未公开；存在链下私人信贷风险与发行方风险（BVI 发行方）。airdropcomp 的'指南'只写了'存款 + 关注 X'与 TBA 快照，即没有真实项目。"),
  "Lagoon": (
    ["在 https://lagoon.finance（app.lagoon.finance）浏览公开金库，按资产、链与披露的策略选择托管方/策略——如 Syntropia USDC（多策略，含积分/空投挖矿）或 9Summits Flagship ETH",
     "存入金库的计价资产（如 USDC、WETH、USD0++），获得金库份额代币；存款/赎回是异步的（ERC-7540），需留出结算时间",
     "选择底层策略能刷合作方积分的金库，间接叠加奖励——如 Usual ustUSR++ 金库（stUSR 收益 + Resolv 积分 + USUAL 奖励）或 Noon TAC 金库（Noon 治理积分 + TAC 奖励）",
     "持有份额代币，在金库页面关注策略更新与合作方空投向份额持有人的分发情况（有些金库在到期时才空投奖励，而非持续发放）",
     "存款前查看托管方自己的文档（如 Syntropia 的透明度文档），策略与风险完全取决于托管方，而非 Lagoon 本身"],
    "未核实 Lagoon 原生积分/代币项目。某聚合页（Bitget）称 LAGOON 代币在 Uniswap V3/PancakeSwap 交易，市值约 3,314 美元——未经证实、规模极小，很可能是无关的其他代币；不要把它当作'Lagoon 代币'买入。金库风险取决于托管方（策略、预言机、异步结算）；有些金库锁定存款至到期。"),
  "Aera V3": (
    ["Aera 是 Gauntlet 搭建的 DAO/国库管理协议——产品面向 DAO/协议/机构，不是散户存款人；先在 https://www.aera.finance 查看是否有任何公开金库对你开放",
     "如果有公开金库/策略可用，将接受的国库资产（稳定币/原生代币）存入金库并持有——这是未来若有追溯分发时唯一能算数的链上足迹",
     "关注 Aera/Gauntlet 在 X 与 Aera 文档/博客上的公告，了解 V3 金库上线、守护者/托管方计划或代币消息",
     "不要把 Aera 与 Aerodrome（AERO，已发币）、Aeredium（AER 社区项目）或 iAero 混淆——名字相近，是不同项目，各有自己的积分项目",
     "仓位保持小额，就当是产品使用而非挖矿：没有积分计数器可追踪"],
    "Aera V3 是机构级国库基础设施；散户可挖矿的空间几乎为零，且未披露融资轮次。搜索中找到的任何'Aera 积分/空投'页面讲的都是 Aerodrome/Aeredium/iAero，不是 Aera Finance——同名混淆风险高，务必确认域名是 aera.finance。"),
  "Hyperithm": (
    ["通过官网 https://www.hyperithm.com 与合作前端找到 Hyperithm 托管的金库：Morpho 金库（如以太坊上的 Hyperithm USDC 金库）、Midas mHYPER 金库，以及 Monad 上 Accountable 的 aHYPER/aHYPERBTC delta-neutral 金库",
     "存入金库资产（如向 Morpho 金库存 USDC，或向 aHYPER 金库存 USDC/cbBTC），获得金库份额代币（mHYPER、aHYPER）；持有以赚取策略收益（delta-neutral/资金费率套利，报告的 APR 约 5–10%）",
     "领取合作方奖励传递，而非 Hyperithm 积分：mHYPER 持有者曾通过 Merkl 获得合作方空投分发（Lighter、USDai S2 CHIP、CAP）——在 app.merkl.xyz/users 查看资格，在 3 个月窗口内领取，逾期未领会被收回",
     "存款前注意赎回机制：Accountable 金库按智能合约规定的固定每周时间表处理赎回",
     "关注 @hyperithm 的 X，了解新金库上线与激励公告（如 Saturn USDC 金库累积 5 倍 Orbital 积分——那是合作方项目，不是 Hyperithm 的）"],
    "不要期待 Hyperithm 代币：它是日本金融厅注册、面向合格机构的资产管理公司（东京/首尔，成立于 2018 年），链上金库是基金份额产品。价值来自策略收益 + 合作方空投传递（通过 Merkl 的 Lighter/USDai/CAP），属于偶发性且部分已过期。存在托管方/策略与智能合约风险；部分金库面向机构/有最低门槛。"),
  "Polymarket Perps": (
    ["在 https://polymarket.com 创建账户（邮箱/社交登录；非美国平台不对美国居民开放），并关联 X 账户——Polymarket 曾鼓励关联 X，社区推测这可能是身份/资格信号",
     "用 USDC 入金，交易你理解的预测市场，分散品类；社区推测的权重包括交易量、市场多样性、活跃天数与复投收益——但官方未公布任何标准，所以只按你本来就愿意接受的价格交易",
     "交易 Polymarket Perps（Perps 页面已上线），尽量做 maker——Perps 的 maker 可获得每日 pUSD 流动性奖励，perps 活动也是第三方 checker 追踪的链上标准之一",
     "赚取真实、正在发放的奖励：在接近市场中间价的位置挂 resting limit order，每日赚取 pUSD 流动性奖励（Polygon ERC-20，由 USDC 支持，每日最低 1 美元）；在符合条件的长期市场持有头寸可获得 holding rewards（2026 年 6 月帮助中心称约 3.25% 年化）",
     "如被提示，及时完成 KYC/自我认证（社区有大额交易者收到'Self Certification Required'提示的报告，未经 Polymarket 证实），只认 polymarket.com、x.com/polymarket 与官方 Discord 的公告"],
    "不存在积分项目——挖矿纯粹是对一次未宣布分发的押注，而且 Polymarket 还在权衡 IPO/股权路线（Bloomberg 2026 年 10 月），这与面向散户的大范围空投在结构上是冲突的。刷量/多账户挖矿很可能被女巫检测打折。任何今天出现的'领取 POLY'网站都是骗局；实际发放的奖励是 pUSD，不是 POLY。交易亏损与手续费是真实成本。"),
  "3Jane Lending": (
    ["打开 3Jane Supply：https://www.3jane.xyz/（只认 app.3jane.xyz），在以太坊上存入至少 1,000 USDC 以铸造 USD3（高级档）——JANE 按每日余额快照累积",
     "追求更高收益/风险，可将 USD3 质押为 sUSD3（次级档，先承担损失；锁仓 1 个月，之后有冷却期 + 赎回窗口）——sUSD3 有自己的每周 JANE 下限（2026 年 6 月为每周 300,000，对比 USD3 的 1,250,000）",
     "每 7 天在 Farm 页面领取一次已锁定的 JANE；保持仓位持续开放而非频繁进出，因为累积按每日时间加权快照计算",
     "可选：开通 Levered Callable Capital（LCC）：在 USDC 额度上作出 Promise（最低 Promise 为 25,000 美元；质押 7.5% 即最低 1,875 美元），按全部 Promise 金额每年 1.25% 的费用获得 USDC（每周支付）外加 JANE；被调用时有 9 天时间出资，出资后获得 USD3 与 0.75% 的注资奖励",
     "通过支持的 farm 提升排放：向 3Jane Morpho 金库提供 USDC、在 Curve 上提供 USD3/frxUSD 流动性，或在 Pendle 上将 USD3 拆分为 PT/YT；分享推荐链接可分得每周 50,000 JANE 的推荐池（被推荐人在 LCC Promise 上可获得最高 1.25 倍 JANE 加成）"],
    "这是实时代币挖矿，不是追溯空投——但 JANE 在最终铸造前处于锁定/不可转让状态，最终铸造日期未定，最终供应量区间很大（11.1 亿–66.7 亿），所以挖到的 JANE 价值无法预知。底层风险真实存在：资金池为美国加密用户与金融科技消费/SMB 贷款提供无抵押 USDC 信贷额度；sUSD3 先吸收损失。以太坊/Solana 上其他名为 JANE 的代币不是 3Jane 的 JANE。未宣布其他追溯空投。"),
}

for p in b:
    steps, notes = B_ZH[p["name"]]
    p["farm_steps"] = steps
    p["notes"] = notes

merged = a + b + c + d
assert len(merged) == 40, len(merged)
assert len({p["name"] for p in merged}) == 40
for p in merged:
    assert p["farm_steps"] and p["evidence_urls"] and p["confidence"] in ("high", "medium", "low"), p["name"]
json.dump(merged, open("research/farm-plans.json", "w"), indent=1, ensure_ascii=False)
print("merged:", len(merged), "plans")
print("with points:", sum(1 for p in merged if p["points_program"] != "none-found"))
print("names:", [p["name"] for p in merged])
