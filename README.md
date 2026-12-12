# Overthinking reminder

A tiny personal PWA. When you catch yourself overthinking, press the button
and it shows you one of your own reminder lines — the things clear-headed
you wanted ruminating you to hear. Then, if you want, start a short
Pomodoro (5 / 15 / 25 minutes) with that line as the task.

- One screen at a time, no scrolling. Swiss typography on white.
- Each line can be **In order** (keeps its position) or **Shuffle**
  (trades places only with the other shuffle lines, reshuffled every round).
- Optional small text under the home title, written by you.
- Export / Import your lines as JSON to move them between devices.

Vanilla HTML/CSS/JS. No build step, no dependencies, no tracking.

## Privacy

Everything you type is stored only in your browser's `localStorage` on
your own device. Nothing is sent to a server, and this repo ships with
**zero** reminder lines — you add your own after installing. If you fork
or publish this, your personal lines are never in the code.

Note: clearing Safari website data will erase your lines. Use
**My reminders → Export** to keep a backup.

## Deploy on GitHub Pages

1. Push this folder to a GitHub repository (the files in this folder
   should be at the repo root).
2. In the repo, go to **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**,
   branch `main`, folder `/ (root)`, and save.
4. After a minute your app is live at
   `https://<your-username>.github.io/<repo-name>/`.

All paths are relative, so it works under the project subpath as-is.
The included `.nojekyll` file stops GitHub from processing the site
with Jekyll.

Any other static host (Netlify, Vercel, Cloudflare Pages) works too —
just point it at this folder.

## Add to iPhone home screen

1. Open your deployed URL in **Safari** on your iPhone.
2. Tap the **Share** button.
3. Tap **Add to Home Screen**, then **Add**.

It opens full-screen like an app and works offline after the first load.
On Android Chrome, use the **Install app** prompt or menu instead.

## Local development

No tooling needed. Serve the folder with any static server, e.g.:

```sh
python3 -m http.server 8000
```

then open <http://localhost:8000>. (A service worker needs
`http://localhost` or HTTPS; opening `index.html` as a file still runs
the app, just without offline caching.)
