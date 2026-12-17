/* "Send test" from Profile → Notifications. Goes through the server end to end and returns
   Apple's (or Google's) status code for each saved phone. 201 means delivered to the push service. */
const L = require("./_lib");
module.exports = async (req, res) => {
  L.cors(res, req);
  if (req.method === "OPTIONS") return res.status(204).end();
  const b = L.body(req);
  const viaSecret = L.secretOK(req);
  if (!viaSecret && !(await L.memberOK(b))) return res.status(403).json({ error: "not in the squad" });
  const whoList = b.who ? [b.who] : ["silas", "preston"];
  if (!whoList.every(w => L.NAME[w])) return res.status(400).json({ error: "bad who" });
  try {
    const out = [];
    for (const w of whoList) out.push(await L.sendTo(w, { title: "IBTY test", body: "Notifications work, " + L.NAME[w] + ". Sent " + L.ct().hm + ".", type: "test", tag: "test" }));
    const hb = await L.db().doc("meta/heartbeat").get();
    return res.status(200).json({ ok: out.every(L.delivered), out, lastTick: hb.exists ? hb.data() : null });
  } catch (e) { return res.status(500).json({ error: String(e.message || e).slice(0, 200) }); }
};
