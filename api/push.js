/* Sends one notification to the other person's phones. Only works with the squad code. */
const { sendAll } = require("./_lib");
module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).end();
  let b = req.body; if (typeof b === "string") { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  if (!b || !process.env.SQUAD_CODE || b.code !== process.env.SQUAD_CODE) return res.status(403).json({ error: "bad code" });
  const p = { title: String(b.title || "").slice(0, 60), body: String(b.body || "").slice(0, 180), tag: String(b.tag || "msg").slice(0, 12), url: String(b.url || "./").slice(0, 60) };
  const gone = await sendAll((b.subs || []).slice(0, 6), p);
  res.status(200).json({ ok: true, gone });
};
