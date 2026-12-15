// Vercel用 Gemini プロキシ（任意）
// 環境変数: GEMINI_API_KEY（必須） / ALLOWED_ORIGIN（推奨） / ALLOWED_MODELS（任意）
export default async function handler(req, res) {
  const origin = process.env.ALLOWED_ORIGIN || "*";
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Vary", "Origin");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(500).json({ error: "GEMINI_API_KEY is not set" });

  const { model, payload } = req.body || {};
  const allowed = (process.env.ALLOWED_MODELS || "gemini-2.5-flash-lite,gemini-2.5-flash")
    .split(",")
    .map((s) => s.trim());
  if (!model || !payload || !allowed.includes(model)) {
    return res.status(400).json({ error: "Invalid model or payload" });
  }

  try {
    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify(payload)
      }
    );
    const text = await upstream.text();
    res.status(upstream.status).setHeader("Content-Type", "application/json").send(text);
  } catch (e) {
    res.status(502).json({ error: "Upstream request failed" });
  }
}
