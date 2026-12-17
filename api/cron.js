/* Daily reminders: 7:10 AM, 12:30 PM and 6:30 PM Central. Reads what's left on each list and pushes it. */
const { sendAll } = require("./_lib");
const P = "https://firestore.googleapis.com/v1/projects/ibty-7b1ac/databases/(default)/documents";
const val = v => v == null ? null : "stringValue" in v ? v.stringValue : "integerValue" in v ? +v.integerValue : "doubleValue" in v ? v.doubleValue : "booleanValue" in v ? v.booleanValue : "nullValue" in v ? null : "arrayValue" in v ? (v.arrayValue.values || []).map(val) : "mapValue" in v ? obj(v.mapValue.fields) : null;
const obj = f => { const o = {}; for (const k in f || {}) o[k] = val(f[k]); return o; };
const FIRE = ["Nobody cares how tired you are. Get up and go.", "Stop negotiating with yourself. Just start.", "Win the morning and the day can't beat you.", "Do it tired. Do it sore. Do it anyway.", "Stay hard. Get after it.", "Hard things first.", "You said you wanted it. Prove it before noon.", "Lock in. Phone down. Work.", "Earn the right to rest tonight.", "Callus your mind today."];
const NAME = { silas: "Silas", preston: "Preston" };
module.exports = async (req, res) => {
  if (process.env.CRON_SECRET && req.headers.authorization !== "Bearer " + process.env.CRON_SECRET) return res.status(401).end();
  const slot = req.query.slot || "pm", key = process.env.FB_API_KEY;
  const a = await (await fetch("https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=" + key, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ returnSecureToken: true }) })).json();
  const H = { Authorization: "Bearer " + a.idToken, "Content-Type": "application/json" };
  await fetch(P + "/members?documentId=" + a.localId, { method: "POST", headers: H, body: JSON.stringify({ fields: { code: { stringValue: process.env.SQUAD_CODE }, who: { stringValue: "server" }, at: { integerValue: String(Date.now()) } } }) });
  const list = async c => ((await (await fetch(P + "/" + c + "?pageSize=50", { headers: H })).json()).documents || []).map(d => ({ id: d.name.split("/").pop(), ...obj(d.fields) }));
  const push = await list("push"), rem = await list("remind");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date());
  const t12 = t => { if (!t) return ""; const [h, m] = t.split(":").map(Number); return (h % 12 || 12) + (m ? ":" + String(m).padStart(2, "0") : "") + (h < 12 ? " AM" : " PM"); };
  const out = {};
  for (const who of ["silas", "preston"]) {
    const subs = push.filter(p => p.who === who).map(p => ({ id: p.id, ...p.sub }));
    if (!subs.length) continue;
    const r = rem.find(x => x.who === who) || {}, fresh = r.date === today, left = fresh ? (r.left || []) : [];
    let title, body;
    if (slot === "am") { title = "Good morning, " + NAME[who]; body = FIRE[new Date().getDate() % FIRE.length] + (fresh && r.wake && !r.ci ? " Check-in is due at " + t12(r.wake) + "." : ""); }
    else if (slot === "noon") { title = left.length ? left.length + " left before tonight" : "Halfway check"; body = left.length ? left.slice(0, 4).join(" · ") : fresh ? "You're on pace. Keep it moving." : "Open the app and lock in today."; if (fresh && r.water < (r.wgoal || 128) / 2) body += " Water's behind: " + r.water + " oz."; }
    else { title = left.length ? "Don't let the day win" : fresh ? "Day handled" : "You haven't opened the app today"; body = left.length ? "Still open: " + left.slice(0, 4).join(" · ") : fresh ? (r.pct || 0) + "% done. Proud of you. Now set tomorrow's wake time." : "Check in, log water, close the day strong."; if (fresh && !r.tmrWake) body += " Set tomorrow's wake time."; }
    out[who] = await sendAll(subs, { title, body, tag: "remind", url: "./?open=today" });
  }
  res.status(200).json({ ok: true, slot, out });
};
