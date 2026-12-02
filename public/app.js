const state = {
  meta: null,
  selectedCountries: new Set(),
  selectedGroups: new Set(),
  searchChips: [],
  hasLogoOnly: false,
  multiServerOnly: false,
  liveOnly: false,
  favoritesOnly: false,
  favorites: new Set(JSON.parse(localStorage.getItem('iptv_favorites') || '[]')),
  collections: JSON.parse(localStorage.getItem('iptv_collections') || '{}'),
  activeCollection: '',
  selectedChannels: new Map(), // id -> channel
  healthMap: {}, // id -> { live, latencyMs }
  prewarmedServers: {}, // id -> { workingIndex, latencyMs }
  epgReminders: JSON.parse(localStorage.getItem('iptv_epg_reminders') || '[]'),
  recentHistory: JSON.parse(localStorage.getItem('iptv_recent') || '[]'),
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
  proxyMode: 'auto', // 'auto' | 'proxy' | 'direct'
  hindiDubEnabled: false,
};

const els = {
  sidebar: document.getElementById('sidebar'),
  mobileFiltersToggle: document.getElementById('mobileFiltersToggle'),
  statusText: document.getElementById('statusText'),
  searchInput: document.getElementById('searchInput'),
  searchChips: document.getElementById('searchChips'),
  searchSuggestions: document.getElementById('searchSuggestions'),
  clearSearchBtn: document.getElementById('clearSearchBtn'),
  popularCountries: document.getElementById('popularCountries'),
  countrySearchInput: document.getElementById('countrySearchInput'),
  countryList: document.getElementById('countryList'),
  clearCountriesBtn: document.getElementById('clearCountriesBtn'),
  groupList: document.getElementById('groupList'),
  clearGroupsBtn: document.getElementById('clearGroupsBtn'),
  favoritesOnlyCheckbox: document.getElementById('favoritesOnlyCheckbox'),
  favCountBadge: document.getElementById('favCountBadge'),
  playerDock: document.getElementById('playerDock'),
  epgGuideBtn: document.getElementById('epgGuideBtn'),
  epgDrawer: document.getElementById('epgDrawer'),
  epgDrawerTitle: document.getElementById('epgDrawerTitle'),
  epgDrawerList: document.getElementById('epgDrawerList'),
  closeEpgBtn: document.getElementById('closeEpgBtn'),
  featuredBanner: document.getElementById('featuredBanner'),
  featuredLogo: document.getElementById('featuredLogo'),
  featuredLogoFallback: document.getElementById('featuredLogoFallback'),
  featuredName: document.getElementById('featuredName'),
  featuredEpg: document.getElementById('featuredEpg'),
  featuredProgressWrap: document.getElementById('featuredProgressWrap'),
  featuredProgressFill: document.getElementById('featuredProgressFill'),
  featuredWatchBtn: document.getElementById('featuredWatchBtn'),
  featuredNextBtn: document.getElementById('featuredNextBtn'),
  recentHistoryWrap: document.getElementById('recentHistoryWrap'),
  recentHistoryList: document.getElementById('recentHistoryList'),
  presetsBar: document.getElementById('presetsBar'),
  activeFilterChips: document.getElementById('activeFilterChips'),
  scanLiveBtn: document.getElementById('scanLiveBtn'),
  liveOnlyCheckbox: document.getElementById('liveOnlyCheckbox'),
  multiServerCheckbox: document.getElementById('multiServerCheckbox'),
  hasLogoCheckbox: document.getElementById('hasLogoCheckbox'),
  collectionsList: document.getElementById('collectionsList'),
  newCollectionBtn: document.getElementById('newCollectionBtn'),
  viewModeBtn: document.getElementById('viewModeBtn'),
  resultsInfo: document.getElementById('resultsInfo'),
  channelGrid: document.getElementById('channelGrid'),
  loadMoreBtn: document.getElementById('loadMoreBtn'),
  videoStage: document.getElementById('videoStage'),
  mainVideo: document.getElementById('mainVideo'),
  dvrSeekSlider: document.getElementById('dvrSeekSlider'),
  cpPlayBtn: document.getElementById('cpPlayBtn'),
  cpMuteBtn: document.getElementById('cpMuteBtn'),
  cpVolumeSlider: document.getElementById('cpVolumeSlider'),
  cpLiveBtn: document.getElementById('cpLiveBtn'),
  cpTimeLabel: document.getElementById('cpTimeLabel'),
  cpFsBtn: document.getElementById('cpFsBtn'),
  playerPlaceholder: document.getElementById('playerPlaceholder'),
  playerStatusOverlay: document.getElementById('playerStatusOverlay'),
  npLogo: document.getElementById('npLogo'),
  npTitle: document.getElementById('npTitle'),
  streamStatsPill: document.getElementById('streamStatsPill'),
  npMeta: document.getElementById('npMeta'),
  prevChBtn: document.getElementById('prevChBtn'),
  nextChBtn: document.getElementById('nextChBtn'),
  serverSelect: document.getElementById('serverSelect'),
  nextServerBtn: document.getElementById('nextServerBtn'),
  qualitySelect: document.getElementById('qualitySelect'),
  audioTrackSelect: document.getElementById('audioTrackSelect'),
  proxyModeSelect: document.getElementById('proxyModeSelect'),
  pipBtn: document.getElementById('pipBtn'),
  hindiDubBtn: document.getElementById('hindiDubBtn'),
  dubCaptionOverlay: document.getElementById('dubCaptionOverlay'),
  theaterBtn: document.getElementById('theaterBtn'),
  copyChannelLinkBtn: document.getElementById('copyChannelLinkBtn'),
  tvOsd: document.getElementById('tvOsd'),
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
  if (els.favCountBadge) els.favCountBadge.textContent = String(state.favorites.size);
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

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function setPlayerOverlay(msg, actionButtons = []) {
  if (!msg) {
    els.playerStatusOverlay.classList.add('hidden');
    els.playerStatusOverlay.innerHTML = '';
    return;
  }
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

function shouldPreferHindiAudio(ch) {
  if (!ch) return false;
  if (/\benglish\b/i.test(ch.name || '')) return false;
  if (/\bhindi\b/i.test(ch.name || '')) return true;
  return ch.countryCode === 'IN';
}

function populateHlsTracks(hls, ch = null) {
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
    let hindiIdx = -1;
    hls.audioTracks.forEach((tr, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      opt.textContent = `🔊 ${tr.name || tr.lang || 'Track ' + (idx + 1)}`;
      if (/^(hi|hin|hindi)/i.test(tr.lang || '') || /hindi/i.test(tr.name || '')) {
        hindiIdx = idx;
      }
      if (idx === hls.audioTrack) opt.selected = true;
      els.audioTrackSelect.appendChild(opt);
    });
    if ((state.hindiDubEnabled || shouldPreferHindiAudio(ch)) && hindiIdx !== -1 && hls.audioTrack !== hindiIdx) {
      hls.audioTrack = hindiIdx;
      els.audioTrackSelect.value = String(hindiIdx);
    }
    els.audioTrackSelect.classList.remove('hidden');
  }
}

function attachStream(videoEl, ch, mode, onFail, isMainPlayer = false, onManifestReady = null) {
  const isDash = ch.manifestType === 'mpd' || /\.mpd(\?|$)/i.test(ch.url);
  if (isDash && window.shaka && shaka.Player.isBrowserSupported()) {
    const player = new shaka.Player();
    if (isMainPlayer) state.shakaInstance = player;
    shakaDestroyPromise
      .then(() => {
        if (isMainPlayer && state.shakaInstance !== player) {
          player.destroy().catch(() => {});
          return null;
        }
        return player.attach(videoEl);
      })
      .then(async (attached) => {
        if (attached === null || (isMainPlayer && state.shakaInstance !== player)) return;
        try {
          player.getNetworkingEngine().registerRequestFilter((_, request) => {
            if (request.uris && request.uris.length > 0) {
              const u = request.uris[0];
              if (/^https?:\/\//i.test(u) && !u.startsWith('/api/proxy') && !u.startsWith(location.origin + '/api/proxy')) {
                request.uris[0] = buildProxyUrl(ch, u);
              }
            }
          });
          const shakaCfg = {};
          if (ch.clearKeys) shakaCfg.drm = { clearKeys: ch.clearKeys };
          if (shouldPreferHindiAudio(ch)) shakaCfg.preferredAudioLanguage = 'hi';
          if (Object.keys(shakaCfg).length > 0) player.configure(shakaCfg);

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
            let activeLang = tracks.find((t) => t.active)?.language || langs[0] || '';
            if (shouldPreferHindiAudio(ch)) {
              const hiLang = langs.find((l) => /^(hi|hin|hindi)/i.test(l));
              if (hiLang && activeLang !== hiLang) {
                player.selectAudioLanguage(hiLang);
                activeLang = hiLang;
              }
            }
            if (langs.length > 1) {
              els.audioTrackSelect.innerHTML = '';
              langs.forEach((l) => {
                const opt = document.createElement('option');
                opt.value = l;
                opt.textContent = `🔊 ${l.toUpperCase()}`;
                if (l === activeLang) opt.selected = true;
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
      })
      .catch(() => {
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
      if (isMainPlayer) populateHlsTracks(hls, ch);
      videoEl.play().catch(() => {});
    });
    hls.on(Hls.Events.FRAG_LOADED, () => {
      if (onManifestReady) onManifestReady();
    });
    hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
      if (isMainPlayer) populateHlsTracks(hls, ch);
    });
    if (isMainPlayer) {
      hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, (_, data) => {
        if (state.hindiDubEnabled && data?.subtitleTracks?.length > 0 && hls.subtitleTrack === -1) {
          hls.subtitleTrack = 0;
          attachTextTrackDubbing();
        }
      });
      hls.on(Hls.Events.CUES_PARSED, (_, data) => {
        if (!state.hindiDubEnabled || !data?.cues?.length) return;
        const txt = data.cues.map((c) => c.text || '').join(' ').trim();
        if (txt) {
          dubLastEmbeddedCueAt = Date.now();
          translateAndDubToHindi(txt);
        }
      });
    }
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
  state.recentHistory = [entry, ...state.recentHistory.filter((x) => x.id !== ch.id)].slice(0, 10);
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
    btn.innerHTML = `${ch.logo ? `<img src="${escapeHtml(logoProxyUrl(ch.logo))}" alt="" onerror="this.remove()" />` : ''}<span>${escapeHtml(ch.name)}</span>`;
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
        setPlayerOverlay(`⚡ Switched to live mirror: ${mCh.name} (${data.mirror.latencyMs}ms)`);
        playChannel(mCh, data.mirror.workingIndex || 0, zapOnFail, true);
        return;
      }
    } catch {}
  }

  if (zapOnFail > 0 && zapOnFail < 5) {
    setPlayerOverlay(`${ch.name} offline — skipping to next channel...`);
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
  setPlayerOverlay(`Could not start ${ch.name} after trying ${servers.length} server(s).`, actions);
}

function playServerAt(ch, serverIdx, sessionId, probeLatencyMs = null, zapOnFail = 0, mirrorAttempted = false) {
  if (sessionId !== state.playSessionId) return;
  const servers =
    ch.servers && ch.servers.length > 0
      ? ch.servers
      : [
          {
            url: ch.url,
            sourceName: ch.sourceName,
            userAgent: ch.userAgent,
            referrer: ch.referrer,
            cookie: ch.cookie || '',
            manifestType: ch.manifestType || 'hls',
            clearKeys: ch.clearKeys || null,
          },
        ];

  const idx = Math.max(0, Math.min(serverIdx, servers.length - 1));
  const srv = servers[idx];
  state.currentServerIdx = idx;
  populateServerSelect(ch, idx);

  const srvTag = servers.length > 1 ? `Server ${idx + 1}/${servers.length} (${srv.sourceName})` : srv.sourceName;
  const latTag = probeLatencyMs ? ` • ⚡ ${probeLatencyMs}ms` : '';
  const epgTag = ch.epg?.now ? ` • On Now: ${ch.epg.now}` : '';
  els.npMeta.textContent = `🇮🇳 India • ${ch.group} • ${srvTag}${latTag}${epgTag}`;

  destroyMainHls();
  setPlayerOverlay(`Connecting to ${ch.name} (${srvTag})...`);

  const activeCh = {
    ...ch,
    url: srv.url,
    userAgent: srv.userAgent,
    referrer: srv.referrer,
    cookie: srv.cookie || '',
    manifestType: srv.manifestType || ch.manifestType || 'hls',
    clearKeys: srv.clearKeys || ch.clearKeys || null,
  };

  let manifestConfirmed = false;
  let handledFailure = false;

  const advanceOrFail = () => {
    if (handledFailure || sessionId !== state.playSessionId) return;
    handledFailure = true;
    fetch('/api/report-dead', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: srv.url }),
    }).catch(() => {});
    destroyMainHls();
    if (idx + 1 < servers.length) {
      playServerAt(ch, idx + 1, sessionId, null, zapOnFail, mirrorAttempted);
    } else {
      handleAllServersFailed(ch, servers, sessionId, zapOnFail, mirrorAttempted);
    }
  };

  const markHealthy = () => {
    manifestConfirmed = true;
    if (state.stallTimer) {
      clearTimeout(state.stallTimer);
      state.stallTimer = null;
    }
    setPlayerOverlay('');
    state.healthMap[ch.id] = { live: true, latencyMs: probeLatencyMs || 200 };
    fetch('/api/report-ok', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: srv.url, latencyMs: probeLatencyMs || 200 }),
    }).catch(() => {});
    if (state.hindiDubEnabled) {
      trySelectNativeHindiTrack();
    }
    updateStreamStats();
  };

  const effectiveMode = state.proxyMode;
  const startPlayback = (mode) => {
    if (sessionId !== state.playSessionId) return;
    destroyMainHls();
    manifestConfirmed = false;
    state.stallTimer = setTimeout(() => {
      if (!manifestConfirmed && sessionId === state.playSessionId) {
        if (mode === 'direct' && effectiveMode === 'auto') {
          startPlayback('proxy');
        } else {
          advanceOrFail();
        }
      }
    }, mode === 'direct' ? 4500 : 7500);

    state.hlsInstance = attachStream(
      els.mainVideo,
      activeCh,
      mode,
      (usedProxy) => {
        if (sessionId !== state.playSessionId) return;
        if (!usedProxy && effectiveMode === 'auto') {
          setPlayerOverlay(`Retrying ${ch.name} via proxy...`);
          startPlayback('proxy');
        } else {
          advanceOrFail();
        }
      },
      true,
      markHealthy
    );
  };

  const initialMode = effectiveMode;
  startPlayback(initialMode);
}

let osdTimer = null;
function showTvOsd(ch) {
  const srvCount = ch.servers ? ch.servers.length : 1;
  els.tvOsd.innerHTML = `
    ${ch.logo ? `<img src="${escapeHtml(logoProxyUrl(ch.logo))}" alt="" onerror="this.remove()" />` : ''}
    <div>
      <div class="tv-osd-name">${ch.countryFlag || '🌐'} ${escapeHtml(ch.name)}</div>
      <div class="tv-osd-sub">${escapeHtml(ch.group)} • ${srvCount} server(s)</div>
    </div>
  `;
  els.tvOsd.classList.remove('hidden');
  clearTimeout(osdTimer);
  osdTimer = setTimeout(() => els.tvOsd.classList.add('hidden'), 2600);
}

async function playChannel(ch, forcedServerIdx = null, zapOnFail = 0, mirrorAttempted = false) {
  const sessionId = ++state.playSessionId;
  state.currentChannel = ch;
  els.playerPlaceholder.classList.add('hidden');
  els.npTitle.textContent = ch.name;
  els.copyChannelLinkBtn.disabled = false;
  els.pipBtn.disabled = false;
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

  els.featuredBanner?.classList.add('hidden');
  renderEpgDrawer(ch);
  renderChannelsGrid(false);

  const servers = ch.servers && ch.servers.length > 0 ? ch.servers : [];
  if (forcedServerIdx !== null) {
    playServerAt(ch, forcedServerIdx, sessionId, null, zapOnFail, mirrorAttempted);
    scheduleNeighborWarmup(ch);
    return;
  }

  const prewarmed = state.prewarmedServers[ch.id];
  if (prewarmed && typeof prewarmed.workingIndex === 'number') {
    playServerAt(ch, prewarmed.workingIndex, sessionId, prewarmed.latencyMs || null, zapOnFail, mirrorAttempted);
    scheduleNeighborWarmup(ch);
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
      scheduleNeighborWarmup(ch);
      return;
    } catch {
      if (sessionId !== state.playSessionId) return;
    }
  }

  playServerAt(ch, 0, sessionId, null, zapOnFail, mirrorAttempted);
  scheduleNeighborWarmup(ch);
}

let warmupTimer = null;
function scheduleNeighborWarmup(currentCh) {
  clearTimeout(warmupTimer);
  warmupTimer = setTimeout(async () => {
    const idx = state.channels.findIndex((c) => c.id === currentCh.id);
    if (idx === -1 || state.channels.length < 2) return;
    const neighbors = [
      state.channels[(idx + 1) % state.channels.length],
      state.channels[(idx - 1 + state.channels.length) % state.channels.length],
    ].filter((n) => n && n.id !== currentCh.id && !state.prewarmedServers[n.id]);

    for (const n of neighbors) {
      const srvs = n.servers || [];
      if (srvs.length === 0) continue;
      try {
        const r = await fetch('/api/probe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ servers: srvs }),
        });
        const data = await r.json();
        state.prewarmedServers[n.id] = {
          workingIndex: data.workingIndex || 0,
          latencyMs: data.latencyMs || null,
        };
        if (data.latencyMs) {
          state.healthMap[n.id] = { live: true, latencyMs: data.latencyMs };
        }
      } catch {}
    }
  }, 1500);
}

function renderCategoryTabs() {
  if (!state.meta || !els.groupList) return;
  els.groupList.innerHTML = '';
  state.meta.groups.slice(0, 32).forEach((g) => {
    const btn = document.createElement('button');
    btn.className = `pill-btn ${state.selectedGroups.has(g.name) ? 'active' : ''}`;
    btn.textContent = `${g.name} (${g.count})`;
    btn.onclick = () => {
      if (state.selectedGroups.has(g.name)) state.selectedGroups.delete(g.name);
      else state.selectedGroups.add(g.name);
      renderCategoryTabs();
      fetchChannels(true);
    };
    els.groupList.appendChild(btn);
  });
}

function formatEpgTime(ms) {
  if (!ms) return '';
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function saveEpgReminders() {
  localStorage.setItem('iptv_epg_reminders', JSON.stringify(state.epgReminders));
}

function renderEpgDrawer(ch) {
  if (!els.epgGuideBtn || !els.epgDrawer || !els.epgDrawerList) return;
  const upcoming = ch?.epg?.upcoming;
  if (!upcoming || upcoming.length === 0) {
    els.epgGuideBtn.classList.add('hidden');
    els.epgDrawer.classList.add('hidden');
    return;
  }
  els.epgGuideBtn.classList.remove('hidden');
  els.epgDrawerTitle.textContent = `📺 ${ch.name} — On Now & Next`;
  els.epgDrawerList.innerHTML = '';
  upcoming.forEach((slot, idx) => {
    const isNow = idx === 0;
    const card = document.createElement('div');
    card.className = `epg-slot ${isNow ? 'is-now' : ''}`;
    const timeRange = `${formatEpgTime(slot.startMs)} – ${formatEpgTime(slot.endMs)}`;
    const badge = isNow ? '<span>● ON NOW</span>' : idx === 1 ? '<span>UP NEXT</span>' : '<span>LATER</span>';
    const bar = isNow && typeof ch.epg.progress === 'number'
      ? `<div class="epg-progress"><div class="epg-progress-fill" style="width:${ch.epg.progress}%"></div></div>`
      : '';
    card.innerHTML = `
      <div class="epg-slot-time"><span>${timeRange}</span>${badge}</div>
      <div class="epg-slot-title">${escapeHtml(slot.title)}</div>
      ${bar}
    `;
    if (!isNow && slot.startMs > Date.now()) {
      const remKey = `${ch.id}::${slot.startMs}`;
      const isSet = state.epgReminders.some((r) => r.key === remKey);
      const remBtn = document.createElement('button');
      remBtn.type = 'button';
      remBtn.className = `epg-remind-btn ${isSet ? 'active' : ''}`;
      remBtn.textContent = isSet ? '✓ Auto-Switch Set' : '🔔 Auto-Switch';
      remBtn.onclick = () => {
        const existingIdx = state.epgReminders.findIndex((r) => r.key === remKey);
        if (existingIdx !== -1) {
          state.epgReminders.splice(existingIdx, 1);
        } else {
          state.epgReminders.push({
            key: remKey,
            channelId: ch.id,
            channelName: ch.name,
            channel: { ...ch },
            title: slot.title,
            startMs: slot.startMs,
          });
        }
        saveEpgReminders();
        renderEpgDrawer(ch);
      };
      card.appendChild(remBtn);
    }
    els.epgDrawerList.appendChild(card);
  });
}

setInterval(() => {
  if (!state.epgReminders.length) return;
  const now = Date.now();
  const due = state.epgReminders.filter((r) => r.startMs <= now);
  if (due.length === 0) return;
  state.epgReminders = state.epgReminders.filter((r) => r.startMs > now);
  saveEpgReminders();
  const target = due[due.length - 1];
  if (target?.channel) {
    setPlayerOverlay(`🔔 Starting now: ${target.title} on ${target.channelName}`);
    playChannel(target.channel);
  }
}, 5000);

let featuredPool = [];
let featuredIdx = 0;

function renderFeaturedBanner() {
  if (!els.featuredBanner || state.currentChannel) return;
  featuredPool = state.channels.filter((c) => c.epg?.now || c.logo).slice(0, 12);
  if (featuredPool.length === 0) {
    els.featuredBanner.classList.add('hidden');
    return;
  }
  const ch = featuredPool[featuredIdx % featuredPool.length];
  els.featuredName.textContent = ch.name;
  if (ch.epg?.now) {
    const nextTxt = ch.epg.next ? ` • Next: ${ch.epg.next}` : '';
    els.featuredEpg.textContent = `On Now: ${ch.epg.now}${nextTxt}`;
    els.featuredProgressWrap.classList.remove('hidden');
    els.featuredProgressFill.style.width = `${ch.epg.progress || 0}%`;
  } else {
    els.featuredEpg.textContent = `${ch.group || 'Hindi Live TV'} • ${ch.servers?.length || 1} server(s)`;
    els.featuredProgressWrap.classList.add('hidden');
  }
  if (ch.logo) {
    els.featuredLogo.src = logoProxyUrl(ch.logo);
    els.featuredLogo.classList.remove('hidden');
    els.featuredLogoFallback.classList.add('hidden');
    els.featuredLogo.onerror = () => {
      els.featuredLogo.classList.add('hidden');
      els.featuredLogoFallback.textContent = getInitials(ch.name);
      els.featuredLogoFallback.classList.remove('hidden');
    };
  } else {
    els.featuredLogo.classList.add('hidden');
    els.featuredLogoFallback.textContent = getInitials(ch.name);
    els.featuredLogoFallback.classList.remove('hidden');
  }
  els.featuredWatchBtn.onclick = () => playChannel(ch);
  els.featuredBanner.classList.remove('hidden');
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
    const item = document.createElement('button');
    item.type = 'button';
    item.id = `search-suggestion-${index}`;
    item.className = 'search-suggestion';
    item.setAttribute('role', 'option');
    item.setAttribute('aria-selected', 'false');

    if (channel.logo) {
      const img = document.createElement('img');
      img.src = logoProxyUrl(channel.logo);
      img.alt = '';
      img.loading = 'lazy';
      img.onerror = () => {
        const ph = document.createElement('div');
        ph.className = 'search-suggestion-placeholder';
        ph.textContent = getInitials(channel.name);
        img.replaceWith(ph);
      };
      item.appendChild(img);
    } else {
      const ph = document.createElement('div');
      ph.className = 'search-suggestion-placeholder';
      ph.textContent = getInitials(channel.name);
      item.appendChild(ph);
    }

    const details = document.createElement('div');
    details.className = 'search-suggestion-details';

    const title = document.createElement('span');
    title.className = 'search-suggestion-name';
    title.textContent = channel.name;

    const meta = document.createElement('span');
    meta.className = 'search-suggestion-meta';
    const srvCount = channel.servers?.length || 1;
    meta.textContent = `${channel.group || 'Live TV'} • ${srvCount} server${srvCount > 1 ? 's' : ''}${channel.epg?.now ? ` • ▶ ${channel.epg.now}` : ''}`;

    details.append(title, meta);
    item.appendChild(details);
    item.addEventListener('pointerdown', (e) => e.preventDefault());
    item.addEventListener('click', () => selectSearchSuggestion(channel));
    els.searchSuggestions.appendChild(item);
  });

  els.searchSuggestions.classList.remove('hidden');
  els.searchInput.setAttribute('aria-expanded', 'true');
}

function selectSearchSuggestion(channel) {
  els.searchInput.value = channel.name;
  hideSearchSuggestions();
  renderSearchChips();
  fetchChannels(true);
  playChannel(channel);
}

const POPULAR_CODES = ['IN', 'US', 'GB', 'CA', 'AU'];

function toggleCountry(code) {
  if (state.selectedCountries.has(code)) state.selectedCountries.delete(code);
  else state.selectedCountries.add(code);
  renderSidebarCountries();
  fetchChannels(true);
}

function renderSidebarCountries() {
  if (!state.meta || !els.countryList || !els.popularCountries) return;
  const filter = (els.countrySearchInput?.value || '').trim().toLowerCase();
  const countries = state.meta.countries || [];

  els.popularCountries.innerHTML = '';
  POPULAR_CODES.forEach((code) => {
    const c = countries.find((x) => x.code === code);
    if (!c) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `pill-btn ${state.selectedCountries.has(code) ? 'active' : ''}`;
    btn.textContent = `${c.flag} ${c.code}`;
    btn.onclick = () => toggleCountry(code);
    els.popularCountries.appendChild(btn);
  });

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

function renderActiveFilterChips() {
  els.activeFilterChips.innerHTML = '';

  state.selectedCountries.forEach((code) => {
    const c = state.meta?.countries?.find((x) => x.code === code);
    const chip = document.createElement('span');
    chip.className = 'active-chip';
    chip.innerHTML = `${c ? c.flag + ' ' + escapeHtml(c.name) : escapeHtml(code)} <button>✕</button>`;
    chip.querySelector('button').onclick = () => toggleCountry(code);
    els.activeFilterChips.appendChild(chip);
  });

  state.selectedGroups.forEach((g) => {
    const chip = document.createElement('span');
    chip.className = 'active-chip';
    chip.innerHTML = `${escapeHtml(g)} <button>✕</button>`;
    chip.querySelector('button').onclick = () => {
      state.selectedGroups.delete(g);
      renderCategoryTabs();
      fetchChannels(true);
    };
    els.activeFilterChips.appendChild(chip);
  });

  if (state.favoritesOnly) {
    const chip = document.createElement('span');
    chip.className = 'active-chip';
    chip.innerHTML = `★ Favorites <button>✕</button>`;
    chip.querySelector('button').onclick = () => {
      state.favoritesOnly = false;
      if (els.favoritesOnlyCheckbox) els.favoritesOnlyCheckbox.checked = false;
      fetchChannels(true);
    };
    els.activeFilterChips.appendChild(chip);
  }

  state.searchChips.forEach((term, idx) => {
    const chip = document.createElement('span');
    chip.className = 'active-chip';
    chip.innerHTML = `🔍 ${escapeHtml(term)} <button>✕</button>`;
    chip.querySelector('button').onclick = () => {
      state.searchChips.splice(idx, 1);
      renderSearchChips();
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
      renderChannelsGrid(false);
    };

    const favBtn = document.createElement('button');
    favBtn.className = `card-pill-btn ${isFav ? 'fav-active' : ''}`;
    favBtn.textContent = isFav ? '★' : '☆';
    favBtn.title = isFav ? 'Remove from Favorites' : 'Add to Favorites';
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

    if (isPlaying) {
      const eq = document.createElement('div');
      eq.className = 'eq-bars';
      eq.title = 'Now Playing';
      eq.innerHTML = '<span></span><span></span><span></span>';
      thumb.appendChild(eq);
    }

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
    const epgProgress =
      typeof ch.epg?.progress === 'number'
        ? `<div class="epg-progress"><div class="epg-progress-fill" style="width:${ch.epg.progress}%"></div></div>`
        : '';
    const epgHtml = ch.epg?.now
      ? `<div class="card-epg" title="On Now: ${escapeHtml(ch.epg.now)}">▶ ${escapeHtml(ch.epg.now)}</div>${epgProgress}`
      : '';

    body.innerHTML = `
      <div class="card-title" title="${escapeHtml(ch.name)}">${escapeHtml(ch.name)}${qBadge}</div>
      ${epgHtml}
      <div class="card-meta">
        <span>${ch.countryFlag || '🌐'} ${escapeHtml(ch.countryCode || 'INTL')}${srvBadge}${hBadge}</span>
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

function showChannelSkeletons(count = 12) {
  if (!els.channelGrid) return;
  els.channelGrid.innerHTML = '';
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const sk = document.createElement('div');
    sk.className = 'skeleton-card';
    frag.appendChild(sk);
  }
  els.channelGrid.appendChild(frag);
}

async function fetchChannels(reset = true) {
  if (reset) {
    state.offset = 0;
    state.channels = [];
    showChannelSkeletons();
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
  data.items.forEach((item) => {
    if (item.health && !state.healthMap[item.id]) {
      state.healthMap[item.id] = item.health;
    }
  });
  state.totalMatched = data.total;
  state.channels = reset ? data.items : [...state.channels, ...data.items];
  state.offset = state.channels.length;

  renderActiveFilterChips();
  renderChannelsGrid(!reset);
  if (reset) renderFeaturedBanner();
  if (suggestionQuery === els.searchInput.value.trim()) {
    renderSearchSuggestions(data.items);
  }
}

async function fetchMeta() {
  const res = await fetch('/api/meta');
  state.meta = await res.json();
  const activeCount = state.meta.sources.filter((s) => s.enabled && !s.error).length;
  els.statusText.textContent = `${state.meta.totalChannels.toLocaleString()} channels • ${state.meta.countries.length} countries • ${activeCount} auto-sources`;
  els.sourcesBtn.textContent = `⚡ Sources (${activeCount})`;
  renderSidebarCountries();
  renderCategoryTabs();
  renderSourcesModal();
}

function renderSourcesModal() {
  if (!state.meta) return;
  els.sourcesList.innerHTML = '';
  state.meta.sources.forEach((src) => {
    const item = document.createElement('div');
    item.className = 'source-item';
    item.innerHTML = `
      <div class="source-item-info">
        <div class="source-item-name">${escapeHtml(src.name)}</div>
        <div class="source-item-url">${escapeHtml(src.url)}</div>
        <div class="source-item-meta">${src.error ? `⚠️ ${escapeHtml(src.error)}` : `${src.count} entries`}</div>
      </div>
      <div class="source-item-actions">
        <input type="checkbox" ${src.enabled ? 'checked' : ''} title="Enable/Disable" />
        ${src.builtin ? '' : '<button class="btn btn-sm btn-secondary">🗑</button>'}
      </div>
    `;
    const cb = item.querySelector('input[type="checkbox"]');
    cb.onchange = async () => {
      await fetch('/api/sources/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: src.id, enabled: cb.checked }),
      });
      await fetchMeta();
      await fetchChannels(true);
    };
    const delBtn = item.querySelector('button');
    if (delBtn) {
      delBtn.onclick = async () => {
        await fetch('/api/sources/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: src.id }),
        });
        await fetchMeta();
        await fetchChannels(true);
      };
    }
    els.sourcesList.appendChild(item);
  });
}

// Search events
let searchDebounce = null;
els.searchInput.addEventListener('input', () => {
  renderSearchChips();
  if (els.searchInput.value.trim().length < 2) {
    hideSearchSuggestions();
  }
  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(() => fetchChannels(true), 220);
});

els.searchInput.addEventListener('focus', () => {
  if (els.searchInput.value.trim().length >= 2) {
    renderSearchSuggestions(state.channels);
  }
});

els.searchInput.addEventListener('blur', () => {
  setTimeout(hideSearchSuggestions, 120);
});

els.searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown' && !els.searchSuggestions.classList.contains('hidden')) {
    e.preventDefault();
    setActiveSearchSuggestion(activeSearchSuggestion + 1);
    return;
  }
  if (e.key === 'ArrowUp' && !els.searchSuggestions.classList.contains('hidden')) {
    e.preventDefault();
    setActiveSearchSuggestion(activeSearchSuggestion <= 0 ? searchSuggestions.length - 1 : activeSearchSuggestion - 1);
    return;
  }
  if (e.key === 'Escape' && !els.searchSuggestions.classList.contains('hidden')) {
    e.preventDefault();
    hideSearchSuggestions();
    return;
  }
  if (e.key === 'Enter' && activeSearchSuggestion >= 0 && searchSuggestions[activeSearchSuggestion]) {
    e.preventDefault();
    selectSearchSuggestion(searchSuggestions[activeSearchSuggestion]);
    return;
  }
  if (e.key === 'Enter' || e.key === ',') {
    e.preventDefault();
    const val = els.searchInput.value.trim().replace(/,$/, '');
    if (val && !state.searchChips.includes(val)) {
      state.searchChips.push(val);
    }
    els.searchInput.value = '';
    hideSearchSuggestions();
    renderSearchChips();
    fetchChannels(true);
  } else if (e.key === 'Backspace' && els.searchInput.value === '' && state.searchChips.length > 0) {
    state.searchChips.pop();
    renderSearchChips();
    fetchChannels(true);
  }
});

els.clearSearchBtn.onclick = () => {
  state.searchChips = [];
  els.searchInput.value = '';
  hideSearchSuggestions();
  renderSearchChips();
  fetchChannels(true);
};

// Sidebar, Favorites, Featured Banner & EPG Drawer
els.clearGroupsBtn?.addEventListener('click', () => {
  state.selectedGroups.clear();
  renderCategoryTabs();
  fetchChannels(true);
});

els.favoritesOnlyCheckbox?.addEventListener('change', () => {
  state.favoritesOnly = els.favoritesOnlyCheckbox.checked;
  fetchChannels(true);
});

function syncMobileFiltersToggle() {
  if (!els.mobileFiltersToggle || !els.sidebar) return;
  const isOpen = els.sidebar.classList.contains('filters-open');
  els.mobileFiltersToggle.setAttribute('aria-expanded', String(isOpen));
  const stateLabel = els.mobileFiltersToggle.querySelector('.mobile-filters-toggle-state');
  if (stateLabel) stateLabel.textContent = isOpen ? 'Hide' : 'Show';
}

els.mobileFiltersToggle?.addEventListener('click', () => {
  els.sidebar?.classList.toggle('filters-open');
  syncMobileFiltersToggle();
});
syncMobileFiltersToggle();

els.featuredNextBtn?.addEventListener('click', () => {
  featuredIdx++;
  renderFeaturedBanner();
});

els.epgGuideBtn?.addEventListener('click', () => {
  els.epgDrawer?.classList.toggle('hidden');
});

els.closeEpgBtn?.addEventListener('click', () => {
  els.epgDrawer?.classList.add('hidden');
});

els.loadMoreBtn.onclick = () => fetchChannels(false);

// Live Channel Scanner, Filters & Watchlists
els.liveOnlyCheckbox?.addEventListener('change', () => {
  state.liveOnly = els.liveOnlyCheckbox.checked;
  renderChannelsGrid(false);
});

els.multiServerCheckbox?.addEventListener('change', () => {
  state.multiServerOnly = els.multiServerCheckbox.checked;
  fetchChannels(true);
});

els.hasLogoCheckbox?.addEventListener('change', () => {
  state.hasLogoOnly = els.hasLogoCheckbox.checked;
  fetchChannels(true);
});

function renderCollections() {
  if (!els.collectionsList) return;
  els.collectionsList.innerHTML = '';
  const names = Object.keys(state.collections);
  if (names.length === 0) {
    els.collectionsList.innerHTML = '<span class="muted" style="font-size:11px">Select channels &amp; click + New</span>';
    return;
  }
  names.forEach((name) => {
    const btn = document.createElement('button');
    btn.className = `pill-btn ${state.activeCollection === name ? 'active' : ''}`;
    btn.textContent = `${name} (${state.collections[name].length})`;
    btn.onclick = () => {
      state.activeCollection = state.activeCollection === name ? '' : name;
      renderCollections();
      fetchChannels(true);
    };
    btn.oncontextmenu = (e) => {
      e.preventDefault();
      if (confirm(`Delete watchlist "${name}"?`)) {
        delete state.collections[name];
        if (state.activeCollection === name) state.activeCollection = '';
        localStorage.setItem('iptv_collections', JSON.stringify(state.collections));
        renderCollections();
        fetchChannels(true);
      }
    };
    els.collectionsList.appendChild(btn);
  });
}

els.newCollectionBtn?.addEventListener('click', () => {
  if (state.selectedChannels.size === 0) {
    alert('Select 1 or more channels first using "+ Select" on channel cards.');
    return;
  }
  const name = prompt('Watchlist name (e.g. Weekend Sports, Hindi Movies):');
  if (!name || !name.trim()) return;
  state.collections[name.trim()] = [...state.selectedChannels.keys()];
  localStorage.setItem('iptv_collections', JSON.stringify(state.collections));
  state.activeCollection = name.trim();
  renderCollections();
  fetchChannels(true);
});

renderCollections();

els.scanLiveBtn?.addEventListener('click', async () => {
  if (!state.channels.length) return;
  els.scanLiveBtn.disabled = true;
  const targets = state.channels.slice(0, 60);
  let liveCount = 0;
  for (let i = 0; i < targets.length; i += 15) {
    const batch = targets.slice(i, i + 15);
    els.scanLiveBtn.textContent = `⏳ Scanning ${Math.min(i + 15, targets.length)}/${targets.length}...`;
    try {
      const res = await fetch('/api/probe-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channels: batch.map((c) => ({ id: c.id, servers: c.servers || [{ url: c.url }] })),
        }),
      });
      const data = await res.json();
      if (data.results) {
        Object.assign(state.healthMap, data.results);
      }
      renderChannelsGrid(false);
    } catch {}
  }
  liveCount = targets.filter((c) => state.healthMap[c.id]?.live).length;
  els.scanLiveBtn.textContent = `🩺 ${liveCount}/${targets.length} Live`;
  els.scanLiveBtn.disabled = false;
});

// Channel zapping
function zapChannel(delta, zapOnFail = 1) {
  if (state.channels.length === 0) return;
  let idx = state.channels.findIndex((c) => c.id === state.currentChannel?.id);
  if (idx === -1) idx = 0;
  else idx = (idx + delta + state.channels.length) % state.channels.length;
  playChannel(state.channels[idx], null, zapOnFail);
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

els.qualitySelect.onchange = () => {
  if (state.hlsInstance) {
    state.hlsInstance.currentLevel = Number(els.qualitySelect.value);
  } else if (state.shakaInstance) {
    const val = els.qualitySelect.value;
    if (val === 'auto') {
      state.shakaInstance.configure({ abr: { enabled: true } });
    } else {
      const targetH = Number(val);
      state.shakaInstance.configure({ abr: { enabled: false } });
      const tracks = state.shakaInstance.getVariantTracks().filter((t) => t.height === targetH);
      if (tracks.length > 0) state.shakaInstance.selectVariantTrack(tracks[0], true);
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

els.pipBtn.onclick = async () => {
  if (document.pictureInPictureElement) {
    await document.exitPictureInPicture().catch(() => {});
  } else if (els.mainVideo.requestPictureInPicture) {
    await els.mainVideo.requestPictureInPicture().catch(() => {});
  }
};

els.theaterBtn.onclick = () => {
  document.body.classList.toggle('theater-mode');
  els.theaterBtn.textContent = document.body.classList.contains('theater-mode') ? '⛶ Exit' : '⛶ Theater';
};

// Category Presets
const PRESET_GROUPS = {
  all: [],
  entertainment: ['Entertainment', 'General'],
  movies: ['Movies'],
  news: ['News'],
  sports: ['Sports'],
  kids: ['Kids', 'Animation'],
  music: ['Music'],
  documentary: ['Documentary', 'Science'],
};

els.countrySearchInput?.addEventListener('input', renderSidebarCountries);
els.clearCountriesBtn && (els.clearCountriesBtn.onclick = () => {
  state.selectedCountries.clear();
  renderSidebarCountries();
  fetchChannels(true);
});

els.presetsBar.querySelectorAll('.preset-btn').forEach((btn) => {
  btn.onclick = () => {
    els.presetsBar.querySelectorAll('.preset-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const p = btn.dataset.preset;
    if (p === 'india') {
      state.selectedCountries = new Set(['IN']);
      state.selectedGroups.clear();
    } else if (p === 'all') {
      state.selectedCountries.clear();
      state.selectedGroups.clear();
    } else {
      state.selectedGroups = new Set(PRESET_GROUPS[p] || []);
    }
    renderSidebarCountries();
    renderCategoryTabs();
    fetchChannels(true);
  };
});

// Keyboard shortcuts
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
    else (els.videoStage || els.mainVideo).requestFullscreen?.().catch(() => {});
  } else if (!typing && (e.key === 't' || e.key === 'T')) {
    els.theaterBtn?.click();
  } else if (!typing && (e.key === 'p' || e.key === 'P')) {
    els.pipBtn?.click();
  } else if (!typing && e.key === 'ArrowUp') {
    e.preventDefault();
    zapChannel(-1);
  } else if (!typing && e.key === 'ArrowDown') {
    e.preventDefault();
    zapChannel(1);
  }
});

// View Mode (Grid vs Compact)
let viewMode = localStorage.getItem('streampulse_view_mode') || 'grid';
function applyViewMode() {
  const isCompact = viewMode === 'compact';
  els.channelGrid?.classList.toggle('compact', isCompact);
  if (els.viewModeBtn) {
    els.viewModeBtn.textContent = isCompact ? '⊞ Grid' : '☰ Compact';
  }
}
applyViewMode();

els.viewModeBtn?.addEventListener('click', () => {
  viewMode = viewMode === 'grid' ? 'compact' : 'grid';
  localStorage.setItem('streampulse_view_mode', viewMode);
  applyViewMode();
});

// Live Stream Stats Pill
function updateStreamStats() {
  if (!els.streamStatsPill) return;
  const v = els.mainVideo;
  if (!state.currentChannel || !v || v.readyState < 2) {
    els.streamStatsPill.classList.add('hidden');
    return;
  }
  const parts = [];
  if (v.videoHeight) parts.push(`${v.videoHeight}p`);
  const srv = state.currentChannel.servers?.[state.currentServerIdx] || state.currentChannel;
  parts.push((srv.manifestType || 'hls').toUpperCase());
  if (state.hlsInstance && state.hlsInstance.currentLevel >= 0) {
    const lvl = state.hlsInstance.levels?.[state.hlsInstance.currentLevel];
    if (lvl?.bitrate) parts.push(`${(lvl.bitrate / 1e6).toFixed(1)} Mbps`);
  }
  els.streamStatsPill.textContent = parts.join(' • ');
  els.streamStatsPill.classList.remove('hidden');
}
els.mainVideo?.addEventListener('playing', updateStreamStats);
els.mainVideo?.addEventListener('resize', updateStreamStats);
setInterval(updateStreamStats, 4000);

// Custom In-Player Controls with Live-Edge DVR & Catch-Up
function syncCustomPlayerControls() {
  const v = els.mainVideo;
  if (!v) return;
  els.videoStage?.classList.toggle('paused', v.paused);
  if (els.cpPlayBtn) els.cpPlayBtn.textContent = v.paused ? '▶' : '⏸';
  if (els.cpMuteBtn) els.cpMuteBtn.textContent = v.muted || v.volume === 0 ? '🔇' : '🔊';
  if (els.cpVolumeSlider) els.cpVolumeSlider.value = v.muted ? '0' : String(v.volume);

  if (v.seekable && v.seekable.length > 0) {
    const start = v.seekable.start(0);
    const end = v.seekable.end(v.seekable.length - 1);
    const span = end - start;
    if (span > 12) {
      els.dvrSeekSlider?.classList.remove('hidden');
      const pct = Math.min(100, Math.max(0, ((v.currentTime - start) / span) * 100));
      if (els.dvrSeekSlider && document.activeElement !== els.dvrSeekSlider) {
        els.dvrSeekSlider.value = String(pct);
      }
      const behind = Math.max(0, Math.round(end - v.currentTime));
      const isAtLive = behind <= 6;
      els.cpLiveBtn?.classList.toggle('is-live', isAtLive);
      if (els.cpLiveBtn) {
        els.cpLiveBtn.textContent = isAtLive ? '● LIVE' : `⏩ GO LIVE (-${behind}s)`;
      }
      if (els.cpTimeLabel) {
        const mins = Math.floor(behind / 60);
        const secs = String(behind % 60).padStart(2, '0');
        els.cpTimeLabel.textContent = isAtLive ? 'Live Edge' : `-${mins}:${secs} DVR`;
      }
    } else {
      els.dvrSeekSlider?.classList.add('hidden');
      els.cpLiveBtn?.classList.add('is-live');
      if (els.cpLiveBtn) els.cpLiveBtn.textContent = '● LIVE';
      if (els.cpTimeLabel) els.cpTimeLabel.textContent = '';
    }
  }
}

els.cpPlayBtn?.addEventListener('click', () => {
  if (els.mainVideo.paused) els.mainVideo.play().catch(() => {});
  else els.mainVideo.pause();
});

els.mainVideo?.addEventListener('click', () => {
  if (els.mainVideo.paused) els.mainVideo.play().catch(() => {});
  else els.mainVideo.pause();
});

els.cpMuteBtn?.addEventListener('click', () => {
  els.mainVideo.muted = !els.mainVideo.muted;
  syncCustomPlayerControls();
});

els.cpVolumeSlider?.addEventListener('input', () => {
  const val = Number(els.cpVolumeSlider.value);
  els.mainVideo.volume = val;
  els.mainVideo.muted = val === 0;
  syncCustomPlayerControls();
});

els.dvrSeekSlider?.addEventListener('input', () => {
  const v = els.mainVideo;
  if (!v.seekable || v.seekable.length === 0) return;
  const start = v.seekable.start(0);
  const end = v.seekable.end(v.seekable.length - 1);
  const pct = Number(els.dvrSeekSlider.value) / 100;
  v.currentTime = start + (end - start) * pct;
  syncCustomPlayerControls();
});

els.cpLiveBtn?.addEventListener('click', () => {
  const v = els.mainVideo;
  if (!v.seekable || v.seekable.length === 0) return;
  const end = v.seekable.end(v.seekable.length - 1);
  v.currentTime = Math.max(0, end - 1);
  v.play().catch(() => {});
  syncCustomPlayerControls();
});

els.cpFsBtn?.addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else (els.videoStage || els.mainVideo).requestFullscreen?.().catch(() => {});
});

els.mainVideo?.addEventListener('play', syncCustomPlayerControls);
els.mainVideo?.addEventListener('pause', syncCustomPlayerControls);
els.mainVideo?.addEventListener('volumechange', syncCustomPlayerControls);
els.mainVideo?.addEventListener('timeupdate', syncCustomPlayerControls);

// Live Hindi Dubbing Engine (Native Track + Stream-Embedded Captions + Direct Stream Audio Capture via Whisper WASM)
let dubWorker = null;
let dubAudioCtx = null;
let dubProcessor = null;
let dubSourceNode = null;
let dubCaptionTimer = null;
let dubRestoreVolTimer = null;
let dubLastSpoken = '';
let dubPreDuckVolume = 1;
let dubLastEmbeddedCueAt = 0;
let dubUtterCount = 0;
const dubTranslateCache = new Map();

function showDubCaption(text) {
  if (!els.dubCaptionOverlay) return;
  els.dubCaptionOverlay.textContent = text;
  els.dubCaptionOverlay.classList.remove('hidden');
  clearTimeout(dubCaptionTimer);
  dubCaptionTimer = setTimeout(() => els.dubCaptionOverlay.classList.add('hidden'), 5000);
}

function pickHindiVoice() {
  const voices = window.speechSynthesis?.getVoices?.() || [];
  return (
    voices.find((v) => /^hi[-_]?IN/i.test(v.lang)) ||
    voices.find((v) => /hindi/i.test(v.name) || /^hi/i.test(v.lang)) ||
    null
  );
}

function speakHindiDub(hindiText) {
  if (!state.hindiDubEnabled || !hindiText || hindiText === dubLastSpoken) return;
  dubLastSpoken = hindiText;
  showDubCaption(hindiText);
  if (!('speechSynthesis' in window)) return;

  try {
    // Keep live TV lagless: if queue backs up, flush stale utterances
    if (dubUtterCount > 2) {
      window.speechSynthesis.cancel();
      dubUtterCount = 0;
    }

    const utter = new SpeechSynthesisUtterance(hindiText);
    utter.lang = 'hi-IN';
    utter.rate = 1.1;
    const voice = pickHindiVoice();
    if (voice) utter.voice = voice;

    if (els.mainVideo && !els.mainVideo.muted) {
      if (els.mainVideo.volume > 0.2) dubPreDuckVolume = els.mainVideo.volume;
      els.mainVideo.volume = 0.14;
    }

    clearTimeout(dubRestoreVolTimer);
    dubUtterCount++;
    utter.onend = utter.onerror = () => {
      dubUtterCount = Math.max(0, dubUtterCount - 1);
      if (dubUtterCount === 0) {
        dubRestoreVolTimer = setTimeout(() => {
          if (els.mainVideo && !els.mainVideo.muted) {
            els.mainVideo.volume = dubPreDuckVolume;
          }
        }, 500);
      }
    };

    window.speechSynthesis.speak(utter);
  } catch {}
}

async function translateAndDubToHindi(text) {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (!clean || clean.length < 3 || !state.hindiDubEnabled) return;
  if (/[\u0900-\u097F]/.test(clean)) {
    speakHindiDub(clean);
    return;
  }
  const cached = dubTranslateCache.get(clean);
  if (cached) {
    speakHindiDub(cached);
    return;
  }
  try {
    const res = await fetch(`/api/translate?tl=hi&text=${encodeURIComponent(clean)}`);
    const data = await res.json();
    if (data?.translated) {
      if (dubTranslateCache.size > 300) {
        dubTranslateCache.delete(dubTranslateCache.keys().next().value);
      }
      dubTranslateCache.set(clean, data.translated);
      speakHindiDub(data.translated);
    }
  } catch {}
}

function trySelectNativeHindiTrack() {
  if (state.hlsInstance?.audioTracks?.length > 1) {
    const idx = state.hlsInstance.audioTracks.findIndex(
      (tr) => /^(hi|hin|hindi)/i.test(tr.lang || '') || /hindi/i.test(tr.name || '')
    );
    if (idx !== -1) {
      state.hlsInstance.audioTrack = idx;
      if (els.audioTrackSelect) els.audioTrackSelect.value = String(idx);
      showDubCaption('🔊 Native Hindi audio track active');
      return true;
    }
  }
  if (state.shakaInstance) {
    const langs = state.shakaInstance.getAudioLanguages?.() || [];
    const hiLang = langs.find((l) => /^(hi|hin|hindi)/i.test(l));
    if (hiLang) {
      state.shakaInstance.selectAudioLanguage(hiLang);
      if (els.audioTrackSelect) els.audioTrackSelect.value = hiLang;
      showDubCaption('🔊 Native Hindi audio track active');
      return true;
    }
  }
  return false;
}

function attachTextTrackDubbing() {
  const tracks = els.mainVideo?.textTracks;
  if (!tracks) return;
  for (let i = 0; i < tracks.length; i++) {
    const track = tracks[i];
    if (track._dubAttached) continue;
    track._dubAttached = true;
    track.mode = 'hidden';
    track.addEventListener('cuechange', () => {
      if (!state.hindiDubEnabled) return;
      const cues = track.activeCues;
      if (!cues || cues.length === 0) return;
      const txt = [...cues].map((c) => c.text || '').join(' ').trim();
      if (txt) {
        dubLastEmbeddedCueAt = Date.now();
        translateAndDubToHindi(txt);
      }
    });
  }
}

function ensureDubWorker() {
  if (dubWorker) return dubWorker;
  dubWorker = new Worker('/subtitle-worker.js', { type: 'module' });
  dubWorker.onmessage = (e) => {
    const msg = e.data || {};
    if (msg.type === 'status' && state.hindiDubEnabled) {
      showDubCaption(`🔊 ${msg.message}`);
    } else if (msg.type === 'cue' && msg.text && state.hindiDubEnabled) {
      // If embedded captions fired recently, prefer them for zero-lag
      if (Date.now() - dubLastEmbeddedCueAt < 6000) return;
      translateAndDubToHindi(msg.text);
    }
  };
  dubWorker.postMessage({ type: 'init', modelId: 'onnx-community/whisper-base' });
  return dubWorker;
}

function downsampleDubTo16k(float32, inputRate) {
  if (inputRate === 16000) return float32;
  const ratio = inputRate / 16000;
  const outLen = Math.floor(float32.length / ratio);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(float32.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) sum += float32[j];
    out[i] = end > start ? sum / (end - start) : float32[start];
  }
  return out;
}

function startStreamAudioCapture() {
  const video = els.mainVideo;
  if (!video) return false;
  const captureFn = video.captureStream || video.mozCaptureStream;
  if (!captureFn) return false;

  try {
    const stream = captureFn.call(video);
    const audioTracks = stream.getAudioTracks();
    if (!audioTracks || audioTracks.length === 0) return false;

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    dubAudioCtx = new AudioCtx();
    if (dubAudioCtx.state === 'suspended') dubAudioCtx.resume().catch(() => {});
    dubSourceNode = dubAudioCtx.createMediaStreamSource(new MediaStream(audioTracks));
    dubProcessor = dubAudioCtx.createScriptProcessor(4096, 1, 1);

    const CHUNK_SAMPLES = 16000 * 3.5; // 3.5s chunks for low-latency live dubbing
    let buffer = new Float32Array(0);
    const worker = ensureDubWorker();

    dubProcessor.onaudioprocess = (ev) => {
      if (!state.hindiDubEnabled) return;
      if (Date.now() - dubLastEmbeddedCueAt < 6000) return; // Embedded captions active
      const input = downsampleDubTo16k(ev.inputBuffer.getChannelData(0), dubAudioCtx.sampleRate);
      const next = new Float32Array(buffer.length + input.length);
      next.set(buffer);
      next.set(input, buffer.length);
      buffer = next;

      if (buffer.length >= CHUNK_SAMPLES) {
        const chunk = buffer.slice(0, CHUNK_SAMPLES);
        buffer = buffer.slice(CHUNK_SAMPLES);
        // RMS silence gate to avoid hallucination & wasted CPU
        let sumSq = 0;
        for (let i = 0; i < chunk.length; i += 4) sumSq += chunk[i] * chunk[i];
        const rms = Math.sqrt(sumSq / (chunk.length / 4));
        if (rms > 0.008) {
          worker.postMessage({
            type: 'transcribe',
            audio: chunk,
            language: 'auto',
            translate: false,
            modelId: 'onnx-community/whisper-base',
          });
        }
      }
    };

    dubSourceNode.connect(dubProcessor);
    // Connect through muted gain node so ScriptProcessor fires without double-audio
    const zeroGain = dubAudioCtx.createGain();
    zeroGain.gain.value = 0;
    dubProcessor.connect(zeroGain);
    zeroGain.connect(dubAudioCtx.destination);
    return true;
  } catch {
    return false;
  }
}

function stopStreamAudioCapture() {
  try { dubProcessor?.disconnect(); } catch {}
  try { dubSourceNode?.disconnect(); } catch {}
  try { dubAudioCtx?.close(); } catch {}
  dubProcessor = null;
  dubSourceNode = null;
  dubAudioCtx = null;
}

function startHindiDubbing() {
  state.hindiDubEnabled = true;
  els.hindiDubBtn?.classList.add('btn-dub-active');
  if (els.hindiDubBtn) els.hindiDubBtn.textContent = '🔊 Hindi Dub: ON';

  if (trySelectNativeHindiTrack()) return;

  attachTextTrackDubbing();
  els.mainVideo?.textTracks?.addEventListener?.('addtrack', attachTextTrackDubbing);

  const captured = startStreamAudioCapture();
  if (captured) {
    showDubCaption('🔊 Direct Stream Audio Capture + Hindi Dub active');
  } else {
    showDubCaption('🔊 Hindi Dub active (auto-selecting Hindi / stream captions)');
  }
}

function stopHindiDubbing() {
  state.hindiDubEnabled = false;
  els.hindiDubBtn?.classList.remove('btn-dub-active');
  if (els.hindiDubBtn) els.hindiDubBtn.textContent = '🔊 Hindi Dub';
  els.dubCaptionOverlay?.classList.add('hidden');
  stopStreamAudioCapture();
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  dubUtterCount = 0;
  if (els.mainVideo && !els.mainVideo.muted) {
    els.mainVideo.volume = dubPreDuckVolume;
  }
}

els.hindiDubBtn?.addEventListener('click', () => {
  if (state.hindiDubEnabled) stopHindiDubbing();
  else startHindiDubbing();
});

// Player controls
els.serverSelect.onchange = () => {
  if (!state.currentChannel) return;
  playChannel(state.currentChannel, Number(els.serverSelect.value));
};

els.proxyModeSelect.onchange = () => {
  state.proxyMode = els.proxyModeSelect.value;
  if (state.currentChannel) playChannel(state.currentChannel, state.currentServerIdx);
};

els.copyChannelLinkBtn.onclick = async () => {
  if (!state.currentChannel) return;
  const shareUrl = new URL(location.href);
  shareUrl.searchParams.set('channel', state.currentChannel.id);
  await navigator.clipboard.writeText(shareUrl.toString());
  els.copyChannelLinkBtn.textContent = '✓ Link Copied!';
  setTimeout(() => {
    els.copyChannelLinkBtn.textContent = '🔗 Share';
  }, 1500);
};

// Sources Modal
els.sourcesBtn.onclick = () => {
  renderSourcesModal();
  els.sourcesModal.classList.remove('hidden');
};
els.closeSourcesBtn.onclick = () => els.sourcesModal.classList.add('hidden');
els.sourcesModal.onclick = (e) => {
  if (e.target === els.sourcesModal) els.sourcesModal.classList.add('hidden');
};

els.addSourceForm.onsubmit = async (e) => {
  e.preventDefault();
  const name = els.customSourceName.value.trim();
  const url = els.customSourceUrl.value.trim();
  if (!name || !url) return;
  const res = await fetch('/api/sources/add', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, url }),
  });
  const data = await res.json();
  if (!res.ok) {
    alert(data.error || 'Failed to add source');
    return;
  }
  els.customSourceName.value = '';
  els.customSourceUrl.value = '';
  await fetchMeta();
  await fetchChannels(true);
};

els.refreshCacheBtn.onclick = async () => {
  els.refreshCacheBtn.disabled = true;
  els.refreshCacheBtn.textContent = '⏳ Refreshing...';
  await fetch('/api/refresh', { method: 'POST' });
  await fetchMeta();
  await fetchChannels(true);
  els.refreshCacheBtn.disabled = false;
  els.refreshCacheBtn.textContent = '🔄 Force Refresh All';
};

// Init
saveFavorites();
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
