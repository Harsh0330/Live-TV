# 📺 StreamPulse IPTV

StreamPulse is a browser-based live TV directory and player. It combines public IPTV playlists into one searchable channel guide, with country and category filters, multi-server playback, and an optional server-side stream proxy.

> **Please use responsibly:** this project discovers and plays streams provided by third-party playlist sources. It does not own, host, or verify the rights to those streams. Only access content you are authorized to watch, and follow the laws and terms that apply where you live.

## ✨ What it can do

- 🌍 Browse channels from multiple countries and categories. India is selected by default; choose **All Live** to browse every country.
- 🔎 Search by channel name, country, or category, including multiple search terms, with predictive channel suggestions and keyboard selection.
- ▶️ Play supported HLS and other browser-compatible streams, with automatic proxy and backup-server options.
- 🔗 Share a channel link. Selecting a channel updates the page to `/?channel=<channel-id>`; opening that link loads the channel in the player.
- ❤️ Save favorites, make watchlists, and revisit recently played channels in this browser.
- 🪟 Watch up to four selected channels in multi-view.
- 🩺 Probe streams and show available server health information.
- 📝 Use available embedded captions, browser speech recognition, or the optional AI subtitle workflow in the player.
- 📡 Export playlists and use the LAN relay with compatible players on your local network.
- 📱 Install the site as a PWA on supported browsers.
- 📐 On smaller screens, filters collapse on demand and search/player controls compact without removing features; phones show a shorter channel page before the player, and selecting a channel scrolls to playback.

Features and playback availability depend on the browser, device, and third-party stream.

## 🚀 Run locally

### Requirements

- Node.js 22.x
- npm (included with Node.js)
- An internet connection to retrieve playlists and stream content

### Start

```bash
npm start
```

Open the address printed by the server (normally [http://localhost:4173](http://localhost:4173)). If that port is already in use, the server automatically tries the next port and prints its new address. Keep the process running while using the app.

The port can be changed with `PORT`:

```powershell
$env:PORT = "5000"
npm start
```

On Windows, `start-streampulse.bat` can also start the local server and open the app in a browser.

## ☁️ Deploy to Vercel

The repository includes a Vercel Node.js function entry point and routing configuration. The frontend is served from `public/`; `/api/*` and `/lan.m3u` are routed to the server handler. No environment variables or database are required for the default configuration.

### Deploy from GitHub

1. Create a GitHub repository and upload/push this project, including `package.json`, `server.mjs`, `api/`, `public/`, and `vercel.json`.
2. In [Vercel](https://vercel.com/), choose **Add New → Project** and import that GitHub repository.
3. Keep the detected Node.js settings and deploy. The project uses `npm start` for local runs; Vercel uses `api/index.mjs` for server requests.
4. Open the production URL. A link such as `https://your-project.vercel.app/?channel=<channel-id>` opens the selected channel.

The `cache/` directory contains optional seed caches used to reduce work during a cold start. Vercel includes these files in the server function. Runtime cache writes use the function's temporary directory and are ephemeral, so refreshed data may need to be fetched again after a new instance starts. Vercel's execution limits and third-party provider availability can affect initial loading.

### Share a channel

Select a channel, then use **🔗 Share** in the player controls to copy the page link. You can also copy the address bar after selecting a channel. The link identifies the channel; it does not guarantee that its third-party stream will be online or playable in every browser.

## 🧭 How it works

1. The Node.js server loads its configured playlist sources and combines duplicate channel entries into a channel with multiple stream servers.
2. The browser requests metadata and paginated channel results from `/api/meta` and `/api/channels`.
3. The player tries the available stream servers and can route stream requests through `/api/proxy` when needed.
4. Channel favorites, watchlists, and recent history are stored in the browser's local storage; they are not synced between devices.

The source playlist URLs and their priorities are configured in `server.mjs`. Playlist content, logos, EPG listings, and stream availability are controlled by their respective providers.

## 🗂 Project structure

| Path | Purpose |
| --- | --- |
| `server.mjs` | Local HTTP server, playlist loading, API routes, and stream/logo proxy |
| `api/index.mjs` | Vercel serverless-function entry point |
| `vercel.json` | Vercel rewrites and function settings |
| `public/index.html` | Application page and player controls |
| `public/app.js` | Channel browsing, playback, and user interactions |
| `public/styles.css` | Application styles |
| `public/subtitle-worker.js` | Subtitle worker |
| `public/manifest.json` | PWA metadata |
| `cache/` | Optional local playlist, logo, and EPG caches |

## 🔌 Useful routes

| Route | Description |
| --- | --- |
| `/` | Web application |
| `/?channel=<channel-id>` | Open a specific channel |
| `/api/meta` | Channel totals, countries, groups, and source status |
| `/api/channels` | Search/filter channel results (supports pagination and an `ids` filter) |
| `/api/proxy?url=<encoded-stream-url>` | Stream proxy used by the player |
| `/api/logo?url=<encoded-image-url>` | Logo proxy used by the interface |
| `/api/refresh` | Refresh playlist sources (POST) |
| `/lan.m3u` | M3U playlist for compatible players on the same local network |

## 🛠 Troubleshooting

- **The channel list is empty or incomplete:** playlist providers may be temporarily unavailable. Check the browser's Network panel and the server/Vercel function logs, then retry after the sources recover.
- **A channel does not play:** the player now retries a stalled direct stream through the proxy before moving to another server. A failed playback attempt does not prove a provider is offline; URLs can expire, be region-restricted, require provider-specific access, or be unsupported by the browser. Only add playlists you are authorized to use.
- **A shared channel URL opens the app but not the channel:** confirm the channel still exists in the current source playlists; channel IDs may change if a provider changes the channel name or country metadata.
- **Clipboard sharing does not work:** clipboard access generally requires HTTPS or localhost and may require browser permission. Copy the address bar URL instead.
- **Vercel API requests fail:** inspect function logs and check that `api/index.mjs`, `server.mjs`, and `vercel.json` are present in the deployed commit. External playlist providers may block or rate-limit serverless requests.
- **LAN relay is unavailable on Vercel:** LAN relay is intended for a server reachable on your local network. A public Vercel deployment cannot directly expose your home-network devices.

## 🔐 Deployment and privacy notes

- The default API has no user accounts or access control. Anyone who can reach the deployment can use its public endpoints and proxy functionality. Consider this before publishing it publicly.
- The app makes requests to configured playlist, logo, EPG, and stream providers. Those providers may receive normal network request information.
- Browser favorites, watchlists, and history stay in that browser's local storage.
- Do not add credentials or private stream URLs to a public repository. If you add secrets or private sources, configure them as Vercel environment variables and review the server's access controls before deployment.
- The optional AI subtitle workflow may load its model from an external model provider when used.

## 📄 License

No license file is currently included. Add a license that matches your intended reuse and distribution terms before accepting contributions or publishing this project for reuse.
