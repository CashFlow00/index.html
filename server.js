

const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

const KALSHI =
  "https://api.elections.kalshi.com/trade-api/v2";

app.get("/", (req, res) => {
  res.send("BTC Analyzer server is running");
});

// EXISTING OPEN MARKET DATA
app.get("/markets", async (req, res) => {
  try {
    const params = new URLSearchParams({
      series_ticker: "KXBTC15M",
      status: "open",
      limit: "100"
    });

    if (req.query.cursor) {
      params.set("cursor", req.query.cursor);
    }

    const response = await fetch(
      `${KALSHI}/markets?${params}`
    );

    if (!response.ok) {
      throw new Error("Kalshi API error: " + response.status);
    }

    res.json(await response.json());

  } catch (error) {
    res.status(500).json({
      error: "Kalshi market data unavailable",
      details: error.message
    });
  }
});

// NEW AUTOMATIC SETTLEMENT DATA
app.get("/settled-markets", async (req, res) => {
  try {
    const params = new URLSearchParams({
      series_ticker: "KXBTC15M",
      status: "settled",
      limit: "1000"
    });

    if (req.query.cursor) {
      params.set("cursor", req.query.cursor);
    }

    const response = await fetch(
      `${KALSHI}/markets?${params}`
    );

    if (!response.ok) {
      throw new Error("Kalshi settlement API error: " + response.status);
    }

    const data = await response.json();

    const settled = (data.markets || [])
      .filter(m => m.result === "yes" || m.result === "no")
      .map(m => ({
        ticker: m.ticker,
        title: m.title,
        result: m.result,
        status: m.status,
        close_time: m.close_time
      }));

    res.json({
      markets: settled,
      cursor: data.cursor || ""
    });

  } catch (error) {
    res.status(500).json({
      error: "Settlement data unavailable",
      details: error.message
    });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log("BTC Analyzer server running on port " + PORT);
});
