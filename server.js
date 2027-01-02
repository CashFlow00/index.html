
const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));

const KALSHI = "https://api.elections.kalshi.com/trade-api/v2";
const OPENAI_URL = "https://api.openai.com/v1/responses";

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

    if (req.query.cursor) params.set("cursor", req.query.cursor);

    const response = await fetch(`${KALSHI}/markets?${params}`);
    if (!response.ok) throw new Error("Kalshi API error: " + response.status);

    res.json(await response.json());
  } catch (error) {
    res.status(500).json({
      error: "Kalshi market data unavailable",
      details: error.message
    });
  }
});

// EXISTING AUTOMATIC SETTLEMENT DATA
app.get("/settled-markets", async (req, res) => {
  try {
    const params = new URLSearchParams({
      series_ticker: "KXBTC15M",
      status: "settled",
      limit: "1000"
    });

    if (req.query.cursor) params.set("cursor", req.query.cursor);

    const response = await fetch(`${KALSHI}/markets?${params}`);
    if (!response.ok) throw new Error("Kalshi settlement API error: " + response.status);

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

// NEW AI ANALYZER CHAT
app.post("/ai-chat", async (req, res) => {
  try {
    const apiKey = process.env.OPENAI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: "OpenAI API key is not configured on the server."
      });
    }

    const message = String(req.body.message || "").trim();

    if (!message) {
      return res.status(400).json({ error: "Message is required." });
    }

    if (message.length > 4000) {
      return res.status(400).json({ error: "Message is too long." });
    }

    const context = JSON.stringify(req.body.context || {}).slice(0, 15000);

    const history = Array.isArray(req.body.history)
      ? req.body.history
          .filter(item =>
            item &&
            ["user", "assistant"].includes(item.role) &&
            typeof item.content === "string"
          )
          .slice(-10)
          .map(item => ({
            role: item.role,
            content: item.content.slice(0, 2000)
          }))
      : [];

    const input = [
      ...history,
      {
        role: "user",
        content:
          "QUESTION:\n" + message +
          "\n\nCURRENT ANALYZER DATA:\n" + context
      }
    ];

    const response = await fetch(OPENAI_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + apiKey
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-5.5",
        instructions:
          "You are the AI assistant inside a BTC 15-minute market analyzer. " +
          "Answer using the supplied live analyzer data and history. " +
          "Clearly distinguish actual readings from estimates or missing data. " +
          "Explain buying pressure, selling pressure, momentum, exchange consensus, " +
          "prediction-market consensus, reversals, and next-session calls when relevant. " +
          "Never invent live prices, platform readings, or historical results. " +
          "If data is missing or stale, say so. Never claim certainty or promise profits. " +
          "This is analysis only: do not place trades or tell the user a signal is guaranteed.",
        input,
        max_output_tokens: 700,
        store: false
      })
    });

    const data = await response.json();

    if (!response.ok) {
      console.error("OpenAI API error:", data);
      return res.status(502).json({
        error: "AI service request failed.",
        details: data.error?.message || "Check the server logs."
      });
    }

    const reply = (data.output || [])
      .filter(item => item.type === "message")
      .flatMap(item => item.content || [])
      .filter(item => item.type === "output_text")
      .map(item => item.text)
      .join("\n");

    if (!reply) {
      return res.status(502).json({
        error: "The AI returned no text response."
      });
    }

    res.json({ reply, answer: reply });

  } catch (error) {
    console.error("AI chat error:", error);
    res.status(500).json({
      error: "AI chat unavailable.",
      details: error.message
    });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log("BTC Analyzer server running on port " + PORT);
});
