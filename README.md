# Orbit Nexus

Files: `index.html` (the app), `setup-dfn.js` (downloads the AI+ noise model), `wrangler.jsonc` (Cloudflare config).

## Deploy on Cloudflare
1. Put these three files in the root of your Git repo.
2. In Cloudflare: Build command `node setup-dfn.js`, Deploy command `npx wrangler deploy`.
3. The build creates `site/` with `index.html` and `dfn/` (DeepFilterNet3 engine and model), and Cloudflare publishes it.

## Best noise settings for a headset
Settings → Noise cancellation: **AI+ · DeepFilterNet** · Noise gate: **Headset · my voice only** · AI+ strength: **Balanced**.
Talk normally for about 10 seconds after joining; the gate learns how loud your voice is at the mic.
If your words still get cut, choose AI+ strength **Natural**. If other people's voices still come through, choose **Maximum**.
