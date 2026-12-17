/* Instant notifications. The sender's app calls this right after saving a message, nudge or challenge.
   Body: { code, kind: "msgs" | "nudges" | "iron", id }  or  { code, kind: "alert", to, title, body, tag }.
   Each doc is sent once: it is claimed in a transaction, then marked pushed:true. /api/tick retries anything left pushed:false. */
const L = require("./_lib");

const TEXT = {
  msgs: d => ({ to: d.to, title: L.NAME[d.from] || "Message", body: d.img ? (d.text ? "📷 " + d.text : "📷 Photo") : d.text, type: "msg", tag: "msg", url: "./?open=chat" }),
  nudges: d => ({ to: d.to, title: (L.NAME[d.from] || "") + " nudged you", body: d.msg, type: "nudge", tag: "nudge", url: "./?open=today" }),
  iron: d => ({ to: d.to, title: "Iron sharpens iron", body: (L.NAME[d.from] || "") + " challenged you: " + d.text, type: "iron", tag: "iron", url: "./?open=today" })
};

async function pushDoc(col, id) {
  const d = L.db(), ref = d.doc(col + "/" + id);
  const claim = await d.runTransaction(async tx => {
    const s = await tx.get(ref);
    if (!s.exists) return { skip: "missing" };
    const v = s.data();
    if (v.pushed === true) return { skip: "already" };
    if (typeof v.pushed === "number" && Date.now() - v.pushed < 60000) return { skip: "in-flight" };
    tx.update(ref, { pushed: Date.now() });
    return { data: v };
  });
  if (claim.skip) return { ok: true, skip: claim.skip };
  const p = TEXT[col](claim.data);
  if (!p.to || !p.body) { await ref.update({ pushed: true }); return { ok: true, skip: "empty" }; }
  let r;
  try { r = await L.sendTo(p.to, p); } catch (e) { await ref.update({ pushed: false }); throw e; }
  if (r.held) { await ref.update({ pushed: false }); return { ok: true, held: r.held }; }
  const ok = L.delivered(r) || r.results.length === 0;
  await ref.update({ pushed: ok ? true : false, pushedAt: Date.now(), pushNote: r.results.length ? "" : "no saved phones" });
  return { ok, results: r.results };
}

async function handler(req, res) {
  L.cors(res, req);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const b = L.body(req);
  if (!(await L.memberOK(b))) return res.status(403).json({ error: "not in the squad" });
  try {
    if (TEXT[b.kind]) {
      if (!/^[\w.-]{1,80}$/.test(String(b.id || ""))) return res.status(400).json({ error: "bad id" });
      return res.status(200).json(await pushDoc(b.kind, b.id));
    }
    if (b.kind === "alert") {
      if (!L.NAME[b.to]) return res.status(400).json({ error: "bad to" });
      const r = await L.sendTo(b.to, { title: String(b.title || "").slice(0, 60), body: String(b.body || "").slice(0, 180), type: String(b.tag || "alert").slice(0, 12), tag: String(b.tag || "alert").slice(0, 12), url: "./?open=today" });
      return res.status(200).json({ ok: L.delivered(r) || !!r.held, ...r });
    }
    return res.status(400).json({ error: "unknown kind" });
  } catch (e) {
    return res.status(500).json({ error: String(e.message || e).slice(0, 200) });
  }
}
module.exports = handler;
module.exports.pushDoc = pushDoc;
