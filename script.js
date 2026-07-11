/* =========================================================
   BOUNCE BALL — script.js
   Vanilla JS 2D platformer engine. No external libs.
   Organized as: Utils -> Audio -> Save -> Input -> Particles
   -> Camera -> Entities -> Level -> Game (state machine) -> Boot
   ========================================================= */

'use strict';

/* ============================== UTILS ============================== */
const Util = {
  clamp(v, a, b){ return Math.max(a, Math.min(b, v)); },
  lerp(a, b, t){ return a + (b - a) * t; },
  aabb(a, b){
    return a.x < b.x + b.w && a.x + a.w > b.x &&
           a.y < b.y + b.h && a.y + a.h > b.y;
  },
  rand(a, b){ return a + Math.random() * (b - a); },
  fmtTime(sec){
    sec = Math.max(0, sec);
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2,'0')}`;
  }
};

/* ============================== AUDIO ============================== */
/* Procedural sound via WebAudio — no external audio files needed. */
class AudioManager{
  constructor(){
    this.ctx = null;
    this.sfxOn = true;
    this.musicOn = true;
    this.musicNodes = null;
    this.masterGain = null;
  }
  ensureCtx(){
    if (!this.ctx){
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.7;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  tone(freq, dur, {type='sine', gain=0.2, glideTo=null, delay=0}={}){
    if (!this.sfxOn) return;
    this.ensureCtx();
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g); g.connect(this.masterGain);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  jump(){ this.tone(420, 0.16, {type:'square', gain:0.15, glideTo:680}); }
  land(){ this.tone(160, 0.08, {type:'sine', gain:0.12, glideTo:90}); }
  coin(){
    this.tone(880, 0.09, {type:'square', gain:0.14});
    this.tone(1320, 0.12, {type:'square', gain:0.12, delay:0.05});
  }
  damage(){ this.tone(220, 0.25, {type:'sawtooth', gain:0.18, glideTo:80}); }
  key(){
    this.tone(660, 0.1, {type:'triangle', gain:0.15});
    this.tone(990, 0.14, {type:'triangle', gain:0.13, delay:0.08});
  }
  door(){ this.tone(150, 0.3, {type:'square', gain:0.14, glideTo:260}); }
  checkpoint(){
    this.tone(520, 0.1, {type:'sine', gain:0.14});
    this.tone(780, 0.16, {type:'sine', gain:0.12, delay:0.09});
  }
  powerup(){
    this.tone(500, 0.08, {type:'square', gain:0.15});
    this.tone(750, 0.08, {type:'square', gain:0.14, delay:0.06});
    this.tone(1000, 0.14, {type:'square', gain:0.13, delay:0.12});
  }
  levelComplete(){
    [523,659,784,1047].forEach((f,i)=> this.tone(f, 0.22, {type:'triangle', gain:0.16, delay:i*0.11}));
  }
  gameOver(){
    [400,340,260,180].forEach((f,i)=> this.tone(f, 0.28, {type:'sawtooth', gain:0.15, delay:i*0.13}));
  }
  hitEnemy(){ this.tone(300, 0.12, {type:'square', gain:0.16, glideTo:120}); }

  startMusic(){
    if (!this.musicOn) return;
    this.ensureCtx();
    if (this.musicNodes) return;
    const ctx = this.ctx;
    const bpm = 100;
    const beat = 60 / bpm;
    const gain = ctx.createGain();
    gain.gain.value = 0.05;
    gain.connect(this.masterGain);
    const notes = [261.6,0,329.6,0,392.0,349.2,329.6,293.6];
    let step = 0;
    const playStep = () => {
      if (!this.musicNodes) return;
      const f = notes[step % notes.length];
      if (f > 0){
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = f;
        g.gain.setValueAtTime(0.09, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + beat*0.9);
        osc.connect(g); g.connect(gain);
        osc.start(); osc.stop(ctx.currentTime + beat);
      }
      step++;
    };
    const id = setInterval(playStep, beat*1000);
    this.musicNodes = { id, gain };
  }
  stopMusic(){
    if (this.musicNodes){
      clearInterval(this.musicNodes.id);
      this.musicNodes.gain.disconnect();
      this.musicNodes = null;
    }
  }
  setMusicOn(on){
    this.musicOn = on;
    if (on) this.startMusic(); else this.stopMusic();
  }
}

/* ============================== SAVE ============================== */
const SaveManager = {
  KEY: 'bounceball_save_v1',
  data: null,
  load(){
    try{
      const raw = localStorage.getItem(this.KEY);
      this.data = raw ? JSON.parse(raw) : this.defaults();
    }catch(e){ this.data = this.defaults(); }
    // backfill any new fields
    const d = this.defaults();
    this.data = Object.assign(d, this.data);
    return this.data;
  },
  defaults(){
    return {
      unlockedLevel: 1,
      bestScore: 0,
      levelStars: {},      // { levelId: starsCount }
      settings: { sfx:true, music:true, touch:'auto', fps:false }
    };
  },
  save(){
    try{ localStorage.setItem(this.KEY, JSON.stringify(this.data)); }catch(e){}
  },
  unlock(levelId){
    if (levelId > this.data.unlockedLevel){
      this.data.unlockedLevel = levelId;
      this.save();
    }
  },
  setStars(levelId, stars){
    const cur = this.data.levelStars[levelId] || 0;
    if (stars > cur){ this.data.levelStars[levelId] = stars; this.save(); }
  },
  setBestScore(score){
    if (score > this.data.bestScore){ this.data.bestScore = score; this.save(); }
  },
  reset(){
    this.data = this.defaults();
    this.save();
  }
};

/* ============================== INPUT ============================== */
class InputManager{
  constructor(){
    this.keys = {};
    this.touch = { left:false, right:false, jump:false };
    window.addEventListener('keydown', e => {
      this.keys[e.code] = true;
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', e => { this.keys[e.code] = false; });
  }
  left(){ return !!this.keys['ArrowLeft'] || !!this.keys['KeyA'] || this.touch.left; }
  right(){ return !!this.keys['ArrowRight'] || !!this.keys['KeyD'] || this.touch.right; }
  jumpPressed(){ return !!this.keys['ArrowUp'] || !!this.keys['Space'] || !!this.keys['KeyW'] || this.touch.jump; }
  pausePressed(){ return !!this.keys['Escape']; }
}

/* ============================== PARTICLES ============================== */
class ParticleSystem{
  constructor(){ this.list = []; }
  burst(x, y, color, count=10, opts={}){
    for (let i=0;i<count;i++){
      const ang = Math.random()*Math.PI*2;
      const spd = Util.rand(opts.minSpd||60, opts.maxSpd||220);
      this.list.push({
        x, y,
        vx: Math.cos(ang)*spd,
        vy: Math.sin(ang)*spd - (opts.upBias||80),
        life: Util.rand(0.4,0.9),
        age: 0,
        size: Util.rand(2, opts.size||5),
        color
      });
    }
  }
  update(dt){
    for (let i=this.list.length-1;i>=0;i--){
      const p = this.list[i];
      p.age += dt;
      if (p.age >= p.life){ this.list.splice(i,1); continue; }
      p.vy += 500*dt;
      p.x += p.vx*dt;
      p.y += p.vy*dt;
    }
  }
  draw(ctx, camX, camY){
    for (const p of this.list){
      const a = 1 - p.age/p.life;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x-camX, p.y-camY, p.size*a+1, 0, Math.PI*2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

/* ============================== ENTITIES ============================== */
class Platform{
  constructor(def){
    Object.assign(this, def);
    this.baseX = this.x; this.baseY = this.y;
    this.phase = Math.random()*Math.PI*2;
    this.active = true;      // for disappearing platforms
    this.timer = 0;
    this.touchedAt = null;
  }
  update(dt, t){
    if (this.type === 'moving' && this.move){
      if (this.move.axis === 'x') this.x = this.baseX + Math.sin(t*this.move.speed*0.01 + this.phase)*this.move.range*0.5 + this.move.range*0.5*Math.sign(Math.sin(this.phase))*0;
      // simple ping-pong via sine for smoothness
      const s = Math.sin(t*(this.move.speed/100));
      if (this.move.axis === 'x') this.x = this.baseX + s*this.move.range;
      else this.y = this.baseY + s*this.move.range;
    } else if (this.type === 'elevator' && this.move){
      const s = Math.sin(t*(this.move.speed/100));
      if (this.move.axis === 'y') this.y = this.baseY + s*this.move.range;
      else this.x = this.baseX + s*this.move.range;
    } else if (this.type === 'disappearing'){
      if (this.touchedAt !== null){
        this.timer = t - this.touchedAt;
        if (this.timer > 0.35 && this.active){ this.active = false; }
        if (this.timer > (this.respawn||2.0)){ this.active = true; this.touchedAt = null; this.timer = 0; }
      }
    }
  }
  get dx(){ return this.x - this.baseX; }
  get dy(){ return this.y - this.baseY; }
}

class Player{
  constructor(x, y){
    this.x = x; this.y = y;
    this.w = 34; this.h = 34;
    this.vx = 0; this.vy = 0;
    this.onGround = false;
    this.facing = 1;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.squash = 1; this.stretch = 1;
    this.lives = 3;
    this.health = 100;
    this.invuln = 0;
    this.hasDoubleJump = false;
    this.usedDoubleJump = false;
    this.shield = 0;      // seconds remaining
    this.speedBoost = 0;  // seconds remaining
    this.keys = new Set();
    this.checkpoint = { x, y };
    this.dead = false;
    this.anim = 0;
  }
  respawnAtCheckpoint(){
    this.x = this.checkpoint.x; this.y = this.checkpoint.y;
    this.vx = 0; this.vy = 0;
    this.invuln = 1.5;
    this.usedDoubleJump = false;
  }
  get rect(){ return { x:this.x, y:this.y, w:this.w, h:this.h }; }
}

const ENEMY_COLORS = { patrol:'#8e5fd8', jumper:'#ff9a3c', chaser:'#e6434a' };
class Enemy{
  constructor(def){
    Object.assign(this, def);
    this.baseX = this.x; this.baseY = this.y;
    this.dir = 1;
    this.w = 30; this.h = 28;
    this.vy = 0;
    this.jumpTimer = Util.rand(0.5,1.5);
    this.alive = true;
    this.deathAnim = 0;
  }
  update(dt, player, platforms){
    if (!this.alive){ this.deathAnim += dt; return; }
    if (this.type === 'patrol'){
      this.x += this.dir * this.speed * dt;
      if (this.x > this.baseX + this.range) this.dir = -1;
      if (this.x < this.baseX - 0) this.dir = 1;
    } else if (this.type === 'jumper'){
      this.jumpTimer -= dt;
      this.vy += 900*dt;
      this.y += this.vy*dt;
      // find ground under
      for (const p of platforms){
        if (p.active === false) continue;
        if (this.x+this.w>p.x && this.x<p.x+p.w && this.y+this.h>p.y && this.y+this.h-this.vy*dt<=p.y+4){
          this.y = p.y - this.h; this.vy = 0;
          if (this.jumpTimer <= 0){ this.vy = -this.speed; this.jumpTimer = Util.rand(0.8,1.6); }
        }
      }
    } else if (this.type === 'chaser'){
      const d = player.x - this.x;
      if (Math.abs(d) < this.range){
        this.dir = Math.sign(d) || this.dir;
        this.x += this.dir*this.speed*dt;
      }
    }
  }
  get rect(){ return { x:this.x, y:this.y, w:this.w, h:this.h }; }
}

/* ============================== LEVEL ============================== */
class Level{
  constructor(def){
    this.def = def;
    this.width = def.width; this.height = def.height;
    this.gravity = def.gravity || 1500;
    this.killY = def.killY || def.height - 40;
    this.platforms = def.platforms.map(p => new Platform(p));
    this.spikes = def.spikes.map(s => ({...s}));
    this.coins = def.coins.map(c => ({...c, taken:false, id:Math.random()}));
    this.keysData = def.keys.map(k => ({...k, taken:false}));
    this.doors = def.doors.map(d => ({...d, open:false}));
    this.checkpointsData = def.checkpoints.map(c => ({...c, hit:false}));
    this.enemies = def.enemies.map(e => new Enemy(e));
    this.powerups = (def.powerups||[]).map(p => ({...p, taken:false}));
    this.goal = def.goal;
    this.totalCoins = this.coins.length;
    this.theme = THEMES[def.theme] || THEMES.meadow;
  }
}

/* ============================== GAME ============================== */
class Game{
  constructor(){
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.audio = new AudioManager();
    this.input = new InputManager();
    this.particles = new ParticleSystem();
    SaveManager.load();

    this.state = 'menu'; // menu, levels, settings, playing, paused, gameover, levelcomplete, victory
    this.currentLevelIndex = 0;
    this.level = null;
    this.player = null;
    this.camX = 0; this.camY = 0;
    this.time = 0;
    this.levelTime = 0;
    this.score = 0;
    this.coinsCollected = 0;
    this.showFPS = SaveManager.data.settings.fps;
    this._fpsHist = []; this._lastFrameT = performance.now();

    this.resize = this.resize.bind(this);
    window.addEventListener('resize', this.resize);
    this.resize();

    this.bindUI();
    this.applySettingsToUI();
    this.detectTouch();

    requestAnimationFrame(this.loop.bind(this));
  }

  /* ---------- setup ---------- */
  resize(){
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = window.innerWidth * dpr;
    this.canvas.height = window.innerHeight * dpr;
    this.canvas.style.width = window.innerWidth + 'px';
    this.canvas.style.height = window.innerHeight + 'px';
    this.ctx.setTransform(dpr,0,0,dpr,0,0);
    this.viewW = window.innerWidth;
    this.viewH = window.innerHeight;
  }

  detectTouch(){
    const setting = SaveManager.data.settings.touch;
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    let show = isTouch;
    if (setting === true) show = true;
    if (setting === false) show = false;
    this.touchEnabled = show;
  }

  bindUI(){
    const $ = id => document.getElementById(id);

    $('btn-play').onclick = () => { this.audio.ensureCtx(); this.startLevel(this.firstIncompleteIndex()); };
    $('btn-levels').onclick = () => this.showScreen('screen-levels');
    $('btn-settings').onclick = () => this.showScreen('screen-settings');
    $('btn-levels-back').onclick = () => this.showScreen('screen-menu');
    $('btn-settings-back').onclick = () => this.showScreen(this._settingsReturn || 'screen-menu');
    $('btn-pause-settings').onclick = () => { this._settingsReturn = 'screen-pause'; this.showScreen('screen-settings'); };

    $('btn-reset-progress').onclick = () => {
      if (confirm('Reset all saved progress?')){ SaveManager.reset(); this.refreshLevelGrid(); this.updateMenuBest(); }
    };

    $('pause-btn').onclick = () => this.pauseGame();
    $('btn-resume').onclick = () => this.resumeGame();
    $('btn-restart-level').onclick = () => this.startLevel(this.currentLevelIndex);
    $('btn-quit-menu').onclick = () => this.goToMenu();

    $('btn-gameover-retry').onclick = () => this.startLevel(this.currentLevelIndex);
    $('btn-gameover-menu').onclick = () => this.goToMenu();

    $('btn-next-level').onclick = () => {
      const next = this.currentLevelIndex + 1;
      if (next < LEVELS.length) this.startLevel(next); else this.showVictory();
    };
    $('btn-lc-levels').onclick = () => { this.showScreen('screen-levels'); this.refreshLevelGrid(); document.getElementById('hud').classList.add('hidden'); document.getElementById('touch-controls').classList.add('hidden'); };
    $('btn-victory-menu').onclick = () => this.goToMenu();

    // settings toggles
    const toggle = (id, key, cb) => {
      $(id).onclick = () => {
        const cur = SaveManager.data.settings[key];
        const next = !cur;
        SaveManager.data.settings[key] = next;
        SaveManager.save();
        $(id).dataset.on = String(next);
        $(id).textContent = next ? 'ON' : 'OFF';
        if (cb) cb(next);
      };
    };
    toggle('toggle-sfx', 'sfx', on => this.audio.sfxOn = on);
    toggle('toggle-music', 'music', on => this.audio.setMusicOn(on));
    toggle('toggle-fps', 'fps', on => this.showFPS = on);

    $('toggle-touch').onclick = () => {
      const order = [false, true, 'auto'];
      const cur = SaveManager.data.settings.touch;
      const idx = order.indexOf(cur);
      const next = order[(idx+1) % order.length];
      SaveManager.data.settings.touch = next;
      SaveManager.save();
      $('toggle-touch').dataset.on = String(next);
      $('toggle-touch').textContent = next === 'auto' ? 'AUTO' : (next ? 'ON' : 'OFF');
      this.detectTouch();
    };

    // touch buttons
    const bindHold = (id, key) => {
      const el = $(id);
      const on = e => { e.preventDefault(); this.input.touch[key] = true; };
      const off = e => { e.preventDefault(); this.input.touch[key] = false; };
      el.addEventListener('touchstart', on, {passive:false});
      el.addEventListener('touchend', off, {passive:false});
      el.addEventListener('touchcancel', off, {passive:false});
      el.addEventListener('mousedown', on);
      el.addEventListener('mouseup', off);
      el.addEventListener('mouseleave', off);
    };
    bindHold('touch-left-btn','left');
    bindHold('touch-right-btn','right');
    bindHold('touch-jump-btn','jump');

    window.addEventListener('keydown', e => {
      if (e.code === 'Escape'){
        if (this.state === 'playing') this.pauseGame();
        else if (this.state === 'paused') this.resumeGame();
      }
    });
  }

  applySettingsToUI(){
    const s = SaveManager.data.settings;
    const $ = id => document.getElementById(id);
    $('toggle-sfx').dataset.on = String(s.sfx); $('toggle-sfx').textContent = s.sfx?'ON':'OFF';
    $('toggle-music').dataset.on = String(s.music); $('toggle-music').textContent = s.music?'ON':'OFF';
    $('toggle-fps').dataset.on = String(s.fps); $('toggle-fps').textContent = s.fps?'ON':'OFF';
    $('toggle-touch').dataset.on = String(s.touch); $('toggle-touch').textContent = s.touch==='auto'?'AUTO':(s.touch?'ON':'OFF');
    this.audio.sfxOn = s.sfx;
    this.audio.musicOn = s.music;
    this.showFPS = s.fps;
    this.updateMenuBest();
  }

  updateMenuBest(){
    document.getElementById('menu-best-score').textContent = SaveManager.data.bestScore;
  }

  firstIncompleteIndex(){
    const unlocked = SaveManager.data.unlockedLevel;
    const idx = LEVELS.findIndex(l => l.id === unlocked);
    return idx >= 0 ? idx : 0;
  }

  showScreen(id){
    document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
    document.getElementById(id).classList.remove('hidden');
    if (id === 'screen-levels') this.refreshLevelGrid();
    if (id === 'screen-menu') this.updateMenuBest();
  }

  refreshLevelGrid(){
    const grid = document.getElementById('level-grid');
    grid.innerHTML = '';
    LEVELS.forEach((lvl, i) => {
      const unlocked = lvl.id <= SaveManager.data.unlockedLevel;
      const btn = document.createElement('button');
      btn.className = 'level-tile' + (unlocked ? '' : ' locked');
      const stars = SaveManager.data.levelStars[lvl.id] || 0;
      btn.innerHTML = `${lvl.id}<span class="lt-stars">${unlocked ? '★'.repeat(stars) + '☆'.repeat(3-stars) : '🔒'}</span>`;
      if (unlocked) btn.onclick = () => this.startLevel(i);
      grid.appendChild(btn);
    });
  }

  /* ---------- state transitions ---------- */
  goToMenu(){
    this.state = 'menu';
    document.getElementById('hud').classList.add('hidden');
    document.getElementById('touch-controls').classList.add('hidden');
    this.showScreen('screen-menu');
    this.audio.startMusic();
  }

  startLevel(index){
    this.currentLevelIndex = index;
    const def = LEVELS[index];
    this.level = new Level(def);
    this.player = new Player(def.playerStart.x, def.playerStart.y);
    this.player.checkpoint = { x: def.playerStart.x, y: def.playerStart.y };
    this.camX = 0; this.camY = 0;
    this.levelTime = 0;
    this.coinsCollected = 0;
    this.score = this.score; // keep running score across attempts within session (reset on gameover)
    this.state = 'playing';
    document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
    document.getElementById('hud').classList.remove('hidden');
    document.getElementById('touch-controls').classList.toggle('hidden', !this.touchEnabled);
    this.flashBanner(def.name);
    this.updateHUD();
    this.audio.startMusic();
  }

  flashBanner(text){
    const el = document.getElementById('level-banner');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(this._bannerT);
    this._bannerT = setTimeout(()=> el.classList.remove('show'), 2000);
  }

  pauseGame(){
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.showScreen('screen-pause');
  }
  resumeGame(){
    this.state = 'playing';
    document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
  }

  toast(msg){
    const layer = document.getElementById('toast-layer');
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    layer.appendChild(t);
    setTimeout(()=> t.remove(), 1600);
  }

  loseLife(reason){
    this.player.lives--;
    this.audio.damage();
    this.particles.burst(this.player.x+this.player.w/2, this.player.y+this.player.h/2, '#ff5a5f', 16, {upBias:150});
    if (this.player.lives <= 0){
      this.state = 'gameover';
      SaveManager.setBestScore(this.score);
      document.getElementById('gameover-score').textContent = this.score;
      this.showScreen('screen-gameover');
      this.audio.gameOver();
    } else {
      this.player.respawnAtCheckpoint();
      this.toast(reason || 'Ouch!');
    }
  }

  completeLevel(){
    this.state = 'levelcomplete';
    const def = LEVELS[this.currentLevelIndex];
    const timeBonus = Math.max(0, Math.floor(400 - this.levelTime*2));
    this.score += timeBonus;
    const collected = this.coinsCollected, total = this.level.totalCoins;
    let stars = 1;
    if (collected >= total) stars = 3; else if (collected >= total*0.6) stars = 2;
    SaveManager.setStars(def.id, stars);
    SaveManager.unlock(Math.min(def.id + 1, LEVELS.length));
    SaveManager.setBestScore(this.score);
    document.getElementById('lc-time').textContent = Util.fmtTime(this.levelTime);
    document.getElementById('lc-coins').textContent = `${collected}/${total}`;
    document.getElementById('lc-score').textContent = this.score;
    document.getElementById('lc-stars').textContent = '★'.repeat(stars) + '☆'.repeat(3-stars);
    document.getElementById('btn-next-level').style.display = (this.currentLevelIndex+1 < LEVELS.length) ? 'block' : 'none';
    this.showScreen('screen-levelcomplete');
    this.audio.levelComplete();
  }

  showVictory(){
    this.state = 'victory';
    document.getElementById('victory-score').textContent = this.score;
    this.showScreen('screen-victory');
  }

  updateHUD(){
    document.getElementById('lives-value').textContent = this.player.lives;
    document.getElementById('health-fill').style.width = this.player.health + '%';
    document.getElementById('coins-value').textContent = this.coinsCollected;
    document.getElementById('score-value').textContent = this.score;
    document.getElementById('timer-value').textContent = Util.fmtTime(this.levelTime);
  }

  /* ---------- physics / collision ---------- */
  updatePlayer(dt){
    const p = this.player;
    const lvl = this.level;
    const input = this.input;

    const moveSpeed = p.speedBoost > 0 ? 460 : 320;
    const accel = 2200, fric = 1800, airControl = 0.6;

    let wantLeft = input.left(), wantRight = input.right();
    if (wantLeft && !wantRight){ p.vx -= accel*(p.onGround?1:airControl)*dt; p.facing = -1; }
    else if (wantRight && !wantLeft){ p.vx += accel*(p.onGround?1:airControl)*dt; p.facing = 1; }
    else {
      const decel = fric*dt;
      if (p.vx > 0) p.vx = Math.max(0, p.vx - decel);
      else if (p.vx < 0) p.vx = Math.min(0, p.vx + decel);
    }
    p.vx = Util.clamp(p.vx, -moveSpeed, moveSpeed);

    // jump buffering + coyote time
    p.coyote = p.onGround ? 0.12 : Math.max(0, p.coyote - dt);
    p.jumpBuffer = input.jumpPressed() ? 0.12 : Math.max(0, p.jumpBuffer - dt);

    const canGroundJump = p.jumpBuffer > 0 && p.coyote > 0;
    const canAirJump = p.jumpBuffer > 0 && !p.onGround && p.hasDoubleJump && !p.usedDoubleJump && p.coyote <= 0;

    if (canGroundJump){
      p.vy = -650;
      p.coyote = 0; p.jumpBuffer = 0;
      p.squash = 1.35; p.stretch = 0.7;
      this.audio.jump();
      this.particles.burst(p.x+p.w/2, p.y+p.h, '#ffffff', 6, {upBias:20, size:3});
    } else if (canAirJump){
      p.vy = -560;
      p.usedDoubleJump = true;
      p.jumpBuffer = 0;
      this.audio.jump();
      this.particles.burst(p.x+p.w/2, p.y+p.h/2, '#8fd8f2', 10, {upBias:40, size:3});
    }

    // gravity
    p.vy += lvl.gravity*dt;
    p.vy = Math.min(p.vy, 1400);

    p.x += p.vx*dt;
    this.resolvePlatformCollisionsAxis(p, dt, 'x');
    p.y += p.vy*dt;
    this.resolvePlatformCollisionsAxis(p, dt, 'y');

    // world bounds
    p.x = Util.clamp(p.x, 0, lvl.width - p.w);

    // squash/stretch relax
    p.squash = Util.lerp(p.squash, 1, dt*8);
    p.stretch = Util.lerp(p.stretch, 1, dt*8);
    if (!p.onGround){ p.stretch = Util.lerp(p.stretch, 1 + Util.clamp(p.vy/2200,0,0.3), dt*10); }

    // timers
    p.invuln = Math.max(0, p.invuln - dt);
    p.shield = Math.max(0, p.shield - dt);
    p.speedBoost = Math.max(0, p.speedBoost - dt);

    // fell off world
    if (p.y > lvl.killY){ this.loseLife('Fell down!'); }

    // spikes
    for (const s of lvl.spikes){
      if (Util.aabb(p.rect, s) && p.invuln <= 0){
        if (p.shield > 0){ p.shield = 0; this.audio.hitEnemy(); this.particles.burst(p.x+p.w/2,p.y+p.h/2,'#6ec6e8',10); }
        else this.loseLife('Ouch, spikes!');
        return;
      }
    }

    // coins
    for (const c of lvl.coins){
      if (c.taken) continue;
      const cr = { x:c.x-10, y:c.y-10, w:20, h:20 };
      if (Util.aabb(p.rect, cr)){
        c.taken = true; this.coinsCollected++; this.score += 10;
        this.audio.coin();
        this.particles.burst(c.x, c.y, '#ffd93d', 8, {size:3});
      }
    }

    // keys
    for (const k of lvl.keysData){
      if (k.taken) continue;
      const kr = { x:k.x-12, y:k.y-12, w:24, h:24 };
      if (Util.aabb(p.rect, kr)){
        k.taken = true; p.keys.add(k.id);
        this.audio.key();
        this.toast('Key collected!');
        this.particles.burst(k.x, k.y, '#ffd93d', 12);
      }
    }
    // doors
    for (const d of lvl.doors){
      if (d.open) continue;
      if (p.keys.has(d.id)){
        const dr = { x:d.x, y:d.y, w:d.w, h:d.h };
        if (Math.abs((p.x+p.w/2)-(d.x+d.w/2)) < 60 && Math.abs((p.y+p.h/2)-(d.y+d.h/2)) < 80){
          d.open = true; this.audio.door(); this.toast('Door unlocked!');
        }
      }
      if (!d.open && Util.aabb(p.rect, d)){
        // solid wall until opened
        if (p.x + p.w/2 < d.x + d.w/2) p.x = d.x - p.w; else p.x = d.x + d.w;
        p.vx = 0;
      }
    }

    // checkpoints
    for (const c of lvl.checkpointsData){
      if (c.hit) continue;
      const cr = { x:c.x-16, y:c.y-24, w:32, h:48 };
      if (Util.aabb(p.rect, cr)){
        c.hit = true; p.checkpoint = { x:c.x-p.w/2, y:c.y-p.h };
        this.audio.checkpoint(); this.toast('Checkpoint!');
        this.particles.burst(c.x, c.y, '#5ec26a', 14);
      }
    }

    // powerups
    for (const pu of lvl.powerups){
      if (pu.taken) continue;
      const pr = { x:pu.x-14, y:pu.y-14, w:28, h:28 };
      if (Util.aabb(p.rect, pr)){
        pu.taken = true;
        this.audio.powerup();
        this.particles.burst(pu.x, pu.y, '#8fd8f2', 14);
        if (pu.type === 'doublejump'){ p.hasDoubleJump = true; this.toast('Double Jump!'); }
        else if (pu.type === 'shield'){ p.shield = 12; this.toast('Shield!'); }
        else if (pu.type === 'speed'){ p.speedBoost = 8; this.toast('Speed Boost!'); }
      }
    }

    // enemies
    for (const e of lvl.enemies){
      if (!e.alive) continue;
      if (Util.aabb(p.rect, e.rect)){
        const stomping = p.vy > 0 && (p.y + p.h) - e.y < 18;
        if (stomping){
          e.alive = false;
          p.vy = -420;
          this.score += 25;
          this.audio.hitEnemy();
          this.particles.burst(e.x+e.w/2, e.y+e.h/2, ENEMY_COLORS[e.type]||'#e6434a', 12);
        } else if (p.invuln <= 0){
          if (p.shield > 0){ p.shield = 0; this.audio.hitEnemy(); }
          else this.loseLife('Enemy hit!');
          return;
        }
      }
    }

    // goal
    const g = lvl.goal;
    if (Util.aabb(p.rect, g)){
      this.completeLevel();
    }
  }

  resolvePlatformCollisionsAxis(p, dt, axis){
    const lvl = this.level;
    for (const plat of lvl.platforms){
      if (plat.type === 'disappearing' && !plat.active) continue;
      const rect = { x: plat.x, y: plat.y, w: plat.w, h: plat.h };
      if (!Util.aabb(p.rect, rect)) continue;
      if (axis === 'y'){
        if (p.vy >= 0 && p.y + p.h - rect.y < 20){
          p.y = rect.y - p.h;
          if (p.vy > 700) this.audio.land();
          p.vy = 0; p.onGround = true; p.usedDoubleJump = false;
          if ((plat.type==='moving'||plat.type==='elevator')){
            p.x += (plat.dx - (plat._pLastDx||0));
          }
          if (plat.type === 'disappearing' && plat.touchedAt === null) plat.touchedAt = this.levelTime;
        } else if (p.vy < 0 && rect.y + rect.h - p.y < 20){
          p.y = rect.y + rect.h; p.vy = 0;
        }
      } else {
        if (p.vx > 0 && p.x + p.w - rect.x < 20){ p.x = rect.x - p.w; p.vx = 0; }
        else if (p.vx < 0 && rect.x + rect.w - p.x < 20){ p.x = rect.x + rect.w; p.vx = 0; }
      }
    }
    if (axis === 'y'){
      for (const plat of lvl.platforms) plat._pLastDx = plat.dx;
    }
  }

  /* ---------- update / render ---------- */
  updatePlaying(dt){
    this.levelTime += dt;
    const lvl = this.level;
    for (const plat of lvl.platforms) plat.update(dt, this.time);
    this.updatePlayer(dt);
    for (const e of lvl.enemies) e.update(dt, this.player, lvl.platforms);
    this.particles.update(dt);

    // camera follow with soft-follow + look-ahead
    const targetX = Util.clamp(this.player.x - this.viewW/2 + this.player.w/2 + this.player.vx*0.15, 0, Math.max(0, lvl.width - this.viewW));
    const targetY = Util.clamp(this.player.y - this.viewH/2, 0, Math.max(0, lvl.height - this.viewH));
    this.camX = Util.lerp(this.camX, targetX, Math.min(1, dt*5));
    this.camY = Util.lerp(this.camY, targetY, Math.min(1, dt*5));

    this.updateHUD();
  }

  render(){
    const ctx = this.ctx;
    ctx.clearRect(0,0,this.viewW,this.viewH);
    if (this.state === 'menu' || this.state === 'levels' || this.state === 'settings') return;
    if (!this.level) return;

    const theme = this.level.theme;
    this.drawBackground(ctx, theme);

    ctx.save();
    ctx.translate(-this.camX, -this.camY);

    this.drawPlatforms(ctx);
    this.drawSpikes(ctx);
    this.drawDoors(ctx);
    this.drawKeys(ctx);
    this.drawCheckpoints(ctx);
    this.drawCoins(ctx);
    this.drawPowerups(ctx);
    this.drawGoal(ctx);
    this.drawEnemies(ctx);
    this.particles.draw(ctx, this.camX, this.camY);
    this.drawPlayer(ctx);

    ctx.restore();
  }

  drawBackground(ctx, theme){
    const g = ctx.createLinearGradient(0,0,0,this.viewH);
    g.addColorStop(0, theme.sky[0]);
    g.addColorStop(1, theme.sky[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0,0,this.viewW,this.viewH);

    // parallax clouds/hills
    const t = this.time;
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = theme.accentCloud;
    for (let i=0;i<5;i++){
      const cx = ((i*260 + t*10) % (this.viewW+200)) - 100 - (this.camX*0.05)%260;
      const cy = 60 + (i%3)*40;
      this.drawCloud(ctx, cx, cy, 40);
    }
    ctx.globalAlpha = 1;

    // hills (parallax)
    ctx.fillStyle = theme.hillsDark;
    this.drawHillRow(ctx, this.camX*0.35, this.viewH-60, 0.55);
    ctx.fillStyle = theme.hills;
    this.drawHillRow(ctx, this.camX*0.55, this.viewH-40, 0.7);
  }

  drawCloud(ctx, x, y, s){
    ctx.beginPath();
    ctx.arc(x, y, s*0.5, 0, Math.PI*2);
    ctx.arc(x+s*0.5, y-s*0.15, s*0.4, 0, Math.PI*2);
    ctx.arc(x-s*0.5, y-s*0.1, s*0.35, 0, Math.PI*2);
    ctx.fill();
  }

  drawHillRow(ctx, offset, baseY, scale){
    ctx.beginPath();
    ctx.moveTo(0, this.viewH);
    const w = 220;
    for (let x=-w; x<this.viewW+w; x+=w){
      const px = x - (offset % w);
      ctx.quadraticCurveTo(px+w/2, baseY - 70*scale, px+w, baseY);
    }
    ctx.lineTo(this.viewW, this.viewH);
    ctx.closePath();
    ctx.fill();
  }

  drawPlatforms(ctx){
    for (const p of this.level.platforms){
      if (p.type === 'disappearing' && !p.active){
        ctx.globalAlpha = 0.25;
      }
      let col = '#3a5a8f';
      if (p.type === 'moving') col = '#5ec26a';
      if (p.type === 'elevator') col = '#e6a13c';
      if (p.type === 'disappearing') col = '#c96b8f';
      ctx.fillStyle = col;
      this.roundRect(ctx, p.x, p.y, p.w, p.h, 8);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      this.roundRect(ctx, p.x, p.y, p.w, 6, 4);
      ctx.globalAlpha = 1;
    }
  }

  roundRect(ctx, x,y,w,h,r){
    ctx.beginPath();
    ctx.moveTo(x+r,y);
    ctx.arcTo(x+w,y,x+w,y+h,r);
    ctx.arcTo(x+w,y+h,x,y+h,r);
    ctx.arcTo(x,y+h,x,y,r);
    ctx.arcTo(x,y,x+w,y,r);
    ctx.closePath();
    ctx.fill();
  }

  drawSpikes(ctx){
    ctx.fillStyle = '#c0392b';
    for (const s of this.level.spikes){
      const n = Math.max(2, Math.floor(s.w/20));
      const sw = s.w/n;
      for (let i=0;i<n;i++){
        ctx.beginPath();
        ctx.moveTo(s.x+i*sw, s.y+s.h);
        ctx.lineTo(s.x+i*sw+sw/2, s.y);
        ctx.lineTo(s.x+i*sw+sw, s.y+s.h);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  drawDoors(ctx){
    for (const d of this.level.doors){
      ctx.fillStyle = d.open ? 'rgba(94,194,106,0.35)' : '#e6a13c';
      this.roundRect(ctx, d.x, d.y, d.w, d.h, 4);
      if (!d.open){
        ctx.fillStyle = '#1b2a4a';
        ctx.beginPath(); ctx.arc(d.x+d.w/2, d.y+d.h/2, 4, 0, Math.PI*2); ctx.fill();
      }
    }
  }

  drawKeys(ctx){
    for (const k of this.level.keysData){
      if (k.taken) continue;
      const bob = Math.sin(this.time*3 + k.x)*4;
      ctx.save();
      ctx.translate(k.x, k.y+bob);
      ctx.fillStyle = '#ffd93d';
      ctx.beginPath(); ctx.arc(-4,0,7,0,Math.PI*2); ctx.fill();
      ctx.fillRect(0,-2,14,4);
      ctx.fillRect(8,-2,3,7);
      ctx.restore();
    }
  }

  drawCheckpoints(ctx){
    for (const c of this.level.checkpointsData){
      ctx.strokeStyle = c.hit ? '#5ec26a' : 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x, c.y-50);
      ctx.stroke();
      ctx.fillStyle = c.hit ? '#5ec26a' : 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.moveTo(c.x, c.y-50);
      ctx.lineTo(c.x+22, c.y-42);
      ctx.lineTo(c.x, c.y-34);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawCoins(ctx){
    for (const c of this.level.coins){
      if (c.taken) continue;
      const bob = Math.sin(this.time*4 + c.x*0.1)*3;
      const scaleX = Math.abs(Math.cos(this.time*3 + c.x*0.1));
      ctx.save();
      ctx.translate(c.x, c.y+bob);
      ctx.scale(scaleX*0.9+0.1, 1);
      ctx.fillStyle = '#ffd93d';
      ctx.beginPath(); ctx.arc(0,0,9,0,Math.PI*2); ctx.fill();
      ctx.fillStyle = '#e6a13c';
      ctx.beginPath(); ctx.arc(0,0,4,0,Math.PI*2); ctx.fill();
      ctx.restore();
    }
  }

  drawPowerups(ctx){
    const colors = { speed:'#ff9a3c', shield:'#6ec6e8', doublejump:'#8e5fd8' };
    const icons = { speed:'⚡', shield:'⛨', doublejump:'⇈' };
    for (const pu of this.level.powerups){
      if (pu.taken) continue;
      const bob = Math.sin(this.time*3 + pu.x)*5;
      ctx.save();
      ctx.translate(pu.x, pu.y+bob);
      ctx.fillStyle = colors[pu.type]||'#fff';
      ctx.beginPath(); ctx.arc(0,0,13,0,Math.PI*2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(icons[pu.type]||'?', 0, 1);
      ctx.restore();
    }
  }

  drawGoal(ctx){
    const g = this.level.goal;
    const grd = ctx.createLinearGradient(g.x,g.y,g.x,g.y+g.h);
    grd.addColorStop(0,'#5ec26a'); grd.addColorStop(1,'#3a9950');
    ctx.fillStyle = grd;
    this.roundRect(ctx, g.x, g.y, g.w, g.h, 10);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline='middle';
    ctx.fillText('🏁', g.x+g.w/2, g.y+g.h/2);
  }

  drawEnemies(ctx){
    for (const e of this.level.enemies){
      if (!e.alive){
        if (e.deathAnim > 0.4) continue;
        ctx.globalAlpha = 1-e.deathAnim/0.4;
      }
      ctx.save();
      ctx.translate(e.x+e.w/2, e.y+e.h/2);
      ctx.fillStyle = ENEMY_COLORS[e.type]||'#e6434a';
      ctx.beginPath();
      ctx.ellipse(0,0,e.w/2,e.h/2,0,0,Math.PI*2);
      ctx.fill();
      // eyes
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(-6,-4,4,0,Math.PI*2); ctx.arc(6,-4,4,0,Math.PI*2); ctx.fill();
      ctx.fillStyle = '#1b2a4a';
      ctx.beginPath(); ctx.arc(-6,-4,2,0,Math.PI*2); ctx.arc(6,-4,2,0,Math.PI*2); ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }

  drawPlayer(ctx){
    const p = this.player;
    if (p.invuln > 0 && Math.floor(this.time*20)%2===0) return; // blink when invuln
    const cx = p.x + p.w/2, cy = p.y + p.h/2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(p.squash, p.stretch);

    if (p.shield > 0){
      ctx.strokeStyle = 'rgba(110,198,232,0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0,0,p.w/2+7,0,Math.PI*2); ctx.stroke();
    }

    const grd = ctx.createRadialGradient(-6,-8,3,0,0,p.w/2);
    grd.addColorStop(0, '#ff9a9d');
    grd.addColorStop(1, p.speedBoost>0 ? '#ff9a3c' : '#e6434a');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(0,0,p.w/2,0,Math.PI*2);
    ctx.fill();

    // face
    ctx.fillStyle = '#1b2a4a';
    const eyeX = 5*p.facing;
    ctx.beginPath(); ctx.arc(eyeX,-4,3.2,0,Math.PI*2); ctx.fill();
    ctx.beginPath();
    ctx.arc(eyeX+2*p.facing, -4, 1.1, 0, Math.PI*2); ctx.fillStyle='#fff'; ctx.fill();

    ctx.restore();
  }

  /* ---------- main loop ---------- */
  loop(now){
    let dt = (now - this._lastFrameT)/1000;
    this._lastFrameT = now;
    dt = Math.min(dt, 1/30);
    this.time += dt;

    if (this.state === 'playing') this.updatePlaying(dt);
    else this.particles.update(dt);

    this.render();

    // fps
    if (dt > 0){
      this._fpsHist.push(1/dt);
      if (this._fpsHist.length > 30) this._fpsHist.shift();
      const avg = this._fpsHist.reduce((a,b)=>a+b,0)/this._fpsHist.length;
      const fpsEl = document.getElementById('fps-counter');
      if (this.showFPS){
        fpsEl.classList.remove('hidden');
        fpsEl.textContent = Math.round(avg) + ' fps';
      } else fpsEl.classList.add('hidden');
    }

    requestAnimationFrame(this.loop.bind(this));
  }
}

/* ============================== BOOT ============================== */
window.addEventListener('DOMContentLoaded', () => {
  window.__game = new Game();
});
