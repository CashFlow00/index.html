const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.send("BTC Analyzer server is running");
});

app.get("/markets", async (req, res) => {
  try {
    const cursor = req.query.cursor || "";

    let url =
    "https://api.elections.kalshi.com/trade-api/v2/markets?series_ticker=KXBTC15M&status=open&limit=100";

    if (cursor) {
      url += "&cursor=" + encodeURIComponent(cursor);
    }

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error("Kalshi API error: " + response.status);
    }

    const data = await response.json();
    res.json(data);

  } catch (error) {
    res.status(500).json({
      error: "Kalshi market data unavailable",
      details: error.message
    });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log("BTC Analyzer server running on port " + PORT);
});
