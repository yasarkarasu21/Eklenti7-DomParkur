(() => {
  const CFG_KEY = 'dom_parkur_cfg_v1';
  const REC_KEY = 'dom_parkur_records_v1';
  const ROOT_ID = 'dom-parkur-root';

  if (window.__DOM_PARKUR_API__) {
    window.__DOM_PARKUR_API__.restart();
    return;
  }

  let cfg = { character: 'ninja', mode: 'classic', sound: true };
  let hostEl = null;
  let shadow = null;
  let canvas = null;
  let ctx = null;
  let rafId = 0;
  let running = false;
  let finished = false;
  let gameOver = false;

  let worldW = window.innerWidth;
  let worldH = Math.max(window.innerHeight * 1.5, 1600);
  let camY = 0;
  let shakeTime = 0;
  let shakeMag = 0;
  let elapsed = 0;
  let lastTs = 0;
  let guideTimer = 5.5;

  let platforms = [];
  let coins = [];
  let pads = [];
  let drones = [];
  let powerups = [];
  let particles = [];
  let popups = [];
  let trail = [];
  let checkpoint = null;
  let checkpointReached = false;
  let boss = null;
  let flag = { x: 200, y: 1200 };

  let score = 0;
  let coinsGot = 0;
  let stomped = 0;
  let combo = 0;
  let comboTimer = 0;
  let hearts = 3;
  let invulnTimer = 0;

  let magnetTimer = 0;
  let shieldTimer = 0;
  let jetpackTimer = 0;

  const keys = { left: false, right: false, jump: false, dash: false };
  let jumpBuffer = 0;
  let coyoteTimer = 0;
  let dashCooldown = 0;
  let dashTimer = 0;
  let dashDir = 1;
  let wallSlideDir = 0;

  const player = {
    x: 120,
    y: 40,
    w: 28,
    h: 34,
    vx: 0,
    vy: 0,
    facing: 1,
    onGround: false,
    jumpsLeft: 2,
    scaleX: 1,
    scaleY: 1,
    runPhase: 0,
    scarf: []
  };

  let audioCtx = null;

  function playTone(freq, endFreq, dur, type = 'square', vol = 0.08) {
    if (!cfg.sound) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      const now = audioCtx.currentTime;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.01);
    } catch (_) {}
  }

  function sfxJump(isDouble) { playTone(isDouble ? 440 : 280, isDouble ? 820 : 540, 0.13, 'square', 0.06); }
  function sfxDash() { playTone(540, 170, 0.14, 'sawtooth', 0.05); }
  function sfxCoin(c) {
    const base = 660 + Math.min(c, 8) * 55;
    playTone(base, base * 1.45, 0.11, 'triangle', 0.08);
  }
  function sfxBounce() { playTone(220, 920, 0.22, 'sine', 0.09); }
  function sfxStomp() { playTone(320, 90, 0.16, 'sawtooth', 0.08); }
  function sfxPowerup() {
    playTone(440, 660, 0.1, 'triangle', 0.08);
    setTimeout(() => playTone(660, 990, 0.14, 'triangle', 0.08), 90);
  }
  function sfxCheckpoint() {
    [440, 554, 659].forEach((f, idx) => setTimeout(() => playTone(f, f * 1.04, 0.14, 'sine', 0.08), idx * 80));
  }
  function sfxHurt() { playTone(210, 70, 0.25, 'sawtooth', 0.09); }
  function sfxWin() {
    [523, 659, 784, 1046].forEach((f, idx) => setTimeout(() => playTone(f, f * 1.04, 0.18, 'triangle', 0.08), idx * 110));
  }

  function spawnParticles(x, y, color, count, speed = 170) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.3 + Math.random() * 0.7) * speed;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        r: 2.5 + Math.random() * 3.5,
        color,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7
      });
    }
  }

  function addPopup(x, y, text, color = '#facc15') {
    popups.push({ x, y, text, color, life: 1.05, maxLife: 1.05 });
  }

  function triggerShake(mag, dur) {
    shakeMag = Math.max(shakeMag, mag);
    shakeTime = Math.max(shakeTime, dur);
  }

  function scanLevel() {
    worldW = window.innerWidth;
    const docH = Math.max(
      document.body ? document.body.scrollHeight : 0,
      document.documentElement ? document.documentElement.scrollHeight : 0,
      window.innerHeight * 1.6
    );
    worldH = Math.min(docH, 6400);

    const sx = window.scrollX;
    const sy = window.scrollY;
    const candidates = [];
    const selector = 'h1, h2, h3, h4, img, button, a, input, nav, header, article, li, p, blockquote, pre, figure, [role="button"], [class*="card"]';
    const nodes = document.querySelectorAll(selector);

    for (let i = 0; i < nodes.length && candidates.length < 480; i++) {
      const el = nodes[i];
      if (el.closest && el.closest(`#${ROOT_ID}`)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 38 || rect.width > worldW * 0.85) continue;
      if (rect.height < 14 || rect.height > 340) continue;
      const absTop = rect.top + sy;
      const absLeft = rect.left + sx;
      if (absTop < 95 || absTop > worldH - 140) continue;
      if (absLeft + rect.width < 12 || absLeft > worldW - 46) continue;

      const cs = window.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.15) continue;

      const tag = el.tagName.toLowerCase();
      let kind = 'box';
      if (tag === 'img' || tag === 'figure') kind = 'img';
      else if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') kind = 'heading';
      else if (tag === 'button' || tag === 'a' || tag === 'input') kind = 'action';

      candidates.push({
        x: Math.max(8, Math.round(absLeft)),
        y: Math.round(absTop),
        w: Math.round(Math.min(rect.width, worldW - Math.max(8, absLeft) - 42)),
        h: Math.round(rect.height),
        kind,
        synthetic: false,
        moving: false,
        vx: 0,
        minX: 0,
        maxX: 0
      });
    }

    candidates.sort((a, b) => a.y - b.y || b.w - a.w);

    platforms = [];
    for (const c of candidates) {
      let dup = false;
      for (const p of platforms) {
        if (Math.abs(p.y - c.y) < 24) {
          const overlapX = Math.min(p.x + p.w, c.x + c.w) - Math.max(p.x, c.x);
          if (overlapX > Math.min(p.w, c.w) * 0.45) {
            dup = true;
            break;
          }
        }
      }
      if (!dup) platforms.push(c);
    }

    platforms.unshift({
      x: Math.round(Math.max(24, worldW * 0.12)),
      y: 112,
      w: 155,
      h: 14,
      kind: 'start',
      synthetic: true,
      moving: false,
      vx: 0,
      minX: 0,
      maxX: 0
    });

    let lastX = Math.round(worldW * 0.28);
    let movingCount = 0;
    for (let bandY = 230; bandY < worldH - 150; bandY += 135) {
      const hasInBand = platforms.some((p) => p.y >= bandY - 68 && p.y <= bandY + 68);
      if (!hasInBand) {
        const bw = 118 + Math.floor(Math.random() * 52);
        const shift = (Math.random() > 0.5 ? 1 : -1) * (120 + Math.random() * 140);
        lastX = Math.max(36, Math.min(worldW - bw - 60, Math.round(lastX + shift)));
        const isMoving = movingCount < 6 && bandY > 360 && Math.random() < 0.45;
        if (isMoving) movingCount++;
        platforms.push({
          x: lastX,
          y: bandY,
          w: bw,
          h: 14,
          kind: isMoving ? 'moving' : 'cloud',
          synthetic: true,
          moving: isMoving,
          vx: isMoving ? (movingCount % 2 === 0 ? 95 : -95) : 0,
          minX: 30,
          maxX: Math.max(60, worldW - bw - 56)
        });
      }
    }

    platforms.push({
      x: 0,
      y: worldH - 54,
      w: worldW,
      h: 54,
      kind: 'floor',
      synthetic: true,
      moving: false,
      vx: 0,
      minX: 0,
      maxX: 0
    });

    platforms.sort((a, b) => a.y - b.y);

    coins = [];
    pads = [];
    drones = [];
    powerups = [];

    const coinTarget = Math.min(44, Math.max(12, Math.floor(worldH / 110)));
    const playable = platforms.filter((p) => p.kind !== 'start' && p.kind !== 'floor');
    const step = Math.max(1, Math.floor(playable.length / coinTarget));
    const powerTypes = ['magnet', 'shield', 'jetpack'];
    let powerIdx = 0;

    playable.forEach((p, idx) => {
      if (idx % step === 0 && coins.length < coinTarget) {
        const count = p.w > 220 ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const cx = p.x + Math.round(((k + 1) / (count + 1)) * p.w);
          coins.push({ x: cx, y: p.y - 20, r: 9, got: false, bob: Math.random() * 6.28 });
        }
      }

      if (p.w >= 90 && !p.moving && idx % (cfg.mode === 'chill' ? 5 : 9) === 3 && p.y > 240 && p.y < worldH - 180) {
        pads.push({ x: p.x + Math.round(p.w * 0.5) - 18, y: p.y - 8, w: 36, h: 8, spring: 0 });
      }

      if (p.w >= 85 && !p.moving && idx > 2 && idx % 11 === 5 && powerups.length < 6 && p.y < worldH - 220) {
        powerups.push({
          x: p.x + Math.round(p.w * 0.5),
          y: p.y - 26,
          r: 13,
          type: powerTypes[powerIdx++ % powerTypes.length],
          got: false,
          bob: Math.random() * 6.28
        });
      }

      if (cfg.mode !== 'chill' && !p.moving && p.w >= 165 && p.y > 300 && p.y < worldH - 200 && idx % (cfg.mode === 'speedrun' ? 6 : 8) === 4 && drones.length < 13) {
        drones.push({
          x: p.x + p.w * 0.5,
          y: p.y - 18,
          r: 13,
          minX: p.x + 18,
          maxX: p.x + p.w - 18,
          vx: (cfg.mode === 'speedrun' ? 128 : 88) * (idx % 2 === 0 ? 1 : -1),
          alive: true,
          phase: Math.random() * 6.28
        });
      }
    });

    checkpoint = null;
    checkpointReached = false;
    if (worldH >= 1700) {
      const midY = worldH * 0.5;
      let bestP = null;
      let bestDist = Infinity;
      for (const p of playable) {
        if (p.moving || p.w < 90) continue;
        const dist = Math.abs(p.y - midY);
        if (dist < bestDist) {
          bestDist = dist;
          bestP = p;
        }
      }
      if (bestP) {
        checkpoint = { x: bestP.x + Math.round(bestP.w * 0.5), y: bestP.y };
      }
    }

    flag = {
      x: Math.round(Math.max(120, worldW - 125)),
      y: worldH - 54
    };

    if (cfg.mode !== 'chill') {
      boss = {
        x: Math.round(worldW * 0.5),
        y: worldH - 86,
        r: 24,
        hp: 3,
        maxHp: 3,
        minX: 80,
        maxX: Math.max(160, worldW - 190),
        vx: cfg.mode === 'speedrun' ? 170 : 125,
        alive: true,
        hurtTimer: 0,
        phase: 0
      };
    } else {
      boss = null;
    }

    placePlayerAtStart();

    score = 0;
    coinsGot = 0;
    stomped = 0;
    combo = 0;
    comboTimer = 0;
    hearts = cfg.mode === 'chill' ? 5 : 3;
    invulnTimer = 0;
    magnetTimer = 0;
    shieldTimer = 0;
    jetpackTimer = 0;
    dashCooldown = 0;
    dashTimer = 0;
    elapsed = 0;
    guideTimer = 5.5;
    finished = false;
    gameOver = false;
    particles = [];
    popups = [];
    trail = [];

    window.scrollTo({ top: 0, behavior: 'instant' });
    camY = 0;
  }

  function placePlayerAtStart() {
    const startPlat = platforms[0];
    player.x = startPlat.x + 40;
    player.y = startPlat.y - player.h - 2;
    player.vx = 0;
    player.vy = 0;
    player.onGround = false;
    player.jumpsLeft = 2;
    player.facing = 1;
    player.scaleX = 1;
    player.scaleY = 1;
    player.scarf = Array.from({ length: 6 }, () => ({ x: player.x, y: player.y + 16 }));
  }

  function respawnAtCheckpoint() {
    if (!checkpoint || !checkpointReached) {
      restartGame();
      return;
    }
    shadow.getElementById('endModal').classList.remove('show');
    player.x = checkpoint.x - player.w / 2;
    player.y = checkpoint.y - player.h - 4;
    player.vx = 0;
    player.vy = 0;
    hearts = cfg.mode === 'chill' ? 5 : 3;
    invulnTimer = 1.6;
    gameOver = false;
    finished = false;
    addPopup(checkpoint.x, checkpoint.y - 45, 'CHECKPOINT!', '#4ade80');
    spawnParticles(checkpoint.x, checkpoint.y - 24, '#4ade80', 14, 160);
  }

  function mountUI() {
    if (hostEl) return;
    hostEl = document.createElement('div');
    hostEl.id = ROOT_ID;
    hostEl.style.cssText = 'position:fixed;inset:0;z-index:2147483646;pointer-events:none;';
    shadow = hostEl.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        @media print { :host { display: none !important; } }
        * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Inter", Roboto, sans-serif; }
        canvas { position: fixed; inset: 0; width: 100vw; height: 100vh; pointer-events: none; display: block; }
        .hud {
          position: fixed;
          top: 12px;
          left: 50%;
          transform: translateX(-50%);
          display: flex;
          align-items: center;
          gap: 9px;
          padding: 7px 14px;
          border-radius: 999px;
          background: rgba(15, 23, 42, 0.9);
          color: #f8fafc;
          border: 1px solid rgba(148, 163, 184, 0.28);
          box-shadow: 0 10px 30px rgba(2, 6, 23, 0.42);
          backdrop-filter: blur(8px);
          pointer-events: auto;
          font-size: 12px;
          font-weight: 700;
          white-space: nowrap;
        }
        .pill { display: inline-flex; align-items: center; gap: 4px; }
        .sep { width: 1px; height: 14px; background: rgba(148, 163, 184, 0.3); }
        .dash-bar { width: 38px; height: 6px; border-radius: 99px; background: rgba(255,255,255,0.16); overflow: hidden; }
        .dash-fill { height: 100%; width: 100%; background: #38bdf8; transition: width 0.08s linear; }
        .buffs { display: inline-flex; gap: 4px; }
        .buff {
          font-size: 10.5px;
          padding: 2px 7px;
          border-radius: 99px;
          background: rgba(56, 189, 248, 0.22);
          border: 1px solid rgba(56, 189, 248, 0.45);
          color: #e0f2fe;
        }
        .hbtn {
          border: 1px solid rgba(148,163,184,0.35);
          background: rgba(255,255,255,0.08);
          color: #f8fafc;
          font-size: 11px;
          font-weight: 700;
          padding: 4px 9px;
          border-radius: 99px;
          cursor: pointer;
        }
        .hbtn:hover { background: rgba(255,255,255,0.2); }
        .hbtn.exit { border-color: rgba(248,113,113,0.45); color: #fecaca; }
        .hbtn.exit:hover { background: rgba(220,38,38,0.35); color: #fff; }

        .hint {
          position: fixed;
          bottom: 12px;
          left: 50%;
          transform: translateX(-50%);
          padding: 5px 12px;
          border-radius: 999px;
          background: rgba(15, 23, 42, 0.8);
          color: #cbd5e1;
          font-size: 11px;
          font-weight: 600;
          pointer-events: none;
        }
        .hint kbd {
          background: rgba(255,255,255,0.14);
          color: #fff;
          padding: 1px 5px;
          border-radius: 4px;
          font-family: inherit;
          font-size: 10.5px;
        }

        .modal-bg {
          display: none;
          position: fixed;
          inset: 0;
          background: rgba(2, 6, 23, 0.64);
          backdrop-filter: blur(4px);
          align-items: center;
          justify-content: center;
          pointer-events: auto;
        }
        .modal-bg.show { display: flex; }
        .modal {
          width: 355px;
          background: #0f172a;
          color: #f8fafc;
          border: 1px solid rgba(56, 189, 248, 0.35);
          border-radius: 16px;
          padding: 20px;
          text-align: center;
          box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
        }
        .m-badge {
          display: inline-block;
          background: linear-gradient(135deg, #f59e0b, #eab308);
          color: #0f172a;
          font-size: 10.5px;
          font-weight: 800;
          padding: 3px 10px;
          border-radius: 99px;
          margin-bottom: 8px;
        }
        .m-title { font-size: 20px; font-weight: 800; margin-bottom: 4px; }
        .m-sub { font-size: 12px; color: #94a3b8; margin-bottom: 14px; }
        .m-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 8px;
          margin-bottom: 16px;
        }
        .m-stat {
          background: rgba(255,255,255,0.06);
          border: 1px solid rgba(148,163,184,0.16);
          border-radius: 10px;
          padding: 8px;
        }
        .m-val { font-size: 16px; font-weight: 800; color: #38bdf8; }
        .m-lbl { font-size: 10px; color: #94a3b8; margin-top: 2px; }
        .m-actions { display: flex; gap: 8px; flex-wrap: wrap; }
        .m-btn {
          flex: 1;
          min-width: 110px;
          border: none;
          border-radius: 9px;
          padding: 9px 12px;
          font-size: 12px;
          font-weight: 800;
          cursor: pointer;
        }
        .m-btn.primary { background: linear-gradient(135deg, #2563eb, #38bdf8); color: #ffffff; }
        .m-btn.green { background: linear-gradient(135deg, #16a34a, #22c55e); color: #ffffff; }
        .m-btn.ghost { background: rgba(255,255,255,0.1); color: #e2e8f0; }
      </style>
      <canvas id="dpCanvas"></canvas>
      <div class="hud">
        <span class="pill" id="hudHearts">❤️❤️❤️</span>
        <span class="sep"></span>
        <span class="pill">🪙 <span id="hudCoins">0/0</span></span>
        <span class="pill">⭐ <span id="hudScore">0</span></span>
        <span class="pill">⏱ <span id="hudTime">0.0s</span></span>
        <span class="sep"></span>
        <span class="pill" title="Shift ile Dash">⚡ <span class="dash-bar"><span id="hudDash" class="dash-fill"></span></span></span>
        <span id="hudBuffs" class="buffs"></span>
        <button id="btnRestart" class="hbtn">Yenile</button>
        <button id="btnExit" class="hbtn exit">Çık</button>
      </div>
      <div class="hint">
        <kbd>A/D</kbd> Koş • <kbd>Space</kbd> Çift Zıpla / Duvar Zıplaması • <kbd>Shift</kbd> Dash • <kbd>R</kbd> Yenile • <kbd>Alt+P</kbd>/<kbd>ESC</kbd> Çık
      </div>
      <div id="endModal" class="modal-bg">
        <div class="modal">
          <div id="mBadge" class="m-badge" style="display:none;">🏆 YENİ SİTE REKORU!</div>
          <div id="mTitle" class="m-title">Bölüm Tamamlandı!</div>
          <div id="mSub" class="m-sub"></div>
          <div class="m-grid">
            <div class="m-stat"><div id="mScore" class="m-val">0</div><div class="m-lbl">Toplam Skor</div></div>
            <div class="m-stat"><div id="mTime" class="m-val">0.0s</div><div class="m-lbl">Süre</div></div>
            <div class="m-stat"><div id="mCoins" class="m-val">0/0</div><div class="m-lbl">Altın</div></div>
            <div class="m-stat"><div id="mStomp" class="m-val">0</div><div class="m-lbl">Ezilen Drone</div></div>
          </div>
          <div class="m-actions">
            <button id="mCheckpoint" class="m-btn green" style="display:none;">Checkpoint'ten Devam</button>
            <button id="mReplay" class="m-btn primary">Tekrar Oyna</button>
            <button id="mClose" class="m-btn ghost">Siteye Dön</button>
          </div>
        </div>
      </div>
    `;
    document.documentElement.appendChild(hostEl);
    canvas = shadow.getElementById('dpCanvas');
    ctx = canvas.getContext('2d');
    resizeCanvas();

    shadow.getElementById('btnRestart').addEventListener('click', () => restartGame());
    shadow.getElementById('btnExit').addEventListener('click', () => destroyGame());
    shadow.getElementById('mReplay').addEventListener('click', () => restartGame());
    shadow.getElementById('mCheckpoint').addEventListener('click', () => respawnAtCheckpoint());
    shadow.getElementById('mClose').addEventListener('click', () => destroyGame());
  }

  function resizeCanvas() {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function onKeyDown(e) {
    if (!running) return;
    const code = e.code;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(code)) {
      e.preventDefault();
    }
    if (code === 'ArrowLeft' || code === 'KeyA') keys.left = true;
    if (code === 'ArrowRight' || code === 'KeyD') keys.right = true;
    if (code === 'ArrowUp' || code === 'KeyW' || code === 'Space') {
      if (!keys.jump) jumpBuffer = 0.13;
      keys.jump = true;
    }
    if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyK') {
      if (!keys.dash && dashCooldown <= 0 && !finished && !gameOver) {
        dashTimer = 0.14;
        dashCooldown = 0.85;
        dashDir = keys.left ? -1 : keys.right ? 1 : player.facing;
        player.facing = dashDir;
        player.vy = 0;
        player.scaleX = 1.35;
        player.scaleY = 0.72;
        sfxDash();
        spawnParticles(player.x + player.w / 2, player.y + player.h / 2, '#38bdf8', 10, 140);
      }
      keys.dash = true;
    }
    if (code === 'KeyR') restartGame();
    if (code === 'Escape') destroyGame();
  }

  function onKeyUp(e) {
    const code = e.code;
    if (code === 'ArrowLeft' || code === 'KeyA') keys.left = false;
    if (code === 'ArrowRight' || code === 'KeyD') keys.right = false;
    if (code === 'ArrowUp' || code === 'KeyW' || code === 'Space') {
      keys.jump = false;
      if (player.vy < -240 && jetpackTimer <= 0) player.vy *= 0.62;
    }
    if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyK') keys.dash = false;
  }

  async function saveRecord(isWin) {
    if (!isWin) return false;
    const host = window.location.hostname || 'local';
    try {
      const res = await chrome.storage.local.get(REC_KEY);
      const recs = res[REC_KEY] || {};
      const prev = recs[host];
      const isNew = !prev || score > prev.score || (score === prev.score && elapsed < prev.time);
      if (isNew) {
        recs[host] = { score, time: Number(elapsed.toFixed(1)), coins: coinsGot, totalCoins: coins.length, date: Date.now() };
        await chrome.storage.local.set({ [REC_KEY]: recs });
      }
      return isNew;
    } catch (_) {
      return false;
    }
  }

  async function showEndModal(isWin) {
    const isNewRec = await saveRecord(isWin);
    const modal = shadow.getElementById('endModal');
    shadow.getElementById('mBadge').style.display = isNewRec ? 'inline-block' : 'none';
    shadow.getElementById('mTitle').textContent = isWin ? '🏁 Bölüm Tamamlandı!' : '💥 Canın Bitti!';
    shadow.getElementById('mSub').textContent = `${window.location.hostname} haritası • ${platforms.length} platform`;
    shadow.getElementById('mScore').textContent = String(score);
    shadow.getElementById('mTime').textContent = `${elapsed.toFixed(1)}s`;
    shadow.getElementById('mCoins').textContent = `${coinsGot}/${coins.length}`;
    shadow.getElementById('mStomp').textContent = String(stomped);
    shadow.getElementById('mCheckpoint').style.display = (!isWin && checkpointReached) ? 'inline-block' : 'none';
    modal.classList.add('show');
  }

  function applyDamage(knockFromX) {
    const px = player.x + player.w / 2;
    const py = player.y + player.h / 2;
    if (shieldTimer > 0) {
      shieldTimer = 0;
      invulnTimer = 1.0;
      player.vy = -340;
      player.vx = (px < knockFromX ? -1 : 1) * 260;
      sfxBounce();
      triggerShake(7, 0.18);
      spawnParticles(px, py, '#38bdf8', 18, 220);
      addPopup(px, py - 18, '🛡️ KALKAN KORUDU!', '#38bdf8');
      return;
    }
    hearts--;
    invulnTimer = 1.25;
    player.vy = -380;
    player.vx = (px < knockFromX ? -1 : 1) * 280;
    sfxHurt();
    triggerShake(9, 0.22);
    spawnParticles(px, py, '#ef4444', 14, 190);
    addPopup(px, py - 18, '-1 CAN', '#f87171');
    if (hearts <= 0) {
      gameOver = true;
      showEndModal(false);
    }
  }

  function update(dt) {
    if (finished || gameOver) {
      updateParticles(dt);
      return;
    }

    elapsed += dt;
    if (guideTimer > 0) guideTimer = Math.max(0, guideTimer - dt);
    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) combo = 0;
    }
    if (invulnTimer > 0) invulnTimer -= dt;
    if (magnetTimer > 0) magnetTimer = Math.max(0, magnetTimer - dt);
    if (shieldTimer > 0) shieldTimer = Math.max(0, shieldTimer - dt);
    if (jetpackTimer > 0) jetpackTimer = Math.max(0, jetpackTimer - dt);
    if (dashCooldown > 0) dashCooldown = Math.max(0, dashCooldown - dt);
    if (jumpBuffer > 0) jumpBuffer -= dt;
    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);

    for (const p of platforms) {
      if (!p.moving) continue;
      p.prevX = p.x;
      p.x += p.vx * dt;
      if (p.x < p.minX) { p.x = p.minX; p.vx = Math.abs(p.vx); }
      if (p.x > p.maxX) { p.x = p.maxX; p.vx = -Math.abs(p.vx); }
    }

    const maxSpeed = cfg.mode === 'speedrun' ? 430 : 345;
    const accel = player.onGround ? 2650 : 1900;
    const friction = player.onGround ? 2200 : 480;
    const gravity = 1520;

    if (dashTimer > 0) {
      dashTimer -= dt;
      player.vx = dashDir * 790;
      player.vy = 0;
      trail.push({ x: player.x, y: player.y, life: 0.18, maxLife: 0.18 });
    } else {
      if (keys.left && !keys.right) {
        player.vx = Math.max(-maxSpeed, player.vx - accel * dt);
        player.facing = -1;
      } else if (keys.right && !keys.left) {
        player.vx = Math.min(maxSpeed, player.vx + accel * dt);
        player.facing = 1;
      } else {
        if (Math.abs(player.vx) <= friction * dt) player.vx = 0;
        else player.vx -= Math.sign(player.vx) * friction * dt;
      }

      if (jetpackTimer > 0 && keys.jump) {
        player.vy = Math.max(-460, player.vy - 2450 * dt);
        if (Math.random() < 0.7) {
          spawnParticles(player.x + player.w / 2, player.y + player.h, '#f97316', 1, 90);
        }
      } else {
        player.vy = Math.min(920, player.vy + gravity * dt);
      }
    }

    wallSlideDir = 0;
    if (!player.onGround && player.vy > 40) {
      if (player.x <= 8 && keys.left) wallSlideDir = -1;
      else if (player.x + player.w >= worldW - 44 && keys.right) wallSlideDir = 1;
      if (wallSlideDir !== 0) {
        player.vy = Math.min(player.vy, 160);
      }
    }

    if (player.onGround) {
      coyoteTimer = 0.11;
      player.jumpsLeft = 2;
    } else {
      coyoteTimer = Math.max(0, coyoteTimer - dt);
    }

    if (jumpBuffer > 0) {
      if (wallSlideDir !== 0) {
        player.vy = -575;
        player.vx = -wallSlideDir * 390;
        player.facing = -wallSlideDir;
        jumpBuffer = 0;
        player.jumpsLeft = 1;
        player.scaleX = 0.78;
        player.scaleY = 1.24;
        sfxJump(true);
        spawnParticles(player.x + (wallSlideDir > 0 ? player.w : 0), player.y + player.h / 2, '#e2e8f0', 8, 120);
      } else if (coyoteTimer > 0) {
        player.vy = -595;
        player.onGround = false;
        coyoteTimer = 0;
        jumpBuffer = 0;
        player.jumpsLeft = 1;
        player.scaleX = 0.78;
        player.scaleY = 1.26;
        sfxJump(false);
        spawnParticles(player.x + player.w / 2, player.y + player.h, '#e2e8f0', 6, 95);
      } else if (player.jumpsLeft > 0) {
        player.vy = -550;
        jumpBuffer = 0;
        player.jumpsLeft = 0;
        player.scaleX = 0.75;
        player.scaleY = 1.28;
        sfxJump(true);
        spawnParticles(player.x + player.w / 2, player.y + player.h, '#38bdf8', 9, 130);
      }
    }

    const prevBottom = player.y + player.h;
    player.x += player.vx * dt;
    player.y += player.vy * dt;

    if (player.x < 4) { player.x = 4; player.vx = 0; }
    if (player.x + player.w > worldW - 40) { player.x = worldW - 40 - player.w; player.vx = 0; }

    const wasOnGround = player.onGround;
    player.onGround = false;

    if (player.vy >= 0) {
      for (let i = 0; i < platforms.length; i++) {
        const p = platforms[i];
        if (player.x + player.w - 4 > p.x && player.x + 4 < p.x + p.w) {
          if (prevBottom <= p.y + 11 && player.y + player.h >= p.y) {
            player.y = p.y - player.h;
            player.vy = 0;
            player.onGround = true;
            if (p.moving && typeof p.prevX === 'number') {
              player.x += (p.x - p.prevX);
            }
            if (!wasOnGround) {
              player.scaleX = 1.24;
              player.scaleY = 0.78;
              spawnParticles(player.x + player.w / 2, p.y, '#94a3b8', 5, 75);
            }
            break;
          }
        }
      }
    }

    player.scaleX += (1 - player.scaleX) * Math.min(1, dt * 14);
    player.scaleY += (1 - player.scaleY) * Math.min(1, dt * 14);
    if (player.onGround && Math.abs(player.vx) > 25) player.runPhase += dt * 14;

    const anchorX = player.x + player.w * 0.5 - player.facing * 8;
    const anchorY = player.y + 14;
    player.scarf[0].x = anchorX;
    player.scarf[0].y = anchorY;
    for (let i = 1; i < player.scarf.length; i++) {
      const prev = player.scarf[i - 1];
      const cur = player.scarf[i];
      cur.x += (prev.x - player.facing * 5 - cur.x) * Math.min(1, dt * 22);
      cur.y += (prev.y + 1.5 - cur.y) * Math.min(1, dt * 22);
    }

    for (const pad of pads) {
      if (pad.spring > 0) pad.spring = Math.max(0, pad.spring - dt * 5);
      if (
        player.vy >= 0 &&
        player.x + player.w > pad.x &&
        player.x < pad.x + pad.w &&
        player.y + player.h >= pad.y - 4 &&
        player.y + player.h <= pad.y + pad.h + 14
      ) {
        player.vy = -870;
        player.onGround = false;
        player.jumpsLeft = 1;
        pad.spring = 1;
        player.scaleX = 0.72;
        player.scaleY = 1.35;
        sfxBounce();
        spawnParticles(pad.x + pad.w / 2, pad.y, '#22c55e', 12, 175);
        addPopup(pad.x + pad.w / 2, pad.y - 16, 'SÜPER ZIPLAMA!', '#4ade80');
      }
    }

    const px = player.x + player.w / 2;
    const py = player.y + player.h / 2;

    for (const pw of powerups) {
      if (pw.got) continue;
      pw.bob += dt * 4;
      const dx = px - pw.x;
      const dy = py - pw.y;
      if (dx * dx + dy * dy < 28 * 28) {
        pw.got = true;
        sfxPowerup();
        if (pw.type === 'magnet') {
          magnetTimer = 8;
          addPopup(pw.x, pw.y - 14, '🧲 MIKNATIS (8sn)', '#a855f7');
          spawnParticles(pw.x, pw.y, '#a855f7', 14, 170);
        } else if (pw.type === 'shield') {
          shieldTimer = 14;
          addPopup(pw.x, pw.y - 14, '🛡️ KALKAN AKTİF', '#38bdf8');
          spawnParticles(pw.x, pw.y, '#38bdf8', 14, 170);
        } else {
          jetpackTimer = 6;
          addPopup(pw.x, pw.y - 14, '🚀 JETPACK (Space Basılı Tut!)', '#f97316');
          spawnParticles(pw.x, pw.y, '#f97316', 14, 170);
        }
      }
    }

    for (const c of coins) {
      if (c.got) continue;
      c.bob += dt * 4.5;
      const dx = px - c.x;
      const dy = py - c.y;
      const distSq = dx * dx + dy * dy;
      if (magnetTimer > 0 && distSq < 220 * 220) {
        const dist = Math.max(1, Math.sqrt(distSq));
        c.x += (dx / dist) * 460 * dt;
        c.y += (dy / dist) * 460 * dt;
      }
      if (distSq < 27 * 27) {
        c.got = true;
        coinsGot++;
        combo++;
        comboTimer = 2.4;
        const pts = 10 * Math.min(combo, 5);
        score += pts;
        sfxCoin(combo);
        spawnParticles(c.x, c.y, '#facc15', 10, 140);
        addPopup(c.x, c.y - 10, combo > 1 ? `+${pts} (x${Math.min(combo, 5)})` : `+${pts}`, '#facc15');
      }
    }

    if (checkpoint && !checkpointReached) {
      if (Math.abs(px - checkpoint.x) < 32 && Math.abs(py - (checkpoint.y - 24)) < 42) {
        checkpointReached = true;
        score += 50;
        sfxCheckpoint();
        spawnParticles(checkpoint.x, checkpoint.y - 30, '#4ade80', 18, 200);
        addPopup(checkpoint.x, checkpoint.y - 46, '🚩 CHECKPOINT +50', '#4ade80');
      }
    }

    for (const d of drones) {
      if (!d.alive) continue;
      d.phase += dt * 6;
      d.x += d.vx * dt;
      if (d.x < d.minX) { d.x = d.minX; d.vx = Math.abs(d.vx); }
      if (d.x > d.maxX) { d.x = d.maxX; d.vx = -Math.abs(d.vx); }

      const dx = px - d.x;
      const dy = py - d.y;
      if (dx * dx + dy * dy < 25 * 25) {
        if (player.vy > 30 && player.y + player.h - 8 < d.y) {
          d.alive = false;
          stomped++;
          score += 50;
          player.vy = -510;
          player.jumpsLeft = 1;
          sfxStomp();
          triggerShake(6, 0.16);
          spawnParticles(d.x, d.y, '#f97316', 18, 220);
          addPopup(d.x, d.y - 14, '+50 EZİLDİ!', '#fb923c');
        } else if (invulnTimer <= 0) {
          applyDamage(d.x);
        }
      }
    }

    if (boss && boss.alive) {
      boss.phase += dt * 5;
      if (boss.hurtTimer > 0) boss.hurtTimer = Math.max(0, boss.hurtTimer - dt);
      boss.x += boss.vx * dt;
      if (boss.x < boss.minX) { boss.x = boss.minX; boss.vx = Math.abs(boss.vx); }
      if (boss.x > boss.maxX) { boss.x = boss.maxX; boss.vx = -Math.abs(boss.vx); }

      const dx = px - boss.x;
      const dy = py - boss.y;
      if (dx * dx + dy * dy < 38 * 38) {
        if (player.vy > 30 && player.y + player.h - 10 < boss.y && boss.hurtTimer <= 0) {
          boss.hp--;
          boss.hurtTimer = 0.45;
          player.vy = -560;
          player.jumpsLeft = 1;
          sfxStomp();
          triggerShake(9, 0.22);
          spawnParticles(boss.x, boss.y - 12, '#f97316', 20, 240);
          if (boss.hp <= 0) {
            boss.alive = false;
            stomped++;
            score += 200;
            sfxWin();
            spawnParticles(boss.x, boss.y, '#facc15', 34, 280);
            addPopup(boss.x, boss.y - 24, '💥 BOSS YENİLDİ! +200', '#facc15');
          } else {
            boss.vx *= 1.18;
            addPopup(boss.x, boss.y - 24, `BOSS HP: ${boss.hp}/${boss.maxHp}`, '#fb923c');
          }
        } else if (invulnTimer <= 0 && boss.hurtTimer <= 0) {
          applyDamage(boss.x);
        }
      }
    }

    if (Math.abs(px - flag.x) < 36 && Math.abs(py - (flag.y - 34)) < 46) {
      if (boss && boss.alive) {
        addPopup(flag.x - 30, flag.y - 84, '🔒 ÖNCE BOSS\'U EZ!', '#f87171');
        player.vx = -220;
        player.vy = -260;
      } else {
        finished = true;
        const timeBonus = Math.max(0, Math.round(320 - elapsed * 4));
        score += 100 + timeBonus;
        sfxWin();
        for (let i = 0; i < 4; i++) {
          spawnParticles(flag.x, flag.y - 45, ['#facc15', '#38bdf8', '#4ade80', '#f472b6'][i], 18, 260);
        }
        showEndModal(true);
      }
    }

    updateParticles(dt);

    const targetCam = Math.max(0, Math.min(worldH - window.innerHeight, player.y - window.innerHeight * 0.42));
    camY += (targetCam - camY) * Math.min(1, dt * 8.5);
    window.scrollTo({ top: Math.round(camY), behavior: 'instant' });
    camY = window.scrollY;

    shadow.getElementById('hudHearts').textContent = '❤️'.repeat(Math.max(0, hearts)) || '🖤';
    shadow.getElementById('hudCoins').textContent = `${coinsGot}/${coins.length}`;
    shadow.getElementById('hudScore').textContent = String(score);
    shadow.getElementById('hudTime').textContent = `${elapsed.toFixed(1)}s`;
    const dashPct = Math.round((1 - dashCooldown / 0.85) * 100);
    shadow.getElementById('hudDash').style.width = `${Math.max(0, Math.min(100, dashPct))}%`;

    const buffsEl = shadow.getElementById('hudBuffs');
    const bList = [];
    if (magnetTimer > 0) bList.push(`<span class="buff">🧲 ${Math.ceil(magnetTimer)}s</span>`);
    if (shieldTimer > 0) bList.push(`<span class="buff">🛡️ ${Math.ceil(shieldTimer)}s</span>`);
    if (jetpackTimer > 0) bList.push(`<span class="buff">🚀 ${Math.ceil(jetpackTimer)}s</span>`);
    buffsEl.innerHTML = bList.join('');
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.vy += 420 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      const po = popups[i];
      po.life -= dt;
      if (po.life <= 0) { popups.splice(i, 1); continue; }
      po.y -= 42 * dt;
    }
    for (let i = trail.length - 1; i >= 0; i--) {
      trail[i].life -= dt;
      if (trail[i].life <= 0) trail.splice(i, 1);
    }
  }

  function drawHero(sx, sy) {
    if (invulnTimer > 0 && Math.floor(invulnTimer * 16) % 2 === 0) return;

    if (shieldTimer > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sx + player.w / 2, sy + player.h / 2, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (magnetTimer > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.55)';
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx + player.w / 2, sy + player.h / 2, 30 + Math.sin(elapsed * 8) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (player.scarf.length > 1) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(player.scarf[0].x, player.scarf[0].y - camY);
      for (let i = 1; i < player.scarf.length; i++) {
        ctx.lineTo(player.scarf[i].x, player.scarf[i].y - camY);
      }
      ctx.strokeStyle = cfg.character === 'robot' ? '#38bdf8' : cfg.character === 'cat' ? '#f97316' : cfg.character === 'wizard' ? '#a855f7' : '#ef4444';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(sx + player.w / 2, sy + player.h);
    ctx.scale(player.scaleX, player.scaleY);

    const bob = player.onGround && Math.abs(player.vx) > 25 ? Math.sin(player.runPhase) * 2.2 : 0;

    if (cfg.character === 'robot') {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-12, -player.h + bob, 24, 24);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-9, -player.h + 5 + bob, 18, 10);
      ctx.fillStyle = '#4ade80';
      const ex = player.facing > 0 ? 1 : -5;
      ctx.fillRect(ex - 4, -player.h + 8 + bob, 4, 4);
      ctx.fillRect(ex + 3, -player.h + 8 + bob, 4, 4);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(-8, -10, 6, 10);
      ctx.fillRect(2, -10, 6, 10);
    } else if (cfg.character === 'cat') {
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.roundRect(-13, -player.h + 4 + bob, 26, 23, 8);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-11, -player.h + 6 + bob);
      ctx.lineTo(-7, -player.h - 4 + bob);
      ctx.lineTo(-2, -player.h + 5 + bob);
      ctx.moveTo(11, -player.h + 6 + bob);
      ctx.lineTo(7, -player.h - 4 + bob);
      ctx.lineTo(2, -player.h + 5 + bob);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      const ex = player.facing * 3;
      ctx.beginPath();
      ctx.arc(-4 + ex, -player.h + 14 + bob, 2.3, 0, Math.PI * 2);
      ctx.arc(4 + ex, -player.h + 14 + bob, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d97706';
      ctx.fillRect(-9, -8, 6, 8);
      ctx.fillRect(3, -8, 6, 8);
    } else if (cfg.character === 'wizard') {
      ctx.fillStyle = '#6d28d9';
      ctx.beginPath();
      ctx.roundRect(-12, -player.h + 7 + bob, 24, 21, 7);
      ctx.fill();
      ctx.fillStyle = '#4c1d95';
      ctx.beginPath();
      ctx.moveTo(-16, -player.h + 9 + bob);
      ctx.lineTo(16, -player.h + 9 + bob);
      ctx.lineTo(0, -player.h - 10 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-9, -player.h + 6 + bob, 18, 3);
      ctx.fillStyle = '#fde047';
      const ex = player.facing * 2.5;
      ctx.fillRect(-5 + ex, -player.h + 14 + bob, 3.5, 3.5);
      ctx.fillRect(3 + ex, -player.h + 14 + bob, 3.5, 3.5);
      ctx.fillStyle = '#3b0764';
      ctx.fillRect(-9, -8, 6, 8);
      ctx.fillRect(3, -8, 6, 8);
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(-13, -player.h + bob, 26, 25, 7);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-13, -player.h + 6 + bob, 26, 5);
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(-9, -player.h + 11 + bob, 18, 7);
      ctx.fillStyle = '#0f172a';
      const ex = player.facing * 2.5;
      ctx.fillRect(-5 + ex, -player.h + 13 + bob, 3, 3);
      ctx.fillRect(3 + ex, -player.h + 13 + bob, 3, 3);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-9, -9, 6, 9);
      ctx.fillRect(3, -9, 6, 9);
    }

    ctx.restore();
  }

  function drawMinimapAndGuidance(vw, vh) {
    const mapW = 18;
    const mapH = Math.min(260, vh - 140);
    const mx = vw - 26;
    const my = Math.round((vh - mapH) / 2);

    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(mx, my, mapW, mapH, 9);
    ctx.fill();
    ctx.stroke();

    const toMapY = (wy) => my + 6 + (Math.max(0, Math.min(worldH, wy)) / worldH) * (mapH - 12);

    for (const c of coins) {
      if (c.got) continue;
      ctx.fillStyle = '#facc15';
      ctx.fillRect(mx + 4, toMapY(c.y), 3, 3);
    }
    for (const pw of powerups) {
      if (pw.got) continue;
      ctx.fillStyle = pw.type === 'magnet' ? '#a855f7' : pw.type === 'shield' ? '#38bdf8' : '#f97316';
      ctx.fillRect(mx + 9, toMapY(pw.y), 4, 4);
    }
    if (checkpoint) {
      ctx.fillStyle = checkpointReached ? '#4ade80' : '#38bdf8';
      ctx.fillRect(mx + 3, toMapY(checkpoint.y) - 1, mapW - 6, 3);
    }
    if (boss && boss.alive) {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(mx + mapW / 2, toMapY(boss.y), 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(mx + 3, toMapY(flag.y) - 2, mapW - 6, 4);

    const pyMap = toMapY(player.y);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(mx + mapW / 2, pyMap, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.stroke();

    const pct = Math.min(100, Math.max(0, Math.round((player.y / (worldH - 100)) * 100)));
    ctx.font = '800 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(`${pct}%`, mx + mapW / 2, my + mapH + 14);

    const target = (boss && boss.alive) ? { x: boss.x, y: boss.y, label: '👾 BOSS' } : { x: flag.x, y: flag.y - 30, label: '🏁 BAYRAK' };
    const tsy = target.y - camY;
    if (tsy > vh - 30 || tsy < 40) {
      const isBelow = tsy > vh - 30;
      const dist = Math.round(Math.abs(target.y - player.y));
      const bx = Math.max(95, Math.min(vw - 125, target.x));
      const by = isBelow ? vh - 50 : 62;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.strokeStyle = (boss && boss.alive) ? '#f97316' : '#22c55e';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(bx - 74, by - 14, 148, 26, 99);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(`${target.label} • ${dist}px ${isBelow ? '↓' : '↑'}`, bx, by + 3);
    }

    if (guideTimer > 0) {
      const gx = Math.max(130, Math.min(vw - 150, player.x + player.w / 2));
      const gy = Math.max(76, player.y - camY - 26);
      ctx.globalAlpha = Math.min(1, guideTimer);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(gx - 115, gy - 15, 230, 26, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText('↓ Altınları topla, sağdaki radarı takip et!', gx, gy + 2);
    }
    ctx.restore();
  }

  function render() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    ctx.clearRect(0, 0, vw, vh);

    ctx.save();
    if (shakeTime > 0) {
      ctx.translate((Math.random() - 0.5) * shakeMag, (Math.random() - 0.5) * shakeMag);
    }

    for (const p of platforms) {
      const sy = p.y - camY;
      if (sy > vh + 40 || sy + p.h < -40) continue;

      if (p.kind === 'floor') {
        const g = ctx.createLinearGradient(0, sy, 0, sy + 54);
        g.addColorStop(0, 'rgba(15, 23, 42, 0.92)');
        g.addColorStop(1, 'rgba(30, 58, 138, 0.96)');
        ctx.fillStyle = g;
        ctx.fillRect(p.x, sy, p.w, 54);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(p.x, sy, p.w, 4);
      } else if (p.synthetic) {
        ctx.fillStyle = p.kind === 'start' ? 'rgba(34, 197, 94, 0.9)' : p.kind === 'moving' ? 'rgba(168, 85, 247, 0.9)' : 'rgba(56, 189, 248, 0.86)';
        ctx.beginPath();
        ctx.roundRect(p.x, sy, p.w, 11, 6);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(p.x + 8, sy + 2, Math.max(0, p.w - 16), 2.5);
      } else {
        const barColor = p.kind === 'heading' ? '#f59e0b' : p.kind === 'img' ? '#38bdf8' : '#22c55e';
        ctx.fillStyle = barColor;
        ctx.fillRect(p.x, sy - 2, p.w, 4);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(p.x, sy - 2, p.w, 1.5);
      }
    }

    for (const pad of pads) {
      const sy = pad.y - camY;
      if (sy < -30 || sy > vh + 30) continue;
      const lift = pad.spring * 8;
      ctx.fillStyle = '#16a34a';
      ctx.beginPath();
      ctx.roundRect(pad.x, sy - lift, pad.w, pad.h + lift, 4);
      ctx.fill();
      ctx.fillStyle = '#86efac';
      ctx.fillRect(pad.x + 4, sy - lift + 1.5, pad.w - 8, 2.5);
    }

    if (checkpoint) {
      const cy = checkpoint.y - camY;
      if (cy > -80 && cy < vh + 80) {
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(checkpoint.x - 2, cy - 52, 4, 52);
        ctx.fillStyle = checkpointReached ? '#22c55e' : '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(checkpoint.x + 2, cy - 50);
        ctx.lineTo(checkpoint.x + 30, cy - 40);
        ctx.lineTo(checkpoint.x + 2, cy - 30);
        ctx.closePath();
        ctx.fill();
      }
    }

    for (const pw of powerups) {
      if (pw.got) continue;
      const sy = pw.y - camY + Math.sin(pw.bob) * 4;
      if (sy < -30 || sy > vh + 30) continue;
      ctx.save();
      ctx.fillStyle = pw.type === 'magnet' ? 'rgba(168,85,247,0.25)' : pw.type === 'shield' ? 'rgba(56,189,248,0.25)' : 'rgba(249,115,22,0.25)';
      ctx.strokeStyle = pw.type === 'magnet' ? '#a855f7' : pw.type === 'shield' ? '#38bdf8' : '#f97316';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pw.x, sy, pw.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pw.type === 'magnet' ? '🧲' : pw.type === 'shield' ? '🛡️' : '🚀', pw.x, sy + 1);
      ctx.restore();
    }

    for (const c of coins) {
      if (c.got) continue;
      const sy = c.y - camY + Math.sin(c.bob) * 3.5;
      if (sy < -24 || sy > vh + 24) continue;
      const spinW = Math.max(3, Math.abs(Math.cos(c.bob * 0.8)) * c.r);
      ctx.save();
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(c.x, sy, spinW, c.r, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    for (const d of drones) {
      if (!d.alive) continue;
      const sy = d.y - camY + Math.sin(d.phase) * 2.5;
      if (sy < -30 || sy > vh + 30) continue;
      ctx.save();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(d.x, sy, d.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef2f2';
      ctx.beginPath();
      ctx.arc(d.x + Math.sign(d.vx) * 4, sy - 2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(d.x + Math.sign(d.vx) * 5, sy - 2, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (boss && boss.alive) {
      const by = boss.y - camY + Math.sin(boss.phase) * 4;
      if (by > -60 && by < vh + 60) {
        ctx.save();
        ctx.fillStyle = boss.hurtTimer > 0 ? '#ffffff' : '#991b1b';
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(boss.x, by, boss.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(boss.x + Math.sign(boss.vx) * 7, by - 4, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(boss.x - 24, by - 36, 48, 7);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(boss.x - 23, by - 35, Math.round(46 * (boss.hp / boss.maxHp)), 5);
        ctx.restore();
      }
    }

    const fy = flag.y - camY;
    if (fy > -90 && fy < vh + 90) {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(flag.x - 3, fy - 76, 6, 76);
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(flag.x, fy - 78, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = (boss && boss.alive) ? '#64748b' : '#22c55e';
      ctx.beginPath();
      ctx.moveTo(flag.x + 3, fy - 74);
      ctx.lineTo(flag.x + 42, fy - 62);
      ctx.lineTo(flag.x + 3, fy - 48);
      ctx.closePath();
      ctx.fill();
    }

    for (const tr of trail) {
      ctx.save();
      ctx.globalAlpha = (tr.life / tr.maxLife) * 0.45;
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.roundRect(tr.x, tr.y - camY, player.w, player.h, 7);
      ctx.fill();
      ctx.restore();
    }

    drawHero(player.x, player.y - camY);

    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y - camY, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const po of popups) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, po.life / po.maxLife);
      ctx.font = '800 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(po.text, po.x + 1, po.y - camY + 1);
      ctx.fillStyle = po.color;
      ctx.fillText(po.text, po.x, po.y - camY);
      ctx.restore();
    }

    ctx.restore();
    drawMinimapAndGuidance(vw, vh);
  }

  function loop(ts) {
    if (!running) return;
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    update(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  async function loadConfig() {
    try {
      const res = await chrome.storage.local.get(CFG_KEY);
      if (res[CFG_KEY]) cfg = { ...cfg, ...res[CFG_KEY] };
    } catch (_) {}
  }

  async function restartGame() {
    await loadConfig();
    if (shadow) shadow.getElementById('endModal').classList.remove('show');
    scanLevel();
    lastTs = 0;
  }

  function destroyGame() {
    running = false;
    cancelAnimationFrame(rafId);
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('keyup', onKeyUp, true);
    window.removeEventListener('resize', resizeCanvas);
    if (hostEl) {
      hostEl.remove();
      hostEl = null;
      shadow = null;
    }
    delete window.__DOM_PARKUR_API__;
  }

  async function boot() {
    await loadConfig();
    mountUI();
    scanLevel();
    running = true;
    lastTs = 0;
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('resize', resizeCanvas);
    rafId = requestAnimationFrame(loop);
  }

  window.__DOM_PARKUR_API__ = {
    restart: restartGame,
    destroy: destroyGame
  };

  boot();
})();
