/* The public half of the Web Push key. Phones need it to subscribe. Safe to share. */
const L = require("./_lib");
module.exports = async (req, res) => {
  L.cors(res, req);
  if (req.method === "OPTIONS") return res.status(204).end();
  try { const k = await L.vapidKeys(); res.setHeader("Cache-Control", "public, max-age=300"); return res.status(200).json({ publicKey: k.publicKey }); }
  catch (e) { return res.status(500).json({ error: String(e.message || e).slice(0, 200) }); }
};
