// Pseudo-3D chase-camera renderer: the whole tropical circuit is
// projected from behind the player's kart, so rivals, item boxes,
// palm trees, banners and the lagoon all rush past in perspective.
// Everything is drawn from code; the game needs no image assets.
import { ROAD_HALF, pointAt } from './track.js';
import { ITEM_INFO } from './items.js';

const FLOWER_COLORS = ['#ff6b9d', '#ffd23e', '#ffffff', '#a55eea', '#ff8a2a'];
const SIGN_TEXT = ['TURBO!', 'BOOST', 'COCONUT BAY', 'DRIFT!', 'ITEMS →', 'GO GO GO', 'TROPIC GP', '★ FAST ★'];
const SIGN_COLORS = ['#ff4757', '#1e90ff', '#ff9f1a', '#a55eea', '#2ed573', '#ff6b9d'];

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.camAngle = null;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }
  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = this.canvas.clientWidth || window.innerWidth;
    this.h = this.canvas.clientHeight || window.innerHeight;
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.dpr = dpr;
  }
  burst(x, y, color, n = 14, speed = 160) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random());
      this.particles.push({
        x, y, z: 26 + Math.random() * 30,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 60 + Math.random() * 130,
        life: 0.7, max: 0.7, color, r: 3 + Math.random() * 5,
      });
    }
  }
  trail(x, y, color) {
    this.particles.push({
      x, y, z: 8 + Math.random() * 16,
      vx: (Math.random() - 0.5) * 50, vy: (Math.random() - 0.5) * 50, vz: 30 + Math.random() * 70,
      life: 0.45, max: 0.45, color, r: 4 + Math.random() * 6,
    });
  }
  confetti(game) {
    const p = game.player;
    for (let i = 0; i < 3; i++) {
      this.particles.push({
        x: p.x + (Math.random() - 0.5) * 420, y: p.y + (Math.random() - 0.5) * 420,
        z: 190 + Math.random() * 160, vx: (Math.random() - 0.5) * 40,
        vy: (Math.random() - 0.5) * 40, vz: -55 - Math.random() * 60,
        life: 1.6, max: 1.6, color: FLOWER_COLORS[i % FLOWER_COLORS.length], r: 4 + Math.random() * 4,
      });
    }
  }

  // --- camera + projection -------------------------------------------------
  setupCamera(game, dt) {
    const player = game.player;
    let target = player.angle;
    if (game.state === 'race' || game.state === 'countdown' || game.state === 'finished') {
      const ahead = pointAt(game.track, player.sampleIdx / game.track.count + 0.032, 0);
      target = Math.atan2(ahead.y - player.y, ahead.x - player.x);
    }
    if (game.state === 'menu') target = player.angle + Math.sin(game.time * 0.16) * 0.55;
    if (this.camAngle === null || game.shot) this.camAngle = target;
    let d = target - this.camAngle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.camAngle += d * Math.min(1, dt * 4.2);
    const back = game.state === 'menu' ? 560 : 435;
    const lift = game.state === 'menu' ? 340 : 292;
    this.fx = Math.cos(this.camAngle); this.fy = Math.sin(this.camAngle);
    this.rx = -this.fy; this.ry = this.fx;
    this.cx = player.x - this.fx * back;
    this.cy = player.y - this.fy * back;
    this.camH = lift;
    this.horizon = this.h * 0.365;
    this.focal = this.h * 0.74;
  }
  project(x, y, z = 0) {
    const dx = x - this.cx, dy = y - this.cy;
    const depth = dx * this.fx + dy * this.fy;
    if (depth < 24) return null;
    const side = dx * this.rx + dy * this.ry;
    const scale = this.focal / depth;
    return {
      x: this.w / 2 + side * scale,
      y: this.horizon + (this.camH - z) * scale,
      scale, depth, side,
    };
  }
  quad(points, style) {
    const { ctx } = this;
    ctx.fillStyle = style;
    ctx.beginPath();
    points.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.closePath(); ctx.fill();
  }

  draw(game, dt) {
    const { ctx, w, h, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.setupCamera(game, dt);
    this.drawSky(game);
    this.drawGround(game);
    this.drawLagoon(game);
    this.drawRoad(game);
    this.drawPads(game);
    this.drawEntities(game, dt);
    this.drawParticles(dt);
    if (game.player.boost > 0 && game.state === 'race') this.drawSpeedLines(game);
    // Warm vignette for a sunset postcard feel.
    const vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(30,10,40,0.34)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
    this.drawHud(game);
    if (game.state === 'menu') this.drawMenu(game);
    if (game.state === 'countdown') this.drawCountdown(game);
    if (game.state === 'paused') this.overlay('PAUSED', 'P or Esc to resume · R to restart');
    if (game.state === 'finished') { this.confetti(game); this.drawResults(game); }
    if (game.banner && game.banner.timer > 0) this.drawBanner(game.banner.text);
  }

  drawSky(game) {
    const { ctx, w, h } = this;
    const sky = ctx.createLinearGradient(0, 0, 0, this.horizon * 1.25);
    sky.addColorStop(0, '#2b6cb0'); sky.addColorStop(0.45, '#63b3ed');
    sky.addColorStop(0.78, '#fbd38d'); sky.addColorStop(1, '#feb2b2');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, this.horizon + 2);
    // Sun with glow, drifting against the heading.
    const sunX = w * 0.78 - Math.sin(this.camAngle) * 90, sunY = h * 0.16;
    const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 150);
    glow.addColorStop(0, 'rgba(255,246,190,0.95)'); glow.addColorStop(0.25, 'rgba(255,214,120,0.55)');
    glow.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = glow; ctx.fillRect(sunX - 160, sunY - 160, 320, 320);
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, Math.PI * 2); ctx.fill();
    // Clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    for (let i = 0; i < 7; i++) {
      const cx = ((i * 317 + game.time * (6 + i * 2) - this.camAngle * 260) % (w + 320) + w + 320) % (w + 320) - 160;
      const cy = 34 + (i % 3) * 44 + Math.sin(i * 2.7) * 10;
      const s = 0.7 + (i % 4) * 0.22;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 58 * s, 20 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 38 * s, cy + 6 * s, 38 * s, 15 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 40 * s, cy + 5 * s, 42 * s, 16 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Distant volcano + hills silhouette.
    const shift = -this.camAngle * 140;
    ctx.fillStyle = 'rgba(74,111,165,0.62)';
    ctx.beginPath();
    ctx.moveTo(-40, this.horizon);
    for (let x = -40; x <= w + 40; x += 80) {
      const y = this.horizon - 30 - Math.abs(Math.sin((x + shift) * 0.004)) * 52;
      ctx.lineTo(x + 40, y); ctx.lineTo(x + 80, this.horizon - 22);
    }
    ctx.lineTo(w + 40, this.horizon); ctx.closePath(); ctx.fill();
    const vx = w * 0.16 - Math.sin(this.camAngle * 0.7) * 70;
    ctx.fillStyle = '#5b7fa6';
    ctx.beginPath();
    ctx.moveTo(vx - 150, this.horizon); ctx.lineTo(vx - 34, this.horizon - 128);
    ctx.lineTo(vx + 30, this.horizon - 128); ctx.lineTo(vx + 150, this.horizon);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(vx - 2, this.horizon - 128, 34, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(vx + 12 + i * 20, this.horizon - 146 - i * 17, 17 + i * 8, 9 + i * 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Hot-air balloons.
    for (let i = 0; i < 3; i++) {
      const bx = ((i * 463 + 180 - this.camAngle * 190) % (w + 240) + w + 240) % (w + 240) - 120;
      const by = 66 + i * 38 + Math.sin(game.time * 0.5 + i * 2) * 8;
      const cols = [['#ff4757', '#ffd23e'], ['#1e90ff', '#ffffff'], ['#a55eea', '#ff9f1a']][i];
      for (let sIdx = 0; sIdx < 5; sIdx++) {
        ctx.fillStyle = cols[sIdx % 2];
        ctx.beginPath();
        ctx.ellipse(bx, by, 30 - Math.abs(sIdx - 2) * 7, 36, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(60,40,20,0.8)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx - 14, by + 30); ctx.lineTo(bx - 8, by + 48);
      ctx.moveTo(bx + 14, by + 30); ctx.lineTo(bx + 8, by + 48);
      ctx.stroke();
      ctx.fillStyle = '#8d5a2b'; ctx.fillRect(bx - 10, by + 48, 20, 14);
    }
    // Birds.
    ctx.strokeStyle = 'rgba(30,50,80,0.75)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const bx = ((i * 269 + game.time * 26) % (w + 160)) - 80;
      const by = 52 + (i % 3) * 30 + Math.sin(game.time * 3 + i) * 4;
      const flap = Math.sin(game.time * 9 + i * 1.7) * 5;
      ctx.beginPath();
      ctx.moveTo(bx - 11, by + flap); ctx.quadraticCurveTo(bx - 4, by - 5, bx, by);
      ctx.quadraticCurveTo(bx + 4, by - 5, bx + 11, by + flap);
      ctx.stroke();
    }
  }

  drawGround(game) {
    const { ctx, w, h } = this;
    const ground = ctx.createLinearGradient(0, this.horizon, 0, h);
    ground.addColorStop(0, '#57b25e'); ground.addColorStop(0.5, '#37a24b'); ground.addColorStop(1, '#2b8a3e');
    ctx.fillStyle = ground;
    ctx.fillRect(0, this.horizon, w, h - this.horizon);
    // Mowed bands rushing toward the camera.
    const base = Math.floor((game.player.progress * game.track.length) / 150);
    for (let i = 0; i < 14; i++) {
      const depth = 90 + i * 95;
      const y1 = this.horizon + this.camH * (this.focal / depth);
      const y2 = this.horizon + this.camH * (this.focal / (depth + 95));
      if (y2 > h) continue;
      if ((base + i) % 2 === 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.055)';
        ctx.fillRect(0, y2, w, Math.max(1, y1 - y2));
      }
    }
  }

  drawLagoon(game) {
    const pts = [];
    for (let i = 0; i < 40; i++) {
      const a = i / 40 * Math.PI * 2;
      const p = this.project(Math.cos(a) * 470, -60 + Math.sin(a) * 360);
      if (p && p.depth < 3200) pts.push(p);
    }
    if (pts.length < 8) return;
    const { ctx } = this;
    ctx.fillStyle = '#2ea8e0';
    ctx.beginPath();
    pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3; ctx.stroke();
    void game;
  }

  roadQuad(a, b, half) {
    const p1 = this.project(a.x - a.nx * half, a.y - a.ny * half);
    const p2 = this.project(a.x + a.nx * half, a.y + a.ny * half);
    const p3 = this.project(b.x + b.nx * half, b.y + b.ny * half);
    const p4 = this.project(b.x - b.nx * half, b.y - b.ny * half);
    if (!p1 || !p2 || !p3 || !p4) return null;
    return [p1, p2, p3, p4];
  }

  drawRoad(game) {
    const samples = game.track.samples;
    const step = 7;
    const segs = [];
    for (let i = 0; i < samples.length; i += step) {
      const a = samples[i], b = samples[(i + step) % samples.length];
      const mid = this.project((a.x + b.x) / 2, (a.y + b.y) / 2);
      if (!mid || mid.depth > 3000) continue;
      segs.push({ i, a, b, depth: mid.depth });
    }
    segs.sort((s1, s2) => s2.depth - s1.depth);
    for (const seg of segs) {
      const { a, b, i } = seg;
      // Sandy runoff, kerbs, asphalt.
      let q = this.roadQuad(a, b, ROAD_HALF + 30);
      if (q) this.quad(q, '#f2d492');
      q = this.roadQuad(a, b, ROAD_HALF + 13);
      if (q) this.quad(q, Math.floor(i / step / 2) % 2 ? '#e84118' : '#ffffff');
      q = this.roadQuad(a, b, ROAD_HALF);
      if (q) this.quad(q, Math.floor(i / step) % 2 ? '#3d4451' : '#434c5c');
      // Edge lines.
      for (const side of [-1, 1]) {
        const e1 = this.project(a.x + a.nx * side * (ROAD_HALF - 9), a.y + a.ny * side * (ROAD_HALF - 9));
        const e2 = this.project(b.x + b.nx * side * (ROAD_HALF - 9), b.y + b.ny * side * (ROAD_HALF - 9));
        if (e1 && e2) {
          const { ctx } = this;
          ctx.strokeStyle = '#ffd23e';
          ctx.lineWidth = Math.max(1, 5 * e1.scale);
          ctx.beginPath(); ctx.moveTo(e1.x, e1.y); ctx.lineTo(e2.x, e2.y); ctx.stroke();
        }
      }
      // Center dashes.
      if (Math.floor(i / step) % 3 === 0) {
        const c1 = this.project(a.x, a.y), c2 = this.project(b.x, b.y);
        if (c1 && c2) {
          const { ctx } = this;
          ctx.strokeStyle = 'rgba(255,255,255,0.9)';
          ctx.lineWidth = Math.max(1, 7 * c1.scale);
          ctx.beginPath(); ctx.moveTo(c1.x, c1.y); ctx.lineTo(c2.x, c2.y); ctx.stroke();
        }
      }
    }
    this.drawStartLine(game);
  }

  drawStartLine(game) {
    const s = game.track.samples[0];
    const cells = 10, cell = (ROAD_HALF * 2) / cells;
    for (let c = 0; c < cells; c++) {
      const lat = -ROAD_HALF + c * cell;
      const p1 = this.project(s.x + s.nx * lat, s.y + s.ny * lat);
      const p2 = this.project(s.x + s.nx * (lat + cell), s.y + s.ny * (lat + cell));
      const p3 = this.project(s.x + s.tx * 26 + s.nx * (lat + cell), s.y + s.ty * 26 + s.ny * (lat + cell));
      const p4 = this.project(s.x + s.tx * 26 + s.nx * lat, s.y + s.ty * 26 + s.ny * lat);
      if (p1 && p2 && p3 && p4 && p1.depth < 3000) {
        this.quad([p1, p2, p3, p4], c % 2 ? '#14161c' : '#ffffff');
      }
    }
  }

  drawPads(game) {
    for (const pad of game.pads) {
      const c = Math.cos(pad.angle), s = Math.sin(pad.angle);
      const corners = [[-52, -38], [52, -38], [52, 38], [-52, 38]].map(([lx, ly]) =>
        this.project(pad.x + lx * c - ly * s, pad.y + lx * s + ly * c));
      if (corners.some((p) => !p) || corners[0].depth > 2600) continue;
      this.quad(corners, '#123a6d');
      const pulse = 0.65 + Math.sin(game.time * 7) * 0.35;
      for (let i = 0; i < 3; i++) {
        const tri = [[-36 + i * 28, -26], [-10 + i * 28, 0], [-36 + i * 28, 26], [-24 + i * 28, 0]]
          .map(([lx, ly]) => this.project(pad.x + lx * c - ly * s, pad.y + lx * s + ly * c));
        if (tri.every(Boolean)) this.quad(tri, `rgba(64,224,255,${pulse})`);
      }
    }
  }

  // --- billboard entities, far to near -------------------------------------
  drawEntities(game, dt) {
    const ents = [];
    const add = (kind, x, y, obj) => {
      const p = this.project(x, y);
      if (p && p.depth < 2900 && (kind === 'kart' || kind === 'arch' || p.depth > ((kind === 'tree' || kind === 'sign' || kind === 'stand') ? 430 : 300)) && p.x > -260 && p.x < this.w + 260) {
        ents.push({ kind, p, obj });
      }
    };
    for (const t of game.scenery.trees) add('tree', t.x, t.y, t);
    for (const r of game.scenery.rocks) add('rock', r.x, r.y, r);
    for (const f of game.scenery.flowers) add('flower', f.x, f.y, f);
    for (const b of game.world.boxes) if (b.active) add('box', b.x, b.y, b);
    for (const b of game.world.bananas) add('banana', b.x, b.y, b);
    for (const o of game.world.orbs) add('orb', o.x, o.y, o);
    for (const kart of game.karts) add('kart', kart.x, kart.y, kart);
    // Trackside signs and arches.
    for (let i = 0; i < SIGN_TEXT.length; i++) {
      const frac = 0.04 + i * 0.12;
      const side = i % 2 ? 1 : -1;
      const pos = pointAt(game.track, frac, side * (ROAD_HALF + 95));
      add('sign', pos.x, pos.y, { text: SIGN_TEXT[i], color: SIGN_COLORS[i % SIGN_COLORS.length] });
    }
    for (const frac of [0, 0.25, 0.5, 0.75]) {
      const pos = pointAt(game.track, frac, 0);
      add('arch', pos.x, pos.y, { ...pos, frac });
    }
    // Grandstand by the start straight.
    const g = pointAt(game.track, 0.965, -(ROAD_HALF + 230));
    add('stand', g.x, g.y, g);
    ents.sort((a, b) => b.p.depth - a.p.depth);
    for (const e of ents) {
      if (e.kind === 'tree') this.drawTree(e.p, e.obj, game.time);
      else if (e.kind === 'rock') this.drawRock(e.p, e.obj);
      else if (e.kind === 'flower') this.drawFlower(e.p, e.obj);
      else if (e.kind === 'box') this.drawBox(e.p, e.obj, game.time);
      else if (e.kind === 'banana') this.drawBanana(e.p, e.obj);
      else if (e.kind === 'orb') this.drawOrb(e.p, e.obj, game.time);
      else if (e.kind === 'sign') this.drawSign(e.p, e.obj);
      else if (e.kind === 'arch') this.drawArch(game, e.obj);
      else if (e.kind === 'stand') this.drawStand(e.p, e.obj);
      else if (e.kind === 'kart') this.drawKart(e.p, e.obj, game.time);
    }
    void dt;
  }

  shadow(p, rx) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(20,40,20,0.30)';
    ctx.beginPath();
    ctx.ellipse(p.x + rx * 0.18, p.y, rx, rx * 0.30, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawTree(p, t, time) {
    const { ctx } = this;
    const s = p.scale, hgt = t.r * 3.3 * s;
    if (hgt < 7) return;
    this.shadow(p, t.r * 1.5 * s);
    const sway = Math.sin(time * 1.3 + t.hue * 9) * 3 * s;
    // Trunk, leaning like a palm.
    ctx.strokeStyle = '#8d5a2b';
    ctx.lineWidth = Math.max(1.4, 9 * s);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.quadraticCurveTo(p.x + sway * 0.4, p.y - hgt * 0.55, p.x + sway + t.r * 0.35 * s, p.y - hgt);
    ctx.stroke();
    const topX = p.x + sway + t.r * 0.35 * s, topY = p.y - hgt;
    if (t.hue > 0.45) {
      // Palm fronds.
      ctx.strokeStyle = '#1e9e57';
      ctx.lineWidth = Math.max(1.2, 6 * s);
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI * 0.92 + i * (Math.PI * 0.84 / 6);
        const len = t.r * 2.5 * s;
        ctx.beginPath();
        ctx.moveTo(topX, topY);
        ctx.quadraticCurveTo(
          topX + Math.cos(a) * len * 0.6, topY + Math.sin(a) * len * 0.6 - len * 0.16,
          topX + Math.cos(a) * len, topY + Math.sin(a) * len + len * 0.30,
        );
        ctx.stroke();
      }
      ctx.fillStyle = '#6d4c2f';
      for (const off of [-0.35, 0.1, 0.5]) {
        ctx.beginPath();
        ctx.arc(topX + off * t.r * s, topY + t.r * 0.32 * s, Math.max(1.2, 6 * s), 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const greens = ['#1e8449', '#27ae60', '#2ecc71', '#16a085'];
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2 + t.hue * 3;
        ctx.fillStyle = greens[(i + Math.floor(t.hue * 4)) % greens.length];
        ctx.beginPath();
        ctx.arc(topX + Math.cos(a) * t.r * 1.05 * s, topY + Math.sin(a) * t.r * 0.8 * s,
          t.r * 1.25 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#58d68d';
      ctx.beginPath();
      ctx.arc(topX - t.r * 0.45 * s, topY - t.r * 0.8 * s, t.r * 0.9 * s, 0, Math.PI * 2);
      ctx.fill();
      if (t.hue > 0.3) {
        ctx.fillStyle = '#ff9f1a';
        for (let i = 0; i < 5; i++) {
          ctx.beginPath();
          ctx.arc(topX + Math.cos(i * 2.4) * t.r * 1.1 * s, topY + Math.sin(i * 2.4) * t.r * 0.8 * s,
            Math.max(1, 5 * s), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  drawRock(p, r) {
    const { ctx } = this;
    const s = p.scale, rad = r.r * 1.7 * s;
    if (rad < 3) return;
    this.shadow(p, rad);
    ctx.fillStyle = '#95a5a6';
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = r.a + i / 7 * Math.PI * 2, rr = rad * (0.72 + ((i * 37) % 10) / 26);
      const x = p.x + Math.cos(a) * rr, y = p.y - Math.abs(Math.sin(a)) * rr * 0.85;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c3d0d1';
    ctx.beginPath();
    ctx.ellipse(p.x - rad * 0.28, p.y - rad * 0.55, rad * 0.42, rad * 0.26, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  drawFlower(p, f) {
    const { ctx } = this;
    const s = p.scale;
    if (s < 0.10) return;
    ctx.strokeStyle = '#1e8449'; ctx.lineWidth = Math.max(1, 3 * s);
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - 22 * s); ctx.stroke();
    ctx.fillStyle = FLOWER_COLORS[f.c];
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * 9 * s, p.y - 26 * s + Math.sin(a) * 9 * s, 7 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.arc(p.x, p.y - 26 * s, 6 * s, 0, Math.PI * 2); ctx.fill();
  }

  drawBox(p, b, time) {
    const { ctx } = this;
    const s = p.scale;
    const bob = Math.sin(time * 4 + b.x * 0.01) * 9 * s;
    const size = 58 * s;
    if (size < 6) return;
    this.shadow(p, 34 * s);
    ctx.save();
    ctx.translate(p.x, p.y - 62 * s + bob);
    ctx.rotate(Math.sin(time * 2.4 + b.y * 0.01) * 0.30);
    const grad = ctx.createLinearGradient(-size / 2, -size / 2, size / 2, size / 2);
    grad.addColorStop(0, '#7ee8fa'); grad.addColorStop(0.5, '#d980fa'); grad.addColorStop(1, '#ff9f1a');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.4, 4 * s);
    ctx.beginPath(); ctx.roundRect(-size / 2, -size / 2, size, size, size * 0.24); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.roundRect(-size / 2, -size / 2, size, size * 0.42, size * 0.24); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(size * 0.78)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, size * 0.05);
    ctx.restore();
  }

  drawBanana(p, b) {
    const { ctx } = this;
    const s = p.scale;
    if (s < 0.08) return;
    this.shadow(p, 26 * s);
    ctx.save();
    ctx.translate(p.x, p.y - 16 * s);
    ctx.rotate(Math.sin(b.age * 3) * 0.25);
    ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 13 * s; ctx.lineCap = 'round';
    for (const off of [-0.5, 0, 0.5]) {
      ctx.beginPath();
      ctx.arc(off * 16 * s, -8 * s, 24 * s, 0.3 + off, Math.PI - 0.3 + off);
      ctx.stroke();
    }
    ctx.strokeStyle = '#fff3a3'; ctx.lineWidth = 5 * s;
    ctx.beginPath(); ctx.arc(0, -8 * s, 24 * s, 0.6, Math.PI - 0.8); ctx.stroke();
    ctx.restore();
  }

  drawOrb(p, o, time) {
    const { ctx } = this;
    const s = p.scale;
    const y = p.y - 34 * s + Math.sin(time * 9 + o.x) * 4 * s;
    ctx.fillStyle = 'rgba(126,224,129,0.35)';
    ctx.beginPath(); ctx.arc(p.x, y, 42 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6d4c2f';
    ctx.beginPath(); ctx.arc(p.x, y, 26 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8d6e63';
    ctx.beginPath(); ctx.arc(p.x - 8 * s, y - 9 * s, 11 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2ed573';
    ctx.beginPath(); ctx.ellipse(p.x + 11 * s, y - 24 * s, 18 * s, 8 * s, -0.6, 0, Math.PI * 2); ctx.fill();
    // Motion streaks.
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = Math.max(1, 4 * s); ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(p.x - 34 * s, y + i * 15 * s);
      ctx.lineTo(p.x - 78 * s, y + i * 19 * s);
      ctx.stroke();
    }
  }

  drawSign(p, sign) {
    const { ctx } = this;
    const s = p.scale, wdt = 190 * s, hgt = 76 * s;
    if (wdt < 26) return;
    this.shadow(p, 60 * s);
    ctx.fillStyle = '#57606f';
    ctx.fillRect(p.x - 5 * s, p.y - 118 * s, 10 * s, 118 * s);
    ctx.fillStyle = sign.color;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.4, 5 * s);
    ctx.beginPath();
    ctx.roundRect(p.x - wdt / 2, p.y - 118 * s - hgt, wdt, hgt, 12 * s);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(40 * s)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(sign.text, p.x, p.y - 118 * s - hgt / 2 + 2 * s);
  }

  drawArch(game, arch) {
    const { ctx } = this;
    const s = game.track.samples[Math.floor(arch.frac * game.track.count) % game.track.count];
    const left = this.project(s.x - s.nx * (ROAD_HALF + 46), s.y - s.ny * (ROAD_HALF + 46));
    const right = this.project(s.x + s.nx * (ROAD_HALF + 46), s.y + s.ny * (ROAD_HALF + 46));
    if (!left || !right || left.depth > 2800) return;
    const topL = this.project(s.x - s.nx * (ROAD_HALF + 46), s.y - s.ny * (ROAD_HALF + 46), 215);
    const topR = this.project(s.x + s.nx * (ROAD_HALF + 46), s.y + s.ny * (ROAD_HALF + 46), 215);
    if (!topL || !topR) return;
    const scale = left.scale;
    ctx.fillStyle = '#22252d';
    ctx.fillRect(left.x - 11 * scale, topL.y, 22 * scale, left.y - topL.y);
    ctx.fillRect(right.x - 11 * scale, topR.y, 22 * scale, right.y - topR.y);
    const grad = ctx.createLinearGradient(left.x, 0, right.x, 0);
    grad.addColorStop(0, '#ff4757'); grad.addColorStop(0.5, '#ffd23e'); grad.addColorStop(1, '#1e90ff');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.4, 4 * scale);
    const bh = 58 * scale;
    ctx.beginPath();
    ctx.moveTo(topL.x - 16 * scale, topL.y);
    ctx.lineTo(topR.x + 16 * scale, topR.y);
    ctx.lineTo(topR.x + 16 * scale, topR.y + bh);
    ctx.lineTo(topL.x - 16 * scale, topL.y + bh);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Checkered trim under the banner.
    const cells = 14;
    for (let i = 0; i < cells; i++) {
      const t0 = i / cells, t1 = (i + 1) / cells;
      ctx.fillStyle = i % 2 ? '#14161c' : '#ffffff';
      ctx.beginPath();
      ctx.moveTo(topL.x + (topR.x - topL.x) * t0, topL.y + (topR.y - topL.y) * t0 + bh);
      ctx.lineTo(topL.x + (topR.x - topL.x) * t1, topL.y + (topR.y - topL.y) * t1 + bh);
      ctx.lineTo(topL.x + (topR.x - topL.x) * t1, topL.y + (topR.y - topL.y) * t1 + bh + 15 * scale);
      ctx.lineTo(topL.x + (topR.x - topL.x) * t0, topL.y + (topR.y - topL.y) * t0 + bh + 15 * scale);
      ctx.closePath(); ctx.fill();
    }
    const midX = (topL.x + topR.x) / 2, midY = (topL.y + topR.y) / 2 + bh / 2;
    const fontSize = Math.max(9, Math.min(46 * scale, Math.abs(topR.x - topL.x) / 11));
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(fontSize)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 5;
    ctx.fillText(arch.frac === 0 ? '★ TURBO TROPIC GP ★' : '★ COCONUT BAY ★', midX, midY);
    ctx.shadowBlur = 0;
    // Pennant flags on the poles.
    for (const [px, py] of [[left.x, topL.y], [right.x, topR.y]]) {
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = SIGN_COLORS[(i + (px > midX ? 3 : 0)) % SIGN_COLORS.length];
        const fy = py - 8 * scale + i * 30 * scale;
        const dir = px > midX ? 1 : -1;
        const wave = Math.sin(game.time * 6 + i * 1.4 + px) * 5 * scale;
        ctx.beginPath();
        ctx.moveTo(px, fy);
        ctx.lineTo(px + dir * 44 * scale, fy + 11 * scale + wave);
        ctx.lineTo(px, fy + 23 * scale);
        ctx.closePath(); ctx.fill();
      }
    }
  }

  drawStand(p, g) {
    const { ctx } = this;
    const s = p.scale, wdt = 560 * s, hgt = 210 * s;
    if (wdt < 60) return;
    void g;
    this.shadow(p, wdt * 0.5);
    ctx.fillStyle = '#57606f';
    ctx.beginPath();
    ctx.moveTo(p.x - wdt / 2, p.y);
    ctx.lineTo(p.x - wdt * 0.42, p.y - hgt);
    ctx.lineTo(p.x + wdt * 0.42, p.y - hgt);
    ctx.lineTo(p.x + wdt / 2, p.y);
    ctx.closePath(); ctx.fill();
    const crowd = ['#ff6b81', '#ffd23e', '#7bed9f', '#70a1ff', '#ffffff', '#ffa502'];
    for (let r = 0; r < 6; r++) {
      const y = p.y - hgt * 0.16 - r * hgt * 0.125;
      const rowW = wdt * (0.92 - r * 0.025);
      for (let c = 0; c < 34; c++) {
        ctx.fillStyle = crowd[(r * 7 + c * 3) % crowd.length];
        ctx.beginPath();
        ctx.arc(p.x - rowW / 2 + (c + 0.5) * rowW / 34, y + Math.sin(c * 1.7 + r) * 2 * s,
          Math.max(1.2, 7 * s), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#ff4757';
    ctx.beginPath();
    ctx.roundRect(p.x - wdt * 0.47, p.y - hgt - 44 * s, wdt * 0.94, 46 * s, 10 * s);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(30 * s)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('TURBO TROPIC GRAND PRIX', p.x, p.y - hgt - 20 * s);
  }

  // --- the kart, seen from behind in 3/4 view ------------------------------
  drawKart(p, kart, time) {
    const { ctx } = this;
    const s = Math.min(p.scale, 1.38);
    const bounce = Math.abs(Math.sin(time * 13 + kart.wobble)) * 3.2 * s * Math.min(1, kart.speed / 300);
    let yaw = kart.angle - this.camAngle;
    while (yaw > Math.PI) yaw -= Math.PI * 2;
    while (yaw < -Math.PI) yaw += Math.PI * 2;
    const lean = Math.max(-1, Math.min(1, Math.sin(yaw) * 1.6)) + (kart.drift || 0) * 0.35;
    ctx.save();
    ctx.translate(p.x, p.y - bounce);
    this.shadow({ x: 0, y: bounce }, 58 * s);
    if (kart.spin > 0) ctx.rotate(Math.sin(time * 22) * 0.34);
    else ctx.rotate(lean * 0.10);
    const W = 92 * s; // kart width on screen
    // Boost flames streaming toward the camera.
    if (kart.boost > 0) {
      for (const ex of [-0.20, 0.20]) {
        const flick = (30 + Math.sin(time * 44 + kart.wobble + ex * 9) * 10) * s;
        const grad = ctx.createLinearGradient(0, -14 * s, 0, flick);
        grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.35, '#40e0ff');
        grad.addColorStop(0.75, '#ff9f1a'); grad.addColorStop(1, 'rgba(255,90,40,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(ex * W - 11 * s, -16 * s);
        ctx.quadraticCurveTo(ex * W, flick, ex * W + 11 * s, -16 * s);
        ctx.closePath(); ctx.fill();
      }
    }
    // Drift sparks.
    if (kart.driftCharge > 0.12 || kart.drift) {
      const sparkColor = kart.driftCharge > 1.05 ? '#40e0ff' : kart.driftCharge > 0.45 ? '#ffd23e' : '#ffffff';
      ctx.strokeStyle = sparkColor;
      ctx.lineWidth = Math.max(1.2, 3.4 * s); ctx.lineCap = 'round';
      for (let i = 0; i < 7; i++) {
        const side = i % 2 ? 1 : -1;
        const sx0 = side * W * 0.46, sy0 = -8 * s;
        const len = (16 + ((i * 37 + Math.floor(time * 30)) % 26)) * s;
        ctx.beginPath();
        ctx.moveTo(sx0, sy0);
        ctx.lineTo(sx0 + side * len * 0.8, sy0 + len * 0.55);
        ctx.stroke();
      }
    }
    // Rear tires: big, chunky, with hubcaps and tread shine.
    for (const side of [-1, 1]) {
      const tx = side * W * 0.40;
      ctx.fillStyle = '#15181f';
      ctx.beginPath(); ctx.roundRect(tx - 15 * s, -46 * s, 30 * s, 48 * s, 11 * s); ctx.fill();
      ctx.fillStyle = '#2b303c';
      ctx.beginPath(); ctx.roundRect(tx - 15 * s, -46 * s, 11 * s, 48 * s, 8 * s); ctx.fill();
      ctx.fillStyle = '#dfe6e9';
      ctx.beginPath(); ctx.arc(tx, -22 * s, 9 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = kart.color;
      ctx.beginPath(); ctx.arc(tx, -22 * s, 4.6 * s, 0, Math.PI * 2); ctx.fill();
    }
    // Body: wide rear deck tapering to the nose hinted by lean.
    const bodyGrad = ctx.createLinearGradient(0, -86 * s, 0, -8 * s);
    bodyGrad.addColorStop(0, kart.color); bodyGrad.addColorStop(1, kart.color);
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = 'rgba(0,0,0,0.38)'; ctx.lineWidth = Math.max(1.2, 3 * s);
    ctx.beginPath();
    ctx.moveTo(-W * 0.46, -12 * s);
    ctx.quadraticCurveTo(-W * 0.48, -52 * s, -W * 0.30, -62 * s);
    ctx.lineTo(W * 0.30, -62 * s);
    ctx.quadraticCurveTo(W * 0.48, -52 * s, W * 0.46, -12 * s);
    ctx.quadraticCurveTo(0, 2 * s, -W * 0.46, -12 * s);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Racing stripe + tail lights + exhausts.
    ctx.fillStyle = kart.accent;
    ctx.beginPath(); ctx.roundRect(-11 * s, -62 * s, 22 * s, 52 * s, 7 * s); ctx.fill();
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#ff2e4d';
      ctx.beginPath(); ctx.roundRect(side * W * 0.34 - 13 * s, -34 * s, 26 * s, 11 * s, 5 * s); ctx.fill();
      ctx.fillStyle = 'rgba(255,120,140,0.85)';
      ctx.beginPath(); ctx.roundRect(side * W * 0.34 - 13 * s, -34 * s, 26 * s, 5 * s, 3 * s); ctx.fill();
      ctx.fillStyle = '#3a3f4a';
      ctx.beginPath(); ctx.arc(side * W * 0.20, -13 * s, 8 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#101216';
      ctx.beginPath(); ctx.arc(side * W * 0.20, -13 * s, 5 * s, 0, Math.PI * 2); ctx.fill();
    }
    // Seat back and driver suit.
    ctx.fillStyle = '#22252d';
    ctx.beginPath(); ctx.roundRect(-27 * s, -88 * s, 54 * s, 42 * s, 14 * s); ctx.fill();
    ctx.fillStyle = kart.accent;
    ctx.beginPath(); ctx.ellipse(lean * 6 * s, -72 * s, 24 * s, 20 * s, 0, 0, Math.PI * 2); ctx.fill();
    // Arms to the steering wheel.
    ctx.strokeStyle = kart.accent; ctx.lineWidth = 11 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-16 * s, -72 * s); ctx.lineTo(-30 * s + lean * 8 * s, -56 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(16 * s, -72 * s); ctx.lineTo(30 * s + lean * 8 * s, -56 * s); ctx.stroke();
    ctx.strokeStyle = '#22252d'; ctx.lineWidth = 6 * s;
    ctx.beginPath(); ctx.ellipse(lean * 8 * s, -58 * s, 21 * s, 9 * s, lean * 0.25, 0, Math.PI * 2); ctx.stroke();
    // Helmet with stripe and visor glint.
    const hx = lean * 9 * s, hy = -102 * s;
    ctx.fillStyle = kart.helmet;
    ctx.strokeStyle = 'rgba(0,0,0,0.30)'; ctx.lineWidth = Math.max(1, 2.6 * s);
    ctx.beginPath(); ctx.arc(hx, hy, 24 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.ellipse(hx, hy - 4 * s, 8 * s, 22 * s, lean * 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(hx - 10 * s, hy - 11 * s, 7 * s, 11 * s, -0.5, 0, Math.PI * 2); ctx.fill();
    // Spoiler wing above the rear deck.
    ctx.fillStyle = '#22252d';
    ctx.fillRect(-W * 0.30, -96 * s, 7 * s, 30 * s);
    ctx.fillRect(W * 0.30 - 7 * s, -96 * s, 7 * s, 30 * s);
    ctx.fillStyle = kart.color;
    ctx.strokeStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath(); ctx.roundRect(-W * 0.52, -112 * s, W * 1.04, 17 * s, 8 * s); ctx.fill(); ctx.stroke();
    ctx.fillStyle = kart.accent;
    ctx.font = `900 ${Math.round(11 * s)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (s > 0.58) ctx.fillText(kart.name, 0, -103 * s);
    // Shield bubble.
    if (kart.shield > 0) {
      ctx.fillStyle = 'rgba(89,194,255,0.20)';
      ctx.strokeStyle = 'rgba(180,235,255,0.95)'; ctx.lineWidth = Math.max(1.4, 4 * s);
      ctx.beginPath(); ctx.ellipse(0, -58 * s, W * 0.66, 76 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.ellipse(-W * 0.34, -104 * s, 13 * s, 22 * s, -0.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    // Name / position tag.
    if (s > 0.30) {
      ctx.save();
      ctx.translate(p.x, p.y - bounce - 152 * s);
      ctx.font = `800 ${Math.round(16 * Math.min(s, 1.15))}px system-ui, sans-serif`;
      const label = `${kart.place}  ${kart.name}`;
      const tw = ctx.measureText(label).width + 24;
      const th = 30 * Math.min(s, 1.15);
      ctx.fillStyle = kart.isPlayer ? 'rgba(255,71,87,0.94)' : 'rgba(20,26,38,0.80)';
      ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(-tw / 2, -th / 2, tw, th, th / 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 1);
      if (kart.isPlayer) {
        ctx.fillStyle = '#ffd23e';
        ctx.beginPath();
        ctx.moveTo(-10, th / 2 + 2); ctx.lineTo(10, th / 2 + 2); ctx.lineTo(0, th / 2 + 17);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
  }

  drawParticles(dt) {
    const { ctx } = this;
    this.particles = this.particles.filter((pt) => (pt.life -= dt) > 0);
    const drawn = [];
    for (const pt of this.particles) {
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.z = Math.max(2, (pt.z || 10) + (pt.vz || 0) * dt);
      if (pt.vz) pt.vz -= 260 * dt;
      const p = this.project(pt.x, pt.y, pt.z);
      if (p) drawn.push({ pt, p });
    }
    drawn.sort((a, b) => b.p.depth - a.p.depth);
    for (const { pt, p } of drawn) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.max) * 0.85;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1, pt.r * p.scale), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawSpeedLines(game) {
    const { ctx, w, h } = this;
    ctx.strokeStyle = 'rgba(255,255,255,0.30)';
    ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + Math.sin(game.time * 7 + i) * 0.05;
      const r0 = h * (0.34 + ((i * 53) % 40) / 130);
      const len = 42 + ((i * 37) % 60);
      ctx.lineWidth = 2 + (i % 3);
      ctx.beginPath();
      ctx.moveTo(w / 2 + Math.cos(a) * r0, h / 2 + Math.sin(a) * r0 * 0.72);
      ctx.lineTo(w / 2 + Math.cos(a) * (r0 + len), h / 2 + Math.sin(a) * (r0 + len) * 0.72);
      ctx.stroke();
    }
  }

  panel(x, y, w, h, fill = 'rgba(13,22,38,0.80)') {
    const { ctx } = this;
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, 'rgba(32,52,84,0.88)');
    grad.addColorStop(1, fill);
    ctx.fillStyle = grad;
    ctx.strokeStyle = 'rgba(255,255,255,0.42)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath(); ctx.roundRect(x + 3, y + 3, w - 6, h * 0.42, 15); ctx.fill();
  }

  drawHud(game) {
    if (game.state === 'menu') return;
    const { ctx, w, h } = this;
    const player = game.player;
    // Position and lap, top left.
    this.panel(18, 18, 252, 108);
    ctx.fillStyle = '#ffd23e';
    ctx.font = '900 62px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(`${player.place}`, 38, 64);
    ctx.fillStyle = '#ffffff'; ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText(`/ ${game.karts.length}`, 98, 74);
    ctx.font = '900 28px system-ui, sans-serif';
    ctx.fillText(`LAP ${Math.min(player.lap, game.totalLaps)}/${game.totalLaps}`, 140, 48);
    ctx.font = '700 21px system-ui, sans-serif'; ctx.fillStyle = '#bfe9ff';
    ctx.fillText(game.formatTime(game.raceTime), 140, 86);
    // Item slot, top center, with a spinning roulette glow when held.
    this.panel(w / 2 - 96, 18, 192, 96);
    ctx.textAlign = 'center';
    if (player.item) {
      const info = ITEM_INFO[player.item];
      ctx.save();
      ctx.translate(w / 2, 54);
      ctx.rotate(Math.sin(game.time * 5) * 0.10);
      ctx.fillStyle = info.color;
      ctx.font = '900 44px system-ui, sans-serif';
      ctx.shadowColor = info.color; ctx.shadowBlur = 16;
      ctx.fillText(info.icon, 0, 0);
      ctx.restore();
      ctx.fillStyle = '#ffffff'; ctx.font = '900 19px system-ui, sans-serif';
      ctx.fillText(info.label, w / 2, 92);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = '900 40px system-ui, sans-serif';
      ctx.fillText('?', w / 2, 54);
      ctx.font = '800 16px system-ui, sans-serif';
      ctx.fillText('ITEM', w / 2, 92);
    }
    // Live standings, top right.
    const rows = [...game.karts].sort((a, b) => a.place - b.place);
    this.panel(w - 222, 18, 204, 38 + rows.length * 28);
    ctx.textAlign = 'left'; ctx.font = '900 17px system-ui, sans-serif';
    ctx.fillStyle = '#ffd23e'; ctx.fillText('STANDINGS', w - 202, 42);
    rows.forEach((k, i) => {
      const y = 72 + i * 28;
      if (k.isPlayer) {
        ctx.fillStyle = 'rgba(255,210,62,0.25)';
        ctx.beginPath(); ctx.roundRect(w - 210, y - 13, 188, 26, 8); ctx.fill();
      }
      ctx.fillStyle = k.color;
      ctx.beginPath(); ctx.roundRect(w - 202, y - 10, 22, 20, 6); ctx.fill();
      ctx.fillStyle = k.isPlayer ? '#ffd23e' : '#ffffff';
      ctx.font = k.isPlayer ? '900 18px system-ui, sans-serif' : '700 17px system-ui, sans-serif';
      ctx.fillText(`${k.place}. ${k.name}`, w - 172, y + 1);
    });
    // Speedometer with gauge arc, bottom right.
    const kmh = Math.round(player.speed * 0.42);
    this.panel(w - 222, h - 128, 204, 110);
    const gx = w - 120, gy = h - 66;
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(gx, gy, 44, Math.PI * 0.85, Math.PI * 2.15); ctx.stroke();
    ctx.strokeStyle = player.boost > 0 ? '#40e0ff' : '#ffd23e';
    const frac = Math.min(1, kmh / 265);
    ctx.beginPath(); ctx.arc(gx, gy, 44, Math.PI * 0.85, Math.PI * (0.85 + 1.3 * frac)); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = player.boost > 0 ? '#40e0ff' : '#ffffff';
    ctx.font = '900 46px system-ui, sans-serif';
    ctx.fillText(`${kmh}`, gx, gy - 6);
    ctx.font = '800 15px system-ui, sans-serif'; ctx.fillStyle = '#bfe9ff';
    ctx.fillText('km/h', gx, gy + 24);
    if (player.driftCharge > 0.08) {
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.roundRect(w - 202, h - 34, 164, 11, 6); ctx.fill();
      ctx.fillStyle = player.driftCharge > 1.05 ? '#40e0ff' : '#ffd23e';
      ctx.beginPath();
      ctx.roundRect(w - 202, h - 34, 164 * Math.min(1, player.driftCharge / 1.3), 11, 6);
      ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.font = '900 13px system-ui, sans-serif';
      ctx.fillText('DRIFT BOOST', w - 120, h - 44);
    }
    this.drawMinimap(game);
    ctx.textAlign = 'center';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = 6;
    ctx.fillText('WASD / Arrows drive · SHIFT drift · E item · P pause', w / 2, h - 24);
    ctx.shadowBlur = 0;
  }

  drawMinimap(game) {
    const { ctx, h } = this;
    const size = 200, x0 = 18, y0 = h - size - 18;
    this.panel(x0, y0, size, size, 'rgba(10,42,38,0.74)');
    const samples = game.track.samples;
    const sx = (x) => x0 + size / 2 + x * 0.080;
    const sy = (y) => y0 + size / 2 + y * 0.080;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 14; ctx.lineJoin = 'round';
    ctx.beginPath();
    samples.forEach((sm, i) => { if (i % 6) return; if (i === 0) ctx.moveTo(sx(sm.x), sy(sm.y)); else ctx.lineTo(sx(sm.x), sy(sm.y)); });
    ctx.closePath(); ctx.stroke();
    ctx.strokeStyle = '#3d4451'; ctx.lineWidth = 9;
    ctx.stroke();
    for (const b of game.world.boxes) {
      if (!b.active) continue;
      ctx.fillStyle = '#d980fa';
      ctx.beginPath(); ctx.arc(sx(b.x), sy(b.y), 3.6, 0, Math.PI * 2); ctx.fill();
    }
    for (const k of game.karts) {
      ctx.fillStyle = k.color;
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = k.isPlayer ? 3 : 1.6;
      ctx.beginPath(); ctx.arc(sx(k.x), sy(k.y), k.isPlayer ? 8.5 : 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#ffffff'; ctx.font = '900 15px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('COCONUT BAY', x0 + 14, y0 + 24);
  }

  drawMenu(game) {
    const { ctx, w, h } = this;
    ctx.fillStyle = 'rgba(6,30,34,0.26)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // Checkered ribbon behind the title.
    const ribbonY = h * 0.135;
    for (let i = 0; i < 44; i++) {
      ctx.fillStyle = i % 2 ? '#14161c' : '#ffffff';
      ctx.fillRect(w / 2 - 440 + i * 20, ribbonY, 20, 16);
      ctx.fillStyle = i % 2 ? '#ffffff' : '#14161c';
      ctx.fillRect(w / 2 - 440 + i * 20, ribbonY + 16, 20, 16);
    }
    ctx.font = '900 92px system-ui, sans-serif';
    ctx.lineWidth = 15; ctx.strokeStyle = 'rgba(10,40,50,0.92)';
    const title = 'TURBO TROPIC';
    ctx.strokeText(title, w / 2, h * 0.255);
    const grad = ctx.createLinearGradient(w / 2 - 380, 0, w / 2 + 380, 0);
    grad.addColorStop(0, '#ffd23e'); grad.addColorStop(0.55, '#ff8a2a'); grad.addColorStop(1, '#ff4757');
    ctx.fillStyle = grad;
    ctx.fillText(title, w / 2, h * 0.255);
    ctx.font = '900 66px system-ui, sans-serif';
    ctx.strokeText('KART GP', w / 2, h * 0.255 + 78);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('KART GP', w / 2, h * 0.255 + 78);
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillStyle = '#e8fbff';
    ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 8;
    ctx.fillText('8 karts · 3 laps · items, drifts and boost pads at Coconut Bay', w / 2, h * 0.255 + 138);
    ctx.shadowBlur = 0;
    const bw = 360, bh = 82, bx = w / 2 - bw / 2, by = h * 0.635;
    const pulse = 1 + Math.sin(game.time * 4) * 0.02;
    ctx.save();
    ctx.translate(w / 2, by + bh / 2); ctx.scale(pulse, pulse); ctx.translate(-w / 2, -(by + bh / 2));
    const btnGrad = ctx.createLinearGradient(bx, by, bx, by + bh);
    btnGrad.addColorStop(0, '#ff6b81'); btnGrad.addColorStop(1, '#e84118');
    ctx.fillStyle = btnGrad;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
    ctx.shadowColor = 'rgba(255,71,87,0.65)'; ctx.shadowBlur = 26;
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 24); ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff'; ctx.font = '900 38px system-ui, sans-serif';
    ctx.fillText('▶  START RACE', w / 2, by + bh / 2 + 2);
    ctx.restore();
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 6;
    ctx.fillText('WASD / Arrows drive · SHIFT drift for boost · E or click uses item', w / 2, by + bh + 44);
    ctx.shadowBlur = 0;
    game.menuButton = { x: bx / w, y: by / h, w: bw / w, h: bh / h };
  }

  drawCountdown(game) {
    const { ctx, w, h } = this;
    const n = Math.ceil(game.countdown);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // Start lights.
    const lit = game.countdown > 2.4 ? 1 : game.countdown > 1.2 ? 2 : 3;
    this.panel(w / 2 - 118, h * 0.16, 236, 76, 'rgba(13,22,38,0.88)');
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < lit ? (game.countdown <= 0.15 ? '#2ed573' : '#ff2e4d') : 'rgba(255,255,255,0.18)';
      ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = i < lit ? 22 : 0;
      ctx.beginPath(); ctx.arc(w / 2 - 64 + i * 64, h * 0.16 + 38, 24, 0, Math.PI * 2); ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.font = '900 158px system-ui, sans-serif';
    ctx.lineWidth = 19; ctx.strokeStyle = 'rgba(10,40,50,0.92)';
    const text = game.countdown > 0.15 ? `${Math.min(3, n)}` : 'GO!';
    ctx.strokeText(text, w / 2, h * 0.44);
    ctx.fillStyle = text === 'GO!' ? '#2ed573' : '#ffd23e';
    ctx.fillText(text, w / 2, h * 0.44);
    ctx.font = '900 32px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 8;
    ctx.fillText('GET READY…', w / 2, h * 0.44 + 98);
    ctx.shadowBlur = 0;
  }

  drawResults(game) {
    const { ctx, w, h } = this;
    ctx.fillStyle = 'rgba(6,24,34,0.55)';
    ctx.fillRect(0, 0, w, h);
    const pw = 600, ph = 540, px = w / 2 - pw / 2, py = h / 2 - ph / 2;
    this.panel(px, py, pw, ph, 'rgba(13,26,46,0.95)');
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd23e'; ctx.font = '900 56px system-ui, sans-serif';
    ctx.shadowColor = 'rgba(255,180,0,0.55)'; ctx.shadowBlur = 20;
    ctx.fillText(game.player.place === 1 ? '★ YOU WIN! ★' : `FINISHED ${game.player.place}${['st', 'nd', 'rd'][game.player.place - 1] || 'th'}`, w / 2, py + 64);
    ctx.shadowBlur = 0;
    const rows = [...game.karts].sort((a, b) => a.place - b.place);
    rows.forEach((k, i) => {
      const y = py + 128 + i * 43;
      ctx.fillStyle = k.isPlayer ? 'rgba(255,210,62,0.24)' : 'rgba(255,255,255,0.06)';
      ctx.beginPath(); ctx.roundRect(px + 36, y - 20, pw - 72, 40, 12); ctx.fill();
      ctx.fillStyle = ['#ffd23e', '#dfe6e9', '#e8a06a'][i] || 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(px + 62, y, 15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5b3a00'; ctx.textAlign = 'center';
      ctx.font = '900 16px system-ui, sans-serif';
      ctx.fillText(`${i + 1}`, px + 62, y + 1);
      ctx.textAlign = 'left';
      ctx.fillStyle = k.color;
      ctx.beginPath(); ctx.roundRect(px + 92, y - 13, 32, 26, 7); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.font = '900 25px system-ui, sans-serif';
      ctx.fillText(`${k.place}.  ${k.name}`, px + 140, y + 1);
      ctx.textAlign = 'right'; ctx.font = '700 22px system-ui, sans-serif'; ctx.fillStyle = '#bfe9ff';
      ctx.fillText(k.finished ? game.formatTime(k.finishTime) : 'racing…', px + pw - 54, y + 1);
      ctx.textAlign = 'center';
    });
    ctx.fillStyle = '#ffffff'; ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText('Press R or click to race again', w / 2, py + ph - 36);
  }

  overlay(title, sub) {
    const { ctx, w, h } = this;
    ctx.fillStyle = 'rgba(6,24,34,0.55)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff'; ctx.font = '900 80px system-ui, sans-serif';
    ctx.fillText(title, w / 2, h * 0.44);
    ctx.font = '700 25px system-ui, sans-serif'; ctx.fillStyle = '#bfe9ff';
    ctx.fillText(sub, w / 2, h * 0.44 + 62);
  }

  drawBanner(text) {
    const { ctx, w, h } = this;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.lineWidth = 13; ctx.strokeStyle = 'rgba(10,40,50,0.92)';
    ctx.strokeText(text, w / 2, h * 0.30);
    const grad = ctx.createLinearGradient(w / 2 - 260, 0, w / 2 + 260, 0);
    grad.addColorStop(0, '#ffd23e'); grad.addColorStop(1, '#ff8a2a');
    ctx.fillStyle = grad;
    ctx.fillText(text, w / 2, h * 0.30);
  }
}
