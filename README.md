# I'm Better Than You

A two-player self-improvement tracker for Silas and Preston. It covers daily routines, workouts, goals, ranks, the journal and progress photos.

It is a single page app with no build step. It runs free on GitHub Pages and syncs between your phones with a free Firebase database.

## What's in this folder

| File | What it does |
|---|---|
| `index.html` | The whole app |
| `config.js` | Your Firebase settings. This is the only file you edit |
| `manifest.webmanifest` | App name, icon and colors for the Home Screen |
| `sw.js` | Lets the app open offline and load fast |
| icon PNGs | App icons |
| `firestore.rules` | Database lock so only your two phones can read or write |

---

## Part 1: Put it on GitHub (about 10 min)

1. Go to **github.com** and sign in. Create a free account if you need one.
2. Tap **+** (top right), then **New repository**.
   - Name: `ibty`
   - Set it to **Public**. GitHub Pages is free for public repos.
   - Tap **Create repository**.
3. On the new repo page, tap **uploading an existing file**.
4. Unzip `ibty-app.zip` on a computer. Drag **everything inside the folder** onto the page: all the files . Don't drag the folder itself.
5. Tap **Commit changes**.
6. Go to **Settings**, then **Pages** in the left menu.
   - Source: **Deploy from a branch**
   - Branch: **main**, folder **/ (root)**, then **Save**
7. Wait about a minute and refresh. Your link appears at the top, something like `https://YOURNAME.github.io/ibty/`.

The app works now. Without Part 2, though, each phone keeps its own data.

## Part 2: Turn on sync between your phones (about 10 min, free)

1. Go to **console.firebase.google.com** and tap **Create a project**. Name it `ibty` and skip Google Analytics.
2. **Build** → **Authentication** → **Get started**. Under Sign-in method, turn on **Anonymous** and Save.
3. **Build** → **Firestore Database** → **Create database**.
   - Pick the location closest to you (us-central is fine).
   - Start in **production mode**.
4. Tap the **gear** (Project settings). Scroll to **Your apps**, tap the **</>** web icon and name it `ibty`. Leave Hosting unchecked.
5. Firebase shows a `firebaseConfig = { ... }` block. Copy just the part inside the braces.
6. On GitHub, open `config.js` and tap the **pencil** to edit. Replace `null` with the block, like this:
   ```js
   window.IBTY_FIREBASE = {
     apiKey: "AIza...",
     authDomain: "ibty-xxxx.firebaseapp.com",
     projectId: "ibty-xxxx",
     appId: "1:123:web:abc"
   };
   ```
   Then **Commit changes**.
7. On each phone, open your link in **Safari**. Tap **Share**, then **Add to Home Screen**, then **Add**. From now on, open the app **from that icon**.
8. In the app, go to **Profile**, then **Make it a real app**, and copy your **Device ID**. Do this on both phones.
9. Back in Firebase, go to **Firestore Database**, then **Rules**. Paste the contents of `firestore.rules`, put both Device IDs where it says `PASTE_..._DEVICE_ID`, and tap **Publish**.

Now only your two phones can read or write the data.

> Each place you open the app gets its own Device ID: the Home Screen app, Safari, a laptop. To use it somewhere new, add that Device ID to the rules too.

## Part 3: Bring over what you've already logged

1. In the Claude version, go to **Profile**, then **Backup and import**, then **Copy backup as text**, and send it to yourself.
2. In the new app, go to **Profile**, then **Backup and import**, then **Import a backup**, and paste it.

Progress photos stay locked on the phone where you took them, with your 4-digit passcode, and never upload anywhere. They don't move with a backup. Start your photo timeline fresh in the new app.

## Updating the app later

1. Upload the new `index.html` to the repo. It replaces the old one.
2. Open `sw.js`, change `ibty-v1` to `ibty-v2` (then v3, and so on), and commit. This makes phones grab the new version.
3. Close and reopen the app twice.

## Notifications

Open **Profile**, then **Add my reminders to Calendar**, and open the file. Your Calendar app sends the alerts. Do this on each phone.

## Good to know

- Live weather works on the GitHub version. It's hidden inside Claude.
- Journal entries sync through your private Firebase database, which is locked to your Device IDs. The other person can't open your journal in the app.
- The photo passcode can't be reset. If you forget it, those photos are gone.
