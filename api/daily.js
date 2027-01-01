/* Daily pushes: short, specific nudges a day per player, written from the live snapshot each phone
   publishes to remind/{who}.live. Rules:
   - none once the day is at 100%
   - 3 on a good day, up to the player's max (3..6, default 6) when behind the clock
   - only between wake + 30 min and bedtime - 60 min
   - at least 90 min apart, never within 30 min of a scheduled reminder
   - never the same kind twice in a day
   Each send is logged to nudgelog/{who}_{date}. */
const L = require("./_lib");

/* v23: every player gets 5 to 10 pushes a day in total (scheduled reminders + these), at least 60 min apart.
   Messages, nudges and challenges from the other person are instant and don't count. */
const GAP = 60, NEAR = 60, NOT_COUNTED = new Set(["msg", "nudge", "iron", "partner", "test", "ci", "seen"]);

/* How far through the waking day we are (0..1) and the % we'd expect by now. */
function expected(frac) { return Math.round(Math.min(1, Math.max(0, frac)) * 90); }

function windowFor(live) {
  const w = L.tmin(live.wake), start = (w != null ? w : 7 * 60) + 30;
  let bed = live.bed != null ? +live.bed : 22 * 60 + 30;
  if (bed < start) bed += 1440;
  const end = Math.min(bed - 60, 1439); // stays inside today
  return [start, end];
}

function countFor(live, max, nowMin, win, sched) {
  if ((live.pct || 0) >= 100) return 0;
  const frac = (nowMin - win[0]) / Math.max(60, win[1] - win[0]);
  const behind = (live.pct || 0) + 10 < expected(frac);
  const total = behind ? Math.max(5, Math.min(10, max || 10)) : 5;
  return Math.max(0, Math.min(10 - (sched || 0), total - (sched || 0)));
}

/* Candidate messages, most useful first. Each has a key used once a day. */
function candidates(who, live, nowMin) {
  const other = L.NAME[L.other(who)], c = [];
  const evening = nowMin >= 19 * 60, blk = nowMin < 10 * 60 ? "wake" : nowMin < 19 * 60 ? "day" : "night", bn = { wake: "Wake up", day: "Midday", night: "Night" }[blk];
  const ko = (live.keyOpen || {})[blk] || 0;
  if (ko) c.push({ key: "block_" + blk, title: `${ko} KEY step${ko > 1 ? "s" : ""} left in ${bn}`, body: (live.keyNames || {})[blk] || "Knock them out now.", url: "./?open=today" });
  if (live.wgoal) { const pace = Math.round(live.wgoal * Math.min(1, Math.max(0, (nowMin - 7 * 60) / (14 * 60)))), behind = pace - (live.water || 0); if (behind >= 16) c.push({ key: "waterpace", title: `Water: ${behind} oz behind pace`, body: `You're at ${live.water || 0} of ${live.wgoal} oz. Drink 16 oz now.`, url: "./?open=today" }); }
  if (nowMin >= 20 * 60 + 30 && !live.co) c.push({ key: "checkout", title: "Last call: check out before bed", body: "Rate today, 3 grateful, 1 be better.", url: "./?open=today" });
  if (evening && live.night && live.night.length) c.push({ key: "night", title: "Night routine", body: `${live.night.length} step${live.night.length > 1 ? "s" : ""} left. Start with ${live.night[0]}.`, url: "./?open=today" });
  if (live.lift && !live.trained && nowMin < 20 * 60) c.push({ key: "lift", title: live.lift + " day", body: `Lift isn't logged yet. Get ${live.lift} done before dinner.`, url: "./?open=train" });
  if (live.wgoal && live.water < live.wgoal) {
    const left = live.wgoal - live.water;
    c.push({ key: "water", title: `Water: ${live.water} of ${live.wgoal} oz`, body: `${left} oz to go. Drink 16 oz right now.`, url: "./?open=today" });
  }
  if (live.taskN) c.push({ key: "tasks", title: `${live.taskN} task${live.taskN > 1 ? "s" : ""} left`, body: live.tasks.slice(0, 3).join(" · "), url: "./?open=today" });
  if (typeof live.other === "number" && live.other > live.pct) c.push({ key: "rival", title: live.other >= 80 ? `${other} just hit ${live.other}%. You're at ${live.pct}%` : `${other} is at ${live.other}%. You're at ${live.pct}%`, body: "Don't let him win today.", url: "./?open=today" });
  if (live.stepsLeft) c.push({ key: "steps", title: "Steps", body: "Steps aren't done. Take a 20-minute walk.", url: "./?open=today" });
  if (live.streak >= 2) c.push({ key: "streak", title: `${live.streak}-day streak on the line`, body: `You're at ${live.pct}%. Finish the essentials to keep it.`, url: "./?open=today" });
  if (live.verse) c.push({ key: "verse", title: "Today's verse", body: `${live.verse}. Read it, then get after it.`, url: "./?open=today" });
  c.push({ key: "pct", title: `You're at ${live.pct}%`, body: "Open the app and knock out the next essential.", url: "./?open=today" });
  return c;
}

/* Decide and send for one player. Returns a short log entry or null. */
async function dailyFor(who, rem, now, nowMs, items) {
  const prefs = rem.prefs || {}, live = rem.live, daily = prefs.daily || {};
  if (daily.on === false || daily.on === 0) return null;
  if (!live || live.d !== now.date) return null; // no fresh data for today
  if ((live.pct || 0) >= 100) return null;
  const win = windowFor(live);
  if (now.min < win[0] || now.min > win[1]) return null;
  const mine = items.filter(it => it && it.at && it.at.slice(0, 10) === now.date && (!it.to || it.to === who) && !NOT_COUNTED.has(it.type) && !it.cond);
  const n = countFor(live, +daily.max >= 5 ? +daily.max : 10, now.min, win, mine.length);
  if (!n) return null;

  const ref = L.db().doc("nudgelog/" + who + "_" + now.date), snap = await ref.get(), log = snap.exists ? snap.data() : { sent: [] };
  const sent = (log.sent || []).filter(s => !s.free);
  if (sent.length >= n) return null;
  // slot i is due at start + (i + 0.5) * length / n
  const len = win[1] - win[0], due = win[0] + Math.round((sent.length + 0.5) * len / n);
  if (now.min < due) return null;
  const last = sent.length ? L.tmin(sent[sent.length - 1].t) : -999;
  if (now.min - last < GAP) return null;
  // stay clear of scheduled reminders for this player today
  for (const it of mine) if (Math.abs(L.tmin(it.at.slice(11)) - now.min) < NEAR) return null;
  const used = new Set(sent.map(s => s.key));
  const pick = candidates(who, live, now.min).find(c => !used.has(c.key));
  if (!pick) return null;

  // claim the slot first so two ticks can't both send it
  const ok = await L.db().runTransaction(async t => {
    const s = await t.get(ref), v = s.exists ? s.data() : { sent: [] };
    if ((v.sent || []).filter(s => !s.free).length !== sent.length) return false;
    t.set(ref, { who, date: now.date, sent: (v.sent || []).concat([{ t: now.hm, key: pick.key, title: pick.title, at: nowMs }]) }, { merge: true });
    return true;
  });
  if (!ok) return null;
  const r = await L.sendTo(who, { title: pick.title, body: pick.body, type: "daily", tag: "daily", url: pick.url }, { prefs, nowMs });
  return { who, key: pick.key, held: r.held || null, status: r.results.map(x => x.status) };
}

module.exports = { dailyFor, candidates, windowFor, countFor };
