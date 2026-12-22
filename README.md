# $FOLD token

Price, buy, sell, unlock and claim FOLD, run your nodes, vote, and earn fees as an LP. Works for any wallet: connect one or look up an address. Live at https://fold-token.vercel.app

Built with Scaffold-ETH 2. It deploys no contracts. It uses the live FOLD, Interfold vote-lock, and Uniswap v4 contracts on Ethereum mainnet, where they already are. Addresses are in `packages/nextjs/contracts/externalContracts.ts`.

## What each button does

| Button | Call | Who | If nobody calls |
| --- | --- | --- | --- |
| Buy | Universal Router `execute` (FOLD/ETH v4 pool) | you | nothing changes |
| Approve FOLD | FOLD `approve(Permit2, exact amount)` | you | you can't sell here |
| Sell | sign a 20-minute Permit2 permit, then `execute` | you | nothing changes |
| Unlock | `setApprovalForAll(VotingEscrow)` once, then `beginWithdrawal(id)` per lock | lock owner | FOLD stays locked |
| Undo (unlock) | VotingEscrow `cancelWithdrawalRequest(id)` | lock owner | the wait keeps running |
| Claim (node pay) | Interfold `claimRewards(ids)` | node owner | pay waits, no deadline seen |
| Add tickets | approve sUSDS, then BondingRegistry `addTicketBalanceFor(node, amount)` | node owner | nothing changes |
| Take back | BondingRegistry `claimExitsFor(node, max, max)` after 30 days | node owner | it waits |
| Lock (votes) | VotingEscrow `createLock(amount)`, plus `delegate(self)` the first time | you | no votes |
| Add liquidity | sign a 20-minute permit, then PositionManager `multicall(permit, modifyLiquidities)`. FOLD/ETH only | you | nothing changes |
| Collect | `modifyLiquidities` (decrease by 0, take) | position owner | fees wait, no deadline |
| Remove all | `modifyLiquidities` (burn, take) | position owner | it stays in the pool |
| Claim | `withdraw(id)` after 30 days | lock owner | FOLD waits, no deadline |

`beginWithdrawal` gets 50% extra gas. Wallet estimates ran out of gas in fork tests.

Add sends the plan on screen: that range, and at most the FOLD and ETH shown under the button. The token you typed can go at most 5% over. If the price moves so that it would cost more, it fails and spends only gas. Remove fails if you would get less than at a price 1% away. These limits are on amounts, not on price: a range on one side of the price can still go through after a bigger move, for the same amounts.

"Would have made" replays every trade in the pool over the last 30 days, and counts how your money would have split the fees further. See `replay` in `packages/nextjs/utils/fold/liquidity.ts`.

## Run it on a fork

```bash
anvil --fork-url <your mainnet RPC> --port 8599 --chain-id 1
echo 'RPC_URL=http://127.0.0.1:8599' > packages/nextjs/.env.local
yarn install && yarn start
```

Point your test wallet at the fork too, or it will send real transactions.

## Tests

`yarn workspace @se-2/nextjs test` checks the range maths, spending limits, transaction encoding and fee replay.

## Deploy

`ALCHEMY_API_KEY` is set on the Vercel project. The browser never sees it; reads go through `/api/rpc`.

```bash
yarn next:build
yarn vercel --prod --yes --project fold-token
```

After deploying, load the site and buy a very small amount to check it end to end.

## Trust

- **Who can block you:** Vercel or Alchemy could take this page down. The contracts still work from Etherscan or the Interfold app.
- **Open:** all code is here. Run it yourself with your own node.
- **Limits:** each visitor gets a set number of reads a minute, counted per server. Set a spending cap in Alchemy too.
- **Privacy:** the server and Alchemy see addresses you look up. GeckoTerminal sees only our server.
- **Funds:** this app never holds funds and adds no fee. Interfold's contracts are upgradeable by their owners.
