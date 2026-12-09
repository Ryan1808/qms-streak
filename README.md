# QMS Streak 🔥

**Show up once a day. Keep the flame alive.**

QMS Streak is a daily on-chain check-in dApp on **QMS Testnet**. Every wallet can check in once per UTC day. Consecutive days build a streak; missing a day resets it. Wallets earn a **7-day** and a **30-day** badge, and a public leaderboard ranks everyone by their live streak.

It is deliberately simple: one transaction a day, no fees, no deposits, no tokens of value. The contract only records activity, which makes it a transparent, verifiable measure of daily active users on QMS.

- Live site: https://ryan1808.github.io/qms-streak/
- Contract: see [`deployments/qmsTestnet.json`](deployments/qmsTestnet.json) (link on the site footer)

## How to use

1. Open the site (on mobile: inside the MetaMask app browser).
2. Tap **Connect wallet** — the site offers to add/switch to QMS Testnet automatically.
3. Get free test QMS from the faucet: https://faucet.testnet.qms.finance (a check-in costs a tiny amount of gas).
4. Tap **Check in for today**. Come back after 00:00 UTC (07:00 WIB) for the next one.

## Network

| | |
|---|---|
| Network name | QMS Testnet |
| Chain ID | 19480 (`0x4c18`) |
| RPC | https://rpc.testnet.qms.finance |
| Currency | QMS |
| Explorer | https://testnet.qmsscan.io |
| Faucet | https://faucet.testnet.qms.finance |

## Contract

[`contracts/QMSStreak.sol`](contracts/QMSStreak.sol) — Solidity 0.8.22.

- `checkIn()` — once per UTC day (`block.timestamp / 1 days`); reverts `AlreadyCheckedInToday` otherwise.
- `getStats(address)` → stored stats (current, longest, total, last day, first day, badges), the **live** streak (0 if a day was missed) and whether the user already checked in today.
- `totalUsers()`, `totalCheckIns()`, `getUsers(offset, limit)` — paginated data for leaderboards and analytics.
- Events: `CheckedIn(user, day, streak)`, `BadgeEarned(user, milestone, day)`.
- Owner powers are minimal: only `transferOwnership`. The contract holds no funds and cannot receive any.

## Development

```bash
npm install
npx hardhat test       # 8 tests: once-per-day, streak growth, reset after a missed day, badges, pagination, ownership
npm run deploy         # deploys to QMS Testnet if the deployer wallet has QMS; updates docs/config.js
node scripts/verify.js # verifies the source on Blockscout
```

The frontend is a static page in [`docs/`](docs/) (plain JS + vendored ethers v6), served by GitHub Pages from `main` → `/docs`.

## Roadmap (90 days)

- **Month 1:** launch on QMS Testnet, onboard the first daily users from airdrop and builder communities, weekly leaderboard posts.
- **Month 2:** streak-protection "freeze" days, team/squad streaks, shareable streak cards for X.
- **Month 3:** public API and embeddable widget so other QMS dApps can reward loyal daily users; mainnet-ready audit pass.

## License

MIT
