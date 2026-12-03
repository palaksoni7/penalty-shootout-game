document.addEventListener('DOMContentLoaded', () => {
  const GOAL = { left: 250, right: 750, top: 30, bottom: 180, centerX: 500, centerY: 115 };
  const BALL_START = { x: 500, y: 478, shadowX: 500, shadowY: 511 };
  const STRIKER_START = { x: 422, y: 548 };
  const TAP_WINDOW = 350;

  const ZONES = {
    'top-left':      { id: 'top-left',      row: 0, col: 0, x: 333.33, y: 55,  side: 'left',   height: 'top',    label: 'TOP LEFT' },
    'top-center':    { id: 'top-center',    row: 0, col: 1, x: 500,    y: 55,  side: 'center', height: 'top',    label: 'TOP CENTER' },
    'top-right':     { id: 'top-right',     row: 0, col: 2, x: 666.67, y: 55,  side: 'right',  height: 'top',    label: 'TOP RIGHT' },
    'middle-left':   { id: 'middle-left',   row: 1, col: 0, x: 333.33, y: 105, side: 'left',   height: 'middle', label: 'MID LEFT' },
    'middle-center': { id: 'middle-center', row: 1, col: 1, x: 500,    y: 105, side: 'center', height: 'middle', label: 'MID CENTER' },
    'middle-right':  { id: 'middle-right',  row: 1, col: 2, x: 666.67, y: 105, side: 'right',  height: 'middle', label: 'MID RIGHT' },
    'bottom-left':   { id: 'bottom-left',   row: 2, col: 0, x: 333.33, y: 155, side: 'left',   height: 'bottom', label: 'BOT LEFT' },
    'bottom-center': { id: 'bottom-center', row: 2, col: 1, x: 500,    y: 155, side: 'center', height: 'bottom', label: 'BOT CENTER' },
    'bottom-right':  { id: 'bottom-right',  row: 2, col: 2, x: 666.67, y: 155, side: 'right',  height: 'bottom', label: 'BOT RIGHT' },
  };
  const GRID = [
    ['top-left', 'top-center', 'top-right'],
    ['middle-left', 'middle-center', 'middle-right'],
    ['bottom-left', 'bottom-center', 'bottom-right'],
  ];
  const ZONE_IDS = Object.keys(ZONES);

  const state = {
    sound: true,
    doubleTap: true,
    mode: 'match',
    turn: 'player',
    round: 1,
    maxRounds: 5,
    playerScore: 0,
    aiScore: 0,
    shots: { player: 0, ai: 0 },
    status: 'menu',
    challenge: { level: 1, lives: 3, delay: 165, speed: 420, reach: 42 },
    stats: { goals: 0, saves: 0, misses: 0 },
    strikerDots: [],
    keeperDots: [],
    menuOpen: true,
    helpOpen: false,
    zoneId: 'middle-center',
    power: 75,
    shooting: false,
    scored: false,
    session: 0,
    armedZone: null,
    firstTap: 0,
    tapTimer: null,
    tapFrame: null,
  };

  const $ = (id) => document.getElementById(id);
  const setText = (id, val) => { const el = $(id); if (el) el.textContent = val; };
  const zoneEls = document.querySelectorAll('.target-zone');

  let ballRaf = null, keeperAnim = null, strikerAnim = null, shakeTimer = null, keeperTimer = null;
  let audioCtx = null, ambience = null;

  // --- Audio (Web Audio API) ---
  function getAudio() {
    if (!state.sound) return null;
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx?.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  function tone(f1, f2, dur, type = 'sine', vol = 0.16) {
    const a = getAudio();
    if (!a) return;
    const t = a.currentTime, osc = a.createOscillator(), g = a.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g); g.connect(a.destination);
    osc.start(t); osc.stop(t + dur);
  }

  function noise(dur, freq, vol) {
    const a = getAudio();
    if (!a || typeof a.createBuffer !== 'function') return;
    const size = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, size, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < size; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / size) * Math.PI);
    const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    src.buffer = buf; f.type = 'bandpass'; f.frequency.setValueAtTime(freq, a.currentTime);
    g.gain.setValueAtTime(0.005, a.currentTime);
    g.gain.linearRampToValueAtTime(vol, a.currentTime + 0.1);
    g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + dur);
    src.connect(f); f.connect(g); g.connect(a.destination);
    src.start();
  }

  function startAmbience() {
    const a = getAudio();
    if (!a || ambience || typeof a.createBuffer !== 'function') return;
    const size = a.sampleRate * 2, buf = a.createBuffer(1, size, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < size; i++) d[i] = Math.random() * 2 - 1;
    const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    src.buffer = buf; src.loop = true; f.type = 'lowpass'; f.frequency.setValueAtTime(380, a.currentTime);
    g.gain.setValueAtTime(0.025, a.currentTime);
    src.connect(f); f.connect(g); g.connect(a.destination);
    src.start();
    ambience = src;
  }

  function stopAmbience() {
    if (ambience) { try { ambience.stop(); } catch (_) {} ambience = null; }
  }

  function sfx(kind, p = 75) {
    if (kind === 'select') tone(540, 680, 0.06, 'triangle', 0.07);
    else if (kind === 'button') tone(420, 560, 0.05, 'sine', 0.08);
    else if (kind === 'whistle') { tone(2650, 2820, 0.14, 'sine', 0.08); setTimeout(() => tone(2780, 2600, 0.16, 'sine', 0.07), 120); }
    else if (kind === 'kick') tone(115 + (p / 100) * 60, 40, 0.18, 'sine', 0.3);
    else if (kind === 'dive') noise(0.22, 520, 0.06);
    else if (kind === 'post') tone(920, 680, 0.28, 'triangle', 0.22);
    else if (kind === 'save') { tone(185, 80, 0.18, 'sawtooth', 0.15); noise(0.5, 480, 0.08); }
    else if (kind === 'miss') { tone(260, 115, 0.24, 'sine', 0.12); noise(0.4, 420, 0.06); }
    else if (kind === 'goal') {
      tone(523.25, 523.25, 0.18, 'triangle', 0.14);
      setTimeout(() => tone(659.25, 659.25, 0.22, 'triangle', 0.14), 90);
      setTimeout(() => tone(783.99, 1046.5, 0.35, 'triangle', 0.16), 180);
      noise(1.0, 820, 0.17);
    }
  }

  // --- Physics & Goalkeeper AI ---
  function getTrajectory(zone, power) {
    const dur = Math.round(780 - ((power - 20) / 80) * 430);
    const arc = (zone.height === 'top' ? 62 : zone.height === 'middle' ? 36 : 12) * (1.1 - (power / 100) * 0.25);
    let lx = zone.x + (Math.random() - 0.5) * 18;
    let ly = zone.y + (Math.random() - 0.5) * 12;
    let miss = false;

    if (power > 82 && Math.random() < ((power - 82) / 18) * 0.34) {
      miss = true;
      if (zone.height === 'top' && (zone.side === 'center' || Math.random() < 0.5)) ly = GOAL.top - (8 + Math.random() * 18);
      else if (zone.side === 'left') lx = GOAL.left - (6 + Math.random() * 24);
      else if (zone.side === 'right') lx = GOAL.right + (6 + Math.random() * 24);
      else ly = GOAL.top - 12;
    }

    const woodwork =
      (Math.abs(lx - GOAL.left) <= 9 && ly >= GOAL.top - 6 && ly <= GOAL.bottom) ||
      (Math.abs(lx - GOAL.right) <= 9 && ly >= GOAL.top - 6 && ly <= GOAL.bottom) ||
      (Math.abs(ly - GOAL.top) <= 9 && lx >= GOAL.left - 6 && lx <= GOAL.right + 6);

    return { sx: BALL_START.x, sy: BALL_START.y, lx, ly, dur, arc, miss, woodwork };
  }

  function pickKeeperDive(zone, mode) {
    const sides = ['left', 'center', 'right'];
    const heights = ['top', 'middle', 'bottom'];
    let read = mode === 'practice' ? 0.32 : 0.40;
    let delay = mode === 'practice' ? 145 : 115;
    let speed = mode === 'practice' ? 430 : 500;
    let reach = mode === 'practice' ? 42 : 48;

    if (mode === 'challenge') {
      read = Math.min(0.68, 0.28 + (state.challenge.level - 1) * 0.06);
      ({ delay, speed, reach } = state.challenge);
    }

    const dir = Math.random() < read ? zone.side : sides.filter((s) => s !== zone.side)[Math.floor(Math.random() * 2)];
    const h = Math.random() < 0.62 ? zone.height : heights[Math.floor(Math.random() * 3)];
    return {
      dir, height: h, delay, speed, reach,
      tx: dir === 'left' ? 336 : dir === 'right' ? 664 : 500,
      ty: h === 'top' ? 62 : h === 'bottom' ? 152 : 108,
    };
  }

  function checkOutcome(traj, keeper) {
    if (traj.woodwork) return { outcome: 'MISS!', close: false, woodwork: true };
    const inGoal = traj.lx >= GOAL.left + 5 && traj.lx <= GOAL.right - 5 && traj.ly >= GOAL.top + 5 && traj.ly <= GOAL.bottom;
    if (!inGoal || traj.miss) return { outcome: 'MISS!', close: false, woodwork: false };

    const diveSec = Math.max(0, (traj.dur - keeper.delay) / 1000);
    const total = Math.hypot(keeper.tx - GOAL.centerX, keeper.ty - GOAL.centerY);
    const prog = total > 0 ? Math.min(1, (diveSec * keeper.speed) / total) : 1;
    const kx = GOAL.centerX + (keeper.tx - GOAL.centerX) * prog;
    const ky = GOAL.centerY + (keeper.ty - GOAL.centerY) * prog;
    const dist = Math.hypot(traj.lx - kx, traj.ly - ky);

    if (dist <= keeper.reach) return { outcome: 'SAVED!', close: dist >= keeper.reach * 0.62, woodwork: false };
    return { outcome: 'GOAL!', close: false, woodwork: false };
  }

  // --- Animations ---
  function replayClass(el, cls) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  function shakeStage() {
    const stage = $('game-stage');
    if (!stage) return;
    clearTimeout(shakeTimer);
    replayClass(stage, 'stage-shake');
    shakeTimer = setTimeout(() => stage.classList.remove('stage-shake'), 340);
  }

  function spawnFX(x, y, outcome, woodwork) {
    const layer = $('shot-impact-layer');
    if (!layer) return;
    const ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    ring.setAttribute('cx', x); ring.setAttribute('cy', y); ring.setAttribute('r', '18');
    ring.setAttribute('fill', 'none'); ring.setAttribute('stroke-width', '4');
    ring.setAttribute('stroke', woodwork ? '#f8fafc' : outcome === 'GOAL!' ? '#10b981' : outcome === 'SAVED!' ? '#f59e0b' : '#f43f5e');
    ring.classList.add('impact-ring');
    layer.appendChild(ring);
    setTimeout(() => ring.remove(), 450);

    if (outcome === 'GOAL!') {
      const colors = ['#10b981', '#fbbf24', '#38bdf8', '#f43f5e', '#ffffff'];
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.3, d = 36 + Math.random() * 52;
        const p = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        p.setAttribute('x', x - 3); p.setAttribute('y', y - 3); p.setAttribute('width', '6'); p.setAttribute('height', '6'); p.setAttribute('rx', '1.5');
        p.setAttribute('fill', colors[i % colors.length]);
        p.style.setProperty('--tx', `${(Math.cos(a) * d).toFixed(1)}px`);
        p.style.setProperty('--ty', `${(Math.sin(a) * d - 20).toFixed(1)}px`);
        p.classList.add('celebration-particle');
        layer.appendChild(p);
        setTimeout(() => p.remove(), 760);
      }
    }
  }

  function runUp(onKick) {
    const striker = $('striker-entity');
    if (!striker?.animate) { onKick(); return; }
    striker.classList.remove('striker-ready');
    strikerAnim?.cancel();
    strikerAnim = striker.animate(
      [
        { transform: `translate(${STRIKER_START.x}px, ${STRIKER_START.y}px) scale(1)` },
        { transform: 'translate(454px, 518px) scale(0.95)', offset: 0.55 },
        { transform: 'translate(476px, 496px) scale(0.92) rotate(8deg)' },
      ],
      { duration: 240, easing: 'cubic-bezier(0.32, 0.08, 0.24, 1)', fill: 'forwards' }
    );
    setTimeout(onKick, 230);
  }

  function diveKeeper(decision, dur) {
    const keeper = $('goalkeeper-entity');
    if (!keeper) return;
    keeperAnim?.cancel();
    clearTimeout(keeperTimer);
    keeperTimer = setTimeout(() => {
      keeper.classList.add('keeper-diving');
      sfx('dive');
      const sign = decision.dir === 'left' ? -1 : decision.dir === 'right' ? 1 : 0;
      const ty = decision.height === 'top' ? -26 : decision.height === 'bottom' ? 16 : -4;
      const rot = (decision.height === 'bottom' ? 72 : 56) * sign;
      keeperAnim = keeper.animate(
        [{ transform: 'translate(0px, 0px) rotate(0deg)' }, { transform: `translate(${152 * sign}px, ${ty}px) rotate(${rot}deg)` }],
        { duration: Math.max(180, dur - decision.delay), easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
      );
    }, decision.delay);
  }

  function flyBall(traj, res, onHit) {
    cancelAnimationFrame(ballRaf);
    const ball = $('football-entity'), shadow = $('ball-shadow-group');
    let last = performance.now(), p = 0;
    ball?.classList.remove('ball-hover-effect');

    function step(now) {
      const dt = Math.min(50, now - last);
      last = now;
      const slow = (res.close || res.woodwork) && p > 0.72 && p < 0.98 ? 0.45 : 1;
      p = Math.min(1, p + (dt * slow) / traj.dur);

      const ease = 1 - Math.pow(1 - p, 2.2);
      const x = traj.sx + (traj.lx - traj.sx) * ease;
      const y = traj.sy + (traj.ly - traj.sy) * ease - Math.sin(p * Math.PI) * traj.arc;
      const spin = ease * 560 * (traj.lx >= traj.sx ? 1 : -1);

      ball?.setAttribute('transform', `translate(${x.toFixed(2)}, ${y.toFixed(2)}) scale(${(1 - ease * 0.56).toFixed(3)}) rotate(${spin.toFixed(1)})`);
      if (shadow) {
        const sx = BALL_START.shadowX + (traj.lx - BALL_START.shadowX) * ease;
        const sy = BALL_START.shadowY + (GOAL.bottom + 4 - BALL_START.shadowY) * ease;
        shadow.setAttribute('transform', `translate(${sx.toFixed(2)}, ${sy.toFixed(2)}) scale(${(1 - ease * 0.55).toFixed(3)})`);
      }

      if (p < 1) { ballRaf = requestAnimationFrame(step); return; }

      if (ball) {
        let ex = traj.lx, ey = traj.ly - 12, es = 0.36;
        if (res.woodwork) { ex += traj.lx < GOAL.centerX ? -55 : 55; ey += 26; es = 0.48; }
        else if (res.outcome === 'GOAL!') { ey = Math.min(GOAL.bottom - 10, traj.ly + 18); es = 0.40; }
        else if (res.outcome === 'SAVED!') { ex += traj.lx < GOAL.centerX ? -52 : 52; ey = Math.min(GOAL.bottom + 24, traj.ly + 38); es = 0.52; }
        ball.style.transition = 'transform 0.26s ease-out';
        ball.setAttribute('transform', `translate(${ex.toFixed(2)}, ${ey.toFixed(2)}) scale(${es})`);
        setTimeout(() => { if (ball) ball.style.transition = ''; }, 280);
      }
      onHit();
    }
    ballRaf = requestAnimationFrame(step);
  }

  function resetPositions() {
    cancelAnimationFrame(ballRaf); ballRaf = null;
    keeperAnim?.cancel(); keeperAnim = null;
    strikerAnim?.cancel(); strikerAnim = null;
    clearTimeout(keeperTimer); keeperTimer = null;

    $('game-stage')?.classList.remove('stage-camera-zoom');
    if ($('aim-guide-line')) $('aim-guide-line').style.opacity = '1';
    $('striker-entity')?.setAttribute('transform', `translate(${STRIKER_START.x}, ${STRIKER_START.y})`);
    $('striker-entity')?.classList.add('striker-ready');
    if ($('football-entity')) {
      $('football-entity').style.transition = '';
      $('football-entity').setAttribute('transform', `translate(${BALL_START.x}, ${BALL_START.y}) scale(1)`);
      $('football-entity').classList.add('ball-hover-effect');
    }
    $('ball-shadow-group')?.setAttribute('transform', `translate(${BALL_START.shadowX}, ${BALL_START.shadowY}) scale(1)`);
    $('goalkeeper-entity')?.setAttribute('transform', 'translate(0, 0)');
    $('goalkeeper-entity')?.classList.remove('keeper-diving');
  }

  // --- UI & Double-Tap Controls ---
  function showOverlay(el) {
    if (!el) return;
    el.classList.remove('hidden');
    void el.offsetWidth;
    el.classList.remove('opacity-0', 'pointer-events-none');
  }

  function hideOverlay(el, ms = 300) {
    if (!el) return;
    el.classList.add('opacity-0', 'pointer-events-none');
    setTimeout(() => el.classList.add('hidden'), ms);
  }

  function updateSoundUI() {
    const on = state.sound;
    setText('menu-sound-icon', on ? '🔊' : '🔇');
    setText('menu-sound-text', on ? 'SOUND: ON' : 'SOUND: OFF');
    setText('hud-sound-icon', on ? '🔊' : '🔇');
    setText('hud-sound-label', on ? 'ON' : 'OFF');
    $('hud-sound-btn')?.classList.toggle('text-slate-300', on);
    $('hud-sound-btn')?.classList.toggle('text-slate-500', !on);
  }

  function selectZone(zoneId, play = true) {
    if (state.shooting || state.turn !== 'player' || !ZONES[zoneId]) return;
    state.zoneId = zoneId;
    zoneEls.forEach((el) => el.classList.toggle('target-selected', el.dataset.zone === zoneId));
    const z = ZONES[zoneId];
    const cx = (BALL_START.x + z.x) / 2, cy = (BALL_START.y + z.y) / 2 - (z.height === 'top' ? 50 : 22);
    $('aim-guide-line')?.setAttribute('d', `M ${BALL_START.x} ${BALL_START.y} Q ${cx} ${cy} ${z.x} ${z.y}`);
    setText('controls-target-label', z.label);
    setText('hud-selected-target', z.label);
    if (play) sfx('select');
  }

  function setPower(val) {
    const p = Math.max(20, Math.min(100, Number(val) || 75));
    state.power = p;
    if ($('power-slider')) $('power-slider').value = String(p);
    const lbl = $('power-value-label');
    if (lbl) {
      lbl.textContent = `${p}%`;
      lbl.classList.remove('text-emerald-300', 'text-cyan-300', 'text-amber-300', 'text-rose-400');
      lbl.classList.add(p > 82 ? 'text-rose-400' : p >= 60 ? 'text-amber-300' : 'text-emerald-300');
    }
    setText('hud-power-display', `${p}%`);
  }

  function tapPower(ms) {
    const ratio = (Math.max(70, Math.min(TAP_WINDOW, ms)) - 70) / (TAP_WINDOW - 70);
    return Math.round(95 - ratio * 50);
  }

  function clearTapArm() {
    clearTimeout(state.tapTimer); state.tapTimer = null;
    cancelAnimationFrame(state.tapFrame); state.tapFrame = null;
    state.armedZone = null; state.firstTap = 0;
    zoneEls.forEach((el) => el.classList.remove('target-armed'));
    $('double-tap-meter-track')?.classList.add('hidden');
    setText('double-tap-hint-text', state.doubleTap ? '👆 Tap target twice quickly to shoot' : '🎯 Select target, adjust power & press SHOOT');
  }

  function handleZoneTap(zoneId) {
    if (state.shooting || state.menuOpen || state.helpOpen || state.status === 'finished' || state.turn !== 'player' || !ZONES[zoneId]) return;
    const now = performance.now();
    const isDouble = state.doubleTap && state.armedZone === zoneId && (now - state.firstTap) <= TAP_WINDOW;
    selectZone(zoneId);

    if (isDouble) {
      const p = tapPower(now - state.firstTap);
      clearTapArm();
      setPower(p);
      shootPlayer();
      return;
    }
    if (!state.doubleTap) { clearTapArm(); return; }

    clearTapArm();
    state.armedZone = zoneId;
    state.firstTap = now;
    zoneEls.forEach((el) => el.classList.toggle('target-armed', el.dataset.zone === zoneId));
    $('double-tap-meter-track')?.classList.remove('hidden');
    setText('double-tap-hint-text', `TAP ${ZONES[zoneId].label} AGAIN TO SHOOT!`);

    const tick = (t) => {
      if (state.armedZone !== zoneId) return;
      const elapsed = Math.max(0, t - state.firstTap);
      const rem = Math.max(0, 1 - elapsed / TAP_WINDOW);
      setPower(tapPower(elapsed));
      if ($('double-tap-meter-fill')) $('double-tap-meter-fill').style.transform = `scaleX(${rem.toFixed(3)})`;
      if (rem > 0) state.tapFrame = requestAnimationFrame(tick);
    };
    state.tapFrame = requestAnimationFrame(tick);
    state.tapTimer = setTimeout(() => { if (state.armedZone === zoneId) clearTapArm(); }, TAP_WINDOW);
  }

  function updateTapToggleUI() {
    const on = state.doubleTap;
    setText('double-tap-toggle-label', on ? '2x TAP: ON' : '2x TAP: OFF');
    const btn = $('double-tap-toggle-btn');
    if (btn) {
      btn.classList.toggle('text-emerald-300', on);
      btn.classList.toggle('border-emerald-400/30', on);
      btn.classList.toggle('text-slate-400', !on);
      btn.classList.toggle('border-slate-600/50', !on);
    }
    if (!state.armedZone) setText('double-tap-hint-text', on ? '👆 Tap target twice quickly to shoot' : '🎯 Select target, adjust power & press SHOOT');
  }

  function showBanner(outcome, sub) {
    const banner = $('shot-result-banner'), card = $('shot-result-card'), text = $('shot-result-text');
    if (!banner || !card || !text) return;
    card.classList.remove('result-goal', 'result-saved', 'result-miss');
    text.classList.remove('text-emerald-400', 'text-amber-400', 'text-rose-400');
    card.classList.add(outcome === 'GOAL!' ? 'result-goal' : outcome === 'SAVED!' ? 'result-saved' : 'result-miss');
    text.classList.add(outcome === 'GOAL!' ? 'text-emerald-400' : outcome === 'SAVED!' ? 'text-amber-400' : 'text-rose-400');
    text.textContent = outcome;
    setText('shot-result-sub', sub);
    banner.classList.remove('hidden');
    void card.offsetWidth;
    card.classList.remove('scale-75', 'opacity-0');
    card.classList.add('scale-100', 'opacity-100');
  }

  function hideBanner() {
    const card = $('shot-result-card'), banner = $('shot-result-banner');
    if (!card || !banner) return;
    card.classList.remove('scale-100', 'opacity-100');
    card.classList.add('scale-75', 'opacity-0');
    setTimeout(() => banner.classList.add('hidden'), 200);
  }

  function accuracy() {
    const total = state.stats.goals + state.stats.saves + state.stats.misses;
    return total > 0 ? Math.round((state.stats.goals / total) * 100) : 0;
  }

  function renderDots(el, hist, active) {
    el?.querySelectorAll('span').forEach((dot, i) => {
      const e = hist[i];
      const cls = e === 'goal' ? 'bg-emerald-400 ring-1 ring-emerald-300'
        : (e === 'saved' || e === 'miss') ? 'bg-rose-500 ring-1 ring-rose-300'
        : (i === hist.length && active) ? 'bg-amber-400/80 ring-1 ring-amber-300'
        : 'bg-slate-600/70 border border-slate-500';
      dot.className = `w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full ${cls}`;
    });
  }

  function updateHUD() {
    const m = state.mode, st = $('hud-match-status');
    setText('score-player', String(state.playerScore));
    setText('score-keeper', String(state.aiScore));
    $('score-keeper-wrap')?.classList.toggle('hidden', m === 'practice');
    $('practice-stats-bar')?.classList.toggle('hidden', m !== 'practice');

    if (m === 'practice') {
      setText('player-name-label', 'PRACTICE');
      setText('round-indicator', `SHOT ${state.shots.player}`);
      setText('shots-remaining-label', 'UNLIMITED');
      if (st) { st.textContent = 'PRACTICE • READY'; st.className = 'text-cyan-300 font-bold tracking-wide'; }
      setText('practice-goals', String(state.stats.goals));
      setText('practice-saves', String(state.stats.saves));
      setText('practice-misses', String(state.stats.misses));
      setText('practice-accuracy', `${accuracy()}%`);
    } else if (m === 'challenge') {
      setText('player-name-label', 'YOU');
      setText('keeper-name-label', `KEEPER L${state.challenge.level}`);
      setText('round-indicator', `LVL ${state.challenge.level}`);
      setText('shots-remaining-label', `${state.challenge.lives} LIVES`);
      setText('hud-mode-text', `CHALLENGE LVL ${state.challenge.level}`);
      if (st) { st.textContent = state.status === 'finished' ? 'CHALLENGE OVER' : `LVL ${state.challenge.level} • ${state.challenge.lives} LIVES`; st.className = 'text-amber-300 font-bold tracking-wide'; }
    } else {
      setText('player-name-label', 'YOU');
      setText('keeper-name-label', 'AI RIVAL');
      if (state.status === 'sudden_death') {
        setText('hud-mode-text', 'SUDDEN DEATH');
        setText('round-indicator', `SD R${state.round}`);
        setText('shots-remaining-label', 'TIEBREAKER');
        if (st) { st.textContent = state.turn === 'player' ? 'SUDDEN DEATH • YOUR KICK' : 'SUDDEN DEATH • AI KICK'; st.className = 'text-rose-400 font-bold tracking-wide'; }
      } else if (state.status === 'finished') {
        setText('round-indicator', 'FINAL');
        setText('shots-remaining-label', '0 LEFT');
        if (st) { st.textContent = 'MATCH OVER'; st.className = 'text-slate-300 font-bold tracking-wide'; }
      } else {
        setText('hud-mode-text', 'QUICK SHOOTOUT');
        setText('round-indicator', `SHOT ${Math.min(state.maxRounds, state.shots.player + 1)}/${state.maxRounds}`);
        setText('shots-remaining-label', `${Math.max(0, state.maxRounds - state.shots.player)} LEFT`);
        if (st) {
          st.textContent = state.turn === 'player' ? 'YOUR KICK • READY' : 'AI KICKING...';
          st.className = state.turn === 'player' ? 'text-emerald-400 font-bold tracking-wide' : 'text-rose-400 font-bold tracking-wide';
        }
      }
    }
    renderDots($('striker-dots'), state.strikerDots.slice(-5), state.turn === 'player');
    renderDots($('keeper-dots'), state.keeperDots.slice(-5), state.turn === 'ai');
  }

  // --- Match Flow ---
  function setLocked(locked) {
    state.shooting = locked;
    if (locked) clearTapArm();
    const off = locked || state.turn !== 'player' || state.status === 'finished';
    if ($('shoot-btn')) $('shoot-btn').disabled = off;
    if ($('power-slider')) $('power-slider').disabled = off;
    $('target-grid-layer')?.classList.toggle('target-grid-locked', off);
  }

  function resetMatch(mode = state.mode) {
    state.session += 1;
    state.mode = mode; state.turn = 'player'; state.round = 1;
    state.playerScore = 0; state.aiScore = 0;
    state.shots = { player: 0, ai: 0 };
    state.status = 'active';
    state.challenge = { level: 1, lives: 3, delay: 165, speed: 420, reach: 42 };
    state.stats = { goals: 0, saves: 0, misses: 0 };
    state.strikerDots = []; state.keeperDots = [];
    state.shooting = false; state.scored = false;

    hideOverlay($('match-result-modal'));
    hideBanner();
    resetPositions();
    setLocked(false);
    updateHUD();
  }

  function recordOutcome(kicker, outcome) {
    if (state.scored || state.status === 'finished') return;
    state.scored = true;
    const tag = outcome === 'GOAL!' ? 'goal' : outcome === 'SAVED!' ? 'saved' : 'miss';

    if (kicker === 'player') {
      state.shots.player += 1;
      state.strikerDots.push(tag);
      if (outcome === 'GOAL!') { state.playerScore += 1; state.stats.goals += 1; }
      else if (outcome === 'SAVED!') state.stats.saves += 1;
      else state.stats.misses += 1;

      if (state.mode === 'challenge') {
        if (outcome === 'GOAL!') {
          const lvl = ++state.challenge.level;
          state.challenge.delay = Math.max(65, 165 - (lvl - 1) * 16);
          state.challenge.speed = Math.min(640, 420 + (lvl - 1) * 35);
          state.challenge.reach = Math.min(56, 42 + (lvl - 1) * 2.5);
        } else {
          state.challenge.lives -= 1;
          state.aiScore += 1;
        }
      }
    } else {
      state.shots.ai += 1;
      state.keeperDots.push(tag);
      if (outcome === 'GOAL!') state.aiScore += 1;
    }
  }

  function nextTurn() {
    if (state.mode === 'practice') { state.round += 1; return 'continue'; }
    if (state.mode === 'challenge') {
      if (state.challenge.lives <= 0) { state.status = 'finished'; return 'finished'; }
      state.round += 1; return 'continue';
    }
    if (state.turn === 'player') { state.turn = 'ai'; return 'ai_turn'; }

    if (state.shots.player >= state.maxRounds && state.shots.ai >= state.maxRounds && state.shots.player === state.shots.ai) {
      if (state.playerScore !== state.aiScore) { state.status = 'finished'; return 'finished'; }
      state.status = 'sudden_death';
    }
    state.round += 1;
    state.turn = 'player';
    return 'continue';
  }

  function showResultModal() {
    const ch = state.mode === 'challenge';
    const win = ch ? state.challenge.level >= 5 : state.playerScore > state.aiScore;
    const title = $('result-outcome-title');

    setText('result-outcome-badge', ch ? `REACHED LEVEL ${state.challenge.level}` : state.round > state.maxRounds ? 'SUDDEN DEATH COMPLETE' : 'FULL TIME');
    if (title) {
      title.textContent = win ? 'VICTORY!' : 'DEFEAT!';
      title.classList.remove('text-emerald-400', 'text-rose-400');
      title.classList.add(win ? 'text-emerald-400' : 'text-rose-400');
    }
    setText('result-outcome-sub', ch
      ? (win ? `Outstanding! You conquered Level ${state.challenge.level}!` : `Out of lives at Level ${state.challenge.level}.`)
      : (win ? 'You won the penalty shootout!' : 'The AI Rival won the shootout.'));
    setText('result-player-score', String(state.playerScore));
    setText('result-ai-score', String(state.aiScore));
    setText('result-ai-label', ch ? 'KEEPER STOPS' : 'AI RIVAL');
    setText('result-stat-goals', String(state.stats.goals));
    setText('result-stat-saves', String(state.stats.saves));
    setText('result-stat-misses', String(state.stats.misses));
    setText('result-stat-accuracy', `${accuracy()}%`);
    showOverlay($('match-result-modal'));
  }

  function performShot(kicker, zone, power) {
    if (!zone || state.status === 'finished') return;
    const session = state.session;
    state.scored = false;
    setLocked(true);
    if ($('aim-guide-line')) $('aim-guide-line').style.opacity = '0';
    $('game-stage')?.classList.add('stage-camera-zoom');

    const traj = getTrajectory(zone, power);
    const keeper = pickKeeperDive(zone, kicker === 'player' ? state.mode : 'match');
    const res = checkOutcome(traj, keeper);

    runUp(() => {
      if (session !== state.session) return;
      sfx('kick', power);
      if (power >= 86) shakeStage();
      diveKeeper(keeper, traj.dur);

      flyBall(traj, res, () => {
        if (session !== state.session) return;
        spawnFX(traj.lx, traj.ly, res.outcome, res.woodwork);

        if (res.woodwork) { shakeStage(); sfx('post'); }
        else if (res.outcome === 'GOAL!') { replayClass($('goal-net-curtain'), 'net-ripple'); replayClass($('goal-net-back'), 'net-ripple'); shakeStage(); sfx('goal'); }
        else if (res.outcome === 'SAVED!') { shakeStage(); sfx('save'); }
        else sfx('miss');

        recordOutcome(kicker, res.outcome);
        const step = nextTurn();
        updateHUD();

        const sub = res.woodwork ? 'OFF THE WOODWORK!'
          : kicker === 'player'
            ? (res.outcome === 'GOAL!' ? `${zone.label} • ${power}% POWER` : res.outcome === 'SAVED!' ? (res.close ? `FINGERTIP SAVE! • ${zone.label}` : `KEEPER DENIED ${zone.label}`) : `OFF TARGET • ${power}% POWER`)
            : (res.outcome === 'GOAL!' ? `AI SCORED • ${zone.label}` : res.outcome === 'SAVED!' ? (res.close ? 'INCREDIBLE FINGERTIP SAVE!' : 'SAVED BY YOUR KEEPER!') : 'AI SHOT OFF TARGET!');
        showBanner(res.outcome, sub);

        setTimeout(() => {
          if (session !== state.session) return;
          hideBanner();
          resetPositions();
          if (step === 'finished') { setLocked(true); updateHUD(); showResultModal(); }
          else if (step === 'ai_turn') { setLocked(true); updateHUD(); setTimeout(() => shootAI(session), 600); }
          else { setLocked(false); updateHUD(); sfx('whistle'); }
        }, 1350);
      });
    });
  }

  function shootPlayer() {
    if (state.shooting || state.menuOpen || state.helpOpen || state.status === 'finished' || state.turn !== 'player') return;
    performShot('player', ZONES[state.zoneId], state.power);
  }

  function shootAI(session) {
    if (session !== state.session || state.status === 'finished' || state.turn !== 'ai') return;
    performShot('ai', ZONES[ZONE_IDS[Math.floor(Math.random() * ZONE_IDS.length)]], Math.floor(55 + Math.random() * 38));
  }

  // --- Navigation & Events ---
  function startMode(mode) {
    state.menuOpen = false;
    resetMatch(mode);
    hideOverlay($('main-menu'));
    startAmbience();
    sfx('whistle');
    const meta = {
      match:     { title: 'QUICK SHOOTOUT', icon: '🏆', text: 'QUICK SHOOTOUT' },
      practice:  { title: 'TRAINING',       icon: '🎯', text: 'PRACTICE' },
      challenge: { title: 'TARGET RUN',     icon: '⚡', text: 'CHALLENGE LVL 1' },
    }[mode] || { title: 'QUICK SHOOTOUT', icon: '🏆', text: 'QUICK SHOOTOUT' };
    setText('hud-match-title', meta.title);
    setText('hud-mode-icon', meta.icon);
    setText('hud-mode-text', meta.text);
    updateHUD();
  }

  function openMenu() {
    state.session += 1;
    state.menuOpen = true;
    state.status = 'menu';
    state.shooting = false;
    clearTapArm();
    stopAmbience();
    hideOverlay($('match-result-modal'));
    hideBanner();
    resetPositions();
    showOverlay($('main-menu'));
  }

  const toggleSound = () => {
    state.sound = !state.sound;
    if (!state.sound) stopAmbience();
    else if (!state.menuOpen) startAmbience();
    updateSoundUI();
    sfx('button');
  };
  const openHelp = () => { state.helpOpen = true; sfx('button'); showOverlay($('instructions-modal')); };
  const closeHelp = () => { state.helpOpen = false; sfx('button'); hideOverlay($('instructions-modal')); };

  $('menu-btn-play')?.addEventListener('click', () => { sfx('button'); startMode('match'); });
  $('menu-btn-practice')?.addEventListener('click', () => { sfx('button'); startMode('practice'); });
  $('menu-btn-challenge')?.addEventListener('click', () => { sfx('button'); startMode('challenge'); });
  $('menu-btn-sound')?.addEventListener('click', toggleSound);
  $('hud-sound-btn')?.addEventListener('click', toggleSound);
  $('menu-btn-instructions')?.addEventListener('click', openHelp);
  $('hud-help-btn')?.addEventListener('click', openHelp);
  $('instructions-close-x')?.addEventListener('click', closeHelp);
  $('instructions-close-btn')?.addEventListener('click', closeHelp);
  $('instructions-modal')?.addEventListener('click', (e) => { if (e.target === $('instructions-modal')) closeHelp(); });
  $('hud-menu-btn')?.addEventListener('click', () => { sfx('button'); openMenu(); });
  $('practice-reset-btn')?.addEventListener('click', () => { if (state.mode === 'practice') { sfx('button'); resetMatch('practice'); } });
  $('result-play-again-btn')?.addEventListener('click', () => { sfx('button'); resetMatch(state.mode); });
  $('result-main-menu-btn')?.addEventListener('click', () => { sfx('button'); openMenu(); });

  $('double-tap-toggle-btn')?.addEventListener('click', () => {
    state.doubleTap = !state.doubleTap;
    clearTapArm();
    updateTapToggleUI();
    sfx('button');
  });

  zoneEls.forEach((el) => {
    el.addEventListener('pointerdown', (e) => {
      if (e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      handleZoneTap(el.dataset.zone);
    });
  });

  $('power-slider')?.addEventListener('input', (e) => { clearTapArm(); setPower(e.target.value); });
  $('shoot-btn')?.addEventListener('click', () => { clearTapArm(); shootPlayer(); });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (state.helpOpen) closeHelp();
      else if (!state.menuOpen) openMenu();
      return;
    }
    if (state.menuOpen || state.helpOpen || state.shooting || state.status === 'finished' || state.turn !== 'player') return;
    const c = ZONES[state.zoneId];
    if (!c) return;

    if (e.key === 'ArrowLeft') { e.preventDefault(); selectZone(GRID[c.row][Math.max(0, c.col - 1)]); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); selectZone(GRID[c.row][Math.min(2, c.col + 1)]); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); selectZone(GRID[Math.max(0, c.row - 1)][c.col]); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); selectZone(GRID[Math.min(2, c.row + 1)][c.col]); }
    else if (e.key === ' ' || e.key === 'Enter') {
      if (e.key === 'Enter' && document.activeElement?.tagName === 'BUTTON' && document.activeElement !== $('shoot-btn')) return;
      e.preventDefault();
      shootPlayer();
    }
  });

  updateSoundUI();
  updateTapToggleUI();
  selectZone('middle-center', false);
  setPower(75);
  updateHUD();
});
