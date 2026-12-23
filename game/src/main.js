// CORAL SUNRISE GP: race orchestration for eight karts over three laps
// of the Seaside Ring, with countdown, items, drift boost, live standings,
// results and deterministic screenshot scenes for the entry dossier.
import { buildTrack, gridSlot, pointAt, scenery, ITEM_ROWS, BOOST_PADS } from './track.js';
import { RACERS, makeKart, driveKart, aiControl, collideKarts } from './karts.js';
import { ItemWorld, rollItem } from './items.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const rand = mulberry32(Number(params.get('seed') || 7));

class KartGame {
  constructor() {
    this.canvas = document.getElementById('game');
    this.status = document.getElementById('status');
    this.renderer = new Renderer(this.canvas);
    this.sound = new SoundBank();
    this.track = buildTrack();
    this.scenery = scenery(this.track, mulberry32(42));
    this.pads = BOOST_PADS.map((p) => ({ ...pointAt(this.track, p.frac, p.lateral), frac: p.frac }));
    const boxes = [];
    for (const frac of ITEM_ROWS) {
      for (const lateral of [-88, 0, 88]) boxes.push(pointAt(this.track, frac, lateral));
    }
    this.world = new ItemWorld(boxes);
    this.totalLaps = 3;
    this.time = 0;
    this.banner = null;
    this.shot = shot;
    this.input = new Input(this.canvas, {
      onAny: () => this.sound.unlock(),
      onItem: () => this.useItem(this.player),
      onPause: () => this.togglePause(),
      onMute: () => { this.sound.muted = !this.sound.muted; this.say(this.sound.muted ? 'Sound off' : 'Sound on'); },
      onRestart: () => this.startRace(),
      onClick: (x, y) => this.click(x, y),
    });
    this.resetGrid();
    this.state = 'menu';
    if (shot) this.setupShot(shot);
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }
  say(text) { if (this.status) this.status.textContent = text; }
  resetGrid() {
    const order = [3, 0, 1, 2, 4, 5, 6, 7];
    this.karts = RACERS.map((spec, i) => {
      const place = order.indexOf(i);
      const skill = i === 0 ? 1 : 0.90 + rand() * 0.085;
      return makeKart(spec, gridSlot(this.track, place), i === 0, skill);
    });
    this.player = this.karts[0];
    this.world.reset();
    this.raceTime = 0;
    this.updatePlaces();
    this.camera = { x: this.player.x, y: this.player.y };
  }
  startRace() {
    this.sound.unlock();
    this.resetGrid();
    this.state = 'countdown';
    this.countdown = 3.6;
    this.countBeep = 4;
    this.say('Race starting');
  }
  togglePause() {
    if (this.state === 'race') this.state = 'paused';
    else if (this.state === 'paused') this.state = 'race';
  }
  click(x, y) {
    if (this.state === 'menu') {
      const b = this.menuButton;
      if (!b || (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)) this.startRace();
    } else if (this.state === 'finished') this.startRace();
    else if (this.state === 'race') this.useItem(this.player);
  }
  useItem(kart) {
    if (!kart || !kart.item || this.state !== 'race' || kart.spin > 0) return;
    const item = kart.item;
    kart.item = null;
    if (item === 'boost') { kart.boost = Math.max(kart.boost, 1.1); if (kart.isPlayer) this.sound.boost(); }
    if (item === 'triple') { kart.boost = Math.max(kart.boost, 2.6); if (kart.isPlayer) this.sound.boost(); }
    if (item === 'banana') this.world.dropBanana(kart);
    if (item === 'orb') this.world.launchOrb(kart, this.karts);
    if (item === 'shield') kart.shield = 7;
    if (kart.isPlayer) this.say(`Used ${item}`);
  }
  events() {
    return {
      onPickup: (kart) => {
        kart.item = rollItem(kart.place, this.karts.length, rand);
        kart.itemTimer = 0.7 + rand() * 2.2;
        this.renderer.burst(kart.x, kart.y - 20, '#d980fa', 16, 190);
        if (kart.isPlayer) { this.sound.pickup(); this.say(`Picked up ${kart.item}`); }
      },
      onHit: (kart, kind) => {
        if (kart.shield > 0) {
          kart.shield = 0;
          this.renderer.burst(kart.x, kart.y, '#59c2ff', 20, 220);
          if (kart.isPlayer) this.say('Shield saved you');
          return;
        }
        if (kart.spin <= 0) {
          kart.spin = 1.15;
          kart.boost = 0;
          this.renderer.burst(kart.x, kart.y, '#ffd23e', 22, 240);
          if (kart.isPlayer) { this.sound.spin(); this.say(`Hit by ${kind}`); }
        }
      },
      onLap: (kart) => {
        if (kart.lap > this.totalLaps && !kart.finished) {
          kart.finished = true;
          kart.finishTime = this.raceTime;
          if (kart.isPlayer) {
            this.state = 'finished';
            this.sound.fanfare();
            this.say(`Finished ${kart.place}`);
          }
        } else if (kart.isPlayer && this.state === 'race') {
          this.banner = { text: kart.lap === this.totalLaps ? 'FINAL LAP!' : `LAP ${kart.lap}`, timer: 1.8 };
          this.sound.tone(784, 0.25, 'triangle', 0.3);
        }
      },
      onBoost: (kart, why) => {
        if (kart.isPlayer && why !== 'pad') this.sound.boost();
        this.renderer.burst(kart.x, kart.y, '#40e0ff', 10, 150);
      },
      onBoostTrail: (kart) => {
        if (Math.random() < 0.65) {
          this.renderer.trail(
            kart.x - Math.cos(kart.angle) * 46, kart.y - Math.sin(kart.angle) * 46,
            kart.boost > 1.2 ? '#ff9f1a' : '#ffb347',
          );
        }
      },
      onDrift: (kart) => {
        if (Math.random() < 0.8) {
          this.renderer.trail(
            kart.x - Math.cos(kart.angle) * 30, kart.y - Math.sin(kart.angle) * 30,
            kart.driftCharge > 1.05 ? '#40e0ff' : kart.driftCharge > 0.45 ? '#ffd23e' : '#ffffff',
          );
        }
      },
      onBump: () => this.sound.thud(),
    };
  }
  updatePlaces() {
    const ranked = [...this.karts].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    ranked.forEach((k, i) => { k.place = i + 1; });
  }
  formatTime(sec) {
    const m = Math.floor(sec / 60), s = sec - m * 60;
    return `${m}:${s.toFixed(1).padStart(4, '0')}`;
  }
  setupShot(name) {
    // Deterministic real-gameplay scenes for screenshots: the same update
    // loop runs, with the field staged mid-race so every screenshot shows a
    // complete kart racer at a glance.
    this.state = 'race';
    this.raceTime = 74.6;
    const stage = (frac, spread, lap, playerItem, banner) => {
      this.karts.forEach((kart, i) => {
        const back = [2, 0, 1, 3, 4, 5, 6, 7][i] * spread;
        const lateral = [-46, 42, -12, 58, -64, 18, -30, 66][i];
        const p = pointAt(this.track, frac - back / this.track.length, lateral);
        kart.x = p.x; kart.y = p.y; kart.angle = p.angle; kart.sampleIdx = p.idx;
        kart.vx = Math.cos(p.angle) * 380; kart.vy = Math.sin(p.angle) * 380;
        kart.speed = 380; kart.lap = lap; kart.checkpoint = 2;
        kart.lastFrac = ((frac - back / this.track.length) % 1 + 1) % 1;
        kart.frac = kart.lastFrac;
        kart.progress = (lap - 1) + kart.frac;
        kart.boost = i % 3 === 0 ? 1.2 : 0;
      });
      this.player.item = playerItem;
      this.banner = banner ? { text: banner, timer: 99 } : null;
      this.updatePlaces();
      this.camera = { x: this.player.x + Math.cos(this.player.angle) * 90, y: this.player.y + Math.sin(this.player.angle) * 90 };
    };
    if (name === 'cover') {
      // Peak action, clean composition: player lower-left drifting with
      // sunrise boost lit, one rival clear on the right, leader alone
      // ahead under the CORAL SUNRISE GP arch. Nobody overlaps.
      const place = (kart, ahead, lateral, lap = 2) => {
        const p = pointAt(this.track, 0.922 + ahead / this.track.length, lateral);
        kart.x = p.x; kart.y = p.y; kart.angle = p.angle; kart.sampleIdx = p.idx;
        kart.vx = Math.cos(p.angle) * 430; kart.vy = Math.sin(p.angle) * 430;
        kart.speed = 430; kart.lap = lap; kart.checkpoint = 2;
        kart.lastFrac = p.idx / this.track.count; kart.frac = kart.lastFrac;
        kart.progress = (lap - 1) + kart.frac;
      };
      const spots = [
        [0, -80], [305, 6], [105, 120], [-175, 104],
        [-300, -92], [-425, 62], [-550, -42], [-675, 30],
      ];
      this.karts.forEach((kart, i) => place(kart, spots[i][0], spots[i][1]));
      this.player.item = 'triple';
      this.player.boost = 1.6;
      this.player.drift = 1;
      this.player.driftCharge = 1.18;
      this.player.angle += 0.24;
      this.karts[1].boost = 1.1;
      this.karts[2].driftCharge = 0.8;
      this.karts[1].shield = 5;
      this.world.dropBanana(this.karts[2]);
      this.banner = null;
      this.updatePlaces();
      this.renderer.burst(this.player.x, this.player.y, '#ffd23e', 9, 200);
      this.renderer.burst(this.karts[1].x, this.karts[1].y, '#ff7a00', 18, 200);
    } else if (name === 'grid') {
      const slots = [3, 0, 1, 2, 4, 5, 6, 7];
      this.karts.forEach((kart, i) => {
        const slot = gridSlot(this.track, slots[i]);
        kart.x = slot.x; kart.y = slot.y; kart.angle = slot.angle; kart.sampleIdx = slot.idx;
        kart.progress = -slots[i] / 100;
        kart.speed = 0;
      });
      this.state = 'countdown';
      this.raceTime = 0;
      this.countdown = 2.4;
      this.updatePlaces();
    } else if (name === 'items') {
      // Item chaos on the run to the arch: boxes ahead, shield up, a coral
      // orb hunting the leader and a banana waiting behind.
      const place = (kart, ahead, lateral) => {
        const p = pointAt(this.track, 0.878 + ahead / this.track.length, lateral);
        kart.x = p.x; kart.y = p.y; kart.angle = p.angle; kart.sampleIdx = p.idx;
        kart.vx = Math.cos(p.angle) * 400; kart.vy = Math.sin(p.angle) * 400;
        kart.speed = 400; kart.lap = 2; kart.checkpoint = 2;
        kart.lastFrac = p.idx / this.track.count; kart.frac = kart.lastFrac;
        kart.progress = 1 + kart.frac;
      };
      const spots = [
        [0, -58], [250, 55], [110, -105], [-160, 100],
        [-285, -80], [-410, 55], [-535, -40], [-660, 25],
      ];
      this.karts.forEach((kart, i) => place(kart, spots[i][0], spots[i][1]));
      this.player.item = 'orb';
      this.player.shield = 5;
      this.player.boost = 0.9;
      this.karts[2].boost = 1.0;
      this.banner = null;
      this.updatePlaces();
      this.world.dropBanana(this.karts[2]);
      this.world.launchOrb(this.karts[2], this.karts);
      this.renderer.burst(this.player.x, this.player.y, '#59c2ff', 10, 190);
    } else if (name === 'finish') {
      stage(0.972, 118, 3, 'boost', null);
      this.raceTime = 163.8;
      this.updatePlaces();
      this.karts.forEach((k) => {
        if (k.place <= 4) { k.finished = true; k.finishTime = 158.4 + k.place * 1.7; }
      });
      this.player.finished = true;
      this.player.finishTime = 162.6;
      this.state = 'finished';
    } else stage(0.115, 140, 2, 'boost', null);
    this.demo = true;
  }
  frame(now) {
    const dt = Math.min(0.033, (now - this.last) / 1000 || 0.016);
    this.last = now;
    this.time += dt;
    if (this.banner) this.banner.timer -= dt;
    if (this.state === 'countdown') {
      if (!this.shot) this.countdown -= dt;
      const beep = Math.ceil(this.countdown);
      if (beep !== this.countBeep && beep >= 0 && beep <= 3) {
        this.countBeep = beep;
        this.sound.count(beep === 0);
      }
      if (this.countdown <= 0 && !this.shot) {
        this.state = 'race';
        this.banner = { text: 'GO!', timer: 1.1 };
      }
      this.camera.x += (this.player.x + 120 - this.camera.x) * dt * 3;
      this.camera.y += (this.player.y - this.camera.y) * dt * 3;
    }
    if (this.state === 'race') {
      this.raceTime += dt;
      const events = this.events();
      for (const kart of this.karts) {
        let control;
        if (kart.isPlayer && !this.demo) {
          control = { steer: this.input.steer, throttle: this.input.throttle, drift: this.input.drifting };
        } else {
          control = aiControl(kart, dt, this.track, this.world, this.player.progress);
          if (kart.wantItem && !(this.demo && kart.isPlayer)) {
            kart.itemTimer -= dt;
            if (kart.itemTimer <= 0) { kart.wantItem = false; this.useItem(kart); }
          }
        }
        if (!kart.finished) driveKart(kart, control, dt, this.track, this.pads, events);
        else {
          kart.vx *= Math.pow(0.4, dt); kart.vy *= Math.pow(0.4, dt);
          kart.x += kart.vx * dt; kart.y += kart.vy * dt;
        }
      }
      collideKarts(this.karts, events);
      this.world.update(dt, this.karts, events);
      this.updatePlaces();
      const lookX = this.player.x + this.player.vx * 0.32;
      const lookY = this.player.y + this.player.vy * 0.32;
      this.camera.x += (lookX - this.camera.x) * Math.min(1, dt * 5);
      this.camera.y += (lookY - this.camera.y) * Math.min(1, dt * 5);
      this.sound.engine(Math.min(1, this.player.speed / 620), true);
      this.sound.music(dt, true);
    } else {
      this.sound.engine(0, false);
      if (this.state === 'menu') {
        const p = pointAt(this.track, 0.995 + Math.sin(this.time * 0.05) * 0.004, 0);
        this.camera.x += (p.x - this.camera.x) * dt * 2;
        this.camera.y += (p.y - this.camera.y) * dt * 2;
      }
    }
    this.renderer.draw(this, dt);
    requestAnimationFrame((t) => this.frame(t));
  }
}

new KartGame();
