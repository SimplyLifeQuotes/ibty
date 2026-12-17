/* Wake check-in photo check. Claude looks at the photo and says whether it shows the dare.
   Body: { code, img: "data:image/jpeg;base64,...", dare: "Hold up 3 fingers" } → { ok, reason } */
const L = require("./_lib");
module.exports = async (req, res) => {
  L.cors(res, req);
  if (req.method === "OPTIONS") return res.status(204).end();
  const b = L.body(req);
  if (!(await L.memberOK(b))) return res.status(403).json({ error: "not in the squad" });
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(b.img || ""));
  if (!m || m[2].length > 1500000) return res.status(400).json({ error: "bad image" });
  const dare = String(b.dare || "").slice(0, 60);
  if (!process.env.ANTHROPIC_API_KEY) return res.status(200).json({ ok: true, skipped: true, reason: "Photo check isn't set up yet, so it counts." });
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: "claude-haiku-5-5", max_tokens: 120,
        messages: [{ role: "user", content: [
          { type: "image", source: { type: "base64", media_type: m[1], data: m[2] } },
          { type: "text", text: `This is a wake-up check-in photo. The dare was: "${dare}". Does the photo clearly show a real person doing that dare right now (for fingers: count them exactly; for the sky: real sky visible; for a water jug: a water bottle or jug visible)? A photo of a screen or an old photo does not count. Reply with JSON only: {"ok": true or false, "reason": "one short sentence for the user"}` }
        ] }]
      })
    });
    const j = await r.json();
    if (!r.ok) return res.status(200).json({ ok: true, skipped: true, reason: "Photo check is down right now, so it counts." });
    const txt = (j.content || []).map(c => c.text || "").join(""), mm = txt.match(/\{[\s\S]*\}/);
    const v = mm ? JSON.parse(mm[0]) : { ok: false, reason: "Couldn't read the photo. Try again." };
    return res.status(200).json({ ok: !!v.ok, reason: String(v.reason || "").slice(0, 140) });
  } catch (e) {
    return res.status(200).json({ ok: true, skipped: true, reason: "Photo check is down right now, so it counts." });
  }
};
