# PulseDash

A live, customizable pit display for *FIRST* Tech Challenge teams. Part of the
Pulse suite with [PulsePoint](https://github.com/bigbossg13/pulsepoint) and uses
the same look.

**Live:** <https://bigbossg13.github.io/pulsedash/> ·
[demo](https://bigbossg13.github.io/pulsedash/view/?demo=1) (a made-up event
that plays out in real time)

Open the site, enter your team number (optional), pick your event and open the
display.

## What it shows

Each one is a widget you can move, add or remove:

| Widget | |
| --- | --- |
| Next match | Your alliance, partners and opponents, and a queue call: "3 matches away", "Queue in 4 min", "Queue now", "On the field now" |
| Standing | Rank, ranking score, record, event OPR and season OPR with world rank |
| Match preview | Predicted score and win chance from OPR, with each team's auto/teleop OPR |
| Our matches | Every match for your team with times (adjusted for delays) and results |
| Last result | Score breakdown of your latest match |
| Rankings | Full event rankings, your team highlighted, slow auto-scroll with a pause button |
| Coming up on the field | The next matches at the event with estimated start times |
| Alliances | Playoff alliances after selection |
| Pre-match checklist | Your own list, reset for every match |
| Welcome | A message and logo for visitors to your pit |
| Our robot | Your robot CAD in 3D (GLB/glTF, STL, OBJ or 3MF), slowly turning; drag or use the arrow keys to look around. Upload it (kept on the device) or link to it (works on every screen). |
| Announcements | Event announcements and parts requests from FTC Nexus |
| Livestream | The event's YouTube or Twitch stream, muted (or a link you set) |
| Playoffs | The playoff bracket: every series with alliance seeds, scores and winners, and which alliances are still in |
| Scan me | Up to three QR codes: your website, socials, sponsors or donations |
| Video | Your own YouTube videos or a playlist, looping: hype reel, robot reveal, music. Starts muted; turns itself down when it's time to queue. |
| Photos | A slideshow of team photos with captions (uploaded and kept on the device, or https links that travel with share links) |
| Our sponsors | A wall of sponsor logos with names, turning pages when they don't all fit |
| Pit schedule | Judging, inspection, practice field and other times you enter, with countdowns, plus a banner (and the chime) a few minutes before each |
| Batteries | Each battery charged, charging, in the robot, cooling down or needing a check, how long it's been that way, which one to use next and when one on the charger is probably full. Change them on the display or from the phone remote. |
| Partners and opponents | For your next match: each team's rank, rating, auto and teleop OPR, record, recent scores, and whether it's strong at auto or teleop |
| Our trend | Your alliance score match by match at this event, and your EPA at each event this season |
| Robot specs | Drivetrain, mechanisms, autos: a tidy card for judges and visitors |

The header shows the next match on the field, how far the event is
running behind, and the time at the event (each can be turned off).

## Data

| Source | Used for |
| --- | --- |
| [FTCScout API](https://ftcscout.org/api) | Schedule, results, rankings, event and season OPR, team names. Called directly from the browser. |
| [FTC Events API](https://ftc-events.firstinspires.org/services/API) (official) | Schedule, results, official rankings and alliance selections, within seconds of being posted. Needs a key, so it goes through the small proxy in [`proxy/`](proxy/README.md). Optional. |
| [FTCScout mirror](https://ftcscout.mmathijs.nl/api) (ftcscout.mmathijs.nl) | EPA (expected points added) for every team, at the event and for the season with world rank, and EPA match predictions (expected scores and win chance). No key needed. Polled once a minute, as the mirror asks. Settings → Timing & data → Team rating switches between EPA (default) and OPR. |
| [FTC Nexus API](https://ftc.nexus/en/api) | At events that run queuing on Nexus: live queue calls ("Now queuing", "On deck", "On field"), the queue crew's time estimates, announcements and parts requests. Optional: add your own key under Settings → Timing & data (it stays on that device), or put one on the proxy for everyone. |

When both are available the official schedule and rankings win if they're at
least as far along as FTCScout (which syncs about once a minute); OPR always
comes from FTCScout. Match delays are estimated from the actual start times of
recent matches; breaks in the schedule absorb the delay. When Nexus is
queuing the event, its calls and estimates take over: it's the queue crew's
own system. The Nexus event key defaults to the season plus the event code
(e.g. `2026usxxq1`) and can be changed in Settings. The last data is
cached on the device, so a reload on flaky venue Wi-Fi still shows something.

## Customizing for your team

Everything is under ⚙ **Settings** on the display and is saved per team on the
device:

- Layout: presets (pit overview, match focus, scouting, visitors, whole event) or arrange up to four columns of widgets (drag them, or use the arrow buttons). Make any column wide or extra wide.
- Widget sizes: make each widget compact, normal or tall, change its text size, or rename its heading.
- **Widget content**: everything a widget shows in one place (welcome message, checklist, pit schedule, batteries, robot specs, video, photos, sponsors, robot, livestream, QR codes), each saying whether it's on the display with a one-click Add. YouTube links or a playlist for the Video widget, photo and sponsor logo uploads (scaled down and kept on the device), and how long each photo shows. An optional chime when it's time to queue is under Timing & data.
- Header and footer: hide the clock or the field status; show the whole footer, page controls only, or nothing (data sources still appear if one has a problem).
- **Vertical screens**: a screen taller than it is wide stacks the columns into rows (two columns top and bottom, three as two over one, four as 2×2). If you turned the TV on its side but the device feeding it can't rotate its picture, Settings → Readability → Screen on its side turns the dashboard itself.
- Pages: up to four pages that rotate on a timer (great for TVs). The display jumps to your Next match page and holds it while it's time to queue or you're on the field.
- **Phone remote**: scan a QR code on the display to change pages, pause rotation, switch theme or text size, refresh, or put a short message on the screen ("Back in 5 minutes") from your phone. With a Video widget on screen, the phone also gets play/pause, next video, sound on/off and volume, and with a Batteries widget, a button row for each battery. Needs the proxy.
- **Linked screens**: give a second TV the first one's pairing code (Settings → Phone remote → "Use another screen's code"). One phone then controls every linked screen, and any of them can send its layout and content to the others. Each keeps its own Nexus key and uploaded files.
- **Language**: English or Spanish for the display and the phone remote (Settings → Readability). The phone follows the display it's paired with. The settings themselves are still in English.
- Team color, logo, name, welcome message, pre-match checklist and teams to highlight.
- Queue rules (minutes before the match and/or matches ahead), delay adjustment, refresh rate, OPR type.
- **Share & backup**: a link that opens the same display and settings on another screen, or a settings file.

## Accessibility

- Themes: light, dark, and high contrast (black/white/yellow); follows the device by default.
- Text size up to 150%, on top of text that already scales with the screen.
- Optional [Atkinson Hyperlegible](https://www.brailleinstitute.org/freefont/) font for low-vision readers.
- Color is never the only signal: alliances say "Red"/"Blue", results say W/L/T, your team is labeled.
- Team colors get black or white text automatically, whichever passes WCAG AA.
- Reduced motion (device setting or toggle) swaps scrolling for page flips; every moving list can be paused.
- Keyboard and screen-reader friendly: skip link, headings per widget, labelled tables, a polite live region for queue calls, new results and rank changes.
- Keeps the screen awake and hides an idle mouse pointer (both optional).
- The display's language is set on the page, so screen readers pronounce Spanish as Spanish.
- A column whose widgets don't fit becomes a labelled, scrollable stop for keyboard users.
- Videos start muted and duck while it's time to queue; photos need a caption or get a numbered description; sponsor names under each logo are what screen readers read.

## Offline

Pit Wi-Fi drops. Once a display has opened the site, it keeps a copy of the
app (a service worker made at build time by `scripts/build-sw.mjs`) and the
last event data it loaded, so a reload with no connection still shows the
dashboard, with a banner saying how old the data is. It picks up new data, and
new versions of the site, as soon as the connection is back.

## Hosting on GitHub Pages

The site is a static export; `.github/workflows/deploy.yml` type-checks,
lints, runs the unit and browser tests, builds and publishes it on every push
to `main` (pull requests only build and test). One-time setup: **Settings → Pages → Build and
deployment → Source: GitHub Actions**. The build reads the site's path from
the Pages settings, so a renamed repo or a custom domain needs no code change.

That's all the site needs: it runs on FTCScout. For faster official FTC
Events data and the phone remote, add a few repository secrets and the same
workflow also deploys a tiny free proxy on Cloudflare. See
[`proxy/README.md`](proxy/README.md).

## Development

```bash
npm install
npm run dev          # http://localhost:3000 (demo at /view/?demo=1)
npm test             # unit tests (data layer + proxy)
npm run typecheck
npm run lint
npm run build:gh     # the static site as Pages serves it, in out/
```

Browser tests (Playwright + axe) cover every widget in each theme, every
settings tab, the phone remote and linked screens through a local relay,
offline reloads and Spanish. They use the demo event, so they need no keys:

```bash
NEXT_PUBLIC_FTC_EVENTS_PROXY=http://localhost:8787 npm run build:gh
npx playwright install chromium   # once
npm run e2e                       # starts the static server and the relay itself
```

To use the FTC Events API locally, run the proxy and point the display at it:

```bash
FTC_EVENTS_USERNAME=... FTC_EVENTS_TOKEN=... npm run proxy   # http://localhost:8787
echo NEXT_PUBLIC_FTC_EVENTS_PROXY=http://localhost:8787 > .env.local
```

### Layout

```
app/                    setup page (/), display (/view/) and phone remote (/remote/)
components/
  DisplayClient.tsx     the display: header, widget pages, footer
  display/              its hooks (rotation, remote, wake lock…) and status pieces
  widgets/              the widgets: registry + wrapper, then by area
                        (match, event, team, media, pit, scouting) and AutoScroll
  settings/             the settings dialog: one file per tab, shared fields
  SetupClient.tsx       pick a season, event and team
  RemoteClient.tsx      the phone remote
lib/                    data and logic: FTCScout, FTC Events, Nexus and EPA
                        clients, merging, timing, settings, on-device storage
                        (idb, cad, media, batteries), pit schedule, scouting
                        numbers, translations (i18n, i18n-es), image scaling,
                        link checks
proxy/                  FTC Events proxy + phone-remote relay (Cloudflare Worker or Node)
e2e/                    browser tests and the static server they use
scripts/build-sw.mjs    makes out/sw.js, the offline copy of the app
```
