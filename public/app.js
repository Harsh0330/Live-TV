const state = {
  meta: null,
  selectedCountries: new Set(),
  selectedGroups: new Set(),
  searchChips: [],
  liveQuery: '',
  hasLogoOnly: false,
  multiServerOnly: false,
  liveOnly: false,
  favoritesOnly: false,
  favorites: new Set(JSON.parse(localStorage.getItem('iptv_favorites') || '[]')),
  collections: JSON.parse(localStorage.getItem('iptv_collections') || '{}'),
  activeCollection: '',
  healthMap: {}, // id -> { live, latencyMs }
  recentHistory: JSON.parse(localStorage.getItem('iptv_recent') || '[]'),
  selectedChannels: new Map(), // id -> channel
  channels: [],
  totalMatched: 0,
  offset: 0,
  limit: 60,
  currentChannel: null,
  currentServerIdx: 0,
  playSessionId: 0,
  stallTimer: null,
  hlsInstance: null,
  shakaInstance: null,
  mvHlsInstances: [],
  multiViewActive: false,
  proxyMode: 'auto', // 'auto' | 'proxy' | 'direct'
  mediaRecorder: null,
  recordedChunks: [],
};

const POPULAR_CODES = ['IN', 'US', 'GB', 'BD', 'CA', 'DE', 'FR', 'JP'];

// DOM refs
const els = {
  sidebar: document.getElementById('sidebar'),
  statusText: document.getElementById('statusText'),
  searchInput: document.getElementById('searchInput'),
  searchChips: document.getElementById('searchChips'),
  searchSuggestions: document.getElementById('searchSuggestions'),
  clearSearchBtn: document.getElementById('clearSearchBtn'),
  popularCountries: document.getElementById('popularCountries'),
  mobileFiltersToggle: document.getElementById('mobileFiltersToggle'),
  countrySearchInput: document.getElementById('countrySearchInput'),
  countryList: document.getElementById('countryList'),
  clearCountriesBtn: document.getElementById('clearCountriesBtn'),
  groupList: document.getElementById('groupList'),
  clearGroupsBtn: document.getElementById('clearGroupsBtn'),
  scanLiveBtn: document.getElementById('scanLiveBtn'),
  liveOnlyCheckbox: document.getElementById('liveOnlyCheckbox'),
  multiServerCheckbox: document.getElementById('multiServerCheckbox'),
  hasLogoCheckbox: document.getElementById('hasLogoCheckbox'),
  favoritesOnlyCheckbox: document.getElementById('favoritesOnlyCheckbox'),
  favCountBadge: document.getElementById('favCountBadge'),
  collectionsList: document.getElementById('collectionsList'),
  newCollectionBtn: document.getElementById('newCollectionBtn'),
  playerDock: document.getElementById('playerDock'),
  recentHistoryWrap: document.getElementById('recentHistoryWrap'),
  recentHistoryList: document.getElementById('recentHistoryList'),
  presetsBar: document.getElementById('presetsBar'),
  activeFilterChips: document.getElementById('activeFilterChips'),
  resultsInfo: document.getElementById('resultsInfo'),
  channelGrid: document.getElementById('channelGrid'),
  loadMoreBtn: document.getElementById('loadMoreBtn'),
  mainVideo: document.getElementById('mainVideo'),
  playerPlaceholder: document.getElementById('playerPlaceholder'),
  playerStatusOverlay: document.getElementById('playerStatusOverlay'),
  npLogo: document.getElementById('npLogo'),
  npTitle: document.getElementById('npTitle'),
  npMeta: document.getElementById('npMeta'),
  prevChBtn: document.getElementById('prevChBtn'),
  nextChBtn: document.getElementById('nextChBtn'),
  serverSelect: document.getElementById('serverSelect'),
  nextServerBtn: document.getElementById('nextServerBtn'),
  qualitySelect: document.getElementById('qualitySelect'),
  audioTrackSelect: document.getElementById('audioTrackSelect'),
  proxyModeSelect: document.getElementById('proxyModeSelect'),
  pipBtn: document.getElementById('pipBtn'),
  theaterBtn: document.getElementById('theaterBtn'),
  sleepTimerSelect: document.getElementById('sleepTimerSelect'),
  tvOsd: document.getElementById('tvOsd'),
  subtitleOverlay: document.getElementById('subtitleOverlay'),
  subtitleModeSelect: document.getElementById('subtitleModeSelect'),
  subtitleLangSelect: document.getElementById('subtitleLangSelect'),
  translateSubWrap: document.getElementById('translateSubWrap'),
  translateSubCheckbox: document.getElementById('translateSubCheckbox'),
  aiDubWrap: document.getElementById('aiDubWrap'),
  aiDubCheckbox: document.getElementById('aiDubCheckbox'),
  subtitleModelSelect: document.getElementById('subtitleModelSelect'),
  transcriptToggleBtn: document.getElementById('transcriptToggleBtn'),
  recordBtn: document.getElementById('recordBtn'),
  transcriptPanel: document.getElementById('transcriptPanel'),
  subtitleStatusBadge: document.getElementById('subtitleStatusBadge'),
  transcriptList: document.getElementById('transcriptList'),
  uploadSubtitleInput: document.getElementById('uploadSubtitleInput'),
  exportSrtBtn: document.getElementById('exportSrtBtn'),
  exportVttBtn: document.getElementById('exportVttBtn'),
  clearSubtitlesBtn: document.getElementById('clearSubtitlesBtn'),
  copyUrlBtn: document.getElementById('copyUrlBtn'),
  copyChannelLinkBtn: document.getElementById('copyChannelLinkBtn'),
  exportM3uBtn: document.getElementById('exportM3uBtn'),
  multiViewToggleBtn: document.getElementById('multiViewToggleBtn'),
  selectedCountBadge: document.getElementById('selectedCountBadge'),
  singlePlayerWrap: document.getElementById('singlePlayerWrap'),
  multiViewWrap: document.getElementById('multiViewWrap'),
  multiViewGrid: document.getElementById('multiViewGrid'),
  exitMultiViewBtn: document.getElementById('exitMultiViewBtn'),
  lanRelayBtn: document.getElementById('lanRelayBtn'),
  lanModal: document.getElementById('lanModal'),
  closeLanBtn: document.getElementById('closeLanBtn'),
  lanAllUrlInput: document.getElementById('lanAllUrlInput'),
  lanIndiaUrlInput: document.getElementById('lanIndiaUrlInput'),
  copyLanAllBtn: document.getElementById('copyLanAllBtn'),
  copyLanIndiaBtn: document.getElementById('copyLanIndiaBtn'),
  sourcesBtn: document.getElementById('sourcesBtn'),
  sourcesModal: document.getElementById('sourcesModal'),
  closeSourcesBtn: document.getElementById('closeSourcesBtn'),
  sourcesList: document.getElementById('sourcesList'),
  addSourceForm: document.getElementById('addSourceForm'),
  customSourceName: document.getElementById('customSourceName'),
  customSourceUrl: document.getElementById('customSourceUrl'),
  refreshCacheBtn: document.getElementById('refreshCacheBtn'),
};

function saveFavorites() {
  localStorage.setItem('iptv_favorites', JSON.stringify([...state.favorites]));
  els.favCountBadge.textContent = String(state.favorites.size);
}

function buildProxyUrl(ch, overrideUrl = null) {
  const p = new URLSearchParams({ url: overrideUrl || ch.url });
  if (ch.userAgent) p.set('ua', ch.userAgent);
  if (ch.referrer) p.set('ref', ch.referrer);
  if (ch.cookie) p.set('cookie', ch.cookie);
  return `/api/proxy?${p.toString()}`;
}

function logoProxyUrl(url) {
  if (!url) return '';
  return `/api/logo?v=2&url=${encodeURIComponent(url)}`;
}

function getInitials(name) {
  const words = name.replace(/[^a-zA-Z0-9 ]/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'TV';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function setPlayerOverlay(msg, actionButtons = []) {
  if (!msg) {
    els.playerStatusOverlay.classList.add('hidden');
    els.playerStatusOverlay.innerHTML = '';
  } else {
    els.playerStatusOverlay.innerHTML = '';
    const span = document.createElement('span');
    span.textContent = msg;
    els.playerStatusOverlay.appendChild(span);
    actionButtons.forEach(({ label, onClick }) => {
      const b = document.createElement('button');
      b.className = 'btn btn-sm btn-primary';
      b.textContent = label;
      b.onclick = onClick;
      els.playerStatusOverlay.appendChild(b);
    });
    els.playerStatusOverlay.classList.remove('hidden');
  }
}

let shakaDestroyPromise = Promise.resolve();

function destroyMainHls() {
  if (state.stallTimer) {
    clearTimeout(state.stallTimer);
    state.stallTimer = null;
  }
  if (state.hlsInstance) {
    state.hlsInstance.destroy();
    state.hlsInstance = null;
  }
  if (state.shakaInstance) {
    const oldShaka = state.shakaInstance;
    state.shakaInstance = null;
    shakaDestroyPromise = oldShaka.destroy().catch(() => {});
  }
  els.qualitySelect.classList.add('hidden');
  els.audioTrackSelect.classList.add('hidden');
}

function populateHlsTracks(hls) {
  if (hls.levels && hls.levels.length > 1) {
    els.qualitySelect.innerHTML = '<option value="-1">Quality: Auto</option>';
    hls.levels.forEach((lvl, idx) => {
      const label = lvl.height ? `${lvl.height}p` : `L${idx + 1}`;
      const opt = document.createElement('option');
      opt.value = String(idx);
      opt.textContent = label;
      els.qualitySelect.appendChild(opt);
    });
    els.qualitySelect.classList.remove('hidden');
  }
  if (hls.audioTracks && hls.audioTracks.length > 1) {
    els.audioTrackSelect.innerHTML = '';
    hls.audioTracks.forEach((tr, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      opt.textContent = `🔊 ${tr.name || tr.lang || 'Track ' + (idx + 1)}`;
      if (idx === hls.audioTrack) opt.selected = true;
      els.audioTrackSelect.appendChild(opt);
    });
    els.audioTrackSelect.classList.remove('hidden');
  }
}

function attachStream(videoEl, ch, mode, onFail, isMainPlayer = false, onManifestReady = null) {
  const isDash = ch.manifestType === 'mpd' || /\.mpd(\?|$)/i.test(ch.url);
  if (isDash && window.shaka && shaka.Player.isBrowserSupported()) {
    const player = new shaka.Player();
    if (isMainPlayer) state.shakaInstance = player;
    shakaDestroyPromise.then(() => {
      if (isMainPlayer && state.shakaInstance !== player) {
        player.destroy().catch(() => {});
        return null;
      }
      return player.attach(videoEl);
    }).then(async (attached) => {
      if (attached === null || (isMainPlayer && state.shakaInstance !== player)) return;
      try {
        player.getNetworkingEngine().registerRequestFilter((type, request) => {
          if (request.uris && request.uris.length > 0) {
            const u = request.uris[0];
            if (/^https?:\/\//i.test(u) && !u.startsWith('/api/proxy') && !u.startsWith(location.origin + '/api/proxy')) {
              request.uris[0] = buildProxyUrl(ch, u);
            }
          }
        });
        if (ch.clearKeys) {
          player.configure({ drm: { clearKeys: ch.clearKeys } });
        }
        await player.load(buildProxyUrl(ch));
        if (isMainPlayer && state.shakaInstance !== player) return;
        if (onManifestReady) onManifestReady();
        videoEl.play().catch(() => {});
        if (isMainPlayer) {
          const tracks = player.getVariantTracks();
          const heights = [...new Set(tracks.map((t) => t.height).filter(Boolean))].sort((a, b) => b - a);
          if (heights.length > 1) {
            els.qualitySelect.innerHTML = '<option value="auto">Quality: Auto</option>';
            heights.forEach((h) => {
              const opt = document.createElement('option');
              opt.value = String(h);
              opt.textContent = `${h}p`;
              els.qualitySelect.appendChild(opt);
            });
            els.qualitySelect.classList.remove('hidden');
          }
          const langs = player.getAudioLanguages();
          if (langs.length > 1) {
            els.audioTrackSelect.innerHTML = '';
            langs.forEach((l) => {
              const opt = document.createElement('option');
              opt.value = l;
              opt.textContent = `🔊 ${l.toUpperCase()}`;
              els.audioTrackSelect.appendChild(opt);
            });
            els.audioTrackSelect.classList.remove('hidden');
          }
        }
      } catch {
        player.destroy().catch(() => {});
        if (!isMainPlayer || state.shakaInstance === player) {
          if (onFail) onFail(true);
        }
      }
    }).catch(() => {
      if (!isMainPlayer || state.shakaInstance === player) {
        if (onFail) onFail(true);
      }
    });
    return null;
  }

  const useProxy = mode === 'proxy' || (mode === 'auto' && (ch.url.startsWith('http://') || ch.userAgent || ch.referrer || ch.cookie));
  const streamUrl = useProxy ? buildProxyUrl(ch) : ch.url;

  if ((window.Hls && Hls.isSupported() && /\.m3u8?(\?|$)/i.test(ch.url)) || useProxy) {
    const hls = new Hls({
      enableWorker: true,
      lowLatencyMode: true,
      maxBufferLength: 15,
      manifestLoadingTimeOut: 8000,
      manifestLoadingMaxRetry: 1,
    });
    hls.loadSource(streamUrl);
    hls.attachMedia(videoEl);
    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      if (onManifestReady) onManifestReady();
      if (isMainPlayer) populateHlsTracks(hls);
      videoEl.play().catch(() => {});
    });
    hls.on(Hls.Events.FRAG_LOADED, () => {
      if (onManifestReady) onManifestReady();
    });
    hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
      if (isMainPlayer) populateHlsTracks(hls);
    });
    hls.on(Hls.Events.ERROR, (_, data) => {
      if (data.fatal) {
        hls.destroy();
        if (onFail) onFail(useProxy);
      }
    });
    return hls;
  }

  videoEl.src = streamUrl;
  videoEl.play().catch(() => {});
  videoEl.onerror = () => {
    if (onFail) onFail(useProxy);
  };
  return null;
}

function addToRecentHistory(ch) {
  const entry = {
    id: ch.id,
    name: ch.name,
    logo: ch.logo || '',
    countryFlag: ch.countryFlag,
    countryCode: ch.countryCode,
    countryName: ch.countryName,
    group: ch.group,
    sourceName: ch.sourceName,
    url: ch.url,
    servers: ch.servers,
    quality: ch.quality || '',
  };
  state.recentHistory = [entry, ...state.recentHistory.filter((x) => x.id !== ch.id)].slice(0, 12);
  localStorage.setItem('iptv_recent', JSON.stringify(state.recentHistory));
  renderRecentHistory();
}

function renderRecentHistory() {
  if (!state.recentHistory || state.recentHistory.length === 0) {
    els.recentHistoryWrap.classList.add('hidden');
    return;
  }
  els.recentHistoryWrap.classList.remove('hidden');
  els.recentHistoryList.innerHTML = '';
  state.recentHistory.forEach((ch) => {
    const btn = document.createElement('button');
    btn.className = 'recent-pill';
    btn.innerHTML = `${ch.logo ? `<img src="${escapeHtml(logoProxyUrl(ch.logo))}" alt="" onerror="this.remove()" />` : ''}<span>${ch.countryFlag} ${escapeHtml(ch.name)}</span>`;
    btn.onclick = () => playChannel(ch);
    els.recentHistoryList.appendChild(btn);
  });
}

function populateServerSelect(ch, activeIdx) {
  const servers = ch.servers && ch.servers.length > 0 ? ch.servers : [{ url: ch.url, sourceName: ch.sourceName }];
  if (servers.length <= 1) {
    els.serverSelect.classList.add('hidden');
    els.nextServerBtn.classList.add('hidden');
    els.serverSelect.innerHTML = '';
    return;
  }
  els.serverSelect.innerHTML = '';
  servers.forEach((srv, idx) => {
    const opt = document.createElement('option');
    opt.value = String(idx);
    opt.textContent = `⚡ Server ${idx + 1}/${servers.length} (${srv.sourceName})`;
    if (idx === activeIdx) opt.selected = true;
    els.serverSelect.appendChild(opt);
  });
  els.serverSelect.classList.remove('hidden');
  els.nextServerBtn.classList.remove('hidden');
}

async function handleAllServersFailed(ch, servers, sessionId, zapOnFail, mirrorAttempted) {
  if (sessionId !== state.playSessionId) return;
  state.healthMap[ch.id] = { live: false, latencyMs: 9999 };

  if (!mirrorAttempted) {
    setPlayerOverlay(`Primary servers unavailable for ${ch.name} — searching live mirror...`);
    try {
      const r = await fetch('/api/fallback-servers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(5000),
        body: JSON.stringify({
          name: ch.name,
          excludeId: ch.id,
          countryCode: ch.countryCode,
        }),
      });
      if (sessionId !== state.playSessionId) return;
      const data = await r.json();
      if (data.mirror && data.mirror.channel) {
        const mCh = data.mirror.channel;
        setPlayerOverlay(`⚡ Switched to live mirror: ${mCh.countryFlag} ${mCh.name} (${data.mirror.latencyMs}ms)`);
        playChannel(mCh, data.mirror.workingIndex || 0, zapOnFail, true);
        return;
      }
    } catch {}
  }

  if (zapOnFail > 0 && zapOnFail < 5) {
    setPlayerOverlay(`${ch.name} offline — auto-skipping to next channel...`);
    zapChannel(1, zapOnFail + 1);
    return;
  }

  const actions = [
    {
      label: '↻ Retry All',
      onClick: async () => {
        await fetch('/api/clear-dead', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ urls: servers.map((s) => s.url) }),
        }).catch(() => {});
        playChannel(ch, 0, 0, false);
      },
    },
    {
      label: '⏭ Next Channel',
      onClick: () => zapChannel(1, 1),
    },
  ];
  setPlayerOverlay(`All ${servers.length} server(s) currently offline for ${ch.name}.`, actions);
}

function playServerAt(ch, serverIdx, sessionId, probeLatencyMs = null, zapOnFail = 0, mirrorAttempted = false) {
  if (sessionId !== state.playSessionId) return;
  const servers = ch.servers && ch.servers.length > 0
    ? ch.servers
    : [{
        url: ch.url,
        sourceName: ch.sourceName,
        userAgent: ch.userAgent,
        referrer: ch.referrer,
        cookie: ch.cookie || '',
        manifestType: ch.manifestType || 'hls',
        clearKeys: ch.clearKeys || null,
      }];

  if (serverIdx >= servers.length) {
    handleAllServersFailed(ch, servers, sessionId, zapOnFail, mirrorAttempted);
    return;
  }

  state.currentServerIdx = serverIdx;
  const srv = servers[serverIdx];
  const activeStream = {
    ...ch,
    url: srv.url,
    userAgent: srv.userAgent,
    referrer: srv.referrer,
    cookie: srv.cookie || '',
    manifestType: srv.manifestType || 'hls',
    clearKeys: srv.clearKeys || null,
    sourceName: srv.sourceName,
  };
  state.currentChannel = activeStream;

  populateServerSelect(ch, serverIdx);
  const latTxt = probeLatencyMs ? ` • ${probeLatencyMs}ms` : '';
  const epgTxt = ch.epg?.now ? ` • On Now: ${ch.epg.now}` : '';
  els.npMeta.textContent = `${ch.countryFlag} ${ch.countryName} • ${ch.group} • Server ${serverIdx + 1}/${servers.length} (${srv.sourceName}${latTxt})${epgTxt}`;

  destroyMainHls();
  setPlayerOverlay(
    servers.length > 1
      ? `⚡ Connecting Server ${serverIdx + 1}/${servers.length} (${srv.sourceName})...`
      : `Connecting to ${srv.sourceName}...`
  );

  const clearStallTimer = () => {
    if (state.stallTimer) {
      clearTimeout(state.stallTimer);
      state.stallTimer = null;
    }
  };

  const startMs = Date.now();
  let failed = false;
  const triggerNextServer = () => {
    clearStallTimer();
    if (failed || sessionId !== state.playSessionId) return;
    failed = true;
    fetch('/api/report-dead', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: srv.url }),
    }).catch(() => {});
    if (serverIdx + 1 < servers.length) {
      setPlayerOverlay(`Server ${serverIdx + 1} unavailable — shifting to Server ${serverIdx + 2}/${servers.length}...`);
      playServerAt(ch, serverIdx + 1, sessionId, null, zapOnFail, mirrorAttempted);
    } else {
      handleAllServersFailed(ch, servers, sessionId, zapOnFail, mirrorAttempted);
    }
  };

  const armStallTimer = (ms = 9500) => {
    clearStallTimer();
    state.stallTimer = setTimeout(triggerNextServer, ms);
  };
  armStallTimer(9500);

  const tryMode = state.proxyMode;
  state.hlsInstance = attachStream(els.mainVideo, activeStream, tryMode, (wasProxy) => {
    if (sessionId !== state.playSessionId) return;
    if (tryMode === 'auto' && !wasProxy) {
      setPlayerOverlay(`Retrying Server ${serverIdx + 1}/${servers.length} via proxy...`);
      armStallTimer(9500);
      state.hlsInstance = attachStream(els.mainVideo, activeStream, 'proxy', triggerNextServer, true, clearStallTimer);
    } else {
      triggerNextServer();
    }
  }, true, clearStallTimer);

  const markPlaying = () => {
    if (sessionId !== state.playSessionId) return;
    clearStallTimer();
    const elapsed = Date.now() - startMs;
    state.healthMap[ch.id] = { live: true, latencyMs: probeLatencyMs || elapsed };
    setPlayerOverlay('');
    els.npMeta.textContent = `● LIVE • ${ch.countryFlag} ${ch.countryName} • Server ${serverIdx + 1}/${servers.length} (${srv.sourceName})${epgTxt}`;
    fetch('/api/report-ok', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: srv.url, latencyMs: probeLatencyMs || elapsed }),
    }).catch(() => {});
  };

  els.mainVideo.onloadeddata = () => {
    if (sessionId === state.playSessionId) clearStallTimer();
  };
  els.mainVideo.oncanplay = () => {
    if (sessionId === state.playSessionId) clearStallTimer();
  };
  els.mainVideo.onplaying = markPlaying;
}

let osdTimer = null;
function showTvOsd(ch) {
  const chNum = state.channels.findIndex((x) => x.id === ch.id);
  const numStr = chNum >= 0 ? `#${String(chNum + 1).padStart(2, '0')}` : 'TV';
  const srvCount = ch.servers ? ch.servers.length : 1;
  els.tvOsd.innerHTML = `
    <span class="tv-osd-num">${numStr}</span>
    <div>
      <div class="tv-osd-name">${ch.countryFlag} ${escapeHtml(ch.name)}</div>
      <div class="tv-osd-sub">${escapeHtml(ch.group)} • ${srvCount} server(s)</div>
    </div>
  `;
  els.tvOsd.classList.remove('hidden');
  clearTimeout(osdTimer);
  osdTimer = setTimeout(() => els.tvOsd.classList.add('hidden'), 2800);
}

async function playChannel(ch, forcedServerIdx = null, zapOnFail = 0, mirrorAttempted = false) {
  if (state.multiViewActive) {
    exitMultiView();
  }
  const sessionId = ++state.playSessionId;
  state.currentChannel = ch;
  els.playerPlaceholder.classList.add('hidden');
  els.npTitle.textContent = ch.name;
  els.copyUrlBtn.disabled = false;
  els.copyChannelLinkBtn.disabled = false;
  els.pipBtn.disabled = false;
  els.recordBtn.disabled = false;
  addToRecentHistory(ch);
  const channelUrl = new URL(location.href);
  channelUrl.searchParams.set('channel', ch.id);
  history.replaceState(null, '', channelUrl);
  showTvOsd(ch);
  if (window.matchMedia('(max-width: 600px)').matches) {
    requestAnimationFrame(() => els.playerDock.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  if (ch.logo) {
    els.npLogo.src = logoProxyUrl(ch.logo);
    els.npLogo.classList.remove('hidden');
  } else {
    els.npLogo.classList.add('hidden');
  }

  renderChannelsGrid(false);

  const servers = ch.servers && ch.servers.length > 0 ? ch.servers : [];
  if (forcedServerIdx !== null) {
    playServerAt(ch, forcedServerIdx, sessionId, null, zapOnFail, mirrorAttempted);
    return;
  }

  if (servers.length > 1) {
    setPlayerOverlay(`⚡ Racing ${servers.length} servers for fastest stream...`);
    try {
      const r = await fetch('/api/probe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ servers }),
      });
      if (sessionId !== state.playSessionId) return;
      const data = await r.json();
      playServerAt(ch, data.workingIndex || 0, sessionId, data.latencyMs || null, zapOnFail, mirrorAttempted);
      return;
    } catch {
      if (sessionId !== state.playSessionId) return;
    }
  }

  playServerAt(ch, 0, sessionId, null, zapOnFail, mirrorAttempted);
}

function enterMultiView() {
  const list = [...state.selectedChannels.values()].slice(0, 4);
  if (list.length === 0) {
    alert('Select 1 to 4 channels using the "+ Select" button on channel cards first!');
    return;
  }
  destroyMainHls();
  els.mainVideo.pause();
  els.singlePlayerWrap.classList.add('hidden');
  els.multiViewWrap.classList.remove('hidden');
  state.multiViewActive = true;

  state.mvHlsInstances.forEach((h) => h && h.destroy());
  state.mvHlsInstances = [];
  els.multiViewGrid.innerHTML = '';

  list.forEach((ch) => {
    const cell = document.createElement('div');
    cell.className = 'mv-cell';
    const video = document.createElement('video');
    video.controls = true;
    video.autoplay = true;
    video.muted = true;
    video.playsInline = true;

    const label = document.createElement('div');
    label.className = 'mv-label';
    label.innerHTML = `<span>${ch.countryFlag} ${escapeHtml(ch.name)}</span><span class="count-badge">${escapeHtml(ch.group)}</span>`;

    cell.appendChild(video);
    cell.appendChild(label);
    els.multiViewGrid.appendChild(cell);

    const hls = attachStream(video, ch, 'proxy', null);
    state.mvHlsInstances.push(hls);
  });
}

function exitMultiView() {
  state.mvHlsInstances.forEach((h) => h && h.destroy());
  state.mvHlsInstances = [];
  els.multiViewGrid.innerHTML = '';
  els.multiViewWrap.classList.add('hidden');
  els.singlePlayerWrap.classList.remove('hidden');
  state.multiViewActive = false;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderSidebarCountries() {
  if (!state.meta) return;
  const filter = els.countrySearchInput.value.trim().toLowerCase();
  const countries = state.meta.countries;

  // Popular pills
  els.popularCountries.innerHTML = '';
  POPULAR_CODES.forEach((code) => {
    const c = countries.find((x) => x.code === code);
    if (!c) return;
    const btn = document.createElement('button');
    btn.className = `pill-btn ${state.selectedCountries.has(code) ? 'active' : ''}`;
    btn.textContent = `${c.flag} ${c.code}`;
    btn.onclick = () => toggleCountry(code);
    els.popularCountries.appendChild(btn);
  });

  // Full list
  els.countryList.innerHTML = '';
  const filtered = filter
    ? countries.filter((c) => c.name.toLowerCase().includes(filter) || c.code.toLowerCase().includes(filter))
    : countries;

  filtered.forEach((c) => {
    const row = document.createElement('div');
    row.className = `country-item ${state.selectedCountries.has(c.code) ? 'selected' : ''}`;
    row.innerHTML = `
      <div class="country-left">
        <input type="checkbox" ${state.selectedCountries.has(c.code) ? 'checked' : ''} />
        <span>${c.flag}</span>
        <span class="country-name">${escapeHtml(c.name)}</span>
      </div>
      <span class="count-badge">${c.count}</span>
    `;
    row.onclick = (e) => {
      e.preventDefault();
      toggleCountry(c.code);
    };
    els.countryList.appendChild(row);
  });
}

function renderSidebarGroups() {
  if (!state.meta) return;
  els.groupList.innerHTML = '';
  state.meta.groups.slice(0, 40).forEach((g) => {
    const btn = document.createElement('button');
    btn.className = `pill-btn ${state.selectedGroups.has(g.name) ? 'active' : ''}`;
    btn.textContent = `${g.name} (${g.count})`;
    btn.onclick = () => {
      if (state.selectedGroups.has(g.name)) state.selectedGroups.delete(g.name);
      else state.selectedGroups.add(g.name);
      renderSidebarGroups();
      fetchChannels(true);
    };
    els.groupList.appendChild(btn);
  });
}

function toggleCountry(code) {
  if (state.selectedCountries.has(code)) state.selectedCountries.delete(code);
  else state.selectedCountries.add(code);
  renderSidebarCountries();
  fetchChannels(true);
}

function renderSearchChips() {
  els.searchChips.innerHTML = '';
  state.searchChips.forEach((term, idx) => {
    const chip = document.createElement('span');
    chip.className = 'search-chip';
    chip.innerHTML = `${escapeHtml(term)} <button title="Remove">✕</button>`;
    chip.querySelector('button').onclick = () => {
      state.searchChips.splice(idx, 1);
      renderSearchChips();
      fetchChannels(true);
    };
    els.searchChips.appendChild(chip);
  });

  const hasAny = state.searchChips.length > 0 || els.searchInput.value.trim().length > 0;
  els.clearSearchBtn.classList.toggle('hidden', !hasAny);
}

let activeSearchSuggestion = -1;
let searchSuggestions = [];

function hideSearchSuggestions() {
  activeSearchSuggestion = -1;
  searchSuggestions = [];
  els.searchSuggestions.classList.add('hidden');
  els.searchSuggestions.replaceChildren();
  els.searchInput.setAttribute('aria-expanded', 'false');
  els.searchInput.removeAttribute('aria-activedescendant');
}

function setActiveSearchSuggestion(index) {
  const options = [...els.searchSuggestions.querySelectorAll('[role="option"]')];
  if (options.length === 0) return;

  activeSearchSuggestion = (index + options.length) % options.length;
  options.forEach((option, optionIndex) => {
    const active = optionIndex === activeSearchSuggestion;
    option.classList.toggle('active', active);
    option.setAttribute('aria-selected', String(active));
  });
  const activeOption = options[activeSearchSuggestion];
  els.searchInput.setAttribute('aria-activedescendant', activeOption.id);
  activeOption.scrollIntoView({ block: 'nearest' });
}

function renderSearchSuggestions(channels) {
  const query = els.searchInput.value.trim().toLowerCase();
  if (query.length < 2 || document.activeElement !== els.searchInput) {
    hideSearchSuggestions();
    return;
  }

  const matches = channels
    .filter((channel) => channel.name.toLowerCase().includes(query))
    .sort((a, b) => {
      const aStartsWith = Number(!a.name.toLowerCase().startsWith(query));
      const bStartsWith = Number(!b.name.toLowerCase().startsWith(query));
      return aStartsWith - bStartsWith || a.name.localeCompare(b.name);
    })
    .slice(0, 8);

  searchSuggestions = matches;
  activeSearchSuggestion = -1;
  els.searchSuggestions.replaceChildren();
  if (matches.length === 0) {
    hideSearchSuggestions();
    return;
  }

  matches.forEach((channel, index) => {
    const option = document.createElement('button');
    option.type = 'button';
    option.id = `search-suggestion-${index}`;
    option.className = 'search-suggestion';
    option.setAttribute('role', 'option');
    option.setAttribute('aria-selected', 'false');
    option.setAttribute('aria-label', `${channel.name}, ${channel.countryName}, ${channel.group}`);
    option.addEventListener('mousedown', (event) => event.preventDefault());
    option.addEventListener('click', () => {
      hideSearchSuggestions();
      els.searchInput.blur();
      playChannel(channel);
    });
    option.addEventListener('mouseenter', () => setActiveSearchSuggestion(index));

    if (channel.logo) {
      const logo = document.createElement('img');
      logo.src = logoProxyUrl(channel.logo);
      logo.alt = '';
      logo.loading = 'lazy';
      logo.onerror = () => logo.remove();
      option.appendChild(logo);
    } else {
      const placeholder = document.createElement('span');
      placeholder.className = 'search-suggestion-placeholder';
      placeholder.textContent = '📺';
      option.appendChild(placeholder);
    }

    const details = document.createElement('span');
    details.className = 'search-suggestion-details';
    const name = document.createElement('span');
    name.className = 'search-suggestion-name';
    name.textContent = channel.name;
    const meta = document.createElement('span');
    meta.className = 'search-suggestion-meta';
    meta.textContent = `${channel.countryFlag || ''} ${channel.countryName || ''} · ${channel.group || 'General'}`;
    details.append(name, meta);
    option.appendChild(details);
    els.searchSuggestions.appendChild(option);
  });

  els.searchSuggestions.classList.remove('hidden');
  els.searchInput.setAttribute('aria-expanded', 'true');
}

function renderActiveFilterChips() {
  els.activeFilterChips.innerHTML = '';

  state.selectedCountries.forEach((code) => {
    const c = state.meta?.countries.find((x) => x.code === code);
    const chip = document.createElement('span');
    chip.className = 'filter-chip';
    chip.innerHTML = `${c ? c.flag + ' ' + escapeHtml(c.name) : code} <button>✕</button>`;
    chip.querySelector('button').onclick = () => toggleCountry(code);
    els.activeFilterChips.appendChild(chip);
  });

  state.selectedGroups.forEach((grp) => {
    const chip = document.createElement('span');
    chip.className = 'filter-chip';
    chip.innerHTML = `🏷 ${escapeHtml(grp)} <button>✕</button>`;
    chip.querySelector('button').onclick = () => {
      state.selectedGroups.delete(grp);
      renderSidebarGroups();
      fetchChannels(true);
    };
    els.activeFilterChips.appendChild(chip);
  });
}

function renderChannelsGrid(append = false) {
  if (!append) {
    els.channelGrid.innerHTML = '';
  }

  const allItems = state.liveOnly
    ? state.channels.filter((c) => state.healthMap[c.id]?.live === true)
    : state.channels;

  const startIdx = append ? els.channelGrid.children.length : 0;
  const slice = allItems.slice(startIdx);

  slice.forEach((ch) => {
    const card = document.createElement('div');
    const isPlaying = state.currentChannel?.id === ch.id;
    const isSelected = state.selectedChannels.has(ch.id);
    const isFav = state.favorites.has(ch.id);
    card.className = `channel-card ${isPlaying ? 'playing' : ''} ${isSelected ? 'selected-card' : ''}`;

    const thumb = document.createElement('div');
    thumb.className = 'card-thumb';

    if (ch.logo) {
      const img = document.createElement('img');
      img.src = logoProxyUrl(ch.logo);
      img.alt = ch.name;
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.onerror = () => {
        img.remove();
        const fb = document.createElement('div');
        fb.className = 'logo-fallback';
        fb.textContent = getInitials(ch.name);
        thumb.appendChild(fb);
      };
      thumb.appendChild(img);
    } else {
      const fb = document.createElement('div');
      fb.className = 'logo-fallback';
      fb.textContent = getInitials(ch.name);
      thumb.appendChild(fb);
    }

    const topActions = document.createElement('div');
    topActions.className = 'card-actions-top';

    const selBtn = document.createElement('button');
    selBtn.className = `card-pill-btn ${isSelected ? 'active' : ''}`;
    selBtn.textContent = isSelected ? '✓ Selected' : '+ Select';
    selBtn.onclick = (e) => {
      e.stopPropagation();
      if (state.selectedChannels.has(ch.id)) state.selectedChannels.delete(ch.id);
      else state.selectedChannels.set(ch.id, ch);
      els.selectedCountBadge.textContent = String(state.selectedChannels.size);
      renderChannelsGrid(false);
    };

    const favBtn = document.createElement('button');
    favBtn.className = `card-pill-btn ${isFav ? 'fav-active' : ''}`;
    favBtn.textContent = isFav ? '★' : '☆';
    favBtn.title = 'Favorite';
    favBtn.onclick = (e) => {
      e.stopPropagation();
      if (state.favorites.has(ch.id)) state.favorites.delete(ch.id);
      else state.favorites.add(ch.id);
      saveFavorites();
      if (state.favoritesOnly) fetchChannels(true);
      else renderChannelsGrid(false);
    };

    topActions.appendChild(selBtn);
    topActions.appendChild(favBtn);
    thumb.appendChild(topActions);

    const body = document.createElement('div');
    body.className = 'card-body';
    const srvCount = ch.servers ? ch.servers.length : 1;
    const srvBadge = srvCount > 1 ? ` <span class="server-count-pill">⚡${srvCount}</span>` : '';
    const qBadge = ch.quality ? `<span class="quality-pill">${escapeHtml(ch.quality)}</span>` : '';
    const hInfo = state.healthMap[ch.id];
    const hBadge = hInfo
      ? hInfo.live
        ? `<span class="health-badge health-live">🟢 ${hInfo.latencyMs}ms</span>`
        : `<span class="health-badge health-dead">🔴</span>`
      : '';
    const epgHtml = ch.epg?.now
      ? `<div class="card-epg" title="On Now: ${escapeHtml(ch.epg.now)}">▶ ${escapeHtml(ch.epg.now)}</div>`
      : '';
    body.innerHTML = `
      <div class="card-title" title="${escapeHtml(ch.name)}">${escapeHtml(ch.name)}${qBadge}</div>
      ${epgHtml}
      <div class="card-meta">
        <span>${ch.countryFlag} ${escapeHtml(ch.countryCode)}${srvBadge}${hBadge}</span>
        <span class="card-group" title="${escapeHtml(ch.group)}">${escapeHtml(ch.group)}</span>
      </div>
    `;

    card.appendChild(thumb);
    card.appendChild(body);
    card.onclick = () => playChannel(ch);
    els.channelGrid.appendChild(card);
  });

  els.resultsInfo.textContent = `Showing ${state.channels.length} of ${state.totalMatched.toLocaleString()} channels`;
  els.loadMoreBtn.classList.toggle('hidden', state.channels.length >= state.totalMatched);
}

async function fetchChannels(reset = true) {
  if (reset) {
    state.offset = 0;
    state.channels = [];
  }

  const allQueries = [...state.searchChips];
  const live = els.searchInput.value.trim();
  if (live) allQueries.push(live);

  const pageLimit = window.matchMedia('(max-width: 600px)').matches ? 12 : state.limit;
  const params = new URLSearchParams({
    offset: String(state.offset),
    limit: String(pageLimit),
  });
  const suggestionQuery = els.searchInput.value.trim();

  if (state.selectedCountries.size > 0) {
    params.set('countries', [...state.selectedCountries].join(','));
  }
  if (state.selectedGroups.size > 0) {
    params.set('groups', [...state.selectedGroups].join(','));
  }
  if (allQueries.length > 0) {
    params.set('q', allQueries.join(','));
  }
  if (state.hasLogoOnly) {
    params.set('hasLogo', '1');
  }
  if (state.multiServerOnly) {
    params.set('multiServer', '1');
  }
  if (state.activeCollection) {
    const colIds = state.collections[state.activeCollection] || [];
    if (colIds.length === 0) {
      state.totalMatched = 0;
      state.channels = [];
      renderActiveFilterChips();
      renderChannelsGrid(false);
      return;
    }
    params.set('ids', colIds.join(','));
  } else if (state.favoritesOnly) {
    if (state.favorites.size === 0) {
      state.totalMatched = 0;
      state.channels = [];
      renderActiveFilterChips();
      renderChannelsGrid(false);
      return;
    }
    params.set('ids', [...state.favorites].join(','));
  }

  const res = await fetch(`/api/channels?${params.toString()}`);
  const data = await res.json();
  state.totalMatched = data.total;
  state.channels = reset ? data.items : [...state.channels, ...data.items];
  state.offset = state.channels.length;

  renderActiveFilterChips();
  renderChannelsGrid(!reset);
  if (suggestionQuery === els.searchInput.value.trim()) {
    renderSearchSuggestions(data.items);
  }
}

async function fetchMeta() {
  const res = await fetch('/api/meta');
  state.meta = await res.json();
  const activeCount = state.meta.sources.filter((s) => s.enabled && !s.error).length;
  els.statusText.textContent = `${state.meta.totalChannels.toLocaleString()} live channels • ${state.meta.countries.length} countries • ${activeCount} auto-sources`;
  els.sourcesBtn.textContent = `⚡ Auto (${activeCount})`;
  renderSidebarCountries();
  renderSidebarGroups();
  renderSourcesModal();
}

function renderSourcesModal() {
  if (!state.meta) return;
  els.sourcesList.innerHTML = '';
  state.meta.sources.forEach((src) => {
    const row = document.createElement('div');
    row.className = 'source-row';
    const statusBadge = src.error
      ? `<span class="count-badge" style="color:#f87171">Offline</span>`
      : `<span class="count-badge" style="color:#4ade80">✓ Auto-Active</span>`;
    row.innerHTML = `
      <div class="source-info">
        <div class="source-name">${escapeHtml(src.name)} <span class="count-badge">${src.count.toLocaleString()} ch</span></div>
        <div class="source-url">${escapeHtml(src.url)}</div>
      </div>
      ${statusBadge}
    `;
    els.sourcesList.appendChild(row);
  });
}

// Event listeners
let searchTimer = null;
els.searchInput.addEventListener('input', () => {
  const val = els.searchInput.value;
  if (val.includes(',')) {
    const parts = val.split(',');
    const completed = parts.slice(0, -1).map((s) => s.trim()).filter(Boolean);
    if (completed.length > 0) {
      completed.forEach((t) => {
        if (!state.searchChips.includes(t)) state.searchChips.push(t);
      });
      els.searchInput.value = parts[parts.length - 1].trimStart();
      renderSearchChips();
    }
  }
  renderSearchChips();
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => fetchChannels(true), 160);
});

els.searchInput.addEventListener('focus', () => renderSearchSuggestions(state.channels));
els.searchInput.addEventListener('blur', () => setTimeout(hideSearchSuggestions, 120));

els.searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown' && !els.searchSuggestions.classList.contains('hidden')) {
    e.preventDefault();
    setActiveSearchSuggestion(activeSearchSuggestion + 1);
    return;
  }
  if (e.key === 'ArrowUp' && !els.searchSuggestions.classList.contains('hidden')) {
    e.preventDefault();
    setActiveSearchSuggestion(activeSearchSuggestion < 0 ? searchSuggestions.length - 1 : activeSearchSuggestion - 1);
    return;
  }
  if (e.key === 'Escape' && !els.searchSuggestions.classList.contains('hidden')) {
    hideSearchSuggestions();
    return;
  }
  if (e.key === 'Enter' && activeSearchSuggestion >= 0) {
    e.preventDefault();
    const channel = searchSuggestions[activeSearchSuggestion];
    hideSearchSuggestions();
    els.searchInput.blur();
    playChannel(channel);
    return;
  }
  if (e.key === 'Enter' && els.searchInput.value.trim()) {
    e.preventDefault();
    const term = els.searchInput.value.trim();
    if (!state.searchChips.includes(term)) state.searchChips.push(term);
    els.searchInput.value = '';
    renderSearchChips();
    fetchChannels(true);
  } else if (e.key === 'Backspace' && !els.searchInput.value && state.searchChips.length > 0) {
    state.searchChips.pop();
    renderSearchChips();
    fetchChannels(true);
  }
});

els.clearSearchBtn.onclick = () => {
  state.searchChips = [];
  els.searchInput.value = '';
  renderSearchChips();
  fetchChannels(true);
};

els.countrySearchInput.addEventListener('input', renderSidebarCountries);
els.mobileFiltersToggle.onclick = () => {
  const isExpanded = els.sidebar.classList.toggle('filters-open');
  els.mobileFiltersToggle.setAttribute('aria-expanded', String(isExpanded));
  els.mobileFiltersToggle.querySelector('.mobile-filters-toggle-state').textContent = isExpanded ? 'Hide' : 'Show';
};
els.clearCountriesBtn.onclick = () => {
  state.selectedCountries.clear();
  renderSidebarCountries();
  fetchChannels(true);
};
els.clearGroupsBtn.onclick = () => {
  state.selectedGroups.clear();
  renderSidebarGroups();
  fetchChannels(true);
};

els.liveOnlyCheckbox.onchange = () => {
  state.liveOnly = els.liveOnlyCheckbox.checked;
  renderChannelsGrid(false);
};

els.scanLiveBtn.onclick = async () => {
  if (state.channels.length === 0) return;
  els.scanLiveBtn.disabled = true;
  els.scanLiveBtn.textContent = 'Scanning...';
  try {
    const payload = state.channels.slice(0, 60).map((c) => ({ id: c.id, servers: c.servers }));
    const r = await fetch('/api/probe-batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channels: payload }),
    });
    const data = await r.json();
    Object.assign(state.healthMap, data.results || {});
    renderChannelsGrid(false);
    const liveCount = Object.values(data.results || {}).filter((x) => x.live).length;
    els.scanLiveBtn.textContent = `🩺 Scan (${liveCount}/${payload.length} live)`;
  } catch {
    els.scanLiveBtn.textContent = '🩺 Scan Visible Live';
  } finally {
    els.scanLiveBtn.disabled = false;
  }
};

function renderCollections() {
  els.collectionsList.innerHTML = '';
  const names = Object.keys(state.collections);
  if (names.length === 0) {
    els.collectionsList.innerHTML = '<span class="muted" style="font-size:11.5px">Select channels &amp; click + New</span>';
    return;
  }
  names.forEach((name) => {
    const btn = document.createElement('button');
    btn.className = `pill-btn ${state.activeCollection === name ? 'active' : ''}`;
    btn.textContent = `📁 ${name} (${state.collections[name].length})`;
    btn.onclick = () => {
      state.activeCollection = state.activeCollection === name ? '' : name;
      renderCollections();
      fetchChannels(true);
    };
    els.collectionsList.appendChild(btn);
  });
}

els.newCollectionBtn.onclick = () => {
  const ids = state.selectedChannels.size > 0
    ? [...state.selectedChannels.keys()]
    : state.currentChannel
      ? [state.currentChannel.id]
      : [];
  if (ids.length === 0) {
    alert('Select channels using "+ Select" (or play a channel) first to save a watchlist.');
    return;
  }
  const name = prompt('Watchlist name (e.g., Kids Hindi, Discovery):');
  if (!name || !name.trim()) return;
  const clean = name.trim();
  const prev = new Set(state.collections[clean] || []);
  ids.forEach((id) => prev.add(id));
  state.collections[clean] = [...prev];
  localStorage.setItem('iptv_collections', JSON.stringify(state.collections));
  renderCollections();
};

els.qualitySelect.onchange = () => {
  if (state.hlsInstance) {
    state.hlsInstance.currentLevel = Number(els.qualitySelect.value);
  } else if (state.shakaInstance) {
    const val = els.qualitySelect.value;
    if (val === 'auto') {
      state.shakaInstance.configure({ abr: { enabled: true } });
    } else {
      const h = Number(val);
      const track = state.shakaInstance.getVariantTracks().find((t) => t.height === h);
      if (track) {
        state.shakaInstance.configure({ abr: { enabled: false } });
        state.shakaInstance.selectVariantTrack(track, true);
      }
    }
  }
};

els.audioTrackSelect.onchange = () => {
  if (state.hlsInstance) {
    state.hlsInstance.audioTrack = Number(els.audioTrackSelect.value);
  } else if (state.shakaInstance) {
    state.shakaInstance.selectAudioLanguage(els.audioTrackSelect.value);
  }
};

els.recordBtn.onclick = () => {
  if (state.mediaRecorder && state.mediaRecorder.state === 'recording') {
    state.mediaRecorder.stop();
    els.recordBtn.classList.remove('btn-recording');
    els.recordBtn.textContent = '⏺ Rec';
    return;
  }
  try {
    const stream = els.mainVideo.captureStream ? els.mainVideo.captureStream() : els.mainVideo.mozCaptureStream?.();
    if (!stream) {
      alert('Recording requires an active playing video stream.');
      return;
    }
    state.recordedChunks = [];
    const mr = new MediaRecorder(stream, { mimeType: 'video/webm' });
    mr.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) state.recordedChunks.push(ev.data);
    };
    mr.onstop = () => {
      const blob = new Blob(state.recordedChunks, { type: 'video/webm' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${(state.currentChannel?.name || 'clip').replace(/[^a-z0-9]/gi, '_')}.webm`;
      a.click();
    };
    mr.start(1000);
    state.mediaRecorder = mr;
    els.recordBtn.classList.add('btn-recording');
    els.recordBtn.textContent = '⏹ Stop';
  } catch (err) {
    alert(`Cannot record this stream: ${err.message}`);
  }
};

els.multiServerCheckbox.onchange = () => {
  state.multiServerOnly = els.multiServerCheckbox.checked;
  fetchChannels(true);
};
els.hasLogoCheckbox.onchange = () => {
  state.hasLogoOnly = els.hasLogoCheckbox.checked;
  fetchChannels(true);
};
els.favoritesOnlyCheckbox.onchange = () => {
  state.favoritesOnly = els.favoritesOnlyCheckbox.checked;
  fetchChannels(true);
};

els.loadMoreBtn.onclick = () => fetchChannels(false);

function zapChannel(delta, zapOnFail = 1) {
  if (state.channels.length === 0) return;
  const idx = state.currentChannel
    ? state.channels.findIndex((c) => c.id === state.currentChannel.id)
    : -1;
  const nextIdx = idx === -1 ? 0 : (idx + delta + state.channels.length) % state.channels.length;
  playChannel(state.channels[nextIdx], null, zapOnFail);
}

els.prevChBtn.onclick = () => zapChannel(-1);
els.nextChBtn.onclick = () => zapChannel(1);

els.nextServerBtn.onclick = () => {
  if (!state.currentChannel) return;
  const servers = state.currentChannel.servers || [];
  if (servers.length <= 1) return;
  const nextIdx = (state.currentServerIdx + 1) % servers.length;
  playChannel(state.currentChannel, nextIdx);
};

els.pipBtn.onclick = async () => {
  try {
    if (document.pictureInPictureElement) {
      await document.exitPictureInPicture();
    } else if (els.mainVideo.requestPictureInPicture) {
      await els.mainVideo.requestPictureInPicture();
    }
  } catch {
    // ignore PiP errors
  }
};

els.theaterBtn.onclick = () => {
  els.playerDock.classList.toggle('theater');
};

let sleepTimeout = null;
els.sleepTimerSelect.onchange = () => {
  clearTimeout(sleepTimeout);
  const mins = Number(els.sleepTimerSelect.value);
  if (mins > 0) {
    sleepTimeout = setTimeout(() => {
      els.mainVideo.pause();
      setPlayerOverlay(`⏱ Sleep timer (${mins}m) paused playback.`);
      els.sleepTimerSelect.value = '0';
    }, mins * 60 * 1000);
  }
};

els.presetsBar.querySelectorAll('.preset-btn').forEach((btn) => {
  btn.onclick = () => {
    els.presetsBar.querySelectorAll('.preset-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const p = btn.dataset.preset;
    state.selectedCountries.clear();
    state.selectedGroups.clear();
    state.searchChips = [];
    els.searchInput.value = '';

    if (p === 'india') {
      state.selectedCountries.add('IN');
    } else if (p === 'hindi-kids-doc') {
      state.selectedCountries.add('IN');
      state.searchChips.push('discovery', 'hungama', 'pogo', 'disney', 'nat geo', 'national geographic', 'history', 'animal planet', 'sonic', 'nick', 'cartoon network', 'sony yay');
    } else if (p === 'kids') {
      state.searchChips.push('kids', 'cartoon', 'toon', 'animax');
    } else if (p === 'news') {
      state.searchChips.push('news');
    } else if (p === 'sports') {
      state.searchChips.push('sports');
    } else if (p === 'movies') {
      state.searchChips.push('movies');
    } else if (p === 'music') {
      state.searchChips.push('music');
    }
    renderSearchChips();
    renderSidebarCountries();
    renderSidebarGroups();
    fetchChannels(true);
  };
});

document.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  if (e.key === '/' && !typing) {
    e.preventDefault();
    els.searchInput.focus();
  } else if (e.key === 'Escape') {
    els.sourcesModal.classList.add('hidden');
  } else if (!typing && (e.key === 'm' || e.key === 'M')) {
    els.mainVideo.muted = !els.mainVideo.muted;
  } else if (!typing && (e.key === 'f' || e.key === 'F')) {
    if (document.fullscreenElement) document.exitFullscreen();
    else els.mainVideo.requestFullscreen?.().catch(() => {});
  } else if (!typing && e.key === 'ArrowUp') {
    e.preventDefault();
    zapChannel(-1);
  } else if (!typing && e.key === 'ArrowDown') {
    e.preventDefault();
    zapChannel(1);
  }
});

els.serverSelect.onchange = () => {
  if (!state.currentChannel) return;
  const idx = Number(els.serverSelect.value);
  playChannel(state.currentChannel, idx);
};

els.proxyModeSelect.onchange = () => {
  state.proxyMode = els.proxyModeSelect.value;
  if (state.currentChannel) playChannel(state.currentChannel, state.currentServerIdx);
};

els.copyUrlBtn.onclick = async () => {
  if (!state.currentChannel) return;
  await navigator.clipboard.writeText(state.currentChannel.url);
  els.copyUrlBtn.textContent = '✓ Copied!';
  setTimeout(() => {
    els.copyUrlBtn.textContent = '📋 Copy URL';
  }, 1500);
};

els.copyChannelLinkBtn.onclick = async () => {
  if (!state.currentChannel) return;
  await navigator.clipboard.writeText(location.href);
  els.copyChannelLinkBtn.textContent = '✓ Link copied';
  setTimeout(() => {
    els.copyChannelLinkBtn.textContent = '🔗 Share';
  }, 1500);
};

els.exportM3uBtn.onclick = () => {
  const list = state.selectedChannels.size > 0 ? [...state.selectedChannels.values()] : state.channels;
  if (list.length === 0) return;
  const lines = ['#EXTM3U'];
  list.forEach((ch) => {
    lines.push(`#EXTINF:-1 tvg-id="${ch.tvgId}" tvg-logo="${ch.logo}" group-title="${ch.group}",${ch.name}`);
    lines.push(ch.url);
  });
  const blob = new Blob([lines.join('\n')], { type: 'audio/x-mpegurl' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'streampulse-selected.m3u';
  a.click();
};

els.multiViewToggleBtn.onclick = enterMultiView;
els.exitMultiViewBtn.onclick = exitMultiView;

els.lanRelayBtn.onclick = async () => {
  els.lanModal.classList.remove('hidden');
  try {
    const r = await fetch('/api/lan-info');
    const info = await r.json();
    els.lanAllUrlInput.value = info.lanM3uUrl;
    els.lanIndiaUrlInput.value = info.indiaM3uUrl;
  } catch {}
};
els.closeLanBtn.onclick = () => els.lanModal.classList.add('hidden');
els.copyLanAllBtn.onclick = async () => {
  await navigator.clipboard.writeText(els.lanAllUrlInput.value);
  els.copyLanAllBtn.textContent = '✓ Copied';
  setTimeout(() => (els.copyLanAllBtn.textContent = 'Copy'), 1500);
};
els.copyLanIndiaBtn.onclick = async () => {
  await navigator.clipboard.writeText(els.lanIndiaUrlInput.value);
  els.copyLanIndiaBtn.textContent = '✓ Copied';
  setTimeout(() => (els.copyLanIndiaBtn.textContent = 'Copy'), 1500);
};

els.sourcesBtn.onclick = () => els.sourcesModal.classList.remove('hidden');
els.closeSourcesBtn.onclick = () => els.sourcesModal.classList.add('hidden');

els.addSourceForm.onsubmit = async (e) => {
  e.preventDefault();
  const name = els.customSourceName.value.trim();
  const url = els.customSourceUrl.value.trim();
  const res = await fetch('/api/sources/add', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, url }),
  });
  const data = await res.json();
  if (!res.ok) {
    alert(data.error || 'Failed to load M3U source');
    return;
  }
  els.customSourceName.value = '';
  els.customSourceUrl.value = '';
  await fetchMeta();
  await fetchChannels(true);
};

els.refreshCacheBtn.onclick = async () => {
  els.refreshCacheBtn.disabled = true;
  els.refreshCacheBtn.textContent = 'Refreshing...';
  await fetch('/api/refresh', { method: 'POST' });
  await fetchMeta();
  await fetchChannels(true);
  els.refreshCacheBtn.disabled = false;
  els.refreshCacheBtn.textContent = '🔄 Force Refresh All';
};

// ============================================================================
// Subtitle Generator & Auto-Subtitle Audio Engine
// ============================================================================
const subState = {
  mode: 'off', // 'off' | 'whisper' | 'speech' | 'hls'
  language: 'auto',
  translate: false,
  aiDub: false,
  modelId: 'onnx-community/whisper-base',
  cues: [], // { startTime, endTime, text }
  worker: null,
  audioCtx: null,
  sourceNode: null,
  processorNode: null,
  pcmBuffer: [],
  pcmSamples: 0,
  silenceSamples: 0,
  chunkStartSec: 0,
  recognition: null,
  hideTimer: null,
};

const SPEECH_LANG_CODES = {
  auto: 'en-US',
  english: 'en-US',
  hindi: 'hi-IN',
  spanish: 'es-ES',
  french: 'fr-FR',
  arabic: 'ar-SA',
  japanese: 'ja-JP',
  german: 'de-DE',
};

function formatSrtTime(sec) {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const secs = Math.floor(s % 60);
  const ms = Math.floor((s % 1) * 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

function formatVttTime(sec) {
  return formatSrtTime(sec).replace(',', '.');
}

function showOverlaySubtitle(text, durationMs = 4500) {
  if (!text) {
    els.subtitleOverlay.classList.add('hidden');
    els.subtitleOverlay.textContent = '';
    return;
  }
  els.subtitleOverlay.textContent = text;
  els.subtitleOverlay.classList.remove('hidden');
  clearTimeout(subState.hideTimer);
  subState.hideTimer = setTimeout(() => {
    els.subtitleOverlay.classList.add('hidden');
  }, durationMs);
}

function speakDubbedCue(text) {
  if (!subState.aiDub || !window.speechSynthesis || !text) return;
  try {
    // Keep dubbing synced to live TV by dropping backlog if >1 queued
    if (speechSynthesis.pending) speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const targetLang = subState.translate ? 'en-US' : (SPEECH_LANG_CODES[subState.language] || 'en-US');
    utter.lang = targetLang;
    utter.rate = 1.08;
    const voices = speechSynthesis.getVoices();
    const matchVoice = voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.slice(0, 2).toLowerCase()));
    if (matchVoice) utter.voice = matchVoice;
    utter.onstart = () => {
      if (!els.mainVideo.muted) els.mainVideo.volume = 0.18;
    };
    utter.onend = () => {
      els.mainVideo.volume = 1.0;
    };
    utter.onerror = () => {
      els.mainVideo.volume = 1.0;
    };
    speechSynthesis.speak(utter);
  } catch {}
}

function addSubtitleCue(startTime, endTime, text) {
  const clean = text.trim();
  if (!clean) return;
  subState.cues.push({ startTime, endTime, text: clean });
  if (subState.cues.length > 500) subState.cues.shift();
  showOverlaySubtitle(clean, 4800);
  speakDubbedCue(clean);
  renderTranscriptList();
}

function renderTranscriptList() {
  if (subState.cues.length === 0) {
    els.transcriptList.innerHTML =
      '<div class="muted">Enable <b>CC: AI Audio (Auto)</b> or load an <code>.srt</code> / <code>.vtt</code> file to generate live subtitles and timestamps.</div>';
    return;
  }
  els.transcriptList.innerHTML = '';
  subState.cues.slice(-100).forEach((cue, idx) => {
    const row = document.createElement('div');
    row.className = 'cue-row';
    const timeEl = document.createElement('span');
    timeEl.className = 'cue-time';
    timeEl.textContent = `${formatVttTime(cue.startTime)} → ${formatVttTime(cue.endTime)}`;

    const textEl = document.createElement('div');
    textEl.className = 'cue-text';
    textEl.contentEditable = 'true';
    textEl.textContent = cue.text;
    textEl.oninput = () => {
      cue.text = textEl.textContent;
    };

    row.appendChild(timeEl);
    row.appendChild(textEl);
    els.transcriptList.appendChild(row);
    if (idx === subState.cues.slice(-100).length - 1) {
      row.scrollIntoView({ block: 'nearest' });
    }
  });
}

function downsampleTo16k(float32, inputRate) {
  if (inputRate === 16000) return float32;
  const ratio = inputRate / 16000;
  const outLen = Math.floor(float32.length / ratio);
  const out = new Float32Array(outLen);
  // Box-averaged resampling to prevent aliasing distortion
  for (let i = 0; i < outLen; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(float32.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) sum += float32[j];
    out[i] = end > start ? sum / (end - start) : float32[start];
  }
  return out;
}

function ensureWhisperWorker() {
  if (subState.worker) return subState.worker;
  subState.worker = new Worker('/subtitle-worker.js', { type: 'module' });
  subState.worker.onmessage = (e) => {
    const msg = e.data || {};
    if (msg.type === 'status') {
      els.subtitleStatusBadge.textContent = msg.message;
    } else if (msg.type === 'cue') {
      addSubtitleCue(msg.startTime, msg.endTime, msg.text);
    }
  };
  subState.worker.postMessage({ type: 'init', modelId: subState.modelId });
  return subState.worker;
}

function startWhisperAudioCapture() {
  ensureWhisperWorker();
  if (!subState.audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    subState.audioCtx = new AudioCtx();
    subState.sourceNode = subState.audioCtx.createMediaElementSource(els.mainVideo);
    subState.sourceNode.connect(subState.audioCtx.destination);
  }
  if (subState.audioCtx.state === 'suspended') {
    subState.audioCtx.resume().catch(() => {});
  }

  if (!subState.processorNode) {
    subState.processorNode = subState.audioCtx.createScriptProcessor(4096, 1, 1);
    subState.sourceNode.connect(subState.processorNode);
    subState.processorNode.connect(subState.audioCtx.destination);
  }

  subState.pcmBuffer = [];
  subState.pcmSamples = 0;
  subState.silenceSamples = 0;
  subState.chunkStartSec = els.mainVideo.currentTime || 0;

  const minSamples = 16000 * 1.8; // 1.8s minimum phrase
  const maxSamples = 16000 * 5.2; // 5.2s hard cap
  const pauseSilenceSamples = 16000 * 0.45; // 450ms natural pause triggers flush

  const flushSpeechBuffer = () => {
    if (subState.pcmSamples < 16000 * 0.8) {
      subState.pcmBuffer = [];
      subState.pcmSamples = 0;
      subState.silenceSamples = 0;
      return;
    }
    const merged = new Float32Array(subState.pcmSamples);
    let offset = 0;
    let energy = 0;
    for (const chunk of subState.pcmBuffer) {
      merged.set(chunk, offset);
      for (let i = 0; i < chunk.length; i++) energy += chunk[i] * chunk[i];
      offset += chunk.length;
    }
    const rms = Math.sqrt(energy / merged.length);
    const startTime = subState.chunkStartSec;
    const endTime = els.mainVideo.currentTime || startTime + merged.length / 16000;
    subState.pcmBuffer = [];
    subState.pcmSamples = 0;
    subState.silenceSamples = 0;
    subState.chunkStartSec = endTime;

    if (rms > 0.006 && subState.worker) {
      subState.worker.postMessage(
        {
          type: 'transcribe',
          audio: merged,
          language: subState.language,
          translate: subState.translate,
          modelId: subState.modelId,
          startTime,
          endTime,
        },
        [merged.buffer]
      );
    }
  };

  subState.processorNode.onaudioprocess = (ev) => {
    if (subState.mode !== 'whisper' || els.mainVideo.paused) return;
    const input = ev.inputBuffer.getChannelData(0);
    const down = downsampleTo16k(input, subState.audioCtx.sampleRate);

    let frameEnergy = 0;
    for (let i = 0; i < down.length; i++) frameEnergy += down[i] * down[i];
    const frameRms = Math.sqrt(frameEnergy / down.length);

    if (subState.pcmSamples === 0 && frameRms < 0.007) {
      // Skip leading silence
      subState.chunkStartSec = els.mainVideo.currentTime || subState.chunkStartSec;
      return;
    }

    subState.pcmBuffer.push(down);
    subState.pcmSamples += down.length;

    if (frameRms < 0.006) subState.silenceSamples += down.length;
    else subState.silenceSamples = 0;

    if (
      subState.pcmSamples >= maxSamples ||
      (subState.pcmSamples >= minSamples && subState.silenceSamples >= pauseSilenceSamples)
    ) {
      flushSpeechBuffer();
    }
  };
}

function stopSubtitles() {
  if (subState.processorNode) {
    subState.processorNode.onaudioprocess = null;
  }
  if (subState.recognition) {
    try {
      subState.recognition.stop();
    } catch {}
    subState.recognition = null;
  }
  if (state.hlsInstance) {
    state.hlsInstance.subtitleDisplay = false;
    state.hlsInstance.subtitleTrack = -1;
  }
  if (window.speechSynthesis) speechSynthesis.cancel();
  els.mainVideo.volume = 1.0;
  showOverlaySubtitle('');
  els.subtitleStatusBadge.textContent = 'Idle';
}

function applySubtitleMode() {
  stopSubtitles();
  subState.mode = els.subtitleModeSelect.value;
  els.subtitleLangSelect.classList.toggle('hidden', subState.mode !== 'whisper' && subState.mode !== 'speech');
  els.translateSubWrap.classList.toggle('hidden', subState.mode !== 'whisper');
  els.aiDubWrap.classList.toggle('hidden', subState.mode !== 'whisper' && subState.mode !== 'speech');
  els.subtitleModelSelect.classList.toggle('hidden', subState.mode !== 'whisper');

  if (subState.mode === 'off') return;

  if (subState.mode === 'whisper') {
    els.subtitlePanel?.classList?.remove('hidden');
    // Ensure stream is proxied so AudioContext can read CORS-safe audio
    if (state.currentChannel && state.proxyMode === 'auto' && !state.currentChannel.url.startsWith('http://')) {
      els.proxyModeSelect.value = 'proxy';
      state.proxyMode = 'proxy';
      playChannel(state.currentChannel, state.currentServerIdx);
    }
    startWhisperAudioCapture();
    els.subtitleStatusBadge.textContent = 'AI Audio Listening...';
  } else if (subState.mode === 'speech') {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      els.subtitleStatusBadge.textContent = 'Browser Speech API not supported';
      return;
    }
    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = SPEECH_LANG_CODES[subState.language] || 'en-US';
    rec.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const txt = res[0]?.transcript?.trim();
        if (!txt) continue;
        if (res.isFinal) {
          const t = els.mainVideo.currentTime || 0;
          addSubtitleCue(Math.max(0, t - 2.5), t, txt);
        } else {
          showOverlaySubtitle(txt, 2500);
        }
      }
    };
    rec.onerror = (e) => {
      els.subtitleStatusBadge.textContent = `Speech error: ${e.error}`;
    };
    rec.start();
    subState.recognition = rec;
    els.subtitleStatusBadge.textContent = 'Listening (Browser Speech)...';
  } else if (subState.mode === 'hls') {
    if (state.hlsInstance && state.hlsInstance.subtitleTracks?.length > 0) {
      state.hlsInstance.subtitleTrack = 0;
      state.hlsInstance.subtitleDisplay = true;
      els.subtitleStatusBadge.textContent = `Embedded CC (${state.hlsInstance.subtitleTracks[0].name || 'Track 1'})`;
    } else {
      els.subtitleStatusBadge.textContent = 'No embedded CC in this stream (use AI Audio)';
    }
  }
}

function parseSrtOrVtt(text) {
  const cues = [];
  const blocks = text.replace(/\r/g, '').replace(/^WEBVTT[^\n]*\n+/, '').split(/\n\n+/);
  const toSec = (ts) => {
    const parts = ts.trim().replace(',', '.').split(':').map(Number);
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return 0;
  };
  for (const b of blocks) {
    const lines = b.split('\n').filter(Boolean);
    const arrowIdx = lines.findIndex((l) => l.includes('-->'));
    if (arrowIdx === -1) continue;
    const [s, e] = lines[arrowIdx].split('-->');
    const body = lines.slice(arrowIdx + 1).join(' ').trim();
    if (body) cues.push({ startTime: toSec(s), endTime: toSec(e), text: body });
  }
  return cues;
}

els.subtitleModeSelect.onchange = applySubtitleMode;
els.subtitleLangSelect.onchange = () => {
  subState.language = els.subtitleLangSelect.value;
  if (subState.mode === 'speech') applySubtitleMode();
};
els.translateSubCheckbox.onchange = () => {
  subState.translate = els.translateSubCheckbox.checked;
};
els.aiDubCheckbox.onchange = () => {
  subState.aiDub = els.aiDubCheckbox.checked;
  if (!subState.aiDub && window.speechSynthesis) {
    speechSynthesis.cancel();
    els.mainVideo.volume = 1.0;
  }
};
els.subtitleModelSelect.onchange = () => {
  subState.modelId = els.subtitleModelSelect.value;
  if (subState.worker) {
    subState.worker.postMessage({ type: 'init', modelId: subState.modelId });
  }
};
els.transcriptToggleBtn.onclick = () => els.transcriptPanel.classList.toggle('hidden');
els.clearSubtitlesBtn.onclick = () => {
  subState.cues = [];
  showOverlaySubtitle('');
  renderTranscriptList();
};
els.exportSrtBtn.onclick = () => {
  if (subState.cues.length === 0) return;
  const srt = subState.cues
    .map((c, i) => `${i + 1}\n${formatSrtTime(c.startTime)} --> ${formatSrtTime(c.endTime)}\n${c.text}\n`)
    .join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([srt], { type: 'text/plain' }));
  a.download = `${(state.currentChannel?.name || 'subtitles').replace(/[^a-z0-9]/gi, '_')}.srt`;
  a.click();
};
els.exportVttBtn.onclick = () => {
  if (subState.cues.length === 0) return;
  const vtt =
    'WEBVTT\n\n' +
    subState.cues
      .map((c) => `${formatVttTime(c.startTime)} --> ${formatVttTime(c.endTime)}\n${c.text}\n`)
      .join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));
  a.download = `${(state.currentChannel?.name || 'subtitles').replace(/[^a-z0-9]/gi, '_')}.vtt`;
  a.click();
};
els.uploadSubtitleInput.onchange = async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const txt = await file.text();
  subState.cues = parseSrtOrVtt(txt);
  renderTranscriptList();
  els.transcriptPanel.classList.remove('hidden');
  els.subtitleStatusBadge.textContent = `Loaded ${subState.cues.length} cues`;
};

els.mainVideo.addEventListener('timeupdate', () => {
  if (subState.mode === 'off' && subState.cues.length === 0) return;
  if (subState.mode === 'whisper' || subState.mode === 'speech') return;
  const t = els.mainVideo.currentTime;
  const match = subState.cues.find((c) => t >= c.startTime && t <= c.endTime);
  if (match) showOverlaySubtitle(match.text, 2000);
});

// Init
saveFavorites();
renderCollections();
renderRecentHistory();
async function initializeApp() {
  await fetchMeta();
  await fetchChannels(true);

  const channelId = new URLSearchParams(location.search).get('channel');
  if (!channelId) return;

  let channel = state.channels.find((item) => item.id === channelId);
  if (!channel) {
    const params = new URLSearchParams({ ids: channelId, limit: '1' });
    const res = await fetch(`/api/channels?${params.toString()}`);
    const data = await res.json();
    channel = data.items?.[0];
  }
  if (channel) playChannel(channel);
}

initializeApp();
