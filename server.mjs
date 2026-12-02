import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { gunzipSync, gzipSync } from 'node:zlib';
import crypto from 'node:crypto';
import os from 'node:os';

function getLanIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        if (/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(net.address)) {
          return net.address;
        }
      }
    }
  }
  return '127.0.0.1';
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const BUNDLED_CACHE_DIR = path.join(__dirname, 'cache');
const CACHE_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'iptv-fast-player-cache')
  : BUNDLED_CACHE_DIR;
let PORT = Number(process.env.PORT || 4173);
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const DEAD_SERVER_TTL_MS = 3 * 60 * 1000; // 3 minutes

const IS_VERCEL = Boolean(process.env.VERCEL);

const DEFAULT_SOURCES = [
  // --- Tier 1: Indian, Hindi & Live-Verified Sources ---
  {
    id: 'nexonic-verified',
    name: 'Nexonic Verified (48h Live)',
    url: 'https://nexonic-technologies.github.io/nexonic-iptv/playlists/verified.m3u',
    priority: 1,
    enabled: true,
    builtin: true,
  },
  {
    id: 'nexonic-in',
    name: 'Nexonic India (3x Daily Verified)',
    url: 'https://nexonic-technologies.github.io/nexonic-iptv/playlists/countries/in.m3u',
    defaultCountry: 'IN',
    priority: 1,
    enabled: true,
    builtin: true,
  },
  {
    id: 'amaze-yupptvfast',
    name: 'YuppTV FAST India',
    url: 'https://raw.githubusercontent.com/amazeyourself/m3u/main/yupptvfast.m3u',
    defaultCountry: 'IN',
    priority: 2,
    enabled: true,
    builtin: true,
  },
  {
    id: 'amaze-neotv',
    name: 'NeoTV India Live',
    url: 'https://raw.githubusercontent.com/amazeyourself/m3u/main/neotv.m3u',
    defaultCountry: 'IN',
    priority: 2,
    enabled: true,
    builtin: true,
  },
  {
    id: 'amaze-smartplay',
    name: 'SmartPlay India Edge',
    url: 'https://raw.githubusercontent.com/amazeyourself/m3u/main/smartplay.m3u',
    defaultCountry: 'IN',
    priority: 2,
    enabled: true,
    builtin: true,
  },
  {
    id: 'amaze-pishow',
    name: 'PiShow India Live',
    url: 'https://raw.githubusercontent.com/amazeyourself/m3u/main/pishow.m3u',
    defaultCountry: 'IN',
    priority: 2,
    enabled: true,
    builtin: true,
  },
  {
    id: 'amaze-riptv',
    name: 'RIPTV India Live',
    url: 'https://raw.githubusercontent.com/amazeyourself/m3u/main/riptv.m3u',
    defaultCountry: 'IN',
    priority: 2,
    enabled: true,
    builtin: true,
  },
  {
    id: 'amaze-webchnl',
    name: 'WebChnl India Live',
    url: 'https://raw.githubusercontent.com/amazeyourself/m3u/main/webchnl.m3u',
    defaultCountry: 'IN',
    priority: 2,
    enabled: true,
    builtin: true,
  },
  {
    id: 'amaze-tangotv',
    name: 'TangoTV India',
    url: 'https://raw.githubusercontent.com/amazeyourself/m3u/main/tangotv.m3u',
    defaultCountry: 'IN',
    priority: 3,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'diljan-jio',
    name: 'Diljan707 India (Jio)',
    url: 'https://raw.githubusercontent.com/Diljan707/new/main/jio.m3u',
    defaultCountry: 'IN',
    cacheTtlMs: 20 * 60 * 1000,
    priority: 3,
    enabled: true,
    builtin: true,
  },
  {
    id: 'diljan-playlist',
    name: 'Diljan707 Playlist',
    url: 'https://raw.githubusercontent.com/Diljan707/new/main/playlist.m3u',
    defaultCountry: 'IN',
    cacheTtlMs: 20 * 60 * 1000,
    priority: 3,
    enabled: true,
    builtin: true,
  },
  {
    id: 'diljan-events',
    name: 'Diljan707 Live Events',
    url: 'https://raw.githubusercontent.com/Diljan707/new/main/live_events.m3u',
    defaultCountry: 'IN',
    cacheTtlMs: 20 * 60 * 1000,
    priority: 3,
    enabled: true,
    builtin: true,
  },
  {
    id: 'gnaidu-in',
    name: 'Gnaidu05 India Active',
    url: 'https://raw.githubusercontent.com/gnaidu05/iptv/main/playlists/india-active.m3u',
    defaultCountry: 'IN',
    priority: 3,
    enabled: true,
    builtin: true,
  },
  {
    id: 'wizakor-hin',
    name: 'WizakorHD Hindi',
    url: 'https://cdn.jsdelivr.net/gh/wizakorhd/iptv@main/playlist-hindi.m3u',
    defaultCountry: 'IN',
    priority: 4,
    enabled: true,
    builtin: true,
  },
  {
    id: 'iptv-org-in',
    name: 'IPTV-ORG India',
    url: 'https://iptv-org.github.io/iptv/countries/in.m3u',
    defaultCountry: 'IN',
    priority: 4,
    enabled: true,
    builtin: true,
  },
  {
    id: 'iptv-org-hin',
    name: 'IPTV-ORG Hindi',
    url: 'https://iptv-org.github.io/iptv/languages/hin.m3u',
    defaultCountry: 'IN',
    priority: 4,
    enabled: true,
    builtin: true,
  },

  // --- Tier 2: Curated HD & Verified FAST Platforms ---
  {
    id: 'freetv',
    name: 'Free-TV Curated HD',
    url: 'https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8',
    priority: 4,
    enabled: true,
    builtin: true,
  },
  {
    id: 'apsattv-lg',
    name: 'LG Channels FAST',
    url: 'https://www.apsattv.com/lg.m3u',
    priority: 5,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'apsattv-vizio',
    name: 'Vizio WatchFree+ FAST',
    url: 'https://www.apsattv.com/vizio.m3u',
    priority: 5,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'apsattv-xumo',
    name: 'Xumo FAST (apsattv)',
    url: 'https://www.apsattv.com/xumo.m3u',
    priority: 5,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'buddy-xumo',
    name: 'Xumo Play Global',
    url: 'https://raw.githubusercontent.com/BuddyChewChew/xumo-playlist-generator/main/playlists/xumo_playlist.m3u',
    priority: 5,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'apsattv-tablo',
    name: 'Tablo FAST',
    url: 'https://www.apsattv.com/tablo.m3u',
    priority: 6,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'apsattv-firetv',
    name: 'Amazon FireTV FAST',
    url: 'https://www.apsattv.com/firetv.m3u',
    priority: 6,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'apsattv-vidaa',
    name: 'VIDAA Smart TV FAST',
    url: 'https://www.apsattv.com/vidaa.m3u',
    priority: 6,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'apsattv-tcl',
    name: 'TCL Channels FAST',
    url: 'https://www.apsattv.com/tcl.m3u',
    priority: 6,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'apsattv-freelivesports',
    name: 'Free Live Sports FAST',
    url: 'https://www.apsattv.com/freelivesports.m3u',
    priority: 6,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'plutotv',
    name: 'Pluto TV Global',
    url: 'https://raw.githubusercontent.com/BuddyChewChew/app-m3u-generator/main/playlists/plutotv_all.m3u',
    priority: 6,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'samsungtv',
    name: 'Samsung TV Plus',
    url: 'https://raw.githubusercontent.com/BuddyChewChew/app-m3u-generator/main/playlists/samsungtvplus_all.m3u',
    priority: 6,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'plex',
    name: 'Plex Live TV',
    url: 'https://raw.githubusercontent.com/BuddyChewChew/app-m3u-generator/main/playlists/plex_all.m3u',
    priority: 7,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'roku',
    name: 'Roku Channel',
    url: 'https://raw.githubusercontent.com/BuddyChewChew/app-m3u-generator/main/playlists/roku_all.m3u',
    priority: 7,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'tubi',
    name: 'Tubi Live TV',
    url: 'https://raw.githubusercontent.com/BuddyChewChew/app-m3u-generator/main/playlists/tubi_all.m3u',
    priority: 7,
    enabled: !IS_VERCEL,
    builtin: true,
  },

  // --- Tier 3: Global, Category & Regional Backups ---
  {
    id: 'nexonic-all',
    name: 'Nexonic Global (3x Daily Verified)',
    url: 'https://nexonic-technologies.github.io/nexonic-iptv/playlists/all.m3u',
    priority: 8,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'nexonic-kids',
    name: 'Nexonic Kids',
    url: 'https://nexonic-technologies.github.io/nexonic-iptv/playlists/categories/kids.m3u',
    priority: 8,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'nexonic-sports',
    name: 'Nexonic Sports',
    url: 'https://nexonic-technologies.github.io/nexonic-iptv/playlists/categories/sports.m3u',
    priority: 8,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'nexonic-movies',
    name: 'Nexonic Movies',
    url: 'https://nexonic-technologies.github.io/nexonic-iptv/playlists/categories/movies.m3u',
    priority: 8,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'nexonic-news',
    name: 'Nexonic News',
    url: 'https://nexonic-technologies.github.io/nexonic-iptv/playlists/categories/news.m3u',
    priority: 8,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'iptv-org-eng',
    name: 'IPTV-ORG English',
    url: 'https://iptv-org.github.io/iptv/languages/eng.m3u',
    priority: 9,
    enabled: true,
    builtin: true,
  },
  {
    id: 'iptv-org-kids',
    name: 'IPTV-ORG Kids',
    url: 'https://iptv-org.github.io/iptv/categories/kids.m3u',
    priority: 9,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'iptv-org-anim',
    name: 'IPTV-ORG Animation',
    url: 'https://iptv-org.github.io/iptv/categories/animation.m3u',
    priority: 9,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'iptv-org-movies',
    name: 'IPTV-ORG Movies',
    url: 'https://iptv-org.github.io/iptv/categories/movies.m3u',
    priority: 9,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'iptv-org-sports',
    name: 'IPTV-ORG Sports',
    url: 'https://iptv-org.github.io/iptv/categories/sports.m3u',
    priority: 9,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'iptv-org-news',
    name: 'IPTV-ORG News',
    url: 'https://iptv-org.github.io/iptv/categories/news.m3u',
    priority: 9,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'iptv-org',
    name: 'iptv-org Global',
    url: 'https://iptv-org.github.io/iptv/index.m3u',
    priority: 10,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'azadyadav-livetv',
    name: 'AzadYadav Curated LiveTV',
    url: 'https://raw.githubusercontent.com/azadyadav99/vlc-live-tv/main/playlist/livetv.m3u8',
    priority: 10,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'anik-bdix',
    name: 'aniksarakash BDIX',
    url: 'https://raw.githubusercontent.com/aniksarakash/IPTV/master/BDIXI_IPTV.m3u',
    defaultCountry: 'BD',
    priority: 11,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'anik-nonbdix',
    name: 'aniksarakash Non-BDIX',
    url: 'https://raw.githubusercontent.com/aniksarakash/IPTV/master/NONBDIX_IPTV.m3u',
    defaultCountry: 'BD',
    priority: 11,
    enabled: !IS_VERCEL,
    builtin: true,
  },
  {
    id: 'yang-gather',
    name: 'YanG-1989 Gather',
    url: 'https://raw.githubusercontent.com/YanG-1989/m3u/main/Gather.m3u',
    priority: 12,
    enabled: !IS_VERCEL,
    builtin: true,
  },
];

let sources = [...DEFAULT_SOURCES];
let countriesMap = new Map(); // code -> { code, name, flag }
let countryNameToCode = new Map(); // lowercase name -> code
let channelsBySource = new Map(); // sourceId -> RawEntry[]
let allChannels = [];
let countryStats = [];
let groupStats = [];
let lastLoadedAt = null;
let loadingPromise = null;
const deadServers = new Map(); // url -> timestamp
const serverHealth = new Map(); // url -> { okCount, failCount, latencyMs, checkedAt }
const translateCache = new Map(); // tl::text -> translated
const PROBE_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

function isServerDead(url) {
  const ts = deadServers.get(url);
  if (!ts) return false;
  if (Date.now() - ts > DEAD_SERVER_TTL_MS) {
    deadServers.delete(url);
    return false;
  }
  return true;
}

async function ensureCacheDir() {
  await fs.mkdir(CACHE_DIR, { recursive: true });
}

async function fetchWithCache(cacheKey, url, forceRefresh = false, ttlMs = CACHE_TTL_MS) {
  await ensureCacheDir();
  const safeKey = cacheKey.replace(/[^a-zA-Z0-9_-]/g, '_');
  const cachePath = path.join(CACHE_DIR, `${safeKey}.cache`);
  const cachePaths = [cachePath];
  if (BUNDLED_CACHE_DIR !== CACHE_DIR) {
    cachePaths.push(path.join(BUNDLED_CACHE_DIR, `${safeKey}.cache`));
  }

  if (!forceRefresh) {
    for (const candidatePath of cachePaths) {
      try {
        const stat = await fs.stat(candidatePath);
        if (Date.now() - stat.mtimeMs < ttlMs) {
          return await fs.readFile(candidatePath, 'utf8');
        }
      } catch {
        // Cache miss
      }
    }
  }

  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
        signal: AbortSignal.timeout(25000),
      });
      if (!res.ok) {
        const err = new Error(`Failed to fetch ${url}: HTTP ${res.status}`);
        if (attempt === 0 && (res.status === 429 || res.status >= 500)) {
          lastErr = err;
          await new Promise((r) => setTimeout(r, 400));
          continue;
        }
        throw err;
      }
      const text = await res.text();
      await fs.writeFile(cachePath, text, 'utf8');
      return text;
    } catch (err) {
      lastErr = err;
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  }

  // Fallback to stale cache if upstream is temporarily unreachable
  for (const candidatePath of cachePaths) {
    try {
      const stale = await fs.readFile(candidatePath, 'utf8');
      if (stale) {
        console.warn(`Using stale cache for ${cacheKey} after fetch error: ${lastErr?.message}`);
        return stale;
      }
    } catch {
      // No stale cache available
    }
  }
  throw lastErr;
}

async function mapWithConcurrency(items, concurrency, worker) {
  let index = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (index < items.length) {
      const current = items[index++];
      await worker(current);
    }
  });
  await Promise.all(runners);
}

function parseAttr(line, attrName) {
  const re = new RegExp(`${attrName}="([^"]*)"`, 'i');
  const m = line.match(re);
  return m ? m[1].trim() : '';
}

function extractCountryCode(tvgId, channelId, countryAttr, groupTitle) {
  if (countryAttr) {
    let c = countryAttr.toUpperCase();
    if (c === 'UK') c = 'GB';
    if (countriesMap.has(c)) return c;
  }
  if (channelId) {
    const m = channelId.match(/-([a-zA-Z]{2})$/);
    if (m) {
      let c = m[1].toUpperCase();
      if (c === 'UK') c = 'GB';
      if (countriesMap.has(c)) return c;
    }
  }
  if (tvgId) {
    const m = tvgId.match(/\.([a-zA-Z]{2})(?:@|$)/);
    if (m) {
      let c = m[1].toUpperCase();
      if (c === 'UK') c = 'GB';
      if (countriesMap.has(c)) return c;
    }
  }
  if (groupTitle) {
    const clean = groupTitle.split(';')[0].trim();
    const byName = countryNameToCode.get(clean.toLowerCase());
    if (byName) return byName;
    const upper = clean.toUpperCase();
    if (upper.length === 2 && countriesMap.has(upper)) return upper;
  }
  return 'INTL';
}

function extractQuality(name) {
  const m = name.match(/\b(4K|UHD|2160p|1080p|1080i|FHD|720p|576p|576i|480p|HD|SD)\b/i);
  if (m) return m[1].toUpperCase();
  if (/ᴴᴰ/.test(name)) return 'HD';
  if (/ˢᵈ/.test(name)) return 'SD';
  return '';
}

function normalizeChannelName(name) {
  return name
    .replace(/\(\s*\d+\s*\)/g, '')
    .replace(/\((?:\d+p|\d+i|HD|SD|4K|FHD|UHD|Geo-blocked|Not 24\/7)\)/gi, '')
    .replace(/\[[^\]]+\]/g, '')
    .replace(/[ⓈⓉⓎᴴᴰˢᵈ]/g, '')
    .replace(/\b(HD|FHD|UHD|SD|4K|1080p|720p)\b/gi, '')
    .replace(/[^a-zA-Z0-9\u0900-\u097F]+/g, ' ')
    .replace(/\s+/g, '')
    .trim()
    .toLowerCase();
}

function inferGroupFromName(name, fallbackGroup) {
  if (fallbackGroup && fallbackGroup !== 'General' && fallbackGroup !== 'Live TV') return fallbackGroup;
  const n = name.toLowerCase();
  if (/\b(hungama|pogo|disney|nick|nickelodeon|sonic|cartoon|sony yay|discovery kids|chutti|kochu|kids|toon)\b/.test(n)) {
    return 'Kids';
  }
  if (/\b(discovery|nat geo|national geographic|history|animal planet|science)\b/.test(n)) {
    return 'Documentary';
  }
  if (/\b(news|aaj tak|ndtv|republic|abp|wion|cnn|bbc|al jazeera|times now|india today)\b/.test(n)) {
    return 'News';
  }
  if (/\b(sports|sony ten|star sports|espn|cricket|football|dd sports)\b/.test(n)) {
    return 'Sports';
  }
  if (/\b(movies|cinema|sony max|star gold|zee cinema|pictures|hbo)\b/.test(n)) {
    return 'Movies';
  }
  if (/\b(music|mtv|9xm|vh1|b4u music|mastiii)\b/.test(n)) {
    return 'Music';
  }
  return fallbackGroup || 'General';
}

function parseKodiStreamLine(rawLine) {
  const pipeIdx = rawLine.indexOf('|');
  if (pipeIdx === -1) return { url: rawLine, headers: {} };
  const url = rawLine.slice(0, pipeIdx).trim();
  const tail = rawLine.slice(pipeIdx + 1);
  const headers = {};
  for (const part of tail.split('&')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim().toLowerCase();
    const v = part.slice(eq + 1).trim();
    if (k === 'user-agent') headers.userAgent = v;
    else if (k === 'cookie') headers.cookie = v;
    else if (k === 'referer' || k === 'referrer') headers.referrer = v;
  }
  return { url, headers };
}

function parseClearKeys(rawKeyStr) {
  const keys = {};
  for (const pair of rawKeyStr.split(',')) {
    const [kid, key] = pair.split(':').map((s) => s.trim());
    if (kid && key && /^[0-9a-f]{32}$/i.test(kid) && /^[0-9a-f]{32}$/i.test(key)) {
      keys[kid.toLowerCase()] = key.toLowerCase();
    }
  }
  return Object.keys(keys).length > 0 ? keys : null;
}

function isPlayableStreamUrl(url) {
  if (!/^https?:\/\//i.test(url)) return false;
  if (/^https?:\/\/(www\.)?(twitch\.tv|youtube\.com|youtu\.be)\//i.test(url)) return false;
  return true;
}

function parseM3U(text, sourceId, sourceName, priority, defaultCountry = '') {
  const lines = text.split(/\r?\n/);
  const list = [];
  let currentMeta = null;
  let vlcOpts = {};
  let kodiOpts = {};

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    if (line.startsWith('#EXTINF:')) {
      const commaIdx = line.lastIndexOf(',');
      const infoPart = commaIdx !== -1 ? line.slice(0, commaIdx) : line;
      const rawName = commaIdx !== -1 ? line.slice(commaIdx + 1).trim() : 'Unknown Channel';
      const cleanDisplayName = rawName.replace(/[ⓈⓉⓎ]/g, '').trim();

      const tvgId = parseAttr(infoPart, 'tvg-id');
      const channelId = parseAttr(infoPart, 'channel-id');
      const tvgLogo = parseAttr(infoPart, 'tvg-logo');
      const rawGroup = parseAttr(infoPart, 'group-title') || 'General';
      const userAgent = parseAttr(infoPart, 'http-user-agent');
      const referrer = parseAttr(infoPart, 'http-referrer');
      const countryAttr = parseAttr(infoPart, 'tvg-country');

      let countryCode = extractCountryCode(tvgId, channelId, countryAttr, rawGroup);
      if (countryCode === 'INTL' && defaultCountry) {
        countryCode = defaultCountry;
      }
      const countryInfo = countriesMap.get(countryCode) || {
        code: countryCode,
        name: countryCode === 'INTL' ? 'International / Other' : countryCode,
        flag: countryCode === 'INTL' ? '🌐' : '🏳️',
      };

      let group = rawGroup.split(';')[0].trim() || 'General';
      if (countryNameToCode.has(group.toLowerCase())) {
        group = 'Live TV';
      }
      group = inferGroupFromName(cleanDisplayName || tvgId || '', group);

      currentMeta = {
        name: cleanDisplayName || tvgId || 'Unnamed Channel',
        quality: extractQuality(rawName),
        tvgId,
        logo: tvgLogo,
        group,
        countryCode: countryInfo.code,
        countryName: countryInfo.name,
        countryFlag: countryInfo.flag,
        userAgent,
        referrer,
        sourceId,
        sourceName,
        priority,
      };
      vlcOpts = {};
      kodiOpts = {};
    } else if (line.startsWith('#EXTVLCOPT:')) {
      const opt = line.slice('#EXTVLCOPT:'.length);
      if (opt.startsWith('http-user-agent=')) {
        vlcOpts.userAgent = opt.slice('http-user-agent='.length).trim();
      } else if (opt.startsWith('http-referrer=')) {
        vlcOpts.referrer = opt.slice('http-referrer='.length).trim();
      } else if (opt.startsWith('http-cookie=')) {
        vlcOpts.cookie = opt.slice('http-cookie='.length).trim();
      }
    } else if (line.startsWith('#KODIPROP:')) {
      const prop = line.slice('#KODIPROP:'.length);
      if (prop.startsWith('inputstream.adaptive.manifest_type=')) {
        kodiOpts.manifestType = prop.split('=')[1]?.trim().toLowerCase() || '';
      } else if (prop.startsWith('inputstream.adaptive.license_key=')) {
        const keyStr = prop.slice('inputstream.adaptive.license_key='.length).trim();
        kodiOpts.clearKeys = parseClearKeys(keyStr);
      }
    } else if (!line.startsWith('#')) {
      const { url: cleanUrl, headers: pipeHeaders } = parseKodiStreamLine(line);
      if (currentMeta && isPlayableStreamUrl(cleanUrl)) {
        const isDash = kodiOpts.manifestType === 'mpd' || /\.mpd(\?|$)/i.test(cleanUrl);
        list.push({
          ...currentMeta,
          userAgent: currentMeta.userAgent || vlcOpts.userAgent || pipeHeaders.userAgent || '',
          referrer: currentMeta.referrer || vlcOpts.referrer || pipeHeaders.referrer || '',
          cookie: vlcOpts.cookie || pipeHeaders.cookie || '',
          manifestType: isDash ? 'mpd' : 'hls',
          clearKeys: kodiOpts.clearKeys || null,
          url: cleanUrl,
        });
      }
      currentMeta = null;
      vlcOpts = {};
      kodiOpts = {};
    }
  }

  return list;
}

const NON_HINDI_ENG_REGIONAL_RE = /\b(tamil|telugu|malayalam|kannada|bengali|bangla|marathi|punjabi|gujarati|odia|oriya|assamese|urdu|nepali|sinhala|kashmiri|konkani|manipuri|maithili|santali|bhojpuri|sindhi|tulu|spanish|español|espanol|french|français|francais|arabic|german|deutsch|italian|italiano|portuguese|português|russian|chinese|mandarin|cantonese|japanese|korean|turkish|türkçe|polish|polski|dutch|nederlands|swedish|norwegian|danish|finnish|greek|thai|vietnamese|indonesian|malay|persian|farsi|hebrew|ukrainian|romanian|hungarian|czech)\b/i;
const NON_LATIN_OR_DEVANAGARI_RE = /[\u0600-\u06FF\u0400-\u04FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF\u0E00-\u0E7F\u0980-\u0DFF\u0590-\u05FF\u0370-\u03FF]/;
const ENGLISH_COUNTRIES = new Set(['US', 'GB', 'CA', 'AU', 'NZ', 'IE']);
const ALLOWED_COUNTRIES = new Set(['IN', 'US', 'GB', 'CA', 'AU', 'NZ', 'IE', 'INTL']);

function isHindiOrEnglishChannel(item) {
  if (item.sourceId === 'wizakor-hin' || item.sourceId === 'iptv-org-hin') {
    return true;
  }
  if (!ALLOWED_COUNTRIES.has(item.countryCode)) return false;
  if (NON_LATIN_OR_DEVANAGARI_RE.test(item.name || '')) return false;
  const hay = `${item.name} ${item.group} ${item.tvgId}`;
  if (NON_HINDI_ENG_REGIONAL_RE.test(hay)) return false;
  if (item.sourceId === 'iptv-org-eng') return true;
  if (/\b(hindi|english)\b/i.test(hay)) return true;
  if (item.countryCode === 'IN' || ENGLISH_COUNTRIES.has(item.countryCode)) return true;
  return false;
}

function rebuildAggregates() {
  const channelMap = new Map(); // mergeKey -> channel with servers[]
  const enabledSources = sources.filter((s) => s.enabled).sort((a, b) => a.priority - b.priority);

  for (const src of enabledSources) {
    const items = channelsBySource.get(src.id) || [];
    for (const item of items) {
      if (!isHindiOrEnglishChannel(item)) continue;
      const normName = normalizeChannelName(item.name);
      if (!normName) continue;
      const mergeKey = `${normName}::${item.countryCode}`;

      const serverEntry = {
        url: item.url,
        sourceId: item.sourceId,
        sourceName: item.sourceName,
        userAgent: item.userAgent,
        referrer: item.referrer,
        cookie: item.cookie || '',
        manifestType: item.manifestType || 'hls',
        clearKeys: item.clearKeys || null,
        priority: item.priority,
      };

      const existing = channelMap.get(mergeKey);
      if (!existing) {
        const id = Buffer.from(mergeKey).toString('base64url').slice(0, 18);
        channelMap.set(mergeKey, {
          id,
          name: item.name,
          quality: item.quality || '',
          tvgId: item.tvgId,
          logo: item.logo,
          group: item.group,
          countryCode: item.countryCode,
          countryName: item.countryName,
          countryFlag: item.countryFlag,
          sourceName: item.sourceName,
          url: item.url,
          userAgent: item.userAgent,
          referrer: item.referrer,
          cookie: item.cookie || '',
          manifestType: item.manifestType || 'hls',
          clearKeys: item.clearKeys || null,
          servers: [serverEntry],
          seenUrls: new Set([item.url]),
          searchBlob: `${item.name} ${item.group} ${item.countryName} ${item.countryCode} ${item.tvgId}`.toLowerCase(),
        });
      } else {
        if (!existing.logo && item.logo) existing.logo = item.logo;
        if (existing.group === 'Live TV' && item.group !== 'Live TV') existing.group = item.group;
        const normUrl = item.url.split('#')[0].replace(/\/+$/, '');
        if (!existing.seenUrls.has(item.url) && !existing.seenUrls.has(normUrl)) {
          existing.seenUrls.add(item.url);
          existing.seenUrls.add(normUrl);
          existing.servers.push(serverEntry);
        }
      }
    }
  }

  const merged = [];
  const cCounts = new Map();
  const gCounts = new Map();

  for (const ch of channelMap.values()) {
    delete ch.seenUrls;
    merged.push(ch);

    const cEntry = cCounts.get(ch.countryCode) || {
      code: ch.countryCode,
      name: ch.countryName,
      flag: ch.countryFlag,
      count: 0,
    };
    cEntry.count++;
    cCounts.set(ch.countryCode, cEntry);

    gCounts.set(ch.group, (gCounts.get(ch.group) || 0) + 1);
  }

  // Surface highest-reliability multi-server and priority channels first
  merged.sort((a, b) => {
    const srvDiff = (b.servers?.length || 1) - (a.servers?.length || 1);
    if (srvDiff !== 0) return srvDiff;
    const pa = a.servers?.[0]?.priority || 10;
    const pb = b.servers?.[0]?.priority || 10;
    return pa - pb;
  });

  allChannels = merged;
  countryStats = Array.from(cCounts.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  groupStats = Array.from(gCounts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

async function loadAllData(forceRefresh = false) {
  if (loadingPromise && !forceRefresh) return loadingPromise;

  loadingPromise = (async () => {
    try {
      const countriesRaw = await fetchWithCache(
        'countries_json',
        'https://iptv-org.github.io/api/countries.json',
        forceRefresh
      );
      const countriesArr = JSON.parse(countriesRaw);
      countriesMap = new Map();
      countryNameToCode = new Map();
      for (const c of countriesArr) {
        const code = c.code.toUpperCase();
        countriesMap.set(code, {
          code,
          name: c.name,
          flag: c.flag || '🏳️',
        });
        countryNameToCode.set(c.name.toLowerCase(), code);
      }
      // Common aliases
      countryNameToCode.set('usa', 'US');
      countryNameToCode.set('uk', 'GB');
    } catch (err) {
      console.error('Failed loading countries.json:', err.message);
    }

    await mapWithConcurrency(
      sources.filter((s) => s.enabled),
      6,
      async (src) => {
        try {
          const m3uText = await fetchWithCache(`source_${src.id}`, src.url, forceRefresh, src.cacheTtlMs || CACHE_TTL_MS);
          const parsed = parseM3U(m3uText, src.id, src.name, src.priority || 10, src.defaultCountry || '');
          channelsBySource.set(src.id, parsed);
          src.error = null;
          src.count = parsed.length;
        } catch (err) {
          console.error(`Failed loading source ${src.name}:`, err.message);
          src.error = err.message;
        }
      }
    );

    rebuildAggregates();
    lastLoadedAt = new Date().toISOString();
  })();

  try {
    await loadingPromise;
  } finally {
    loadingPromise = null;
  }
}

function sendJson(res, status, data) {
  const body = Buffer.from(JSON.stringify(data), 'utf8');
  if (res._acceptsGzip && body.length > 2048) {
    const gz = gzipSync(body);
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Encoding': 'gzip',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-cache',
    });
    res.end(gz);
    return;
  }
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-cache',
  });
  res.end(body);
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

// Lightweight XMLTV EPG cache (Indian channels)
const epgPrograms = new Map(); // channelId or normalized name -> [{ startMs, endMs, title }]
const EPG_URL = 'https://epgshare01.online/epgshare01/epg_ripper_IN4.xml.gz';

function parseXmltvDate(ts) {
  // e.g. 20261202003000 +0530
  const m = ts.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\s*([+-]\d{4})?/);
  if (!m) return 0;
  const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
  const tz = m[7] ? `${m[7].slice(0, 3)}:${m[7].slice(3)}` : 'Z';
  return Date.parse(iso + tz) || 0;
}

function getEpgNowNext(ch) {
  const keys = [];
  if (ch.tvgId) keys.push(ch.tvgId.toLowerCase());
  const norm = normalizeChannelName(ch.name);
  if (norm) keys.push(norm);
  const now = Date.now();
  for (const k of keys) {
    const list = epgPrograms.get(k);
    if (!list || list.length === 0) continue;
    const idx = list.findIndex((p) => p.startMs <= now && p.endMs >= now);
    if (idx !== -1) {
      const dur = Math.max(1, list[idx].endMs - list[idx].startMs);
      const progress = Math.min(100, Math.max(0, Math.round(((now - list[idx].startMs) / dur) * 100)));
      const upcoming = list.slice(idx, idx + 5).map((p) => ({
        title: p.title,
        startMs: p.startMs,
        endMs: p.endMs,
      }));
      return {
        now: list[idx].title,
        nowStart: list[idx].startMs,
        nowEnd: list[idx].endMs,
        next: list[idx + 1]?.title || '',
        nextStart: list[idx + 1]?.startMs || null,
        nextEnd: list[idx + 1]?.endMs || null,
        progress,
        upcoming,
      };
    }
  }
  return null;
}

async function loadEpgInBackground() {
  try {
    await ensureCacheDir();
    const epgPath = path.join(CACHE_DIR, 'epg_in4.xml.gz');
    let gzBuf = null;
    const epgCachePaths = [epgPath];
    if (BUNDLED_CACHE_DIR !== CACHE_DIR) {
      epgCachePaths.push(path.join(BUNDLED_CACHE_DIR, 'epg_in4.xml.gz'));
    }
    for (const candidatePath of epgCachePaths) {
      try {
        const stat = await fs.stat(candidatePath);
        if (Date.now() - stat.mtimeMs < CACHE_TTL_MS) {
          gzBuf = await fs.readFile(candidatePath);
          break;
        }
      } catch {
        // Cache miss
      }
    }
    if (!gzBuf) {
      const r = await fetch(EPG_URL, { signal: AbortSignal.timeout(15000) });
      if (!r.ok) return;
      gzBuf = Buffer.from(await r.arrayBuffer());
      await fs.writeFile(epgPath, gzBuf);
    }
    const xml = gunzipSync(gzBuf).toString('utf8');
    epgPrograms.clear();

    const chNames = new Map();
    const chRe = /<channel id="([^"]+)">[\s\S]*?<display-name[^>]*>([^<]+)<\/display-name>/g;
    let cm;
    while ((cm = chRe.exec(xml)) !== null) {
      chNames.set(cm[1], normalizeChannelName(cm[2]));
    }

    const progRe = /<programme\s+([^>]+)>[\s\S]*?<title[^>]*>([^<]+)<\/title>/g;
    let pm;
    const now = Date.now();
    while ((pm = progRe.exec(xml)) !== null) {
      const attrs = pm[1];
      const startAttr = attrs.match(/start="([^"]+)"/)?.[1] || '';
      const stopAttr = attrs.match(/stop="([^"]+)"/)?.[1] || '';
      const cid = attrs.match(/channel="([^"]+)"/)?.[1] || '';
      const startMs = parseXmltvDate(startAttr);
      const endMs = parseXmltvDate(stopAttr);
      if (!cid || !startMs || endMs < now - 3600000 || startMs > now + 24 * 3600000) continue;
      const title = pm[2].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
      const entry = { startMs, endMs, title };
      const idKey = cid.toLowerCase();
      if (!epgPrograms.has(idKey)) epgPrograms.set(idKey, []);
      epgPrograms.get(idKey).push(entry);
      const normName = chNames.get(cid);
      if (normName) {
        if (!epgPrograms.has(normName)) epgPrograms.set(normName, []);
        epgPrograms.get(normName).push(entry);
      }
    }
    console.log(`EPG loaded for ${epgPrograms.size} keys.`);
  } catch (err) {
    console.error('EPG background load skipped:', err.message);
  }
}

let lastTokenHealAt = 0;
function triggerTokenAutoHeal() {
  if (Date.now() - lastTokenHealAt < 5 * 60 * 1000) return;
  lastTokenHealAt = Date.now();
  const tokenSources = sources.filter((s) => s.enabled && s.cacheTtlMs);
  Promise.all(
    tokenSources.map(async (src) => {
      try {
        const m3uText = await fetchWithCache(`source_${src.id}`, src.url, true, src.cacheTtlMs);
        const parsed = parseM3U(m3uText, src.id, src.name, src.priority || 10, src.defaultCountry || '');
        channelsBySource.set(src.id, parsed);
      } catch {}
    })
  ).then(() => {
    rebuildAggregates();
  });
}

async function probeStreamUrl(url, ua, ref, cookie = '') {
  if (isServerDead(url)) return { ok: false, latencyMs: 9999 };
  const cached = serverHealth.get(url);
  if (cached && cached.checkedAt && Date.now() - cached.checkedAt < PROBE_CACHE_TTL_MS && cached.okCount > 0) {
    return { ok: true, latencyMs: cached.latencyMs };
  }
  const t0 = Date.now();
  try {
    const headers = {
      'User-Agent': ua || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      Accept: '*/*',
    };
    if (ref) headers['Referer'] = ref;
    if (cookie) headers['Cookie'] = cookie;
    const r = await fetch(url, {
      method: 'GET',
      headers,
      redirect: 'follow',
      signal: AbortSignal.timeout(2200),
    });
    const latencyMs = Date.now() - t0;
    if (!r.ok) {
      if (r.status === 403) triggerTokenAutoHeal();
      if ([403, 404, 410, 451].includes(r.status) || r.status >= 500) {
        deadServers.set(url, Date.now());
      }
      return { ok: false, latencyMs };
    }
    const ct = (r.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html')) {
      r.body?.cancel().catch(() => {});
      deadServers.set(url, Date.now());
      return { ok: false, latencyMs };
    }
    r.body?.cancel().catch(() => {});
    const prev = serverHealth.get(url) || { okCount: 0, failCount: 0, latencyMs };
    serverHealth.set(url, {
      okCount: prev.okCount + 1,
      failCount: prev.failCount,
      latencyMs,
      checkedAt: Date.now(),
    });
    return { ok: true, latencyMs };
  } catch {
    // Do not permanently blacklist on transient timeout
    return { ok: false, latencyMs: 9999 };
  }
}

async function handleLogoProxy(res, urlObj) {
  const targetUrl = urlObj.searchParams.get('url');
  if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
    res.writeHead(400);
    res.end('Invalid logo url');
    return;
  }
  try {
    await ensureCacheDir();
    const logoDir = path.join(CACHE_DIR, 'logos_v2');
    await fs.mkdir(logoDir, { recursive: true });
    const hash = crypto.createHash('sha256').update(targetUrl).digest('hex');
    const metaFile = path.join(logoDir, `${hash}.json`);
    const binFile = path.join(logoDir, `${hash}.bin`);
    try {
      const stat = await fs.stat(binFile);
      if (Date.now() - stat.mtimeMs < 7 * 24 * 3600 * 1000) {
        const meta = JSON.parse(await fs.readFile(metaFile, 'utf8'));
        const bin = await fs.readFile(binFile);
        res.writeHead(200, {
          'Content-Type': meta.ct || 'image/png',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'public, max-age=86400',
        });
        res.end(bin);
        return;
      }
    } catch {}

    const r = await fetch(targetUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) {
      res.writeHead(404);
      res.end('Logo not found');
      return;
    }
    const ct = r.headers.get('content-type') || 'image/png';
    if (!ct.startsWith('image/')) {
      res.writeHead(404);
      res.end('Not an image');
      return;
    }
    const buf = Buffer.from(await r.arrayBuffer());
    await fs.writeFile(metaFile, JSON.stringify({ ct }));
    await fs.writeFile(binFile, buf);
    res.writeHead(200, {
      'Content-Type': ct,
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=86400',
    });
    res.end(buf);
  } catch {
    res.writeHead(404);
    res.end('Logo unavailable');
  }
}

async function handleProxy(req, res, urlObj) {
  const targetUrl = urlObj.searchParams.get('url');
  if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
    res.writeHead(400);
    res.end('Invalid url parameter');
    return;
  }

  const ua = urlObj.searchParams.get('ua') || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';
  const ref = urlObj.searchParams.get('ref') || '';
  const cookie = urlObj.searchParams.get('cookie') || '';

  const headers = {
    'User-Agent': ua,
    Accept: '*/*',
  };
  if (ref) headers['Referer'] = ref;
  if (cookie) headers['Cookie'] = cookie;

  const isManifest = /\.(m3u8?|mpd)(\?|$)/i.test(targetUrl);
  const clientAbort = new AbortController();
  const onReqClose = () => {
    if (!res.writableEnded) clientAbort.abort();
  };
  req.on('close', onReqClose);

  try {
    const upstream = await fetch(targetUrl, {
      headers,
      redirect: 'follow',
      signal: AbortSignal.any([
        AbortSignal.timeout(isManifest ? 5500 : 12000),
        clientAbort.signal,
      ]),
    });

    if (!upstream.ok) {
      if (isManifest) deadServers.set(targetUrl, Date.now());
      res.writeHead(upstream.status, { 'Access-Control-Allow-Origin': '*' });
      res.end(`Upstream error ${upstream.status}`);
      return;
    }

    const contentType = upstream.headers.get('content-type') || '';
    const finalUrl = upstream.url || targetUrl;
    const isDashMpd =
      contentType.includes('dash+xml') ||
      /\.mpd(\?|$)/i.test(finalUrl);
    const isPlaylist =
      contentType.includes('mpegurl') ||
      contentType.includes('x-mpegURL') ||
      /\.m3u8?(\?|$)/i.test(finalUrl);

    if (isDashMpd) {
      let xml = await upstream.text();
      if (!xml.includes('<MPD')) {
        deadServers.set(targetUrl, Date.now());
        res.writeHead(502, { 'Access-Control-Allow-Origin': '*' });
        res.end('Invalid DASH MPD manifest');
        return;
      }
      // Resolve any relative <BaseURL> tags against the upstream manifest URL, or inject one if absent
      const baseUrlObj = new URL(finalUrl);
      if (/<BaseURL>/i.test(xml)) {
        xml = xml.replace(/<BaseURL([^>]*)>([^<]+)<\/BaseURL>/gi, (_, attrs, inner) => {
          const trimmed = inner.trim();
          const abs = /^https?:\/\//i.test(trimmed) ? trimmed : new URL(trimmed, baseUrlObj).toString();
          return `<BaseURL${attrs}>${abs.replace(/&/g, '&amp;')}</BaseURL>`;
        });
      } else {
        const baseDir = finalUrl.slice(0, finalUrl.lastIndexOf('/') + 1).replace(/&/g, '&amp;');
        xml = xml.replace(/(<MPD[^>]*>)/i, `$1<BaseURL>${baseDir}</BaseURL>`);
      }
      res.writeHead(200, {
        'Content-Type': 'application/dash+xml; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
      });
      res.end(xml);
      return;
    }

    if (isPlaylist) {
      const text = await upstream.text();
      if (!text.includes('#EXTM3U')) {
        deadServers.set(targetUrl, Date.now());
        res.writeHead(502, { 'Access-Control-Allow-Origin': '*' });
        res.end('Invalid M3U8 playlist');
        return;
      }
      const baseUrl = new URL(finalUrl);
      const makeProxyUrl = (rawUri) => {
        const resolved = new URL(rawUri, baseUrl).toString();
        const p = new URLSearchParams({ url: resolved });
        if (ua) p.set('ua', ua);
        if (ref) p.set('ref', ref);
        if (cookie) p.set('cookie', cookie);
        return `/api/proxy?${p.toString()}`;
      };

      const rewritten = text
        .split(/\r?\n/)
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed) return line;
          if (trimmed.startsWith('#')) {
            return line.replace(/URI="([^"]+)"/gi, (_, uri) => `URI="${makeProxyUrl(uri)}"`);
          }
          return makeProxyUrl(trimmed);
        })
        .join('\n');

      res.writeHead(200, {
        'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
      });
      res.end(rewritten);
      return;
    }

    res.writeHead(200, {
      'Content-Type': contentType || 'application/octet-stream',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store',
    });

    if (upstream.body) {
      const nodeStream = Readable.fromWeb(upstream.body);
      nodeStream.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      res.on('close', () => nodeStream.destroy());
      nodeStream.pipe(res);
    } else {
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.end(buf);
    }
  } catch (err) {
    if (isManifest && !clientAbort.signal.aborted) deadServers.set(targetUrl, Date.now());
    if (!res.headersSent && !clientAbort.signal.aborted) {
      res.writeHead(502, { 'Access-Control-Allow-Origin': '*' });
      res.end(`Proxy error: ${err.message}`);
    }
  } finally {
    req.off('close', onReqClose);
  }
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

export async function handler(req, res) {
  res._acceptsGzip = /\bgzip\b/i.test(req.headers['accept-encoding'] || '');
  const urlObj = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const routedPath = urlObj.searchParams.get('__path');
  const pathname = routedPath || urlObj.pathname;
  if (routedPath) urlObj.searchParams.delete('__path');

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  try {
    if (pathname === '/api/meta') {
      if (!lastLoadedAt) await loadAllData(false);
      return sendJson(res, 200, {
        totalChannels: allChannels.length,
        countries: countryStats,
        groups: groupStats,
        sources: sources.map((s) => ({
          id: s.id,
          name: s.name,
          url: s.url,
          enabled: s.enabled,
          builtin: s.builtin,
          count: (channelsBySource.get(s.id) || []).length,
          error: s.error || null,
        })),
        lastLoadedAt,
      });
    }

    if (pathname === '/api/channels') {
      if (!lastLoadedAt) await loadAllData(false);

      const countriesParam = urlObj.searchParams.get('countries') || '';
      const groupsParam = urlObj.searchParams.get('groups') || '';
      const queriesParam = urlObj.searchParams.get('q') || '';
      const hasLogoOnly = urlObj.searchParams.get('hasLogo') === '1';
      const multiServerOnly = urlObj.searchParams.get('multiServer') === '1';
      const idsParam = urlObj.searchParams.get('ids') || '';
      const offset = Math.max(0, Number(urlObj.searchParams.get('offset') || 0));
      const limit = Math.min(200, Math.max(1, Number(urlObj.searchParams.get('limit') || 60)));

      const selectedCountries = new Set(
        countriesParam
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean)
      );
      const selectedGroups = new Set(
        groupsParam
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean)
      );
      const searchTerms = queriesParam
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const idSet = new Set(
        idsParam
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      );

      const filtered = [];
      for (let i = 0; i < allChannels.length; i++) {
        const ch = allChannels[i];
        if (idSet.size > 0 && !idSet.has(ch.id)) continue;
        if (hasLogoOnly && !ch.logo) continue;
        if (multiServerOnly && ch.servers.length < 2) continue;
        if (selectedCountries.size > 0 && !selectedCountries.has(ch.countryCode)) continue;
        if (selectedGroups.size > 0 && !selectedGroups.has(ch.group.toLowerCase())) continue;
        if (searchTerms.length > 0) {
          const matchedAny = searchTerms.some((term) => {
            const words = term.split(/\s+/).filter(Boolean);
            return words.every((w) => {
              if (w.startsWith('show:') || w.startsWith('now:') || w.startsWith('epg:')) {
                const needle = w.slice(w.indexOf(':') + 1);
                if (!needle) return true;
                const epg = getEpgNowNext(ch);
                if (!epg) return false;
                return `${epg.now || ''} ${epg.next || ''}`.toLowerCase().includes(needle);
              }
              if (w.startsWith('lang:')) {
                const l = w.slice(5);
                if (l === 'hi' || l === 'hindi') return ch.countryCode === 'IN' || /\bhindi\b/i.test(ch.searchBlob);
                if (l === 'en' || l === 'english') return ch.countryCode !== 'IN' || /\benglish\b/i.test(ch.searchBlob);
                return true;
              }
              if (w.startsWith('quality:') || w.startsWith('q:')) {
                const q = w.slice(w.indexOf(':') + 1);
                return (ch.quality || '').toLowerCase().includes(q);
              }
              if (w.startsWith('srv:') || w.startsWith('servers:')) {
                const minSrv = parseInt(w.slice(w.indexOf(':') + 1), 10) || 2;
                return (ch.servers?.length || 1) >= minSrv;
              }
              if (ch.searchBlob.includes(w)) return true;
              const epg = getEpgNowNext(ch);
              return epg ? `${epg.now || ''} ${epg.next || ''}`.toLowerCase().includes(w) : false;
            });
          });
          if (!matchedAny) continue;
        }
        filtered.push(ch);
      }

      const items = filtered.slice(offset, offset + limit).map(({ searchBlob, ...rest }) => {
        const sortedServers = [...rest.servers].sort((a, b) => {
          const deadDiff = Number(isServerDead(a.url)) - Number(isServerDead(b.url));
          if (deadDiff !== 0) return deadDiff;
          const ha = serverHealth.get(a.url);
          const hb = serverHealth.get(b.url);
          const okDiff = (hb?.okCount || 0) - (ha?.okCount || 0);
          if (okDiff !== 0) return okDiff;
          const latDiff = (ha?.latencyMs ?? 9999) - (hb?.latencyMs ?? 9999);
          if (latDiff !== 0) return latDiff;
          return (a.priority || 10) - (b.priority || 10);
        });
        const topSrv = sortedServers[0];
        const topHealth = topSrv ? serverHealth.get(topSrv.url) : null;
        const topDead = topSrv ? isServerDead(topSrv.url) : false;
        const health = topHealth && topHealth.okCount > 0
          ? { live: true, latencyMs: topHealth.latencyMs }
          : topDead
            ? { live: false, latencyMs: 9999 }
            : null;
        return {
          ...rest,
          servers: sortedServers,
          epg: getEpgNowNext(rest),
          health,
        };
      });

      return sendJson(res, 200, {
        total: filtered.length,
        offset,
        limit,
        items,
      });
    }

    if (pathname === '/api/probe' && req.method === 'POST') {
      const body = await readBody(req);
      const serversList = Array.isArray(body.servers) ? body.servers.slice(0, 15) : [];
      if (serversList.length === 0) return sendJson(res, 200, { workingIndex: 0, latencyMs: null });

      // Race all servers in parallel and return as soon as the fastest live one responds
      try {
        const fastest = await Promise.any(
          serversList.map(async (srv, idx) => {
            const resProbe = await probeStreamUrl(srv.url, srv.userAgent, srv.referrer, srv.cookie || '');
            if (!resProbe.ok) throw new Error('dead');
            return { idx, latencyMs: resProbe.latencyMs };
          })
        );
        return sendJson(res, 200, { workingIndex: fastest.idx, latencyMs: fastest.latencyMs });
      } catch {
        return sendJson(res, 200, { workingIndex: 0, latencyMs: null });
      }
    }

    if (pathname === '/api/probe-batch' && req.method === 'POST') {
      const body = await readBody(req);
      const list = Array.isArray(body.channels) ? body.channels.slice(0, 60) : [];
      const results = {};
      // Process in bounded batches of 10
      for (let i = 0; i < list.length; i += 10) {
        const batch = list.slice(i, i + 10);
        await Promise.all(
          batch.map(async (item) => {
            const serversList = Array.isArray(item.servers) ? item.servers.slice(0, 3) : [];
            if (serversList.length === 0) {
              results[item.id] = { live: false, latencyMs: 9999 };
              return;
            }
            try {
              const fastest = await Promise.any(
                serversList.map(async (srv) => {
                  const pr = await probeStreamUrl(srv.url, srv.userAgent, srv.referrer, srv.cookie || '');
                  if (!pr.ok) throw new Error('dead');
                  return pr;
                })
              );
              results[item.id] = { live: true, latencyMs: fastest.latencyMs };
            } catch {
              results[item.id] = { live: false, latencyMs: 9999 };
            }
          })
        );
      }
      return sendJson(res, 200, { results });
    }

    if (pathname === '/api/fallback-servers' && req.method === 'POST') {
      const body = await readBody(req);
      const rawName = (body.name || '').trim();
      const excludeId = body.excludeId || '';
      const preferCountry = (body.countryCode || '').toUpperCase();
      if (!rawName) return sendJson(res, 200, { mirror: null, alternatives: [] });

      // Extract meaningful words (strip language/quality suffixes to find sister feeds)
      const cleaned = rawName
        .replace(/\((?:\d+p|\d+i|HD|SD|4K|FHD|UHD|Geo-blocked|Not 24\/7|\d+)\)/gi, '')
        .replace(/\b(hindi|english|tamil|telugu|kannada|malayalam|marathi|bengali|bangla|hd|sd|plus|india|usa|uk)\b/gi, '')
        .replace(/[^a-zA-Z0-9\u0900-\u097F\s]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();

      const tokens = cleaned.split(' ').filter((w) => w.length >= 2);
      if (tokens.length === 0) return sendJson(res, 200, { mirror: null, alternatives: [] });

      const candidates = [];
      for (let i = 0; i < allChannels.length; i++) {
        const ch = allChannels[i];
        if (ch.id === excludeId) continue;
        const blob = ch.searchBlob;
        if (tokens.every((t) => blob.includes(t))) {
          candidates.push(ch);
        }
        if (candidates.length >= 24) break;
      }

      // Prefer same country first, then English/global
      candidates.sort((a, b) => {
        const ac = a.countryCode === preferCountry ? 0 : 1;
        const bc = b.countryCode === preferCountry ? 0 : 1;
        return ac - bc || b.servers.length - a.servers.length;
      });

      const probeTargets = candidates.slice(0, 12);
      const racePool = (list) =>
        Promise.any(
          list.map(async (ch) => {
            for (let idx = 0; idx < Math.min(ch.servers.length, 3); idx++) {
              const srv = ch.servers[idx];
              const pr = await probeStreamUrl(srv.url, srv.userAgent, srv.referrer, srv.cookie || '');
              if (pr.ok) {
                const { searchBlob, ...cleanCh } = ch;
                return { channel: cleanCh, workingIndex: idx, latencyMs: pr.latencyMs };
              }
            }
            throw new Error('no live srv');
          })
        );

      try {
        const fastest = await racePool(probeTargets);
        return sendJson(res, 200, { mirror: fastest, alternatives: [fastest] });
      } catch {
        // Sister-genre fallback if exact name mirrors are offline
        const lower = rawName.toLowerCase();
        let sisterKeywords = [];
        if (/hungama|pogo|disney|nick|sonic|cartoon|sony yay/.test(lower)) {
          sisterKeywords = ['super hungama', 'disney channel', 'sony yay', 'cartoon network', 'pogo', 'boomerang'];
        } else if (/discovery|nat geo|national geographic|history|animal planet/.test(lower)) {
          sisterKeywords = ['history tv18', 'nat geo wild', 'national geographic', 'discovery', 'animal planet'];
        }
        if (sisterKeywords.length > 0) {
          const sisterCandidates = allChannels
            .filter(
              (ch) =>
                ch.id !== excludeId &&
                (ch.countryCode === preferCountry || ch.countryCode === 'US' || ch.countryCode === 'GB') &&
                sisterKeywords.some((kw) => ch.searchBlob.includes(kw))
            )
            .slice(0, 12);
          try {
            const sisterFastest = await racePool(sisterCandidates);
            return sendJson(res, 200, { mirror: sisterFastest, alternatives: [sisterFastest] });
          } catch {}
        }
        return sendJson(res, 200, { mirror: null, alternatives: [] });
      }
    }

    if (pathname === '/api/clear-dead' && req.method === 'POST') {
      const body = await readBody(req);
      if (Array.isArray(body.urls) && body.urls.length > 0) {
        body.urls.forEach((u) => deadServers.delete(u));
      } else {
        deadServers.clear();
      }
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/report-ok' && req.method === 'POST') {
      const body = await readBody(req);
      if (body.url) {
        deadServers.delete(body.url);
        const prev = serverHealth.get(body.url) || { okCount: 0, failCount: 0, latencyMs: 300 };
        serverHealth.set(body.url, {
          okCount: prev.okCount + 1,
          failCount: prev.failCount,
          latencyMs: typeof body.latencyMs === 'number' ? body.latencyMs : prev.latencyMs,
          checkedAt: Date.now(),
        });
      }
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/report-dead' && req.method === 'POST') {
      const body = await readBody(req);
      if (body.url) {
        deadServers.set(body.url, Date.now());
        const prev = serverHealth.get(body.url) || { okCount: 0, failCount: 0, latencyMs: 9999 };
        serverHealth.set(body.url, { ...prev, okCount: 0, failCount: prev.failCount + 1 });
      }
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/sources/toggle' && req.method === 'POST') {
      const body = await readBody(req);
      const src = sources.find((s) => s.id === body.id);
      if (!src) return sendJson(res, 404, { error: 'Source not found' });
      src.enabled = Boolean(body.enabled);
      if (src.enabled && !channelsBySource.has(src.id)) {
        await loadAllData(false);
      } else {
        rebuildAggregates();
      }
      return sendJson(res, 200, { ok: true, totalChannels: allChannels.length });
    }

    if (pathname === '/api/sources/add' && req.method === 'POST') {
      const body = await readBody(req);
      const url = (body.url || '').trim();
      const name = (body.name || '').trim() || 'Custom M3U';
      if (!/^https?:\/\//i.test(url)) {
        return sendJson(res, 400, { error: 'Valid http/https M3U URL required' });
      }
      const id = `custom_${Date.now()}`;
      const newSrc = { id, name, url, priority: 10, enabled: true, builtin: false };
      sources.push(newSrc);
      await loadAllData(false);
      if (newSrc.error) {
        return sendJson(res, 400, { error: newSrc.error });
      }
      return sendJson(res, 200, { ok: true, source: newSrc, totalChannels: allChannels.length });
    }

    if (pathname === '/api/refresh' && req.method === 'POST') {
      deadServers.clear();
      serverHealth.clear();
      await loadAllData(true);
      // Kick off background health re-probe of top channels without blocking response
      runHealthWorkerPass(40).catch(() => {});
      return sendJson(res, 200, { ok: true, totalChannels: allChannels.length, lastLoadedAt });
    }

    if (pathname === '/api/translate') {
      const q = (urlObj.searchParams.get('text') || '').trim().slice(0, 500);
      const tl = (urlObj.searchParams.get('tl') || 'hi').trim();
      if (!q) return sendJson(res, 400, { error: 'Missing text' });
      const cacheKey = `${tl}::${q}`;
      if (translateCache.has(cacheKey)) {
        return sendJson(res, 200, { translated: translateCache.get(cacheKey), cached: true });
      }
      try {
        const apiUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(tl)}&dt=t&q=${encodeURIComponent(q)}`;
        const trRes = await fetch(apiUrl, { signal: AbortSignal.timeout(4000) });
        if (!trRes.ok) throw new Error(`HTTP ${trRes.status}`);
        const data = await trRes.json();
        const translated = Array.isArray(data?.[0]) ? data[0].map((part) => part?.[0] || '').join('') : q;
        if (translateCache.size > 500) {
          const firstKey = translateCache.keys().next().value;
          translateCache.delete(firstKey);
        }
        translateCache.set(cacheKey, translated);
        return sendJson(res, 200, { translated });
      } catch (err) {
        return sendJson(res, 502, { error: err.message, translated: q });
      }
    }

    if (pathname === '/api/proxy') {
      return await handleProxy(req, res, urlObj);
    }

    if (pathname === '/api/logo') {
      return await handleLogoProxy(res, urlObj);
    }

    if (pathname === '/api/lan-info') {
      const lanIp = getLanIp();
      return sendJson(res, 200, {
        lanIp,
        port: PORT,
        baseUrl: `http://${lanIp}:${PORT}`,
        lanM3uUrl: `http://${lanIp}:${PORT}/lan.m3u`,
        indiaM3uUrl: `http://${lanIp}:${PORT}/lan.m3u?countries=IN`,
      });
    }

    if (pathname === '/lan.m3u') {
      if (!lastLoadedAt) await loadAllData(false);
      const lanIp = getLanIp();
      const hostBase = req.headers.host ? `http://${req.headers.host}` : `http://${lanIp}:${PORT}`;
      const countriesParam = urlObj.searchParams.get('countries') || '';
      const qParam = (urlObj.searchParams.get('q') || '').trim().toLowerCase();
      const selectedCountries = new Set(
        countriesParam.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean)
      );

      const lines = ['#EXTM3U'];
      let count = 0;
      for (const ch of allChannels) {
        if (selectedCountries.size > 0 && !selectedCountries.has(ch.countryCode)) continue;
        if (qParam && !ch.searchBlob.includes(qParam)) continue;
        const srv = ch.servers?.[0] || ch;
        const logoUrl = ch.logo ? `${hostBase}/api/logo?v=2&url=${encodeURIComponent(ch.logo)}` : '';
        lines.push(`#EXTINF:-1 tvg-id="${ch.tvgId || ''}" tvg-logo="${logoUrl}" group-title="${ch.group || 'General'}",${ch.name}`);
        const p = new URLSearchParams({ url: srv.url });
        if (srv.userAgent) p.set('ua', srv.userAgent);
        if (srv.referrer) p.set('ref', srv.referrer);
        if (srv.cookie) p.set('cookie', srv.cookie);
        lines.push(`${hostBase}/api/proxy?${p.toString()}`);
        count++;
        if (count >= 2500) break;
      }
      res.writeHead(200, {
        'Content-Type': 'audio/x-mpegurl; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Content-Disposition': 'inline; filename="streampulse-lan.m3u"',
      });
      res.end(lines.join('\n'));
      return;
    }

    // Serve static files from public/
    const safeRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const filePath = path.join(PUBLIC_DIR, safeRel);
    if (!filePath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    const data = await fs.readFile(filePath);
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(data);
  } catch (err) {
    if (err.code === 'ENOENT') {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    console.error('Server error:', err);
    sendJson(res, 500, { error: err.message });
  }
}

export default handler;

let healthWorkerRunning = false;
async function runHealthWorkerPass(maxChannels = 80) {
  if (healthWorkerRunning || allChannels.length === 0) return;
  healthWorkerRunning = true;
  try {
    // Prioritize multi-server and EPG-matched channels first
    const candidates = [...allChannels]
      .sort((a, b) => (b.servers?.length || 1) - (a.servers?.length || 1))
      .slice(0, maxChannels);

    for (let i = 0; i < candidates.length; i += 8) {
      const batch = candidates.slice(i, i + 8);
      await Promise.all(
        batch.map(async (ch) => {
          const srvs = (ch.servers || []).slice(0, 2);
          for (const srv of srvs) {
            await probeStreamUrl(srv.url, srv.userAgent, srv.referrer, srv.cookie || '');
          }
        })
      );
    }
  } finally {
    healthWorkerRunning = false;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.on('unhandledRejection', (err) => {
    console.error('Unhandled rejection:', err?.message || err);
  });
  process.on('uncaughtException', (err) => {
    console.error('Uncaught exception:', err?.message || err);
  });

  const server = http.createServer(handler);
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
  let listenPort = PORT;
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE' && listenPort < 65535) {
      const previousPort = listenPort;
      listenPort++;
      console.warn(`Port ${previousPort} is already in use; trying port ${listenPort}.`);
      server.listen(listenPort, '0.0.0.0');
      return;
    }

    console.error(`Failed to start server on port ${listenPort}:`, err);
    process.exitCode = 1;
  });
  server.on('listening', () => {
    PORT = server.address().port;
    const lanIp = getLanIp();
    console.log(`IPTV Fast Player running at http://127.0.0.1:${PORT} (LAN: http://${lanIp}:${PORT})`);
    loadAllData(false).then(() => {
      console.log(`Loaded ${allChannels.length} channels across ${countryStats.length} countries.`);
      loadEpgInBackground();
      runHealthWorkerPass(160).catch(() => {});
      setInterval(() => runHealthWorkerPass(160).catch(() => {}), 10 * 60 * 1000).unref();
    });
  });
  server.listen(listenPort, '0.0.0.0');
}
