import express from "express";
import cors from "cors";

const app = express();
app.use(express.json());

const allowedOrigins = (process.env.ALLOWED_ORIGINS || "*")
  .split(",").map(x => x.trim()).filter(Boolean);
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes("*") || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error("Origin not allowed"));
  }
}));

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.TWELVE_DATA_API_KEY;

app.get("/", (_req, res) => res.json({
  app: "NOOR TALHA AI TRADING AGENT",
  status: "backend_online",
  mode: "educational_only"
}));

app.get("/health", (_req, res) => res.json({
  status: "ok",
  apiKeyConfigured: Boolean(API_KEY),
  timestamp: new Date().toISOString()
}));

const intervals = new Set(["1min", "5min", "15min", "30min", "1h", "4h", "1day"]);

function ema(values, period) {
  if (values.length < period) return null;
  const k = 2 / (period + 1);
  let result = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < values.length; i++) result = values[i] * k + result * (1 - k);
  return result;
}

function rsi(values, period = 14) {
  if (values.length <= period) return null;
  let gains = 0, losses = 0;
  for (let i = 1; i <= period; i++) {
    const d = values[i] - values[i - 1];
    if (d > 0) gains += d; else losses -= d;
  }
  let avgGain = gains / period, avgLoss = losses / period;
  for (let i = period + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    avgGain = (avgGain * (period - 1) + Math.max(d, 0)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(-d, 0)) / period;
  }
  if (avgLoss === 0) return 100;
  return 100 - (100 / (1 + avgGain / avgLoss));
}

function macd(values) {
  const fast = ema(values, 12), slow = ema(values, 26);
  if (fast === null || slow === null) return null;
  // MACD line from the available close series; signal is calculated from rolling
  // MACD values to avoid presenting an invented signal.
  const lineSeries = [];
  for (let i = 26; i <= values.length; i++) {
    const f = ema(values.slice(0, i), 12);
    const s = ema(values.slice(0, i), 26);
    if (f !== null && s !== null) lineSeries.push(f - s);
  }
  const line = fast - slow;
  const signal = ema(lineSeries, 9);
  return { line, signal, histogram: signal === null ? null : line - signal };
}

app.get("/api/market", async (req, res) => {
  try {
    if (!API_KEY) return res.status(503).json({
      error: "Backend API key is not configured. Add TWELVE_DATA_API_KEY in Render Environment."
    });

    const interval = String(req.query.interval || "5min");
    if (!intervals.has(interval)) {
      return res.status(400).json({ error: "Unsupported interval", allowed: [...intervals] });
    }

    const url = new URL("https://api.twelvedata.com/time_series");
    url.searchParams.set("symbol", "EUR/USD");
    url.searchParams.set("interval", interval);
    url.searchParams.set("outputsize", "250");
    url.searchParams.set("timezone", "UTC");

    const upstream = await fetch(url, {
      headers: { Authorization: `apikey ${API_KEY}` }
    });
    const data = await upstream.json();

    if (!upstream.ok || data.status === "error" || data.code) {
      return res.status(upstream.status || 502).json({
        error: data.message || "Twelve Data request failed",
        providerCode: data.code || null
      });
    }
    if (!Array.isArray(data.values) || data.values.length === 0) {
      return res.status(502).json({ error: "No candle data returned by provider." });
    }

    const candles = data.values.slice().reverse().map(v => ({
      datetime: v.datetime,
      open: Number(v.open), high: Number(v.high),
      low: Number(v.low), close: Number(v.close)
    }));
    const closes = candles.map(c => c.close);
    const last = candles[candles.length - 1];
    const indicators = {
      ema20: ema(closes, 20),
      ema50: ema(closes, 50),
      ema200: ema(closes, 200),
      rsi14: rsi(closes, 14),
      macd: macd(closes)
    };

    let signal = "WAIT";
    if (indicators.ema20 !== null && indicators.ema50 !== null &&
        indicators.rsi14 !== null && indicators.macd?.signal !== null) {
      const bullish = last.close > indicators.ema20 &&
        indicators.ema20 > indicators.ema50 &&
        indicators.rsi14 > 50 && indicators.macd.histogram > 0;
      const bearish = last.close < indicators.ema20 &&
        indicators.ema20 < indicators.ema50 &&
        indicators.rsi14 < 50 && indicators.macd.histogram < 0;
      if (bullish) signal = "BUY";
      if (bearish) signal = "SELL";
    }

    res.set("Cache-Control", "no-store");
    return res.json({
      symbol: "EUR/USD",
      interval,
      source: "Twelve Data",
      retrievedAt: new Date().toISOString(),
      latestCandle: last,
      candles,
      indicators,
      educationalSignal: signal,
      note: "Educational market analysis only. Not a trade instruction or profit guarantee."
    });
  } catch (err) {
    return res.status(500).json({ error: "Backend error", detail: err.message });
  }
});

app.listen(PORT, () => console.log(`Backend listening on ${PORT}`));
