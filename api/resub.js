/* The service worker's "pushsubscriptionchange" handler sends the new subscription here.
   It proves it's the same phone with the random key the app saved next to the old subscription. */
const L = require("./_lib");
module.exports = async (req, res) => {
  L.cors(res, req);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const b = L.body(req), who = b.who, oldId = String(b.oldId || ""), rk = String(b.rk || ""), sub = b.sub;
  if (!L.NAME[who] || !rk || rk.length < 16 || !sub || !sub.endpoint || !/^https:\/\//.test(sub.endpoint)) return res.status(400).json({ error: "bad request" });
  try {
    const d = L.db();
    let ok = false;
    if (oldId) { const s = await d.doc("push/" + oldId).get(); ok = s.exists && s.data().rk === rk && s.data().who === who; }
    if (!ok) { const qs = await d.collection("push").where("who", "==", who).get(); ok = qs.docs.some(x => x.data().rk === rk); }
    if (!ok) return res.status(403).json({ error: "unknown phone" });
    const id = who + "_r" + Buffer.from(sub.endpoint).toString("base64").replace(/[^a-z0-9]/gi, "").slice(-24);
    await d.doc("push/" + id).set({ who, sub: { endpoint: sub.endpoint, keys: sub.keys || {} }, at: Date.now(), rk, via: "sw" });
    if (oldId && oldId !== id) await d.doc("push/" + oldId).delete().catch(() => {});
    await d.doc("meta/pushstat_" + who).set({ stopped: 0, resubAt: Date.now() }, { merge: true }).catch(() => {});
    return res.status(200).json({ ok: true, id });
  } catch (e) { return res.status(500).json({ error: String(e.message || e).slice(0, 200) }); }
};
