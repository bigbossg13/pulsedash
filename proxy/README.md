# FTC Events API proxy

The PulseDash display reads FTCScout directly from the browser. The official
[FTC Events API](https://ftc-events.firstinspires.org/services/API) is faster
(new results show up within seconds instead of about a minute) and is the
source of official rankings and alliance selections, but it needs a private
key and doesn't allow browser requests. This proxy holds the key and forwards
read-only requests.

The display works without it: it falls back to FTCScout for everything.

What it does:

- Forwards `GET /v2.0/{season}/{events|teams|schedule|rankings|alliances|scores|matches|awards}/...` only, with a fixed set of query parameters.
- Adds the API key on the server. The key never reaches the browser.
- Caches each response for 15 seconds, so a whole event full of pit screens costs one upstream request per endpoint every 15 s.
- Only answers sites listed in `ALLOWED_ORIGINS`.
- Relays the **phone remote** (`/remote/<code>`): a phone posts a few fixed display commands and the display collects them. Several displays can share a room (linked screens): each gets every command, one can send its layout (a share-link string) to the others, and each display's sync allowance is counted separately. Rooms hold nothing but those commands (kept for a minute) and each display's status (up to 8 displays, dropped after two minutes without a sync), in memory, and are rate limited. On Cloudflare each room is a Durable Object; with Node they live in memory.

## Do I need it?

No. Without it the display runs on FTCScout alone, which has everything but
is about a minute behind. The proxy adds:

- **Official FTC Events data**, seconds after it's posted (needs a free key).
- **The phone remote**, which needs somewhere for the phone and the display to
  pass messages.

GitHub Pages only serves files, so it can't keep a secret key or pass
messages. The proxy is the tiny server that does those two jobs. Cloudflare
Workers runs it for free; you never manage a server.

## Set it up (about 10 minutes, once)

1. **FTC Events key**: register at
   <https://ftc-events.firstinspires.org/services/API/register>. You get a
   username and a token. (Skip this if you only want the phone remote.)
2. **Cloudflare**: make a free account. Under *My Profile → API Tokens →
   Create Token*, pick the **Edit Cloudflare Workers** template. Copy the
   token, and your **Account ID** from the *Workers & Pages* page.
3. **GitHub**: in this repository, *Settings → Secrets and variables →
   Actions → New repository secret*, add:
   - `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`
   - `FTC_EVENTS_USERNAME` and `FTC_EVENTS_TOKEN`
   - `NEXUS_API_KEY` (optional)
4. **Run it**: *Actions → Deploy to GitHub Pages → Run workflow*.

That's it. Every site deploy now also deploys the proxy and points the site
at it. If the proxy can't deploy, the site still publishes, on FTCScout only.

## Other ways to host it

### Deploy from your computer

```sh
cd proxy
npx wrangler login
npx wrangler secret put FTC_EVENTS_USERNAME
npx wrangler secret put FTC_EVENTS_TOKEN
npx wrangler deploy
```

Edit `ALLOWED_ORIGINS` in `wrangler.toml` if the display is hosted somewhere
other than `https://bigbossg13.github.io`. Wrangler prints the worker URL,
e.g. `https://pulsedash-ftc-events-proxy.<you>.workers.dev`.

### Run it with Node

```sh
FTC_EVENTS_USERNAME=... FTC_EVENTS_TOKEN=... npm run proxy   # http://localhost:8787
```

`PORT` and `ALLOWED_ORIGINS` are optional.

### Point the display at a proxy hosted elsewhere

- For everyone: set the repository **variable** `FTC_EVENTS_PROXY_URL`
  (used when the Cloudflare secrets aren't set). Locally, put
  `NEXT_PUBLIC_FTC_EVENTS_PROXY=http://localhost:8787` in `.env.local`.
- For one screen: open the display's **Settings → Timing & data → Advanced** and paste the URL.

## Optional: FTC Nexus

The proxy can also hold an [FTC Nexus API key](https://ftc.nexus/en/api), so
nobody has to enter one on each screen. It forwards only
`/nexus/v1/events`, `/nexus/v1/event/{key}` and its `/alliances` and `/pits`:

```sh
npx wrangler secret put NEXUS_API_KEY        # Cloudflare
NEXUS_API_KEY=... npm run proxy              # Node
```

Check it with `curl https://<your-proxy>/health`, which reports whether the
credentials are configured.
