# NOOR TALHA AI TRADING AGENT — secure data backend

This is an educational EUR/USD market-data backend. It does not place trades or promise profits.

## Deploy on Render (Android browser)

1. Upload these files to a new GitHub repository.
2. In Render, create **New → Web Service** and connect that repository.
3. Use:
   - Runtime: Node
   - Build command: `npm install`
   - Start command: `npm start`
4. In Render → Environment, add:
   - Key: `TWELVE_DATA_API_KEY`
   - Value: your private Twelve Data API key
5. Deploy. Open `https://YOUR-SERVICE.onrender.com/health`.
6. Confirm `status` is `ok` and `apiKeyConfigured` is `true`.
7. Test `https://YOUR-SERVICE.onrender.com/api/market?interval=5min`.

## Frontend connection

Set your app's backend/base URL to the Render HTTPS service URL. Do not paste the Twelve Data key into browser/frontend code.

Supported intervals: `1min`, `5min`, `15min`, `30min`, `1h`, `4h`, `1day`.

## Important

- Provider access, market-data latency, and available intervals depend on the Twelve Data plan.
- The indicator values are calculated from returned candle closes.
- The signal is a simple educational rule, not a prediction or recommendation.
