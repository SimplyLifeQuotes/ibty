/* Shape check for FIREBASE_SA. Reports sizes and markers only, never any key text. */
module.exports = async (req, res) => {
  const raw = process.env.FIREBASE_SA || "";
  let json = false, keys = [], pk = 0;
  try { const o = JSON.parse(raw.trim()); json = true; keys = Object.keys(o); pk = (o.private_key || "").length; } catch (e) {}
  const b64 = raw.replace(/\\n/g, "").replace(/-----[A-Z ]+-----/g, "").match(/[A-Za-z0-9+\/=]+/g) || [];
  let keyId = null;
  try {
    const c = require("crypto"), sa = require("./_lib.js").readSA();
    const mine = c.createPublicKey(c.createPrivateKey(sa.private_key)).export({ type: "spki", format: "der" }).toString("base64");
    const certs = await (await fetch("https://www.googleapis.com/robot/v1/metadata/x509/" + encodeURIComponent(sa.client_email))).json();
    for (const [id, pem] of Object.entries(certs)) if (new c.X509Certificate(pem).publicKey.export({ type: "spki", format: "der" }).toString("base64") === mine) keyId = id.slice(0, 8);
  } catch (e) { keyId = "error: " + e.message.slice(0, 60); }
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({
    length: raw.length, startsWithBrace: raw.trim().startsWith("{"), endsWithBrace: raw.trim().endsWith("}"),
    parsesAsJSON: json, fields: keys, privateKeyLength: pk,
    hasBegin: raw.includes("BEGIN PRIVATE KEY"), hasEnd: raw.includes("END PRIVATE KEY"),
    curlyQuotes: /[“”]/.test(raw), longestBase64Run: Math.max(0, ...b64.map(s => s.length)),
    keyUsable: (() => { try { require("crypto").createPrivateKey(require("./_lib.js").readSA().private_key); return true; } catch (e) { return false; } })(),
    keyFingerprint: (() => { try { const c = require("crypto"); const pub = c.createPublicKey(c.createPrivateKey(require("./_lib.js").readSA().private_key)).export({ type: "spki", format: "der" }); return c.createHash("sha256").update(pub).digest("hex").slice(0, 12); } catch (e) { return null; } })(),
    keyId,
    deployedAt: process.env.VERCEL_GIT_COMMIT_SHA ? process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7) : null
  });
};
