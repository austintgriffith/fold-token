# $FOLD token

**Live: [fold-token.vercel.app](https://fold-token.vercel.app)**

One page for [Interfold](https://theinterfold.com)'s FOLD token. See what you can really sell, what's locked and when it unlocks. Trade, vote, manage your nodes and earn fees.

Works for any wallet: connect yours, or look up an address or ENS name.

Independent tool, not run by Interfold. No added fees.

<a href="https://fold-token.vercel.app"><img src="docs/screenshot.png" alt="The $FOLD token page" width="640"></a>

## What you can do

- **Trade:** price chart, buy and sell FOLD with ETH or USDC on Uniswap v4.
- **Holdings:** see free and locked FOLD. Unlock, undo an unlock, and claim.
- **Network:** every node, its tickets, and every job. Claim node pay, add tickets, and take your bond back after leaving.
- **Vote:** your votes, past proposals, and locking FOLD for more votes. Ballots are cast on [Interfold's site](https://governance.theinterfold.com).
- **Earn fees:** drag a price range, see what it would have earned in the last 30 days, then add liquidity. Past fees don't predict future fees.

## What each button calls

There are no contracts in this repo. The page uses contracts already on Ethereum mainnet. Addresses are in [`externalContracts.ts`](packages/nextjs/contracts/externalContracts.ts).

| Button | Call |
| --- | --- |
| Buy | Universal Router `execute`. With USDC: `approve(Permit2, amount)` and sign a 20-minute permit first |
| Sell | FOLD `approve(Permit2, amount)`, sign a 20-minute permit, then `execute` |
| Unlock | `setApprovalForAll(VotingEscrow)` once, then `beginWithdrawal(id)` for each lock |
| Undo | VotingEscrow `cancelWithdrawalRequest(id)` |
| Claim (unlocked FOLD) | VotingEscrow `withdraw(id)`, after 30 days |
| Claim (node pay) | Interfold `claimRewards(ids)` |
| Add tickets | approve sUSDS, then BondingRegistry `addTicketBalanceFor(node, amount)` |
| Take back | BondingRegistry `claimExitsFor(node, max, max)`, after 30 days |
| Lock (for votes) | approve FOLD, `createLock(amount)`, and `delegate(self)` the first time |
| Add liquidity | approve FOLD, sign a 20-minute permit, then PositionManager `multicall`. FOLD/ETH only |
| Collect | PositionManager `modifyLiquidities` (decrease by 0, take) |
| Remove all | PositionManager `modifyLiquidities` (burn, take) |

**Spending limits:** adding liquidity spends at most the FOLD and ETH shown under the button. The token you type can go at most 5% over. If the price moves so that it would cost more, it fails and you only pay gas. These limits are on amounts, not price.

**Past fees:** the page replays the last 30 days of trades in the pool, and counts how your money would have split the fees further. See `replay` in [`liquidity.ts`](packages/nextjs/utils/fold/liquidity.ts).

## Before you trust it

- The code has had no professional audit. Start with a small amount.
- The page never holds your funds. Your wallet approves every transaction.
- Interfold's contracts can be upgraded by their owners. If they move, parts of this page could break.
- The server and its RPC provider see the addresses you look up.

## Run it

You need Node 22 or newer, Yarn, and a free [Alchemy](https://dashboard.alchemy.com) key.

```bash
git clone https://github.com/austintgriffith/fold-token.git
cd fold-token
yarn install
cp packages/nextjs/.env.example packages/nextjs/.env.local   # add ALCHEMY_API_KEY
yarn start
```

Open http://localhost:3000. **This is mainnet: transactions spend real money.**

To test without real money, run a fork with [Foundry](https://getfoundry.sh):

```bash
anvil --fork-url <your mainnet RPC> --port 8599 --chain-id 1
```

Set `RPC_URL=http://127.0.0.1:8599` in `.env.local`, and point a test wallet at the same URL. If you skip the wallet step, it sends real transactions. The page waits for new blocks, so if a transaction looks stuck, run `cast rpc evm_mine -r http://127.0.0.1:8599`.

## Test

```bash
yarn workspace @se-2/nextjs test
```

Covers range maths, spending limits, transaction encoding, fee replay, proposal links and the RPC backup.

## Deploy

Set `ALCHEMY_API_KEY` in your Vercel project, then run `yarn vercel --prod`. The browser never sees the key, because reads go through `/api/rpc`.

Reads use the [BuidlGuidl RPC](https://mainnet.rpc.buidlguidl.com), and move to Alchemy if it is down or busy. On Vercel the server sends your site address as `Origin`, which gets a higher BuidlGuidl limit. Event searches always use Alchemy, because BuidlGuidl allows 10,000 blocks at a time.

Visitors share your Alchemy quota. The built-in limit is per server and easy to get around, so set a spending cap in Alchemy too.

## Built with

[Scaffold-ETH 2](https://scaffoldeth.io), Next.js, wagmi, viem and Uniswap v4. Chart data from GeckoTerminal. MIT licensed.
