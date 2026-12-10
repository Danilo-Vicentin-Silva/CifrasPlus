(() => {
  const SONGS = (window.SONGS && window.SONGS.length) ? window.SONGS : [window.SONG_DATA];
  let DATA = SONGS[0];
  const CE = window.ChordsEngine;

  // ==================== STATE ====================
  const state = {
    transpose: 0,           // semitones from DATA.baseKey
    fontSize: 16,           // px
    theme: localStorage.getItem('cifra_theme') || 'dark',
    showChords: true,
    showTab: true,
    activeTabKey: null,
    mode: 'sync',           // 'sync' | 'scroll'
    playbackRate: 1,
    activeLoop: null,       // { id, start, end, speed } | null
    activeSegIdx: 0,
    // Free auto-scroll state
    scrolling: false,
    scrollSpeed: 4,         // 1..10 (px/sec curve)
    scrollFrac: 0,
    lastRafTime: 0,
    userScrollPauseUntil: 0,
    // Metronome & WakeLock
    metroOn: false,
    wakeLock: null,
    modalChordSpec: null,
  };

  // ==================== DOM REFS ====================
  const $ = id => document.getElementById(id);
  const audio = $('songAudio');
  const btnPlay = $('btnPlay');
  const audioSeek = $('audioSeek');
  const curTimeLbl = $('curTimeLbl');
  const durTimeLbl = $('durTimeLbl');
  const chordsStrip = $('chordsStrip');
  const cifraSheet = $('cifraSheet');
  const keyReadout = $('keyReadout');
  const capoInfo = $('capoInfo');
  const liveNow = $('liveNow');
  const liveNext = $('liveNext');
  const liveRh = $('liveRh');
  const bDots = [1, 2, 3, 4].map(n => $(`bDot${n}`));

  // ==================== HELPERS ====================
  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  let toastTimer = null;
  function showToast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden'), 2200);
  }

  function tr(chord) {
    return CE.transposeChord(chord, state.transpose, DATA.baseKeyPc ?? 9);
  }

  function activeCapo() {
    return (DATA.capo > 0 && state.transpose === 0) ? DATA.capo : 0;
  }

  // ==================== THEME & FONT ====================
  function applyTheme() {
    document.body.classList.toggle('theme-light', state.theme === 'light');
    $('btnTheme').textContent = state.theme === 'light' ? '🌙' : '☀️';
    localStorage.setItem('cifra_theme', state.theme);
  }

  function applyFontSize() {
    document.documentElement.style.setProperty('--lyric-size', `${state.fontSize}px`);
  }

  // ==================== RENDER CHORDS CAROUSEL & KEY PRESETS ====================
  function renderKeyPresets() {
    const wrap = $('keyPresets');
    wrap.innerHTML = '';
    const presets = DATA.presets || [];
    for (const pr of presets) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mini-chip' + (state.transpose === pr.transpose ? ' active' : '');
      btn.textContent = pr.label;
      btn.addEventListener('click', () => {
        state.transpose = pr.transpose;
        updateTransposedLabelsOnly();
        showToast(pr.toast || `Tom: ${tr(DATA.baseKey)}`);
      });
      wrap.appendChild(btn);
    }
  }

  function renderChordsStrip() {
    const curSeg = DATA.segments[state.activeSegIdx] || DATA.segments[0];
    const curBase = curSeg.chord;
    const capo = activeCapo();
    chordsStrip.innerHTML = '';

    for (const baseCh of DATA.baseChords) {
      const shown = tr(baseCh);
      const spec = CE.getChordSpec(shown);
      const card = document.createElement('button');
      card.className = 'chord-card' + (baseCh === curBase ? ' is-current' : '');
      card.dataset.base = baseCh;
      card.innerHTML = `<div class="chord-card-name">${shown}</div>${CE.renderChordSVG(spec, { large: false, capo })}`;
      card.addEventListener('click', () => openChordModal(shown));
      chordsStrip.appendChild(card);
    }

    const curKey = tr(DATA.baseKey);
    keyReadout.textContent = `Tom: ${curKey}`;
    capoInfo.innerHTML = `<strong>${CE.getCapoSuggestion(state.transpose, DATA)}</strong>`;
    renderKeyPresets();
  }

  function highlightChordCard(baseChord) {
    chordsStrip.querySelectorAll('.chord-card').forEach(el => {
      el.classList.toggle('is-current', el.dataset.base === baseChord);
    });
  }

  // ==================== RENDER INTERACTIVE TAB ====================
  function renderTabSwitcher() {
    const wrap = $('tabSwitcher');
    wrap.innerHTML = '';
    const opts = DATA.tabOptions || [];
    for (const opt of opts) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tab-btn' + (opt.key === state.activeTabKey ? ' active' : '');
      btn.dataset.tab = opt.key;
      btn.textContent = opt.label;
      wrap.appendChild(btn);
    }
  }

  function renderActiveTab(key, autoFromPlay = false) {
    if (key === state.activeTabKey && autoFromPlay) return;
    state.activeTabKey = key;
    const { svg, title, tip } = CE.renderTabSVG(key, true);
    $('tabSvgWrap').innerHTML = svg;
    $('tabTitleHint').textContent = title;
    $('tabTipText').textContent = tip;

    $('tabSwitcher').querySelectorAll('.tab-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.tab === key);
    });
  }

  function tabKeyForSegment(seg) {
    if (DATA.id === 'poesia-acustica-9') {
      if (seg.style === 'intro') return `pa9_intro_${seg.chord.replace('#', 's')}`;
      if (seg.style === 'strong') return 'pa9_strong';
      if (seg.style === 'soft') return 'pa9_soft';
      if (seg.style === 'pause') return 'pa9_pause';
      if (seg.style === 'final') return 'pa9_intro_Fsm7';
      return 'pa9_groove';
    }
    if (seg.style === 'intro') return `intro_${seg.chord.replace('/', '')}`;
    if (seg.style === 'strum') return 'strum';
    if (seg.style === 'soft' || seg.style === 'outro') return 'soft';
    return 'groove';
  }

  function renderPracticeLoops() {
    const wrap = $('loopChips');
    wrap.innerHTML = '';
    for (const lp of DATA.practiceLoops) {
      const btn = document.createElement('button');
      btn.className = 'loop-chip' + (state.activeLoop?.id === lp.id ? ' active' : '');
      btn.textContent = state.activeLoop?.id === lp.id ? `🔁 Parar: ${lp.label}` : `🔁 ${lp.label} (${lp.speed}x)`;
      btn.addEventListener('click', () => toggleLoop(lp));
      wrap.appendChild(btn);
    }
  }

  function toggleLoop(lp) {
    if (state.activeLoop?.id === lp.id) {
      state.activeLoop = null;
      renderPracticeLoops();
      showToast('Loop desativado');
      return;
    }
    setMode('sync');
    state.activeLoop = lp;
    setPlaybackRate(lp.speed);
    audio.currentTime = lp.start;
    audio.play().catch(() => {});
    updatePlayButton();
    renderPracticeLoops();
    showToast(`Loop ativado: ${lp.label} (${lp.speed}x)`);
  }

  // ==================== RENDER CIFRA SHEET (FULL LYRICS) ====================
  function renderCifraSheet() {
    const frag = document.createDocumentFragment();

    for (const st of DATA.stanzas) {
      const secEl = document.createElement('section');
      secEl.className = 'stanza';

      if (st.section) {
        const stInfo = DATA.styles[st.style] || DATA.styles.groove;
        const head = document.createElement('div');
        head.className = 'section-header';
        head.innerHTML = `
          <span class="section-name">[${st.section}]</span>
          <span class="style-tag" style="color:${stInfo.color};border-color:${stInfo.color}66;background:${stInfo.color}18;">${stInfo.label}</span>
        `;
        secEl.appendChild(head);
      }

      for (const ln of st.lines) {
        const row = document.createElement('div');
        row.className = 'cifra-line' + (ln.id === state.activeSegIdx ? ' active' : '');
        row.id = `seg-${ln.id}`;
        row.dataset.id = ln.id;

        const chordShown = tr(ln.chord);
        row.innerHTML = `
          <div class="line-top">
            <button type="button" class="chord-token" data-base="${ln.chord}">${chordShown}</button>
            <span class="line-time">${fmtTime(ln.start)}</span>
          </div>
          <div class="lyric-text ${ln.isNote ? 'is-note' : ''}">${ln.text}</div>
          ${ln.hint ? `<div class="line-hint">${ln.hint}</div>` : ''}
        `;

        // Tap chord badge -> open chord modal
        const chordBtn = row.querySelector('.chord-token');
        chordBtn.addEventListener('click', e => {
          e.stopPropagation();
          openChordModal(tr(ln.chord));
        });

        // Tap lyric row -> jump to exact timestamp in Sync mode (or highlight in scroll mode)
        row.addEventListener('click', () => {
          setActiveSegment(ln.id, false);
          if (state.mode === 'sync') {
            audio.currentTime = ln.start + 0.02;
            if (audio.paused) {
              audio.play().catch(() => {});
              updatePlayButton();
            }
          }
        });

        secEl.appendChild(row);
      }

      frag.appendChild(secEl);
    }

    cifraSheet.innerHTML = '';
    cifraSheet.appendChild(frag);
  }

  function updateTransposedLabelsOnly() {
    cifraSheet.querySelectorAll('.chord-token').forEach(btn => {
      btn.textContent = tr(btn.dataset.base);
    });
    renderChordsStrip();
    updateLiveHud(state.activeSegIdx, 0);
  }

  // ==================== ACTIVE SEGMENT, LIVE HUD & AUTO-SCROLL ====================
  function setActiveSegment(idx, shouldAutoScroll = true) {
    if (idx < 0 || idx >= DATA.segments.length) return;
    const prevEl = $(`seg-${state.activeSegIdx}`);
    if (prevEl) prevEl.classList.remove('active');

    state.activeSegIdx = idx;
    const seg = DATA.segments[idx];
    const el = $(`seg-${idx}`);
    if (el) {
      el.classList.add('active');
      if (shouldAutoScroll && performance.now() > state.userScrollPauseUntil) {
        const rect = el.getBoundingClientRect();
        const targetY = window.scrollY + rect.top - window.innerHeight * 0.34;
        window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' });
      }
    }

    highlightChordCard(seg.chord);
    if (state.showTab && state.mode === 'sync') {
      renderActiveTab(tabKeyForSegment(seg), true);
    }
    updateLiveHud(idx, 0);
  }

  function updateLiveHud(idx, progress01) {
    const seg = DATA.segments[idx] || DATA.segments[0];
    const nxt = DATA.segments[idx + 1];
    const stInfo = DATA.styles[seg.style] || DATA.styles.groove;

    liveNow.textContent = tr(seg.chord);
    liveNext.textContent = nxt ? `Próx: ${tr(nxt.chord)}` : 'FIM ♪';
    liveRh.textContent = `${stInfo.label}`;

    // Beat dots (1..4)
    const activeBeat = Math.min(4, Math.floor(progress01 * 4) + 1);
    for (let i = 0; i < 4; i++) {
      const b = i + 1;
      bDots[i].classList.remove('lit', 'lit-next');
      if (progress01 > 0 && b <= activeBeat) {
        bDots[i].classList.add(b === 4 ? 'lit-next' : 'lit');
      }
    }

    // Animate TAB playhead in Sync mode when playing
    const phGlow = $('tab-playhead-glow');
    const phLine = $('tab-playhead-line');
    if (phGlow && phLine) {
      if (state.mode === 'sync' && !audio.paused && seg.style !== 'final') {
        const colStart = 84;
        const colStep = 75;
        const x = colStart + Math.min(0.99, Math.max(0, progress01)) * (8 * colStep);
        const clampedX = Math.min(656, x);
        phGlow.setAttribute('x', (clampedX - 16).toFixed(1));
        phLine.setAttribute('x1', clampedX.toFixed(1));
        phLine.setAttribute('x2', clampedX.toFixed(1));
        phGlow.style.display = '';
        phLine.style.display = '';
      } else {
        phGlow.style.display = 'none';
        phLine.style.display = 'none';
      }
    }
  }

  function findSegmentAtTime(t) {
    const segs = DATA.segments;
    // Fast check around current index
    let lo = 0, hi = segs.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (t < segs[mid].start) hi = mid - 1;
      else if (t >= segs[mid].end) lo = mid + 1;
      else return mid;
    }
    return Math.max(0, Math.min(segs.length - 1, hi));
  }

  // ==================== MAIN 60 FPS ANIMATION LOOP ====================
  function tick(now) {
    const dt = state.lastRafTime ? Math.min(0.1, (now - state.lastRafTime) / 1000) : 0;
    state.lastRafTime = now;

    if (state.mode === 'sync' && !audio.paused) {
      const t = audio.currentTime;
      // Handle A-B practice loop
      if (state.activeLoop && t >= state.activeLoop.end) {
        audio.currentTime = state.activeLoop.start;
      }

      audioSeek.value = t;
      curTimeLbl.textContent = fmtTime(t);

      const idx = findSegmentAtTime(t);
      if (idx !== state.activeSegIdx) {
        setActiveSegment(idx, true);
      }
      const seg = DATA.segments[idx];
      const p = Math.max(0, Math.min(1, (t - seg.start) / (seg.dur || 1)));
      updateLiveHud(idx, p);
    }

    if (state.mode === 'scroll' && state.scrolling) {
      // Smooth sub-pixel Cifra Club auto-scroll!
      // Speed 1..10 maps cleanly from 14 px/s (very slow) to 95 px/s (fast)
      const pxPerSec = 8 + state.scrollSpeed * 8.5;
      state.scrollFrac += pxPerSec * dt;
      if (state.scrollFrac >= 1) {
        const step = Math.floor(state.scrollFrac);
        state.scrollFrac -= step;
        window.scrollBy(0, step);
        // Stop automatically at bottom
        if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
          state.scrolling = false;
          updatePlayButton();
          showToast('Fim da música!');
        }
      }
      // Update active chord highlight based on which line is at ~34% screen height
      updateVisibleLineInFreeScroll();
    }

    requestAnimationFrame(tick);
  }

  let lastFreeCheck = 0;
  function updateVisibleLineInFreeScroll() {
    const now = performance.now();
    if (now - lastFreeCheck < 180) return;
    lastFreeCheck = now;
    const focusY = window.innerHeight * 0.34;
    let bestIdx = state.activeSegIdx;
    let bestDist = Infinity;
    for (let i = Math.max(0, state.activeSegIdx - 4); i < Math.min(DATA.segments.length, state.activeSegIdx + 12); i++) {
      const el = $(`seg-${i}`);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      const d = Math.abs(r.top - focusY);
      if (d < bestDist) { bestDist = d; bestIdx = i; }
    }
    if (bestIdx !== state.activeSegIdx) {
      setActiveSegment(bestIdx, false);
    }
  }

  // Pause auto-scroll gently if user touches/drags manually during sync mode
  const pauseAutoScrollBriefly = () => {
    state.userScrollPauseUntil = performance.now() + 3500;
  };
  window.addEventListener('touchstart', pauseAutoScrollBriefly, { passive: true });
  window.addEventListener('wheel', pauseAutoScrollBriefly, { passive: true });

  // ==================== PLAYBACK & MODE CONTROLS ====================
  function setMode(mode) {
    state.mode = mode;
    if (mode === 'scroll') {
      if (!audio.paused) audio.pause();
      state.activeLoop = null;
      renderPracticeLoops();
    } else {
      state.scrolling = false;
    }

    $('modeSync').classList.toggle('active', mode === 'sync');
    $('modeScroll').classList.toggle('active', mode === 'scroll');
    $('modeSync').setAttribute('aria-selected', String(mode === 'sync'));
    $('modeScroll').setAttribute('aria-selected', String(mode === 'scroll'));
    $('syncSpeedGroup').classList.toggle('hidden', mode !== 'sync');
    $('syncRangeRow').classList.toggle('hidden', mode !== 'sync');
    $('scrollSpeedLabel').classList.toggle('hidden', mode !== 'scroll');
    $('scrollRangeRow').classList.toggle('hidden', mode !== 'scroll');
    updatePlayButton();
  }

  function updatePlayButton() {
    const isPlaying = state.mode === 'sync' ? !audio.paused : state.scrolling;
    btnPlay.textContent = isPlaying ? '⏸' : '▶';
    btnPlay.classList.toggle('playing', isPlaying);
  }

  function togglePlay() {
    requestWakeLock(true);
    if (state.mode === 'sync') {
      if (audio.paused) {
        audio.play().catch(err => showToast('Toque novamente para liberar o áudio'));
      } else {
        audio.pause();
      }
    } else {
      state.scrolling = !state.scrolling;
      state.scrollFrac = 0;
      if (state.scrolling) showToast(`Rolagem automática (Vel ${state.scrollSpeed})`);
    }
    updatePlayButton();
  }

  const AUDIO_RATES = [0.6, 0.75, 0.85, 1, 1.15];
  function setPlaybackRate(rate) {
    state.playbackRate = rate;
    audio.playbackRate = rate;
    const lbl = $('btnRateVal');
    if (lbl) lbl.textContent = `${rate}x`;
  }

  function setScrollSpeed(val) {
    state.scrollSpeed = Math.max(1, Math.min(10, Math.round(val * 2) / 2));
    $('scrollSpeedSlider').value = state.scrollSpeed;
    $('scrollValText').textContent = `Vel ${state.scrollSpeed}`;
  }

  // ==================== WAKE LOCK (KEEP PHONE SCREEN AWAKE) ====================
  async function requestWakeLock(silent = false) {
    if (!('wakeLock' in navigator)) {
      if (!silent) showToast('Navegador não suporta Wake Lock automático');
      return;
    }
    try {
      if (!state.wakeLock) {
        state.wakeLock = await navigator.wakeLock.request('screen');
        $('btnWake').classList.add('active');
        state.wakeLock.addEventListener('release', () => {
          state.wakeLock = null;
          $('btnWake').classList.remove('active');
        });
        if (!silent) showToast('Tela mantida acesa enquanto você toca 💡');
      }
    } catch {
      if (!silent) showToast('Toque na tela para manter acesa');
    }
  }

  async function toggleWakeLock() {
    if (state.wakeLock) {
      await state.wakeLock.release();
      state.wakeLock = null;
      $('btnWake').classList.remove('active');
      showToast('Bloqueio de tela normal');
    } else {
      await requestWakeLock(false);
    }
  }

  // ==================== CHORD MODAL ====================
  function openChordModal(chordName) {
    const spec = CE.getChordSpec(chordName);
    const capo = activeCapo();
    state.modalChordSpec = spec;
    $('modalChordName').textContent = spec.name;
    $('modalChordSub').textContent = capo > 0 ? `${spec.sub || ''} • Capo ${capo}ª casa` : (spec.sub || '');
    $('modalChordSvg').innerHTML = CE.renderChordSVG(spec, { large: true, capo });
    $('modalChordTip').textContent = spec.tip || 'Toque as cordas marcadas sem abafar as cordas soltas (○).';
    $('chordModal').classList.remove('hidden');
  }

  function closeChordModal() {
    $('chordModal').classList.add('hidden');
  }

  // ==================== REPERTOIRE MODAL & SONG SWITCHING ====================
  function renderSongList() {
    const wrap = $('songList');
    wrap.innerHTML = '';
    for (const s of SONGS) {
      const isCur = s.id === DATA.id;
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'song-item' + (isCur ? ' active' : '');
      item.dataset.songId = s.id;
      const capoClass = s.capo > 0 ? 'song-meta-pill song-meta-pill--capo' : 'song-meta-pill';
      item.innerHTML = `
        <div class="song-item-top">
          <div>
            <div class="song-item-title">${s.title}</div>
            <div class="song-item-artist">${s.artist}</div>
          </div>
          ${isCur ? '<span class="song-item-status">▶ Tocando</span>' : `<span class="song-item-dur">${fmtTime(s.duration)}</span>`}
        </div>
        <div class="song-item-meta">
          <span class="${capoClass}">${s.badge || (s.capo > 0 ? `Capo ${s.capo}ª • ${s.baseKey}` : `Sem capo • ${s.baseKey}`)}</span>
          <span class="song-meta-pill song-meta-pill--chords">${s.baseChords.join(' → ')}</span>
          <span class="song-meta-pill">${s.bpm} BPM</span>
          ${isCur ? `<span class="song-meta-pill">${fmtTime(s.duration)}</span>` : ''}
        </div>
      `;
      item.addEventListener('click', () => {
        closeRepertoireModal();
        if (s.id !== DATA.id) loadSong(s.id, true);
      });
      wrap.appendChild(item);
    }
  }

  function openRepertoireModal() {
    renderSongList();
    $('repertoireModal').classList.remove('hidden');
  }

  function closeRepertoireModal() {
    $('repertoireModal').classList.add('hidden');
  }

  function loadSong(songId, fromUser = false) {
    const target = SONGS.find(s => s.id === songId) || SONGS[0];

    // Stop active playback, loops, auto-scroll, and metronome cleanly
    if (!audio.paused) audio.pause();
    state.scrolling = false;
    state.activeLoop = null;
    if (state.metroOn) {
      CE.stopMetronome();
      state.metroOn = false;
      $('btnMetro').classList.remove('active');
    }

    DATA = target;
    state.transpose = 0;
    state.activeSegIdx = 0;
    state.activeTabKey = null;
    setPlaybackRate(1);

    // Header & page title
    $('songTitle').textContent = DATA.shortTitle || DATA.title;
    $('songArtist').textContent = DATA.artist;
    document.title = `${DATA.shortTitle || DATA.title} — CifrasPlus`;
    $('btnMetro').textContent = `⏱ ${DATA.bpm} BPM`;
    const badge = $('songCountBadge');
    if (badge) badge.textContent = String(SONGS.length);

    // Audio source & seek bar
    audio.src = DATA.audioSrc;
    audio.currentTime = 0;
    audio.load();
    curTimeLbl.textContent = '0:00';
    durTimeLbl.textContent = fmtTime(DATA.duration);
    audioSeek.max = DATA.duration;
    audioSeek.value = 0;

    // Render all panels for the selected song
    renderChordsStrip();
    renderTabSwitcher();
    renderActiveTab(DATA.defaultTab || (DATA.tabOptions && DATA.tabOptions[0]?.key) || 'groove', false);
    renderPracticeLoops();
    renderCifraSheet();
    updateLiveHud(0, 0);
    updatePlayButton();

    try {
      localStorage.setItem('cifra_song_id', DATA.id);
    } catch {}

    if (fromUser) {
      window.scrollTo({ top: 0, behavior: 'auto' });
      showToast(`🎸 ${DATA.shortTitle || DATA.title}`);
    }
  }

  // ==================== PHONE MODAL ====================
  async function openPhoneModal() {
    $('phoneModal').classList.remove('hidden');
    const urlBox = $('lanUrlBox');
    try {
      const res = await fetch('/api/network-info');
      if (res.ok) {
        const info = await res.json();
        urlBox.textContent = info.url || window.location.href;
        return;
      }
    } catch {}
    urlBox.textContent = window.location.href;
  }

  // ==================== WIRE EVENTS ====================
  $('btnTheme').addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
  });

  $('btnWake').addEventListener('click', toggleWakeLock);
  $('btnPhone').addEventListener('click', openPhoneModal);
  $('btnClosePhoneModal').addEventListener('click', () => $('phoneModal').classList.add('hidden'));
  $('phoneModal').addEventListener('click', e => { if (e.target === $('phoneModal')) $('phoneModal').classList.add('hidden'); });
  $('btnCopyLanUrl').addEventListener('click', async () => {
    const txt = $('lanUrlBox').textContent;
    try {
      await navigator.clipboard.writeText(txt);
      showToast('Endereço copiado!');
    } catch {
      showToast(txt);
    }
  });

  $('btnSongPicker').addEventListener('click', openRepertoireModal);
  $('btnRepertoire').addEventListener('click', openRepertoireModal);
  $('btnCloseRepertoire').addEventListener('click', closeRepertoireModal);
  $('repertoireModal').addEventListener('click', e => { if (e.target === $('repertoireModal')) closeRepertoireModal(); });

  $('btnKeyDown').addEventListener('click', () => {
    state.transpose = state.transpose <= -6 ? 5 : state.transpose - 1;
    updateTransposedLabelsOnly();
    showToast(`Tom alterado para ${tr(DATA.baseKey)}`);
  });
  $('btnKeyUp').addEventListener('click', () => {
    state.transpose = state.transpose >= 6 ? -5 : state.transpose + 1;
    updateTransposedLabelsOnly();
    showToast(`Tom alterado para ${tr(DATA.baseKey)}`);
  });

  $('btnFontDown').addEventListener('click', () => {
    state.fontSize = Math.max(13, state.fontSize - 1.5);
    applyFontSize();
  });
  $('btnFontUp').addEventListener('click', () => {
    state.fontSize = Math.min(24, state.fontSize + 1.5);
    applyFontSize();
  });

  $('btnToggleChords').addEventListener('click', () => {
    state.showChords = !state.showChords;
    $('chordsPanel').classList.toggle('hidden', !state.showChords);
    $('btnToggleChords').classList.toggle('active', state.showChords);
  });

  $('btnToggleTab').addEventListener('click', () => {
    state.showTab = !state.showTab;
    $('tabPanel').classList.toggle('hidden', !state.showTab);
    $('btnToggleTab').classList.toggle('active', state.showTab);
  });

  $('btnMetro').addEventListener('click', () => {
    state.metroOn = !state.metroOn;
    $('btnMetro').classList.toggle('active', state.metroOn);
    if (state.metroOn) {
      CE.startMetronome(DATA.bpm, b => {
        if (audio.paused) {
          for (let i = 0; i < 4; i++) {
            bDots[i].classList.remove('lit', 'lit-next');
            if (i + 1 === b) bDots[i].classList.add(b === 4 ? 'lit-next' : 'lit');
          }
        }
      });
      showToast(`Metrônomo ligado (${DATA.bpm} BPM)`);
    } else {
      CE.stopMetronome();
      showToast('Metrônomo desligado');
    }
  });

  $('tabSwitcher').addEventListener('click', e => {
    const btn = e.target.closest('.tab-btn');
    if (!btn) return;
    renderActiveTab(btn.dataset.tab, false);
  });

  btnPlay.addEventListener('click', togglePlay);
  $('modeSync').addEventListener('click', () => setMode('sync'));
  $('modeScroll').addEventListener('click', () => setMode('scroll'));

  $('btnRateDown').addEventListener('click', () => {
    const idx = AUDIO_RATES.indexOf(state.playbackRate);
    const next = AUDIO_RATES[Math.max(0, (idx === -1 ? 3 : idx) - 1)];
    setPlaybackRate(next);
    showToast(`Velocidade do áudio: ${next}x`);
  });
  $('btnRateUp').addEventListener('click', () => {
    const idx = AUDIO_RATES.indexOf(state.playbackRate);
    const next = AUDIO_RATES[Math.min(AUDIO_RATES.length - 1, (idx === -1 ? 3 : idx) + 1)];
    setPlaybackRate(next);
    showToast(`Velocidade do áudio: ${next}x`);
  });
  $('btnRateVal').addEventListener('click', () => {
    const next = state.playbackRate === 1 ? 0.75 : 1;
    setPlaybackRate(next);
    showToast(`Velocidade do áudio: ${next}x`);
  });

  audioSeek.addEventListener('input', () => {
    const t = parseFloat(audioSeek.value);
    audio.currentTime = t;
    curTimeLbl.textContent = fmtTime(t);
    setActiveSegment(findSegmentAtTime(t), true);
  });

  audio.addEventListener('play', updatePlayButton);
  audio.addEventListener('pause', updatePlayButton);
  audio.addEventListener('ended', () => {
    updatePlayButton();
    showToast('Música finalizada! 🎸');
  });

  $('scrollSpeedSlider').addEventListener('input', e => setScrollSpeed(parseFloat(e.target.value)));
  $('btnScrollSlow').addEventListener('click', () => setScrollSpeed(state.scrollSpeed - 0.5));
  $('btnScrollFast').addEventListener('click', () => setScrollSpeed(state.scrollSpeed + 0.5));

  $('btnCloseChordModal').addEventListener('click', closeChordModal);
  $('chordModal').addEventListener('click', e => { if (e.target === $('chordModal')) closeChordModal(); });
  $('btnListenChord').addEventListener('click', () => {
    if (state.modalChordSpec) CE.playChordAudio(state.modalChordSpec, activeCapo());
  });

  // Keyboard shortcuts for desktop testing (Space = Play/Pause)
  window.addEventListener('keydown', e => {
    if (e.code === 'Space' && e.target.tagName !== 'BUTTON' && e.target.tagName !== 'INPUT') {
      e.preventDefault();
      togglePlay();
    }
  });

  // ==================== INIT ====================
  applyTheme();
  applyFontSize();
  const urlSong = new URLSearchParams(window.location.search).get('song');
  const savedSong = localStorage.getItem('cifra_song_id');
  const initialId = (urlSong && SONGS.some(s => s.id === urlSong))
    ? urlSong
    : (savedSong && SONGS.some(s => s.id === savedSong) ? savedSong : SONGS[0].id);
  loadSong(initialId, false);
  requestAnimationFrame(tick);
})();
