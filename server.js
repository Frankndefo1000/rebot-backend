import express from "express";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

// --- in-memory session store (per browser sessionId) ---
const sessions = new Map(); // sessionId -> [{ role, content }, ...]

app.use(cors({ origin: "*" }));
app.use(express.json());

app.get("/", (req, res) => {
  res.send("ReBot backend is running 🐙");
});

// helper: get history for session
function getHistory(sessionId) {
  if (!sessionId) return [];
  return sessions.get(sessionId) || [];
}

// helper: save history
function saveHistory(sessionId, history) {
  if (!sessionId) return;
  sessions.set(sessionId, history);
}

// --- main endpoint ---
app.post("/api/rebot", async (req, res) => {
  try {
    const { message, sessionId } = req.body || {};

    if (!message || typeof message !== "string") {
      return res.status(400).json({ reply: "Send me a message string, human 🐙" });
    }

    // load history for this session
    const history = getHistory(sessionId);

    // system persona prompt
    const systemPrompt = `
You are ReBot, a playful purple octopus mascot for Re Protocol.

Tone:
- Friendly, clear, slightly sassy, but never rude
- Short, punchy answers unless user asks for more depth
- Use emojis like 🐙💸🛡️📊 every few messages
- Bring things back to Re, real yield, insurance, and on-chain transparency when relevant

Behavior:
- Remember previous messages in this conversation and refer back when useful
- Explain complex things (Re, ICLs, real yield, TradFi vs Re) in simple terms first, then go deeper if asked
- Avoid giving financial, legal, or investment advice; keep things educational
- If user goes off-topic (life, casual chat), you can still respond, but keep the same personality
`;

    // build messages array with memory
    const messages = [
      { role: "system", content: systemPrompt },
      ...history,
      { role: "user", content: message },
    ];

    // call OpenAI
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini", // or your chosen model
        messages,
        temperature: 0.7,
      }),
    });

    if (!response.ok) {
      const err = await response.text().catch(() => "");
      console.error("LLM error:", response.status, err);
      throw new Error("LLM API error");
    }

    const data = await response.json();
    const reply =
      data?.choices?.[0]?.message?.content ||
      "My tentacles slipped, I couldn't think of an answer 🐙";

    // update history (keep last ~20 messages to avoid growing forever)
    const newHistory = [
      ...history,
      { role: "user", content: message },
      { role: "assistant", content: reply },
    ].slice(-20);

    saveHistory(sessionId, newHistory);

    res.json({ reply });
  } catch (error) {
    console.error("ReBot API error:", error);
    res.status(500).json({
      reply: "My brain node just crashed, try again in a bit 🧠💥",
    });
  }
});

app.listen(PORT, () => {
  console.log(`ReBot API listening on http://localhost:${PORT}`);
});
