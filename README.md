# TradingWithMKT reusable bot template

Next.js dashboard with configurable name and mode in lib/bot-config.ts. Run npm install and npm run dev. Build with npm run build (or npm run build -- --webpack). Deploy via authenticated Vercel source upload, Git import, or CLI. No credentials are stored in the package.

Real mode: select a quick Forex pair or browse live Twelve Data catalogs using your own key. UI accepts per-session keys and routes market requests server-side. Catalog does not guarantee API entitlement or intraday instrument access. Scans reject stale data and use six fixed research rules. Historical hit rate is not forecast probability. No OTC, no broker integration or orders. Real prices may differ from Quotex.

Demo mode: browser crypto random 50/50 UP/DOWN, practice-only, no simulated claim of market prices, no broker action. Server routes refuse live-data requests in demo mode.

Free tiers may be restricted to personal/non-commercial use. Confirm licensing and limits.

Sensitivity: Balanced (2 net votes), Conservative (3), Exploratory (1). All profiles computed from one real scan; cache in the current browser session until entry time. A weak bias is NOT an actionable trade. Historical threshold met is descriptive only, not a validated probability.
