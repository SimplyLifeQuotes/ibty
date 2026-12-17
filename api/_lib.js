const webpush = require("web-push");
webpush.setVapidDetails("mailto:ibty@simplylifequotes.com", process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
const OK_HOSTS = /(^|\.)(push\.apple\.com|googleapis\.com|mozilla\.com|mozaws\.net|windows\.com|notify\.windows\.com)$/;
async function sendAll(subs, payload) {
  const gone = [];
  await Promise.all((subs || []).map(async s => {
    try { if (!OK_HOSTS.test(new URL(s.endpoint).hostname)) return;
      await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(payload), { TTL: 86400, urgency: "high" });
    } catch (e) { if (e.statusCode === 404 || e.statusCode === 410) gone.push(s.id); }
  }));
  return gone;
}
module.exports = { sendAll };
