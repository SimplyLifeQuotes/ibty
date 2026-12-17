# I'm Better Than You (IBTY)

A two-player habit tracker for Silas and Preston. Live at https://simplylifequotes.github.io/ibty/

- `index.html`: the whole app (GitHub Pages).
- `sw.js`: offline cache + push notifications. Bump `VERSION` on every release.
- `config.js`: Firebase web config and `IBTY_PUSH_URL` (the Vercel address).
- `api/`: the notification server on Vercel.
  - `push.js`: instant alerts for messages, nudges and iron challenges (sent once each).
  - `tick.js`: runs every minute from cron-job.org; sends every reminder on its minute, in Central time, once; re-sends anything still unsent; writes a heartbeat.
  - `test.js`: "Send test" from Profile → Notifications.
  - `verify.js`: checks wake check-in photos with Claude.
  - `vapid.js`: the public push key (the server makes and keeps its own keys).
- `firestore.rules`: paste into the Firebase console, with your squad code in place of the placeholder. Never commit the real code.

Vercel environment variables: `SQUAD_CODE`, `CRON_SECRET`, `FIREBASE_SA`, `ANTHROPIC_API_KEY`.
