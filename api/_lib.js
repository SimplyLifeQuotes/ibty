/* Shared server helpers for IBTY: Firebase Admin, Web Push, Central time, auth. */
const admin = require("firebase-admin");
const webpush = require("web-push");

let _db = null;
function db() {
  if (_db) return _db;
  if (!admin.apps.length) {
    admin.initializeApp({ credential: admin.credential.cert(readSA()) });
  }
  _db = admin.firestore();
  return _db;
}
/* FIREBASE_SA may hold the whole service-account file, or just its private key. */
/* A key pasted by hand can carry one stray character (often a leftover "n" from "\n").
   Try it as is, then without each single character, and keep the first that is a real key. */
function repairB64(b) {
  const crypto = require("crypto");
  const ok = x => { try { crypto.createPrivateKey("-----BEGIN PRIVATE KEY-----\n" + x.match(/.{1,64}/g).join("\n") + "\n-----END PRIVATE KEY-----\n"); return true; } catch (e) { return false; } };
  if (ok(b)) return b;
  for (let i = 0; i < b.length; i++) { const x = b.slice(0, i) + b.slice(i + 1); if (x.length % 4 == 0 && ok(x)) return x; }
  for (let i = 0; i < b.length - 1; i++) { const x = b.slice(0, i) + b.slice(i + 2); if (x.length % 4 == 0 && ok(x)) return x; }
  return b;
}
function readSA() {
  const raw = (process.env.FIREBASE_SA || "").trim();
  const tries = [raw, "{" + raw.replace(/^[{\s,]+|[}\s,]+$/g, "") + "}"];
  for (const t of tries) { try { const sa = JSON.parse(t); if (sa && sa.private_key) { sa.private_key = sa.private_key.replace(/\\n/g, "\n"); return sa; } } catch (e) {} }
  // Only part of the file was pasted: pull the key body out of whatever is there.
  let body = raw.replace(/\\n/g, "\n");
  const m = body.match(/-----BEGIN PRIVATE KEY-----([\s\S]*?)-----END PRIVATE KEY-----/);
  if (m) body = m[1];
  const runs = body.replace(/\\[nrt]/g, "").split(/[^A-Za-z0-9+\/=\s]/).map(x => x.replace(/\s+/g, "")).sort((a, b) => b.length - a.length);
  const b64 = repairB64(runs[0] || "");
  const em = raw.match(/firebase-adminsdk-[a-z0-9]+@[a-z0-9-]+\.iam\.gserviceaccount\.com/);
  return { project_id: "ibty-7b1ac", client_email: em ? em[0] : "firebase-adminsdk-fbsvc@ibty-7b1ac.iam.gserviceaccount.com",
    private_key: "-----BEGIN PRIVATE KEY-----\n" + b64.match(/.{1,64}/g).join("\n") + "\n-----END PRIVATE KEY-----\n" };
}
// Lets tests swap in a fake database.
function setDb(d) { _db = d; }

/* Web Push signing keys. Made once by the server and kept in server/vapid, which phones can't read
   (Firestore rules block the "server" collection). VAPID_PUBLIC / VAPID_PRIVATE env vars override, if set. */
let _keys = null;
async function vapidKeys() {
  if (_keys) return _keys;
  if (process.env.VAPID_PUBLIC && process.env.VAPID_PRIVATE) return (_keys = { publicKey: process.env.VAPID_PUBLIC, privateKey: process.env.VAPID_PRIVATE });
  const ref = db().doc("server/vapid"), s = await ref.get();
  if (s.exists && s.data().publicKey) return (_keys = s.data());
  const k = webpush.generateVAPIDKeys();
  try { await ref.create({ ...k, at: Date.now() }); return (_keys = k); }
  catch (e) { const again = await ref.get(); return (_keys = again.data()); } // another run made them first
}
let _send = async (sub, body, opts) => { const k = await vapidKeys(); return webpush.sendNotification(sub, body, { ...opts, vapidDetails: { subject: "mailto:ibty@simplylifequotes.com", publicKey: k.publicKey, privateKey: k.privateKey } }); };
function setSender(f) { _send = f; }

/* Central time, daylight-saving safe. */
const TZ = "America/Chicago";
function ct(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" }).formatToParts(now).map(x => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`, hm = `${p.hour}:${p.minute}`;
  return { date, hm, stamp: date + " " + hm, min: +p.hour * 60 + +p.minute, dow: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday) };
}
const addDays = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const tmin = s => { if (!s) return null; const [h, m] = String(s).split(":").map(Number); return h * 60 + (m || 0); };
const hm = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };
const t12 = s => { const m = tmin(s); if (m == null) return ""; const h = Math.floor(m / 60), mm = m % 60; return (h % 12 || 12) + (mm ? ":" + String(mm).padStart(2, "0") : "") + (h < 12 ? " AM" : " PM"); };
/* "YYYY-MM-DD HH:MM" for a date plus minutes (minutes can run past midnight or below zero). */
function stampAt(date, min) { let d = date; while (min >= 1440) { min -= 1440; d = addDays(d, 1); } while (min < 0) { min += 1440; d = addDays(d, -1); } return d + " " + hm(min); }

const NAME = { silas: "Silas", preston: "Preston" };
const other = w => (w === "silas" ? "preston" : "silas");

const ORIGINS = ["https://simplylifequotes.github.io"];
function cors(res, req) {
  const o = req && req.headers && req.headers.origin;
  res.setHeader("Access-Control-Allow-Origin", o && ORIGINS.includes(o) ? o : ORIGINS[0]);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
}
function body(req) { let b = req.body; if (typeof b === "string") { try { b = JSON.parse(b); } catch (e) { b = {}; } } return b || {}; }
/* Who may call: a phone signed in to the squad (Firebase ID token whose uid is in members/),
   or the squad code if SQUAD_CODE is set. Nothing secret has to be typed into Vercel for this. */
let _verify = async t => (await admin.auth().verifyIdToken(t)).uid;
function setVerifier(f) { _verify = f; }
const codeOK = c => !!process.env.SQUAD_CODE && c === process.env.SQUAD_CODE;
async function memberOK(b) {
  if (codeOK(b.code)) return true;
  if (!b.token) return false;
  try { const uid = await _verify(b.token); return (await db().doc("members/" + uid).get()).exists; } catch (e) { return false; }
}
/* The every-minute tick. With CRON_SECRET set it needs that header; without it, anyone may poke it,
   but it only runs once per 50 seconds and only ever sends what the squad already scheduled. */
const secretOK = req => !process.env.CRON_SECRET || (req.headers.authorization === "Bearer " + process.env.CRON_SECRET);

/* Preferences: which alert types are off, quiet hours, present mode. */
async function prefsOf(who) {
  const s = await db().doc("remind/" + who).get();
  return (s.exists && s.data().prefs) || {};
}
const INSTANT = ["msg", "nudge", "iron", "partner", "test", "alert"];
function held(prefs, type, nowCT, nowMs) {
  if (type === "test") return null;
  if (prefs.off && prefs.off[type]) return "off";
  if (prefs.present && prefs.present > nowMs) return "present";
  const q = prefs.quiet;
  if (q && q.on && q.from && q.to) {
    const f = tmin(q.from), t = tmin(q.to), n = nowCT.min;
    const inQ = f <= t ? n >= f && n < t : n >= f || n < t;
    if (inQ) return "quiet";
  }
  return null;
}

/* Send one notification to every saved phone of one player. Deletes dead subscriptions. */
/* Classic fields for the service worker, plus Declarative Web Push (iOS 18.4+) so Safari can show it without running the worker. */
const APP_URL = "https://simplylifequotes.github.io/ibty/";
function pushBody(payload) {
  const url = payload.url || "./", tag = payload.tag || payload.type;
  let nav = APP_URL; try { nav = new URL(url, APP_URL).href; } catch (e) {}
  const n = { title: payload.title || "Iron Sharpens Iron", body: payload.body || "", navigate: nav, tag: tag ? "ibty-" + tag : undefined, lang: "en-US", dir: "ltr" };
  if (payload.badge != null) n.app_badge = String(payload.badge);
  if (payload.renotify) n.renotify = true;
  // Always a visible notification (iPhone revokes push for silent ones). Small payload.
  return JSON.stringify({ web_push: 8030, notification: n, title: payload.title, body: payload.body, tag, url, iid: payload.iid, badge: payload.badge, live: payload.live ? 1 : 0, renotify: payload.renotify ? 1 : 0 });
}
const KIND = { msg: "message", nudge: "nudge", iron: "iron challenge", partner: "partner overslept", ci: "check-in seen", seen: "check-in seen", level: "level-up", test: "test" };
/* Inbox: every push is also written to meta/inbox_<who>, so the app can list exactly what was sent. */
async function inboxAdd(who, payload, nowMs) {
  const d = db(), ref = d.doc("meta/inbox_" + who), iid = payload.iid || (nowMs.toString(36) + Math.random().toString(36).slice(2, 6));
  let badge = 1;
  try {
    await d.runTransaction(async t => {
      const s = await t.get(ref), v = s.exists ? s.data() : {}, items = (v.items || []).filter(x => nowMs - x.at < 14 * 864e5);
      items.push({ id: iid, title: String(payload.title || "").slice(0, 80), body: String(payload.body || "").slice(0, 160), kind: KIND[payload.type] || (payload.type === "daily" ? "nudge" : "reminder"), type: payload.type || "", url: payload.url || "./", at: nowMs });
      const keep = items.slice(-60);
      const rem = await t.get(d.doc("remind/" + who)), seen = rem.exists ? (rem.data().inboxSeen || {}) : {}, ids = new Set(seen.ids || []);
      badge = keep.filter(x => x.at > (seen.at || 0) && !ids.has(x.id)).length;
      t.set(ref, { who, items: keep, at: nowMs }, { merge: true });
    });
  } catch (e) {}
  return { iid, badge };
}
async function logPush(who, payload, nowMs, ok) {
  try {
    const d = db(), day = ct(new Date(nowMs)).date, ref = d.doc("meta/plog_" + who), s = await ref.get(), v = s.exists ? s.data() : {};
    const sent = v.date === day ? (v.sent || []) : [];
    sent.push({ at: nowMs, t: ct(new Date(nowMs)).hm, title: String(payload.title || "").slice(0, 60), type: payload.type || "", ok: !!ok });
    await ref.set({ who, date: day, sent: sent.slice(-40), last: { at: nowMs, title: payload.title || "", ok: !!ok } }, { merge: true });
  } catch (e) {}
}
async function sendTo(who, payload, opts = {}) {
  const d = db(), nowMs = opts.nowMs || Date.now(), nowCT = ct(new Date(nowMs));
  const prefs = opts.prefs || await prefsOf(who);
  const h = held(prefs, payload.type || payload.tag, nowCT, nowMs);
  if (h) return { who, held: h, results: [] };
  const qs = await d.collection("push").where("who", "==", who).get();
  const results = [];
  if (!opts.noInbox) { const ib = await inboxAdd(who, payload, nowMs); payload = { ...payload, iid: ib.iid, badge: ib.badge }; }
  await Promise.all(qs.docs.map(async doc => {
    const s = doc.data().sub || {};
    let host = "";
    try { host = new URL(s.endpoint).hostname; } catch (e) {}
    if (!/(^|\.)(push\.apple\.com|googleapis\.com|mozilla\.com|mozaws\.net|notify\.windows\.com)$/.test(host)) { results.push({ id: doc.id, status: "bad-endpoint" }); return; }
    try {
      const r = await _send({ endpoint: s.endpoint, keys: s.keys }, pushBody(payload), { TTL: 86400, urgency: "high" });
      results.push({ id: doc.id, status: r && r.statusCode || 201, host });
    } catch (e) {
      const code = e.statusCode || 0;
      results.push({ id: doc.id, status: code, host, error: String(e.body || e.message || "").slice(0, 120) });
      // Gone, or signed up under an old server key: drop it; the phone re-subscribes on its next open.
      if (code === 404 || code === 410 || /VapidPkHashMismatch|BadJwtToken/.test(String(e.body || ""))) { await doc.ref.delete().catch(() => {}); results[results.length - 1].dropped = true; }
    }
  }));
  const ok = results.some(x => x.status >= 200 && x.status < 300);
  // Every sign-up for this player is gone: flag it so the app shows "Notifications stopped. Tap to turn them back on."
  if (!ok && results.length && results.every(x => x.dropped || x.status === "bad-endpoint")) await d.doc("meta/pushstat_" + who).set({ stopped: nowMs }, { merge: true }).catch(() => {});
  if (ok) await d.doc("meta/pushstat_" + who).set({ stopped: 0, okAt: nowMs }, { merge: true }).catch(() => {});
  if (!qs.size) await d.doc("meta/pushstat_" + who).set({ stopped: nowMs, none: true }, { merge: true }).catch(() => {});
  await logPush(who, payload, nowMs, ok);
  return { who, results };
}
const delivered = r => r.held ? false : r.results.some(x => x.status >= 200 && x.status < 300);

module.exports = { readSA, memberOK, setVerifier, vapidKeys, db, setDb, setSender, ct, addDays, tmin, hm, t12, stampAt, NAME, other, cors, body, codeOK, secretOK, prefsOf, held, sendTo, delivered, INSTANT };
