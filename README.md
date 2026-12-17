# I'm Better Than You (IBTY)

A two-player habit tracker for Silas and Preston. Live at https://simplylifequotes.github.io/ibty/

Everything here runs on free plans with no card: GitHub Pages, Firebase Spark, Vercel Hobby, cron-job.org.

- `index.html`: the whole app (GitHub Pages).
- `sw.js`: offline cache + push notifications. Bump `VERSION` on every release.
- `config.js`: Firebase web config and `IBTY_PUSH_URL` (the Vercel address).
- `api/`: the notification server on Vercel.
  - `push.js`: instant alerts for messages, nudges and iron challenges (sent once each).
  - `tick.js`: runs every minute from cron-job.org; sends every reminder on its minute, in Central time, once; re-sends anything still unsent after 30 seconds; writes a heartbeat with the last send time.
  - `test.js`: "Send test" from Profile → Notifications.
  - `verify.js`: optional wake-photo check with Claude. Off unless `ANTHROPIC_API_KEY` is set (that one costs money, so it's off).
  - `vapid.js`: the public push key (the server makes and keeps its own keys).
- `firestore.rules`: paste into the Firebase console, with your squad code in place of the placeholder. Never commit the real code.

## Setup checklist (one time)

1. **Vercel** (free Hobby plan): import this repo. Add one environment variable, `FIREBASE_SA`: the JSON from Firebase console → Project settings → Service accounts → Generate new private key. Paste it yourself; never commit it.
   Optional: `CRON_SECRET` (then cron-job.org must send `Authorization: Bearer <it>`). Without it, the tick runs at most once every 50 seconds and only sends what the squad already scheduled.
   Phones prove they're in the squad with their Firebase sign-in, so `SQUAD_CODE` isn't needed.
2. **config.js**: add `window.IBTY_PUSH_URL = "https://YOUR-PROJECT.vercel.app";`
3. **cron-job.org** (free): a job that calls `https://YOUR-PROJECT.vercel.app/api/tick` every minute.
4. **Firebase rules**: publish `firestore.rules` with the real squad code. Photos use Firestore (Storage needs a paid plan).
5. **Each phone**: Safari → Share → Add to Home Screen → open from the icon → tap Turn on → Profile → Notifications → Send test.
