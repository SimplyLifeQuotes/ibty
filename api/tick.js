/* Runs every minute (cron-job.org → GET /api/tick with "Authorization: Bearer CRON_SECRET").
   1. Writes a heartbeat.  2. Re-sends any message, nudge or challenge still pushed:false after 30 s.
   3. Sends every reminder due this minute, in Central time, exactly once (sent/ log).
   Reminders come from two places: the server works out wake, sleep and open-task alerts from each
   day's doc, and each phone publishes its own timed list (routine, tasks, events, plans) to remind/{who}. */
const L = require("./_lib");
const { pushDoc } = require("./push");
const { dailyFor } = require("./daily");
const { liveFor } = require("./live");

const WINDOW = 15; // minutes: a reminder missed by a late tick still goes out if it's this fresh

async function getDoc(path) { const s = await L.db().doc(path).get(); return s.exists ? s.data() : null; }

function bedFor(tmr) {
  if (!tmr || !tmr.wake) return null;
  if (tmr.bedPlan) { const b = L.tmin(tmr.bedPlan); return b < 720 ? b + 1440 : b; }
  let b = L.tmin(tmr.wake) - 495; // 8 h of sleep + 15 min to fall asleep
  if (b < 720) b += 1440;
  return b; // minutes after midnight of the evening date (can pass 1440)
}

/* Items the server works out itself from the day docs. */
async function serverItems(who, now) {
  const items = [], dates = [L.addDays(now.date, -1), now.date];
  for (const d of dates) {
    const x = await getDoc("days/" + who + "_" + d) || {}, tmr = await getDoc("days/" + who + "_" + L.addDays(d, 1)) || {};
    if (x.wake) {
      const w = L.tmin(x.wake);
      items.push({ id: "wake", d, at: L.stampAt(d, w), type: "wake", cond: "noci", title: "Check in now", body: "Wake-up photo. You have 10 minutes." });
      items.push({ id: "wake8", d, at: L.stampAt(d, w + 8), type: "wake", cond: "noci", title: "2 minutes left", body: "Check in now or it counts as oversleeping." });
      items.push({ id: "over", d, at: L.stampAt(d, w + 11), type: "partner", cond: "noci", to: L.other(who), title: L.NAME[who] + " overslept", body: "No check-in. Wake him up." });
    }
    const b = bedFor(tmr);
    if (b != null) {
      items.push({ id: "caf", d, at: L.stampAt(d, b - 480), type: "sleep", title: "Caffeine cutoff", body: "Last caffeine now. Bed at " + L.t12(L.hm(b)) + "." });
      items.push({ id: "phone", d, at: L.stampAt(d, b - 30), type: "sleep", title: "Phone down in 30", body: "Screens off, warm lights. Bed at " + L.t12(L.hm(b)) + "." });
      items.push({ id: "bed", d, at: L.stampAt(d, b), type: "sleep", title: "Bedtime", body: "Up at " + L.t12(tmr.wake) + ". Tap Going to bed." });
    } else {
      items.push({ id: "setwake", d, at: d + " 21:00", type: "sleep", cond: "nowake", title: "Set tomorrow's wake time", body: "One tap in Tonight." });
    }
    const open = (x.tasks || []).filter(t => !t.done && !t.time);
    if (open.length) items.push({ id: "tasks", d, at: d + " 19:30", type: "task", title: open.length + " task" + (open.length > 1 ? "s" : "") + " still open", body: open.slice(0, 4).map(t => t.text).join(" · ") });
  }
  return items;
}

async function condOK(who, it) {
  if (!it.cond) return true;
  const d = it.d || it.at.slice(0, 10), x = await getDoc("days/" + who + "_" + d) || {};
  if (it.cond === "noci") return !x.ci;
  if (it.cond === "nowake") { const t = await getDoc("days/" + who + "_" + L.addDays(d, 1)) || {}; return !t.wake; }
  if (it.cond.startsWith("undone:")) return !(x.done || {})[it.cond.slice(7)];
  if (it.cond.startsWith("taskopen:")) { const t = (x.tasks || []).find(t => t.id === it.cond.slice(9)); return !!t && !t.done; }
  if (it.cond === "notrained") return !x.trained;
  return true;
}

async function runTick(nowDate = new Date()) {
  const d = L.db(), now = L.ct(nowDate), from = L.ct(new Date(nowDate.getTime() - WINDOW * 60000)).stamp;
  const log = { at: now.stamp, sent: [], skipped: [], safety: [] };

  // 2. Safety net for instant notifications.
  for (const col of ["msgs", "nudges", "iron"]) {
    const qs = await d.collection(col).where("pushed", "==", false).limit(20).get();
    for (const s of qs.docs) {
      const v = s.data(), age = nowDate.getTime() - (v.at || 0);
      if (age < 30000) continue;
      if (age > 15 * 60000) { await s.ref.update({ pushed: "expired" }).catch(() => {}); continue; } // too old to be useful
      try { log.safety.push({ col, id: s.id, r: await pushDoc(col, s.id) }); } catch (e) { log.safety.push({ col, id: s.id, error: e.message }); }
    }
  }

  // 3. Reminders.
  for (const who of ["silas", "preston"]) {
    const rem = await getDoc("remind/" + who) || {}, prefs = rem.prefs || {};
    const items = (await serverItems(who, now)).concat((rem.items || []).filter(i => i && i.id && i.at));
    for (const it of items) {
      if (!(it.at <= now.stamp && it.at > from)) continue;
      const key = (who + "_" + it.id + "_" + it.at).replace(/[^\w-]/g, "_"), ref = d.doc("sent/" + key);
      if (!(await condOK(who, it))) continue;
      try { await ref.create({ who, id: it.id, at: it.at, date: it.at.slice(0, 10), time: it.at.slice(11), sentAt: Date.now() }); }
      catch (e) { continue; } // already sent
      const to = it.to || who, toPrefs = to === who ? prefs : ((await getDoc("remind/" + to)) || {}).prefs || {};
      const r = await L.sendTo(to, { title: it.title, body: it.body || "", type: it.type || "routine", tag: it.type || "remind", url: it.url || "./?open=today" }, { prefs: toPrefs, nowMs: nowDate.getTime() });
      await ref.update({ to, held: r.held || null, status: r.results.map(x => x.status) });
      (r.held ? log.skipped : log.sent).push({ to, id: it.id, at: it.at, held: r.held, status: r.results.map(x => x.status) });
    }
    // 4. Daily pushes (3-6 a day, spaced out, written from live data).
    try { const dl = await dailyFor(who, rem, now, nowDate.getTime(), items); if (dl) (dl.held ? log.skipped : log.sent).push({ to: who, id: "daily:" + dl.key, held: dl.held, status: dl.status }); }
    catch (e) { log.skipped.push({ to: who, id: "daily", error: String(e.message || e).slice(0, 120) }); }
    // 5. v30 live status pushes and water pace checkpoints.
    try { for (const lv of await liveFor(who, rem, now, nowDate.getTime())) (lv.held ? log.skipped : log.sent).push({ to: who, id: "live:" + lv.key, held: lv.held }); }
    catch (e) { log.skipped.push({ to: who, id: "live", error: String(e.message || e).slice(0, 120) }); }
  }

  // 1. Heartbeat last, so it also proves the whole run finished.
  const hb = { t: nowDate.getTime(), ct: now.stamp, sent: log.sent.length, safety: log.safety.length };
  if (log.sent.length || log.safety.length) hb.lastSent = nowDate.getTime();
  await d.doc("meta/heartbeat").set(hb, { merge: true });
  return log;
}

async function handler(req, res) {
  if (!L.secretOK(req)) return res.status(401).json({ error: "unauthorized" });
  try {
    if (!process.env.CRON_SECRET) { // no secret: allow one run per 50 s
      const ok = await L.db().runTransaction(async t => { const r = L.db().doc("server/ticklock"), s = await t.get(r), now = Date.now(); if (s.exists && now - s.data().t < 50000) return false; t.set(r, { t: now }); return true; });
      if (!ok) return res.status(200).json({ skipped: "ran recently" });
    } return res.status(200).json(await runTick()); }
  catch (e) { return res.status(500).json({ error: String(e.message || e).slice(0, 300) }); }
}
module.exports = handler;
module.exports.runTick = runTick;
module.exports.serverItems = serverItems;
