/* v30 "Live" pushes: a lock-screen status that updates instead of stacking.
   - Gym start and 30 min before bedtime share one tag ("live"), so the second replaces the first.
   - Water pace checkpoints at 12 PM, 3 PM and 6 PM when 24+ oz behind. These count toward the daily budget. */
const L = require("./_lib");
const { windowFor } = require("./daily");

function paceAt(live, min) {
  const w = live.wakeM != null ? live.wakeM : 420, b = live.bed != null ? live.bed : 1365;
  const span = Math.max(60, (b - 60) - w), goal = live.wgoal || 128;
  return Math.round(Math.max(0, Math.min(goal, goal * (min - w) / span)));
}

async function liveFor(who, rem, now, nowMs) {
  const prefs = rem.prefs || {}, live = rem.live;
  if (!live || live.d !== now.date) return [];
  const out = [], ref = L.db().doc("nudgelog/" + who + "_" + now.date);
  const snap = await ref.get(), log = snap.exists ? snap.data() : { sent: [] }, sent = log.sent || [], keys = new Set(sent.map(s => s.key));
  const claim = async (key, counts) => L.db().runTransaction(async t => {
    const s = await t.get(ref), v = s.exists ? s.data() : { sent: [] };
    if ((v.sent || []).some(x => x.key === key)) return false;
    const row = { t: now.hm, key, at: nowMs };
    if (!counts) row.free = 1;
    t.set(ref, { who, date: now.date, sent: (v.sent || []).concat([row]) }, { merge: true });
    return true;
  });
  // gym start (live status, first one makes a sound)
  if (live.gymAt != null && !live.trained && now.min >= live.gymAt - 5 && now.min <= live.gymAt + 10 && !keys.has("live_gym")) {
    if (await claim("live_gym", false)) {
      const r = await L.sendTo(who, { title: (live.lift || "Gym") + " starts now", body: "Tap Start in the Gym block.", type: "live", tag: "live", live: 1, renotify: 1, url: "./?open=train" }, { prefs, nowMs });
      out.push({ key: "live_gym", held: r.held || null });
    }
  }
  // 30 min before bedtime (replaces the gym status, no extra sound)
  if (live.bed != null) {
    const bm = live.bed >= 1440 ? live.bed - 1440 : live.bed, target = bm - 30, n = now.min;
    if (n >= target && n <= target + 10 && !keys.has("live_bed")) {
      if (await claim("live_bed", false)) {
        const r = await L.sendTo(who, { title: "Lights out in 30 min", body: "Phone down soon. Night routine first.", type: "live", tag: "live", live: 1, renotify: keys.has("live_gym") ? 0 : 1, url: "./?open=today" }, { prefs, nowMs });
        out.push({ key: "live_bed", held: r.held || null });
      }
    }
  }
  // water pace checkpoints (count toward the daily budget)
  for (const cp of [720, 900, 1080]) {
    if (now.min < cp || now.min > cp + 10) continue;
    const key = "pace_" + cp; if (keys.has(key)) continue;
    const behind = paceAt(live, cp) - (live.water || 0);
    if (behind < 24) continue;
    const budget = +(prefs.daily && prefs.daily.max) >= 5 ? +prefs.daily.max : 10, counted = sent.filter(s => !s.free);
    if (counted.length >= budget) continue;
    const last = counted.length ? L.tmin(counted[counted.length - 1].t) : -999;
    if (now.min - last < 60) continue;
    const daily = prefs.daily || {};
    if (daily.on === false || daily.on === 0 || (live.pct || 0) >= 100) continue;
    const win = windowFor(live);
    if (now.min < win[0] || now.min > win[1]) continue;
    if ((rem.items || []).some(it => it && it.at && it.at.slice(0, 10) === now.date && Math.abs(L.tmin(it.at.slice(11)) - now.min) < 60)) continue;
    if (await claim(key, true)) {
      const r = await L.sendTo(who, { title: `Water: ${behind} oz behind pace`, body: `You're at ${live.water || 0} of ${live.wgoal || 128} oz. Drink 16 oz now.`, type: "daily", tag: "daily", url: "./?do=water&oz=16" }, { prefs, nowMs });
      out.push({ key, held: r.held || null });
    }
  }
  return out;
}
module.exports = { liveFor, paceAt };
