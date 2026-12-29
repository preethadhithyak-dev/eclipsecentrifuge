(() => {
  'use strict';

  // --- DOM Elements ---
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  const hud = document.getElementById('hud');
  const scoreVal = document.getElementById('scoreVal');
  const comboVal = document.getElementById('comboVal');
  const bestVal = document.getElementById('bestVal');
  const hullBar = document.getElementById('hullBar');
  const energyBar = document.getElementById('energyBar');
  const eclipseIndicator = document.getElementById('eclipse-indicator');
  const phaseText = document.getElementById('phaseText');
  const phaseTimer = document.getElementById('phaseTimer');
  const objLabel = document.getElementById('objLabel');
  const objLight = document.getElementById('objLight');
  const objMedium = document.getElementById('objMedium');
  const objHeavy = document.getElementById('objHeavy');
  const objQuantum = document.getElementById('objQuantum');
  const hudCurrentOre = document.getElementById('hudCurrentOre');
  const hudSeparated = document.getElementById('hudSeparated');
  const hudCollector = document.getElementById('hudCollector');
  const hudTimer = document.getElementById('hudTimer');
  const hudLevelLabel = document.getElementById('hudLevelLabel');
  const hudLevelPct = document.getElementById('hudLevelPct');
  const hudLevelBar = document.getElementById('hudLevelBar');

  const startScreen = document.getElementById('startScreen');
  const pauseScreen = document.getElementById('pauseScreen');
  const levelCompleteScreen = document.getElementById('levelCompleteScreen');
  const victoryScreen = document.getElementById('victoryScreen');
  const gameOverScreen = document.getElementById('gameOverScreen');

  const startBtn = document.getElementById('startBtn');
  const resumeBtn = document.getElementById('resumeBtn');
  const restartFromPauseBtn = document.getElementById('restartFromPauseBtn');
  const nextLevelBtn = document.getElementById('nextLevelBtn');
  const victoryRestartBtn = document.getElementById('victoryRestartBtn');
  const restartBtn = document.getElementById('restartBtn');
  const victoryScoreEl = document.getElementById('victoryScore');
  const victoryBestEl = document.getElementById('victoryBest');
  const muteBtn = document.getElementById('muteBtn');
  const pauseBtn = document.getElementById('pauseBtn');
  const startMuteBtn = document.getElementById('startMuteBtn');
  const startSoundIcon = document.getElementById('startSoundIcon');
  const startSoundLabel = document.getElementById('startSoundLabel');

  const finalScoreEl = document.getElementById('finalScore');
  const finalBestEl = document.getElementById('finalBest');
  const finalShardsEl = document.getElementById('finalShards');
  const finalEclipsesEl = document.getElementById('finalEclipses');

  // --- Audio Engine (Web Audio API with Bass Boost) ---
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.bassBoost = null;
      this.muted = false;
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
          this.bassBoost = this.ctx.createBiquadFilter();
          this.bassBoost.type = 'lowshelf';
          this.bassBoost.frequency.value = 115;
          this.bassBoost.gain.value = 11; // +11 dB bass boost

          this.master = this.ctx.createGain();
          this.master.gain.value = 0.85;

          this.bassBoost.connect(this.master);
          this.master.connect(this.ctx.destination);
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }

    playTone(freq, duration, type = 'sine', volume = 0.12, slideTo = null) {
      if (this.muted || !this.ctx || !this.bassBoost) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
      }
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.bassBoost);
      osc.start(now);
      osc.stop(now + duration);
    }

    jump() {
      this.playTone(220, 0.16, 'triangle', 0.14, 480);
      this.playTone(90, 0.18, 'sine', 0.16, 45);
    }

    dash() {
      this.playTone(520, 0.2, 'sawtooth', 0.1, 160);
      this.playTone(75, 0.24, 'sine', 0.22, 35);
    }

    pickup(isCorona = false) {
      if (isCorona) {
        this.playTone(660, 0.12, 'sine', 0.13, 990);
        this.playTone(110, 0.16, 'triangle', 0.15, 65);
        setTimeout(() => this.playTone(990, 0.16, 'sine', 0.12, 1320), 60);
      } else {
        this.playTone(520, 0.12, 'triangle', 0.12, 780);
      }
    }

    hit() {
      this.playTone(140, 0.3, 'sawtooth', 0.2, 40);
      this.playTone(65, 0.38, 'sine', 0.28, 28);
    }

    eclipseShift(toEclipse) {
      if (toEclipse) {
        // Horror-themed deep sub-bass drop
        this.playTone(75, 0.85, 'sawtooth', 0.16, 30);
        this.playTone(55, 0.95, 'sine', 0.26, 26);
      } else {
        this.playTone(240, 0.45, 'triangle', 0.12, 420);
        this.playTone(95, 0.4, 'sine', 0.16, 140);
      }
    }
  }

  const sfx = new SoundEngine();

  // --- Game State ---
  const STORAGE_KEY = 'eclipse_centrifuge_best_v1';
  let bestScore = parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10);

  let width = 0;
  let height = 0;
  let cx = 0;
  let cy = 0;
  let ringRadius = 260;

  let gameState = 'start'; // 'start' | 'playing' | 'paused' | 'gameover'
  let lastTime = 0;

  // Input state
  const keys = Object.create(null);
  const mouse = {
    down: false,
    x: 0,
    y: 0,
    targetAngle: 0,
    spinOffset: 0 // adjusted via mouse wheel
  };

  // World & Eclipse state
  let ringAngle = 0;
  let ringSpeed = 0.42; // rad/s
  let difficulty = 1;
  let score = 0;
  let combo = 1;
  let comboTimer = 0;
  let shardsCollected = 0;
  let eclipsesSurvived = 0;

  const SOLAR_DURATION = 14;
  const ECLIPSE_DURATION = 10;
  let isEclipse = false;
  let phaseTimeLeft = SOLAR_DURATION;
  let eclipseBlend = 0; // 0 = full sun, 1 = full totality

  let shakeTime = 0;
  let shakeIntensity = 0;

  // Entities
  let stars = [];
  let nebulae = [];
  let platforms = [];
  let particles = [];
  let popups = [];
  let hazards = [];
  let collectibles = [];
  let penumbras = [
    { angle: 0, span: 0.75, speed: 0.28 },
    { angle: Math.PI, span: 0.65, speed: -0.22 }
  ];
  let inPenumbra = false;
  let collectorStorage = { ore_light: 0, ore_medium: 0, ore_heavy: 0, ore_quantum: 0 };
  let currentLevel = 1;
  let alignmentsDone = 0;
  let alignmentGoal = 3;
  let alignmentTargetAngle = Math.PI * 1.5;
  let oreObjectiveComplete = false;
  let oreGoal = 3;
  let elapsedTime = 0;
  let currentOreName = 'NONE';
  let spawnTimer = 0;
  let collectibleTimer = 0;

  // Player
  const player = {
    angle: Math.PI * 0.5, // bottom of ring
    r: 260,
    vr: 0,
    vAngle: 0,
    tilt: 0,
    onRim: true,
    currentPlatform: 'rim', // 'rim' | platform object | null
    hull: 100,
    energy: 100,
    dashTimer: 0,
    invulnTimer: 0,
    facing: 1,
    thrusterOn: false
  };

  // --- Resize Handling ---
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    cx = width / 2;
    cy = height / 2;
    const prevRadius = ringRadius;
    ringRadius = Math.max(180, Math.min(width, height) * 0.41);

    if (player.onRim) {
      player.r = ringRadius;
    } else if (prevRadius > 0) {
      player.r = (player.r / prevRadius) * ringRadius;
    }

    initStars();
    initNebulae();
    initPlatforms();
  }

  function initNebulae() {
    nebulae = [
      { x: width * 0.2, y: height * 0.25, r: Math.max(width, height) * 0.35, color: 'rgba(68, 138, 255, 0.08)' },
      { x: width * 0.8, y: height * 0.72, r: Math.max(width, height) * 0.38, color: 'rgba(124, 77, 255, 0.09)' },
      { x: width * 0.75, y: height * 0.2, r: Math.max(width, height) * 0.25, color: 'rgba(255, 152, 0, 0.05)' }
    ];
  }

  function initPlatforms() {
    platforms = [
      { angle: 0, span: 0.48, rFactor: 0.62, speed: -0.35, unstable: false },
      { angle: (Math.PI * 2) / 3, span: 0.48, rFactor: 0.62, speed: -0.35, unstable: true, triggered: false, crumbleTimer: 2.0, crumbled: false, respawnTimer: 0 },
      { angle: (Math.PI * 4) / 3, span: 0.48, rFactor: 0.62, speed: -0.35, unstable: true, triggered: false, crumbleTimer: 2.0, crumbled: false, respawnTimer: 0 }
    ];
  }

  function initStars() {
    stars = [];
    const count = Math.floor((width * height) / 6500);
    for (let i = 0; i < count; i++) {
      stars.push({
        x: Math.random() * width,
        y: Math.random() * height,
        size: Math.random() * 1.8 + 0.5,
        alpha: Math.random() * 0.7 + 0.2,
        twinkle: Math.random() * Math.PI * 2
      });
    }
  }

  window.addEventListener('resize', resize);
  resize();

  // --- Input Handling ---
  window.addEventListener('keydown', (e) => {
    const code = e.code;
    keys[code] = true;

    if (code === 'KeyP' || code === 'Escape') {
      if (gameState === 'playing') pauseGame();
      else if (gameState === 'paused') resumeGame();
    } else if (code === 'KeyM') {
      toggleMute();
    } else if (code === 'Space' && gameState === 'start') {
      startGame();
    } else if ((code === 'ShiftLeft' || code === 'ShiftRight') && gameState === 'playing') {
      triggerDash();
    } else if ((code === 'KeyW' || code === 'ArrowUp' || code === 'Space') && gameState === 'playing') {
      if (player.currentPlatform !== null) {
        player.currentPlatform = null;
        player.onRim = false;
        player.vr = -310; // jump inward toward center
        sfx.jump();
        spawnBurst(
          cx + Math.cos(player.angle) * player.r,
          cy + Math.sin(player.angle) * player.r,
          '#40c4ff',
          10
        );
      }
    } else if ((code === 'KeyS' || code === 'ArrowDown') && gameState === 'playing') {
      if (player.currentPlatform && player.currentPlatform !== 'rim') {
        // Drop off inner circular platform toward outer rim
        player.currentPlatform = null;
        player.vr = 180;
      } else if (player.currentPlatform === null) {
        player.vr = Math.max(player.vr, 420); // mag-slam outward to rim
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });

  // --- Mouse Controls ---
  canvas.addEventListener('mousedown', (e) => {
    if (gameState !== 'playing') return;
    if (e.button === 0) {
      mouse.down = true;
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.targetAngle = Math.atan2(mouse.y - cy, mouse.x - cx);
    } else if (e.button === 2) {
      triggerDash();
    }
  });

  window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    if (mouse.down) {
      mouse.targetAngle = Math.atan2(mouse.y - cy, mouse.x - cx);
    }
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) mouse.down = false;
  });

  canvas.addEventListener('wheel', (e) => {
    if (gameState !== 'playing') return;
    e.preventDefault();
    // Adjust centrifuge rotation speed & direction
    mouse.spinOffset = Math.max(-1.2, Math.min(1.2, mouse.spinOffset - Math.sign(e.deltaY) * 0.15));
  }, { passive: false });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // --- UI Buttons ---
  startBtn.addEventListener('click', startGame);
  resumeBtn.addEventListener('click', resumeGame);
  restartFromPauseBtn.addEventListener('click', startGame);
  nextLevelBtn.addEventListener('click', () => {
    levelCompleteScreen.classList.add('hidden');
    advanceToLevel2();
    gameState = 'playing';
    lastTime = performance.now();
  });
  victoryRestartBtn.addEventListener('click', startGame);
  restartBtn.addEventListener('click', startGame);
  pauseBtn.addEventListener('click', () => {
    if (gameState === 'playing') pauseGame();
    else if (gameState === 'paused') resumeGame();
  });
  muteBtn.addEventListener('click', toggleMute);
  startMuteBtn.addEventListener('click', toggleMute);

  function toggleMute() {
    sfx.muted = !sfx.muted;
    muteBtn.textContent = sfx.muted ? '🔇' : '🔊';
    startSoundIcon.textContent = sfx.muted ? '🔇' : '🔊';
    startSoundLabel.textContent = sfx.muted ? 'SOUND: OFF' : 'SOUND: ON';
  }

  function startGame() {
    sfx.init();
    score = 0;
    combo = 1;
    comboTimer = 0;
    shardsCollected = 0;
    eclipsesSurvived = 0;
    difficulty = 1;
    ringAngle = 0;
    ringSpeed = 0.42;

    isEclipse = false;
    phaseTimeLeft = SOLAR_DURATION;
    eclipseBlend = 0;

    player.angle = Math.PI * 0.5;
    player.r = ringRadius;
    player.vr = 0;
    player.vAngle = 0;
    player.tilt = 0;
    player.onRim = true;
    player.currentPlatform = 'rim';
    player.hull = 100;
    player.energy = 100;
    player.dashTimer = 0;
    player.invulnTimer = 0;
    player.facing = 1;

    hazards = [];
    collectibles = [];
    collectorStorage = { ore_light: 0, ore_medium: 0, ore_heavy: 0, ore_quantum: 0 };
    currentLevel = 1;
    oreGoal = 3;
    objLabel.textContent = 'LVL 1 ORES:';
    objQuantum.classList.add('hidden');
    initPlatforms();
    penumbras = [
      { angle: 0, span: 0.75, speed: 0.28 },
      { angle: Math.PI, span: 0.65, speed: -0.22 }
    ];
    alignmentsDone = 0;
    alignmentTargetAngle = Math.PI * 1.5;
    oreObjectiveComplete = false;
    elapsedTime = 0;
    currentOreName = 'NONE';
    particles = [];
    popups = [];
    spawnTimer = 1.2;
    collectibleTimer = 0.8;

    gameState = 'playing';
    startScreen.classList.add('hidden');
    pauseScreen.classList.add('hidden');
    levelCompleteScreen.classList.add('hidden');
    victoryScreen.classList.add('hidden');
    gameOverScreen.classList.add('hidden');
    hud.classList.remove('hidden');
    updateHUD();
  }

  function pauseGame() {
    gameState = 'paused';
    pauseScreen.classList.remove('hidden');
  }

  function resumeGame() {
    gameState = 'playing';
    pauseScreen.classList.add('hidden');
    lastTime = performance.now();
  }

  function advanceToLevel2() {
    currentLevel = 2;
    oreGoal = 4;
    oreObjectiveComplete = false;
    collectorStorage = { ore_light: 0, ore_medium: 0, ore_heavy: 0, ore_quantum: 0 };
    objLabel.textContent = 'LVL 2 ORES:';
    objQuantum.classList.remove('hidden');

    // Larger observatory layout & more challenging multi-tier pathways
    ringRadius = Math.max(200, Math.min(width, height) * 0.43);
    platforms = [
      { angle: 0, span: 0.42, rFactor: 0.72, speed: -0.45, unstable: false },
      { angle: Math.PI, span: 0.42, rFactor: 0.72, speed: -0.45, unstable: true, triggered: false, crumbleTimer: 2.0, crumbled: false, respawnTimer: 0 },
      { angle: Math.PI * 0.5, span: 0.38, rFactor: 0.46, speed: 0.55, unstable: true, triggered: false, crumbleTimer: 2.0, crumbled: false, respawnTimer: 0 },
      { angle: Math.PI * 1.5, span: 0.38, rFactor: 0.46, speed: 0.55, unstable: true, triggered: false, crumbleTimer: 2.0, crumbled: false, respawnTimer: 0 }
    ];
    penumbras.push({ angle: Math.PI * 0.5, span: 0.85, speed: 0.42 });
    addPopup(cx, cy - 45, 'LEVEL 2: EXPANDED OBSERVATORY!', '#69f0ae');
    sfx.eclipseShift(false);
  }

  function gameOver() {
    gameState = 'gameover';
    hud.classList.add('hidden');
    gameOverScreen.classList.remove('hidden');

    const final = Math.floor(score);
    if (final > bestScore) {
      bestScore = final;
      localStorage.setItem(STORAGE_KEY, String(bestScore));
    }

    finalScoreEl.textContent = final.toLocaleString();
    finalBestEl.textContent = bestScore.toLocaleString();
    finalShardsEl.textContent = shardsCollected;
    finalEclipsesEl.textContent = eclipsesSurvived;
  }

  function triggerDash() {
    if (player.dashTimer > 0 || player.energy < 25) return;
    player.energy -= 25;
    player.dashTimer = 0.28;
    player.invulnTimer = Math.max(player.invulnTimer, 0.32);
    sfx.dash();
    const px = cx + Math.cos(player.angle) * player.r;
    const py = cy + Math.sin(player.angle) * player.r;
    spawnBurst(px, py, '#ffb74d', 14);
  }

  // --- Spawning ---
  function spawnHazard() {
    const roll = Math.random();
    if (roll < 0.62) {
      // Rim Arc Barrier (laser gate attached to the rotating ring)
      const relAngle = Math.random() * Math.PI * 2;
      hazards.push({
        type: 'barrier',
        relAngle,
        height: 36 + Math.random() * 18,
        life: 11,
        passed: false
      });
    } else {
      // Interior Meteorite
      const spawnAngle = Math.random() * Math.PI * 2;
      const speed = (95 + Math.random() * 85) * (1 + difficulty * 0.08);
      const targetAngle = spawnAngle + Math.PI + (Math.random() - 0.5) * 1.1;
      hazards.push({
        type: 'meteor',
        x: cx + Math.cos(spawnAngle) * (ringRadius * 0.92),
        y: cy + Math.sin(spawnAngle) * (ringRadius * 0.92),
        vx: Math.cos(targetAngle) * speed,
        vy: Math.sin(targetAngle) * speed,
        radius: 11 + Math.random() * 9,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 4,
        life: 8
      });
    }
  }

  function spawnCollectible() {
    const roll = Math.random();
    let type = 'energy';
    if (roll < 0.35) type = 'mixed';
    else if (isEclipse ? roll < 0.8 : roll < 0.55) type = 'corona';

    const relAngle = Math.random() * Math.PI * 2;
    const radialOffset = type === 'energy' ? 18 + Math.random() * 45 : 26 + Math.random() * (ringRadius * 0.42);
    collectibles.push({
      type,
      relAngle,
      r: ringRadius - radialOffset,
      radius: type === 'mixed' ? 13 : (type === 'corona' ? 11 : 9),
      pulse: Math.random() * Math.PI * 2,
      life: 12
    });
  }

  function spawnBurst(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 150;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        size: 2 + Math.random() * 3,
        color
      });
    }
  }

  function addPopup(x, y, text, color = '#ffd180') {
    popups.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
  }

  // --- Update Loop ---
  function update(dt) {
    // Difficulty, Timer & Score
    elapsedTime += dt;
    difficulty += dt * 0.025;
    ringSpeed = (0.42 + Math.min(0.65, (difficulty - 1) * 0.14)) + mouse.spinOffset;
    ringAngle += ringSpeed * dt;
    score += dt * 15 * combo;

    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) combo = 1;
    }

    // Eclipse Cycle
    phaseTimeLeft -= dt;
    if (phaseTimeLeft <= 0) {
      isEclipse = !isEclipse;
      phaseTimeLeft = isEclipse ? ECLIPSE_DURATION : SOLAR_DURATION;
      if (!isEclipse) {
        eclipsesSurvived++;
        score += 150 * combo;
        addPopup(cx, cy - 60, 'ECLIPSE SURVIVED +150', '#b388ff');
      }
      sfx.eclipseShift(isEclipse);
    }

    const targetBlend = isEclipse ? 1 : 0;
    eclipseBlend += (targetBlend - eclipseBlend) * Math.min(1, dt * 2.2);

    // Screen Shake
    if (shakeTime > 0) shakeTime -= dt;

    // Player Movement
    const left = keys['KeyA'] || keys['ArrowLeft'];
    const right = keys['KeyD'] || keys['ArrowRight'];
    const up = keys['KeyW'] || keys['ArrowUp'] || keys['Space'];

    let moveDir = 0;
    if (left) moveDir -= 1;
    if (right) moveDir += 1;
    if (moveDir === 0 && mouse.down) {
      const angleDiff = Math.atan2(Math.sin(mouse.targetAngle - player.angle), Math.cos(mouse.targetAngle - player.angle));
      if (Math.abs(angleDiff) > 0.05) {
        moveDir = Math.sign(angleDiff);
      }
    }
    if (moveDir !== 0) player.facing = moveDir;

    const dashMult = player.dashTimer > 0 ? 2.3 : 1;
    if (player.dashTimer > 0) player.dashTimer -= dt;
    if (player.invulnTimer > 0) player.invulnTimer -= dt;

    // Level 1 Centrifuge Alignment Challenge
    if (alignmentsDone < alignmentGoal) {
      const alignDiff = Math.atan2(
        Math.sin(ringAngle - alignmentTargetAngle),
        Math.cos(ringAngle - alignmentTargetAngle)
      );
      const playerDiff = Math.atan2(
        Math.sin(player.angle - alignmentTargetAngle),
        Math.cos(player.angle - alignmentTargetAngle)
      );
      if (Math.abs(alignDiff) < 0.16 && Math.abs(playerDiff) < 0.28) {
        alignmentsDone++;
        const bonus = alignmentsDone >= alignmentGoal ? 500 : 200;
        score += bonus;
        addPopup(
          cx + Math.cos(alignmentTargetAngle) * ringRadius,
          cy + Math.sin(alignmentTargetAngle) * ringRadius,
          alignmentsDone >= alignmentGoal ? 'LEVEL 1 ALIGNED +500!' : `ALIGNED ${alignmentsDone}/${alignmentGoal} +200`,
          '#69f0ae'
        );
        sfx.pickup(true);
        alignmentTargetAngle = (alignmentTargetAngle + Math.PI * 0.75) % (Math.PI * 2);
      }
    }

    // Update Penumbra Shadow Zones & check platform overlap
    inPenumbra = false;
    for (const plat of platforms) plat.inPenumbra = false;
    for (const pen of penumbras) {
      pen.angle += pen.speed * dt;
      const diff = Math.atan2(Math.sin(player.angle - pen.angle), Math.cos(player.angle - pen.angle));
      if (Math.abs(diff) <= pen.span * 0.5) {
        inPenumbra = true;
      }
      for (const plat of platforms) {
        const pDiff = Math.atan2(Math.sin(plat.angle - pen.angle), Math.cos(plat.angle - pen.angle));
        if (Math.abs(pDiff) <= (pen.span + plat.span) * 0.4) {
          plat.inPenumbra = true;
        }
      }
    }

    // Energy regeneration in Solar Phase (halved inside creeping penumbra)
    if (!isEclipse) {
      player.energy = Math.min(100, player.energy + dt * (inPenumbra ? 5 : 12));
    } else {
      player.energy = Math.min(100, player.energy + dt * 3);
    }

    const maxAngularSpeed = (2.35 * dashMult) * (player.currentPlatform ? 1 : 0.9);
    const angularAccel = player.currentPlatform ? 12.5 : 8.5;
    const angularFriction = player.currentPlatform ? 9.0 : 4.5;

    if (moveDir !== 0) {
      player.vAngle += moveDir * angularAccel * dt;
      if (Math.abs(player.vAngle) > maxAngularSpeed) {
        player.vAngle = Math.sign(player.vAngle) * maxAngularSpeed;
      }
    } else {
      player.vAngle -= player.vAngle * Math.min(1, angularFriction * dt);
      if (Math.abs(player.vAngle) < 0.01) player.vAngle = 0;
    }

    const targetTilt = (player.vAngle / Math.max(1, maxAngularSpeed)) * 0.24;
    player.tilt += (targetTilt - player.tilt) * Math.min(1, dt * 12);

    const platformSpin = player.currentPlatform === 'rim'
      ? ringSpeed
      : (player.currentPlatform ? player.currentPlatform.speed : ringSpeed * 0.25);
    player.angle += (player.vAngle + platformSpin) * dt;

    // Rotate & update inner circular platforms (including unstable tiles & penumbra drag)
    for (const plat of platforms) {
      const spinMult = plat.inPenumbra ? 0.55 : 1.0;
      plat.angle += plat.speed * spinMult * dt;
      if (plat.unstable) {
        if (plat.crumbled) {
          plat.respawnTimer -= dt;
          if (plat.respawnTimer <= 0) {
            plat.crumbled = false;
            plat.triggered = false;
            plat.crumbleTimer = 2.0;
          }
        } else if (plat.triggered) {
          plat.crumbleTimer -= dt;
          if (plat.crumbleTimer <= 0) {
            plat.crumbled = true;
            plat.respawnTimer = 4.5;
            if (player.currentPlatform === plat) {
              player.currentPlatform = null;
              player.vr = 60;
            }
            const pxC = cx + Math.cos(plat.angle) * (ringRadius * plat.rFactor);
            const pyC = cy + Math.sin(plat.angle) * (ringRadius * plat.rFactor);
            spawnBurst(pxC, pyC, '#ff7043', 14);
            sfx.hit();
          }
        }
      }
    }

    // Radial physics (Centrifugal pull outward toward rim)
    player.thrusterOn = false;
    if (player.currentPlatform === 'rim') {
      player.r = ringRadius;
      player.onRim = true;
    } else if (player.currentPlatform) {
      // Riding on an inner circular observatory platform
      const plat = player.currentPlatform;
      player.r = ringRadius * plat.rFactor;
      player.onRim = false;
      const diff = Math.atan2(Math.sin(player.angle - plat.angle), Math.cos(player.angle - plat.angle));
      if (Math.abs(diff) > plat.span * 0.5) {
        // Drove off the edge of the circular platform
        player.currentPlatform = null;
        player.vr = 40;
      }
    } else {
      player.onRim = false;
      if (up && player.energy > 0) {
        player.vr -= 460 * dt; // thruster pushes inward
        player.energy = Math.max(0, player.energy - dt * 18);
        player.thrusterOn = true;
      }
      // Centrifugal acceleration outward
      const prevR = player.r;
      player.vr += 540 * dt;
      player.r += player.vr * dt;

      // Check landing on inner circular platforms
      if (player.vr > 0) {
        for (const plat of platforms) {
          if (plat.crumbled) continue;
          const platR = ringRadius * plat.rFactor;
          if (prevR <= platR && player.r >= platR) {
            const diff = Math.atan2(Math.sin(player.angle - plat.angle), Math.cos(player.angle - plat.angle));
            if (Math.abs(diff) <= plat.span * 0.5) {
              player.r = platR;
              player.vr = 0;
              player.currentPlatform = plat;
              if (plat.unstable && !plat.triggered) {
                plat.triggered = true;
                plat.crumbleTimer = 2.0;
              }
              spawnBurst(
                cx + Math.cos(player.angle) * player.r,
                cy + Math.sin(player.angle) * player.r,
                plat.unstable ? '#ffb74d' : '#69f0ae',
                8
              );
              break;
            }
          }
        }
      }

      // Prevent hitting the central sun/moon core
      const minR = 56;
      if (player.r < minR) {
        player.r = minR;
        player.vr = Math.max(0, player.vr * -0.4);
      }

      // Land back on rim / outer collector boundary
      if (player.r >= ringRadius) {
        if (player.vr > 240) {
          spawnBurst(
            cx + Math.cos(player.angle) * ringRadius,
            cy + Math.sin(player.angle) * ringRadius,
            '#40c4ff',
            8
          );
        }
        player.r = ringRadius;
        player.vr = 0;
        player.onRim = true;
        player.currentPlatform = 'rim';
      }
    }

    const px = cx + Math.cos(player.angle) * player.r;
    const py = cy + Math.sin(player.angle) * player.r;

    if (player.thrusterOn && Math.random() < 0.65) {
      particles.push({
        x: px,
        y: py,
        vx: Math.cos(player.angle) * 60 + (Math.random() - 0.5) * 40,
        vy: Math.sin(player.angle) * 60 + (Math.random() - 0.5) * 40,
        life: 0.25,
        maxLife: 0.25,
        size: 3,
        color: '#40c4ff'
      });
    }

    // Spawn Hazards & Collectibles
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnHazard();
      spawnTimer = Math.max(0.55, 1.75 - difficulty * 0.12);
    }

    collectibleTimer -= dt;
    if (collectibleTimer <= 0) {
      spawnCollectible();
      collectibleTimer = isEclipse ? 0.85 : 1.35;
    }

    // Update Hazards & Collisions
    for (let i = hazards.length - 1; i >= 0; i--) {
      const h = hazards[i];
      h.life -= dt;
      if (h.life <= 0) {
        hazards.splice(i, 1);
        continue;
      }

      if (h.type === 'barrier') {
        const worldAngle = ringAngle + h.relAngle;
        const bx = cx + Math.cos(worldAngle) * (ringRadius - h.height * 0.5);
        const by = cy + Math.sin(worldAngle) * (ringRadius - h.height * 0.5);
        const dist = Math.hypot(px - bx, py - by);
        if (dist < 22 && player.invulnTimer <= 0) {
          damagePlayer(24, px, py);
          hazards.splice(i, 1);
        }
      } else if (h.type === 'meteor') {
        h.x += h.vx * dt;
        h.y += h.vy * dt;
        h.rot += h.vRot * dt;
        const dist = Math.hypot(px - h.x, py - h.y);
        if (dist < h.radius + 13 && player.invulnTimer <= 0) {
          damagePlayer(20, px, py);
          spawnBurst(h.x, h.y, '#ff6b6b', 14);
          hazards.splice(i, 1);
        }
      }
    }

    // Update Collectibles (including spin-driven centrifugal ore separation)
    const spinStrength = 1.2 + Math.abs(ringSpeed) * 2.5;
    for (let i = collectibles.length - 1; i >= 0; i--) {
      const c = collectibles[i];
      c.life -= dt;
      c.pulse += dt * 4;
      if (c.targetR !== undefined) {
        c.r += (c.targetR - c.r) * Math.min(1, dt * spinStrength * (c.mass || 1));
      }
      if (c.life <= 0) {
        collectibles.splice(i, 1);
        continue;
      }

      const worldAngle = ringAngle + c.relAngle;
      const itemX = cx + Math.cos(worldAngle) * c.r;
      const itemY = cy + Math.sin(worldAngle) * c.r;
      const dist = Math.hypot(px - itemX, py - itemY);

      if (dist < c.radius + 18) {
        if (c.type === 'mixed') {
          currentOreName = 'MIXED CLUSTER';
          shardsCollected++;
          combo = Math.min(8, combo + 1);
          comboTimer = 5.5;
          const pts = 100 * combo;
          score += pts;
          player.energy = Math.min(100, player.energy + 12);
          addPopup(itemX, itemY, `SPIN SEPARATING!`, '#e040fb');

          // Spin-driven centrifugal separation into ore densities
          const oreSpecs = [
            { type: 'ore_light', color: '#40c4ff', targetFactor: 0.45, mass: 0.6 },
            { type: 'ore_medium', color: '#e040fb', targetFactor: 0.72, mass: 1.0 },
            { type: 'ore_heavy', color: '#ffd180', targetFactor: 0.96, mass: 1.5 }
          ];
          if (currentLevel >= 2) {
            oreSpecs.push({ type: 'ore_quantum', color: '#69f0ae', targetFactor: 0.32, mass: 0.45 });
          }
          oreSpecs.forEach((ore, idx) => {
            collectibles.push({
              type: ore.type,
              color: ore.color,
              relAngle: c.relAngle + (idx - 1) * 0.28,
              r: c.r,
              targetR: ringRadius * ore.targetFactor,
              mass: ore.mass,
              radius: 8,
              pulse: idx * 1.2,
              life: 10
            });
          });

          spawnBurst(itemX, itemY, '#e040fb', 10);
          sfx.pickup(true);
        } else if (c.type === 'ore_light' || c.type === 'ore_medium' || c.type === 'ore_heavy' || c.type === 'ore_quantum') {
          const oreNames = {
            ore_light: 'LIGHT ORE',
            ore_medium: 'MEDIUM ORE',
            ore_heavy: 'HEAVY ORE',
            ore_quantum: 'QUANTUM ORE'
          };
          currentOreName = oreNames[c.type] || 'PURE ORE';
          shardsCollected++;
          collectorStorage[c.type] = (collectorStorage[c.type] || 0) + 1;
          const pts = 120 * combo;
          score += pts;
          player.energy = Math.min(100, player.energy + 10);
          addPopup(itemX, itemY, `STORED +${pts}`, c.color);
          spawnBurst(itemX, itemY, c.color, 10);
          sfx.pickup(true);

          const quantumDone = currentLevel < 2 || collectorStorage.ore_quantum >= oreGoal;
          if (
            !oreObjectiveComplete &&
            collectorStorage.ore_light >= oreGoal &&
            collectorStorage.ore_medium >= oreGoal &&
            collectorStorage.ore_heavy >= oreGoal &&
            quantumDone
          ) {
            oreObjectiveComplete = true;
            score += 1000;
            spawnBurst(cx, cy, '#69f0ae', 24);
            if (currentLevel === 1) {
              gameState = 'paused';
              levelCompleteScreen.classList.remove('hidden');
            } else {
              gameState = 'gameover';
              hud.classList.add('hidden');
              const final = Math.floor(score);
              if (final > bestScore) {
                bestScore = final;
                localStorage.setItem(STORAGE_KEY, String(bestScore));
              }
              victoryScoreEl.textContent = final.toLocaleString();
              victoryBestEl.textContent = bestScore.toLocaleString();
              victoryScreen.classList.remove('hidden');
            }
          }
        } else if (c.type === 'ore_light' || c.type === 'ore_medium' || c.type === 'ore_heavy' || c.type === 'ore_quantum') {
        ctx.shadowColor = c.color;
        ctx.shadowBlur = 12;
        ctx.fillStyle = c.color;
        ctx.beginPath();
        ctx.arc(0, 0, rPulse * 0.85, 0, Math.PI * 2);
        ctx.fill();
      } else if (c.type === 'corona') {
          shardsCollected++;
          combo = Math.min(8, combo + 1);
          comboTimer = 5.5;
          const pts = 100 * combo;
          score += pts;
          player.energy = Math.min(100, player.energy + 18);
          addPopup(itemX, itemY, `+${pts}`, '#ffd180');
          spawnBurst(itemX, itemY, '#ffd180', 12);
          sfx.pickup(true);
        } else {
          player.energy = Math.min(100, player.energy + 30);
          player.hull = Math.min(100, player.hull + 8);
          score += 40 * combo;
          addPopup(itemX, itemY, '+ENERGY', '#40c4ff');
          spawnBurst(itemX, itemY, '#40c4ff', 10);
          sfx.pickup(false);
        }
        collectibles.splice(i, 1);
      }
    }

    // Update Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Update Popups
    for (let i = popups.length - 1; i >= 0; i--) {
      const pop = popups[i];
      pop.y -= 28 * dt;
      pop.life -= dt;
      if (pop.life <= 0) popups.splice(i, 1);
    }

    updateHUD();
  }

  function damagePlayer(amount, x, y) {
    player.hull = Math.max(0, player.hull - amount);
    player.invulnTimer = 1.0;
    combo = 1;
    comboTimer = 0;
    shakeTime = 0.25;
    shakeIntensity = 9;
    sfx.hit();
    spawnBurst(x, y, '#ff5252', 18);
    addPopup(x, y, `-${amount} HULL`, '#ff5252');
    if (player.hull <= 0) {
      gameOver();
    }
  }

  function updateHUD() {
    scoreVal.textContent = Math.floor(score).toLocaleString();
    comboVal.textContent = `x${combo}`;
    bestVal.textContent = Math.max(bestScore, Math.floor(score)).toLocaleString();
    hullBar.style.width = `${player.hull}%`;
    energyBar.style.width = `${player.energy}%`;

    objLight.textContent = `L ${Math.min(oreGoal, collectorStorage.ore_light)}/${oreGoal}`;
    objMedium.textContent = `M ${Math.min(oreGoal, collectorStorage.ore_medium)}/${oreGoal}`;
    objHeavy.textContent = `H ${Math.min(oreGoal, collectorStorage.ore_heavy)}/${oreGoal}`;
    objQuantum.textContent = `Q ${Math.min(oreGoal, collectorStorage.ore_quantum)}/${oreGoal}`;

    // Bottom HUD: Current Ore, Separated Ores, Collector Ores, Timer, Level Progress
    hudCurrentOre.textContent = currentOreName;
    const activeSeparated = collectibles.filter(
      (c) => c.type === 'ore_light' || c.type === 'ore_medium' || c.type === 'ore_heavy' || c.type === 'ore_quantum'
    ).length;
    hudSeparated.textContent = activeSeparated;

    const totalStored =
      collectorStorage.ore_light +
      collectorStorage.ore_medium +
      collectorStorage.ore_heavy +
      collectorStorage.ore_quantum;
    hudCollector.textContent = totalStored;

    const mins = Math.floor(elapsedTime / 60);
    const secs = Math.floor(elapsedTime % 60);
    hudTimer.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    const typesCount = currentLevel >= 2 ? 4 : 3;
    const cappedTotal =
      Math.min(oreGoal, collectorStorage.ore_light) +
      Math.min(oreGoal, collectorStorage.ore_medium) +
      Math.min(oreGoal, collectorStorage.ore_heavy) +
      (currentLevel >= 2 ? Math.min(oreGoal, collectorStorage.ore_quantum) : 0);
    const pct = Math.round((cappedTotal / (oreGoal * typesCount)) * 100);
    hudLevelLabel.textContent = `LVL ${currentLevel} PROGRESS`;
    hudLevelPct.textContent = `${pct}%`;
    hudLevelBar.style.width = `${pct}%`;

    phaseTimer.textContent = `${Math.ceil(phaseTimeLeft)}s`;
    if (isEclipse) {
      eclipseIndicator.className = 'phase-eclipse';
      phaseText.textContent = 'TOTALITY ECLIPSE';
    } else {
      eclipseIndicator.className = 'phase-sun';
      phaseText.textContent = 'SOLAR PHASE';
    }
  }

  // --- Render Loop ---
  function render() {
    ctx.save();

    // Screen Shake
    if (shakeTime > 0) {
      const sx = (Math.random() - 0.5) * shakeIntensity;
      const sy = (Math.random() - 0.5) * shakeIntensity;
      ctx.translate(sx, sy);
    }

    // Space-themed Background & Nebulae
    const bgGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, Math.max(width, height) * 0.75);
    bgGrad.addColorStop(0, isEclipse ? '#0c081c' : '#10182b');
    bgGrad.addColorStop(1, '#04060c');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    for (const n of nebulae) {
      const nGrad = ctx.createRadialGradient(n.x, n.y, 10, n.x, n.y, n.r);
      nGrad.addColorStop(0, n.color);
      nGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = nGrad;
      ctx.fillRect(0, 0, width, height);
    }

    // Stars
    const nowSec = performance.now() * 0.001;
    for (const s of stars) {
      const tw = 0.55 + 0.45 * Math.sin(nowSec * 2 + s.twinkle);
      ctx.fillStyle = `rgba(220, 235, 255, ${s.alpha * tw})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Observatory Dome & Outer Collector Rings
    drawObservatoryDome();
    drawOuterCollectorRings(nowSec);

    // Central Eclipse Sun / Moon
    drawEclipseCore();

    // Centrifuge Ring & Inner Circular Platforms
    drawCentrifugeRing();
    drawCircularPlatforms();
    drawAlignmentChallenge(nowSec);
    drawPenumbras(nowSec);

    // Collectibles
    for (const c of collectibles) {
      const worldAngle = ringAngle + c.relAngle;
      const ix = cx + Math.cos(worldAngle) * c.r;
      const iy = cy + Math.sin(worldAngle) * c.r;
      const rPulse = c.radius + Math.sin(c.pulse) * 2;

      ctx.save();
      ctx.translate(ix, iy);
      if (c.type === 'mixed') {
        const mixColors = ['#40c4ff', '#e040fb', '#ffd180'];
        for (let k = 0; k < 3; k++) {
          const a = c.pulse * 1.4 + (k * Math.PI * 2) / 3;
          const ox = Math.cos(a) * 6;
          const oy = Math.sin(a) * 6;
          ctx.shadowColor = mixColors[k];
          ctx.shadowBlur = 10;
          ctx.fillStyle = mixColors[k];
          ctx.beginPath();
          ctx.arc(ox, oy, 4.8, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (c.type === 'ore_light' || c.type === 'ore_medium' || c.type === 'ore_heavy' || c.type === 'ore_quantum') {
        ctx.shadowColor = c.color;
        ctx.shadowBlur = 12;
        ctx.fillStyle = c.color;
        ctx.beginPath();
        ctx.arc(0, 0, rPulse * 0.85, 0, Math.PI * 2);
        ctx.fill();
      } else if (c.type === 'corona') {
        ctx.shadowColor = '#ffb74d';
        ctx.shadowBlur = 14;
        ctx.fillStyle = '#ffd180';
        ctx.beginPath();
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2 + c.pulse * 0.3;
          ctx.lineTo(Math.cos(a) * rPulse, Math.sin(a) * rPulse);
          ctx.lineTo(Math.cos(a + Math.PI / 4) * (rPulse * 0.45), Math.sin(a + Math.PI / 4) * (rPulse * 0.45));
        }
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.shadowColor = '#40c4ff';
        ctx.shadowBlur = 12;
        ctx.fillStyle = '#40c4ff';
        ctx.beginPath();
        ctx.arc(0, 0, rPulse, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Hazards
    for (const h of hazards) {
      if (h.type === 'barrier') {
        const worldAngle = ringAngle + h.relAngle;
        const x1 = cx + Math.cos(worldAngle) * ringRadius;
        const y1 = cy + Math.sin(worldAngle) * ringRadius;
        const x2 = cx + Math.cos(worldAngle) * (ringRadius - h.height);
        const y2 = cy + Math.sin(worldAngle) * (ringRadius - h.height);

        ctx.save();
        ctx.strokeStyle = '#ff5252';
        ctx.shadowColor = '#ff1744';
        ctx.shadowBlur = 14;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.restore();
      } else if (h.type === 'meteor') {
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.rotate(h.rot);
        ctx.fillStyle = '#78909c';
        ctx.strokeStyle = '#ff7043';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * Math.PI * 2;
          const rad = h.radius * (k % 2 === 0 ? 1 : 0.72);
          if (k === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // Player Vehicle
    if (gameState !== 'start') {
      drawPlayer();
    }

    // Particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating Popups
    ctx.font = 'bold 13px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    for (const pop of popups) {
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.globalAlpha = 1;

    // Horror-themed Eclipse Vignette
    if (eclipseBlend > 0.05) {
      const vig = ctx.createRadialGradient(cx, cy, ringRadius * 0.65, cx, cy, Math.max(width, height) * 0.72);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(1, `rgba(65, 5, 25, ${eclipseBlend * 0.55})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);
    }

    ctx.restore();
  }

  function drawAlignmentChallenge(nowSec) {
    if (alignmentsDone >= alignmentGoal) return;
    const pulse = 0.6 + 0.4 * Math.sin(nowSec * 5);

    // Target alignment gate on the outer rim
    const tx = cx + Math.cos(alignmentTargetAngle) * (ringRadius + 14);
    const ty = cy + Math.sin(alignmentTargetAngle) * (ringRadius + 14);
    ctx.save();
    ctx.strokeStyle = `rgba(105, 240, 174, ${pulse})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, ringRadius + 14, alignmentTargetAngle - 0.14, alignmentTargetAngle + 0.14);
    ctx.stroke();

    ctx.fillStyle = '#69f0ae';
    ctx.beginPath();
    ctx.arc(tx, ty, 6, 0, Math.PI * 2);
    ctx.fill();

    // Rotating centrifuge alignment marker
    const mx = cx + Math.cos(ringAngle) * (ringRadius + 14);
    const my = cy + Math.sin(ringAngle) * (ringRadius + 14);
    ctx.fillStyle = '#ffd180';
    ctx.beginPath();
    ctx.arc(mx, my, 5, 0, Math.PI * 2);
    ctx.fill();
    // Horror-themed Eclipse Vignette
    if (eclipseBlend > 0.05) {
      const vig = ctx.createRadialGradient(cx, cy, ringRadius * 0.65, cx, cy, Math.max(width, height) * 0.72);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(1, `rgba(65, 5, 25, ${eclipseBlend * 0.55})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);
    }

    ctx.restore();
  }

  function drawPenumbras(nowSec) {
    const outerR = ringRadius + 62;
    for (const pen of penumbras) {
      const startA = pen.angle - pen.span * 0.5;
      const endA = pen.angle + pen.span * 0.5;

      // Moving shadow zone wedge
      ctx.save();
      ctx.translate(cx, cy);
      const grad = ctx.createRadialGradient(0, 0, 50, 0, 0, outerR);
      grad.addColorStop(0, 'rgba(5, 4, 15, 0.25)');
      grad.addColorStop(1, 'rgba(5, 4, 15, 0.72)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, outerR, startA, endA);
      ctx.closePath();
      ctx.fill();

      // Warning indicator arc on the rim
      const warnPulse = 0.45 + 0.45 * Math.sin(nowSec * 6);
      ctx.strokeStyle = `rgba(255, 112, 67, ${warnPulse})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, ringRadius + 10, startA, endA);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawObservatoryDome() {
    const domeR = ringRadius + 58;
    ctx.save();
    ctx.translate(cx, cy);

    // Translucent glass dome tint
    const domeGrad = ctx.createRadialGradient(0, 0, ringRadius * 0.4, 0, 0, domeR);
    domeGrad.addColorStop(0, 'rgba(30, 50, 90, 0.03)');
    domeGrad.addColorStop(1, isEclipse ? 'rgba(90, 60, 160, 0.14)' : 'rgba(64, 196, 255, 0.1)');
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.arc(0, 0, domeR, 0, Math.PI * 2);
    ctx.fill();

    // Geodesic dome ribs
    ctx.strokeStyle = 'rgba(130, 177, 255, 0.12)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 52, Math.sin(a) * 52);
      ctx.lineTo(Math.cos(a) * domeR, Math.sin(a) * domeR);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(130, 177, 255, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, domeR, 0, Math.PI * 2);
    ctx.stroke();
    // Horror-themed Eclipse Vignette
    if (eclipseBlend > 0.05) {
      const vig = ctx.createRadialGradient(cx, cy, ringRadius * 0.65, cx, cy, Math.max(width, height) * 0.72);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(1, `rgba(65, 5, 25, ${eclipseBlend * 0.55})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);
    }

    ctx.restore();
  }

  function drawOuterCollectorRings(nowSec) {
    const rings = [
      { r: ringRadius + 24, speed: -0.18, slots: 12, color: '#40c4ff', count: collectorStorage.ore_light },
      { r: ringRadius + 40, speed: 0.14, slots: 12, color: '#e040fb', count: collectorStorage.ore_medium },
      { r: ringRadius + 56, speed: -0.1, slots: 12, color: '#ffd180', count: collectorStorage.ore_heavy }
    ];
    if (currentLevel >= 2) {
      rings.push({ r: ringRadius + 72, speed: 0.2, slots: 12, color: '#69f0ae', count: collectorStorage.ore_quantum });
    }

    for (const cr of rings) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(nowSec * cr.speed);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.setLineDash([12, 10]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, cr.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Collector slots & stored ores
      const stored = Math.min(cr.slots, cr.count);
      for (let i = 0; i < cr.slots; i++) {
        const a = (i / cr.slots) * Math.PI * 2;
        ctx.save();
        ctx.rotate(a);
        if (i < stored) {
          ctx.shadowColor = cr.color;
          ctx.shadowBlur = 10;
          ctx.fillStyle = cr.color;
          ctx.beginPath();
          ctx.arc(cr.r, 0, 4.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
          ctx.fillRect(cr.r - 3, -1.5, 6, 3);
        }
        ctx.restore();
      }
      ctx.restore();
    }
  }

  function drawCircularPlatforms() {
    ctx.save();
    ctx.translate(cx, cy);
    for (const plat of platforms) {
      if (plat.crumbled) continue;
      const jitter = plat.triggered ? (Math.random() - 0.5) * 3 : 0;
      const r = ringRadius * plat.rFactor + jitter;
      const startA = plat.angle - plat.span * 0.5;
      const endA = plat.angle + plat.span * 0.5;

      if (plat.unstable) {
        ctx.strokeStyle = plat.triggered ? '#ff5252' : '#ffb74d';
        ctx.setLineDash([10, 6]);
      } else {
        ctx.strokeStyle = isEclipse ? '#b388ff' : '#69f0ae';
        ctx.setLineDash([]);
      }
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, r, startA, endA);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Horror-themed Eclipse Vignette
    if (eclipseBlend > 0.05) {
      const vig = ctx.createRadialGradient(cx, cy, ringRadius * 0.65, cx, cy, Math.max(width, height) * 0.72);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(1, `rgba(65, 5, 25, ${eclipseBlend * 0.55})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);
    }

    ctx.restore();
  }

  function drawEclipseCore() {
    const sunR = 36;
    const nowSec = performance.now() * 0.001;

    // Horror-themed crimson/amber corona glow during eclipse
    const glowR = sunR * (2.3 + eclipseBlend * 1.15);
    const corona = ctx.createRadialGradient(cx, cy, sunR * 0.7, cx, cy, glowR);
    corona.addColorStop(0, isEclipse ? 'rgba(255, 61, 0, 0.9)' : `rgba(255, 183, 77, ${0.85 - eclipseBlend * 0.2})`);
    corona.addColorStop(0.5, isEclipse ? 'rgba(136, 14, 79, 0.55)' : `rgba(255, 111, 0, ${0.35 + eclipseBlend * 0.25})`);
    corona.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = corona;
    ctx.beginPath();
    ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Spinning observatory aperture ring around the eclipse core
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(nowSec * 0.8);
    ctx.strokeStyle = isEclipse ? 'rgba(255, 82, 82, 0.45)' : 'rgba(255, 209, 128, 0.35)';
    ctx.setLineDash([8, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, sunR + 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Sun disc
    ctx.fillStyle = '#ff9800';
    ctx.beginPath();
    ctx.arc(cx, cy, sunR, 0, Math.PI * 2);
    ctx.fill();

    // Moon disc sliding over sun during eclipse
    const moonOffset = (1 - eclipseBlend) * (sunR * 2.2);
    ctx.fillStyle = '#070a14';
    ctx.beginPath();
    ctx.arc(cx + moonOffset, cy, sunR * 0.97, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCentrifugeRing() {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ringAngle);

    // Outer structural ring
    ctx.strokeStyle = isEclipse ? 'rgba(149, 117, 205, 0.45)' : 'rgba(100, 181, 246, 0.5)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 0, ringRadius + 6, 0, Math.PI * 2);
    ctx.stroke();

    // Inner track
    ctx.strokeStyle = isEclipse ? '#7c4dff' : '#40c4ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, ringRadius, 0, Math.PI * 2);
    ctx.stroke();

    // Structural ribs
    const ribs = 16;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 2;
    for (let i = 0; i < ribs; i++) {
      const a = (i / ribs) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * ringRadius, Math.sin(a) * ringRadius);
      ctx.lineTo(Math.cos(a) * (ringRadius + 16), Math.sin(a) * (ringRadius + 16));
      ctx.stroke();
    }

    // Horror-themed Eclipse Vignette
    if (eclipseBlend > 0.05) {
      const vig = ctx.createRadialGradient(cx, cy, ringRadius * 0.65, cx, cy, Math.max(width, height) * 0.72);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(1, `rgba(65, 5, 25, ${eclipseBlend * 0.55})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);
    }

    ctx.restore();
  }

  function drawPlayer() {
    const px = cx + Math.cos(player.angle) * player.r;
    const py = cy + Math.sin(player.angle) * player.r;

    ctx.save();
    ctx.translate(px, py);
    // Align vehicle tangent to the ring with smooth tilt
    ctx.rotate(player.angle + Math.PI / 2 + player.tilt);

    // Headlight cone during Eclipse or inside Creeping Penumbra
    const lightIntensity = Math.max(eclipseBlend, inPenumbra ? 0.75 : 0);
    if (lightIntensity > 0.15) {
      ctx.save();
      ctx.globalAlpha = lightIntensity * 0.34;
      const cone = ctx.createLinearGradient(0, 0, player.facing * 150, -30);
      cone.addColorStop(0, '#fff59d');
      cone.addColorStop(1, 'rgba(255, 245, 157, 0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(player.facing * 150, -45);
      ctx.lineTo(player.facing * 150, 15);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Blink when invulnerable
    if (player.invulnTimer > 0 && Math.floor(player.invulnTimer * 16) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }

    // Rover body
    ctx.fillStyle = player.dashTimer > 0 ? '#ffb74d' : '#e6edf7';
    ctx.strokeStyle = '#40c4ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-14, -14, 28, 12, 4);
    ctx.fill();
    ctx.stroke();

    // Canopy
    ctx.fillStyle = '#29b6f6';
    ctx.beginPath();
    ctx.arc(player.facing * 4, -14, 5, Math.PI, 0);
    ctx.fill();

    // Wheels
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(-8, -2, 4, 0, Math.PI * 2);
    ctx.arc(8, -2, 4, 0, Math.PI * 2);
    ctx.fill();

    // Mag-lock indicator when riding on a circular platform
    if (player.currentPlatform && player.currentPlatform !== 'rim') {
      ctx.fillStyle = '#69f0ae';
      ctx.fillRect(-6, -1, 12, 2);
    }

    // Horror-themed Eclipse Vignette
    if (eclipseBlend > 0.05) {
      const vig = ctx.createRadialGradient(cx, cy, ringRadius * 0.65, cx, cy, Math.max(width, height) * 0.72);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(1, `rgba(65, 5, 25, ${eclipseBlend * 0.55})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);
    }

    ctx.restore();
  }

  // --- Main Loop ---
  function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min(0.05, (timestamp - lastTime) / 1000);
    lastTime = timestamp;

    if (gameState === 'playing') {
      update(dt);
    }
    render();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();
