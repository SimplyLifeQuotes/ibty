/* Shape check for FIREBASE_SA. Reports sizes and markers only, never any key text. */
module.exports = (req, res) => {
  const raw = process.env.FIREBASE_SA || "";
  let json = false, keys = [], pk = 0;
  try { const o = JSON.parse(raw.trim()); json = true; keys = Object.keys(o); pk = (o.private_key || "").length; } catch (e) {}
  const b64 = raw.replace(/\\n/g, "").replace(/-----[A-Z ]+-----/g, "").match(/[A-Za-z0-9+\/=]+/g) || [];
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({
    length: raw.length, startsWithBrace: raw.trim().startsWith("{"), endsWithBrace: raw.trim().endsWith("}"),
    parsesAsJSON: json, fields: keys, privateKeyLength: pk,
    hasBegin: raw.includes("BEGIN PRIVATE KEY"), hasEnd: raw.includes("END PRIVATE KEY"),
    curlyQuotes: /[“”]/.test(raw), longestBase64Run: Math.max(0, ...b64.map(s => s.length)),
    keyUsable: (() => { try { require("crypto").createPrivateKey(require("./_lib.js").readSA().private_key); return true; } catch (e) { return false; } })(),
    keyFingerprint: (() => { try { const c = require("crypto"); const pub = c.createPublicKey(c.createPrivateKey(require("./_lib.js").readSA().private_key)).export({ type: "spki", format: "der" }); return c.createHash("sha256").update(pub).digest("hex").slice(0, 12); } catch (e) { return null; } })(),
    deployedAt: process.env.VERCEL_GIT_COMMIT_SHA ? process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7) : null
  });
};
