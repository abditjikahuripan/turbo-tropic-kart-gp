// CORAL SUNRISE GP renderer: bright dawn pseudo-3D chase camera over a
// wide coastal circuit — turquoise sea, peach sky, white sand shoulders,
// green palms and coral rocks. Clean composition first: one focal action,
// three clearly separated karts, slim HUD. All code-drawn, no assets.
import { ROAD_HALF, pointAt } from './track.js';
import { ITEM_INFO } from './items.js';

const CONFETTI = ['#ff5a5f', '#ffd23e', '#2ec5e8', '#7bed9f', '#ff8fab', '#ffffff'];
const SIGN_TEXT = ['CORAL GP!', 'SUNRISE!', 'DRIFT!', 'BOOST →', 'GO GO GO', 'SEASIDE GP', '★ FAST ★', 'ITEMS →'];
const SIGN_COLORS = ['#ff5a5f', '#ff8a2a', '#0096c7', '#06a77d', '#e63946', '#7b2ff7'];

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * f)));
  return `rgb(${r},${g},${b})`;
}
function hash(n) { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); }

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
        x, y, z: 26 + Math.random() * 40,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 70 + Math.random() * 150,
        life: 0.75, max: 0.75, color, r: 2.2 + Math.random() * 3.6,
      });
    }
  }
  trail(x, y, color) {
    this.particles.push({
      x, y, z: 8 + Math.random() * 18,
      vx: (Math.random() - 0.5) * 50, vy: (Math.random() - 0.5) * 50, vz: 40 + Math.random() * 80,
      life: 0.45, max: 0.45, color, r: 4 + Math.random() * 6,
    });
  }
  confetti(game) {
    const p = game.player;
    for (let i = 0; i < 3; i++) {
      this.particles.push({
        x: p.x + (Math.random() - 0.5) * 420, y: p.y + (Math.random() - 0.5) * 420,
        z: 200 + Math.random() * 160, vx: (Math.random() - 0.5) * 40,
        vy: (Math.random() - 0.5) * 40, vz: -55 - Math.random() * 60,
        life: 1.6, max: 1.6, color: CONFETTI[i % CONFETTI.length], r: 4 + Math.random() * 4,
      });
    }
  }
  sparkles(game) {
    // Sea-spray sparkles drifting up in the morning light.
    if (this.particles.length > 380) return;
    const p = game.player;
    const ahead = 140 + Math.random() * 900;
    const side = (Math.random() - 0.5) * 1200;
    this.particles.push({
      x: p.x + this.fx * ahead + this.rx * side,
      y: p.y + this.fy * ahead + this.ry * side,
      z: 12 + Math.random() * 150,
      vx: (Math.random() - 0.5) * 22, vy: (Math.random() - 0.5) * 22,
      vz: 26 + Math.random() * 44,
      life: 1.4, max: 1.4,
      color: Math.random() < 0.6 ? '#ffffff' : '#ffe3b3',
      r: 1.8 + Math.random() * 2.8,
    });
  }

  // --- camera + projection: pulled back and higher than a close chase
  // cam so the wide road and the whole leading pack stay readable. ------
  setupCamera(game, dt) {
    const player = game.player;
    let target = player.angle;
    if (game.state === 'race' || game.state === 'countdown' || game.state === 'finished') {
      const ahead = pointAt(game.track, player.sampleIdx / game.track.count + 0.030, 0);
      target = Math.atan2(ahead.y - player.y, ahead.x - player.x);
    }
    if (game.state === 'menu') target = player.angle + Math.sin(game.time * 0.16) * 0.55;
    if (this.camAngle === null || game.shot) this.camAngle = target;
    let d = target - this.camAngle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.camAngle += d * Math.min(1, dt * 4.6);
    const menu = game.state === 'menu';
    const back = menu ? 560 : 448;
    const lift = menu ? 330 : 268;
    this.fx = Math.cos(this.camAngle); this.fy = Math.sin(this.camAngle);
    this.rx = -this.fy; this.ry = this.fx;
    const sideOff = menu ? 0 : 26;
    this.cx = player.x - this.fx * back + this.rx * sideOff;
    this.cy = player.y - this.fy * back + this.ry * sideOff;
    this.camH = lift;
    this.horizon = this.h * 0.405;
    const kick = player.boost > 0 && game.state === 'race' ? 0.045 : 0;
    this.focal = this.h * (0.98 + kick);
    this.shake = (player.boost > 0 || player.drift) && game.state === 'race' && !game.shot
      ? Math.sin(game.time * 47) * 1.3 : 0;
  }
  project(x, y, z = 0) {
    const dx = x - this.cx, dy = y - this.cy;
    const depth = dx * this.fx + dy * this.fy;
    if (depth < 24) return null;
    const side = dx * this.rx + dy * this.ry;
    const scale = this.focal / depth;
    return {
      x: this.w / 2 + side * scale + (this.shake || 0),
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
    this.sparkles(game);
    this.drawSky(game);
    this.drawSea(game);
    this.drawLagoon(game);
    this.drawRoad(game);
    this.drawPads(game);
    this.drawEntities(game, dt);
    this.drawParticles(dt);
    if (game.player.boost > 0 && game.state === 'race') this.drawSpeedLines(game);
    this.drawHud(game);
    if (game.state === 'menu') this.drawMenu(game);
    if (game.state === 'countdown') this.drawCountdown(game);
    if (game.state === 'paused') this.overlay('PAUSED', 'P or Esc to resume · R to restart');
    if (game.state === 'finished') { this.confetti(game); this.drawResults(game); }
    if (game.banner && game.banner.timer > 0) this.drawBanner(game.banner.text);
    void w; void h;
  }

  drawSky(game) {
    const { ctx, w, h } = this;
    const hor = this.horizon;
    const sky = ctx.createLinearGradient(0, 0, 0, hor * 1.05);
    sky.addColorStop(0, '#1fa8dd');
    sky.addColorStop(0.38, '#5fd3ee');
    sky.addColorStop(0.68, '#bdeef2');
    sky.addColorStop(0.88, '#ffe3b3');
    sky.addColorStop(1, '#ffb37a');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, hor + 2);
    // Big low sunrise, white-gold core with a soft peach halo.
    const sunX = w * 0.66 - Math.sin(this.camAngle) * 120;
    const sunY = hor - h * 0.10, sunR = h * 0.145;
    const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, sunR * 3.4);
    glow.addColorStop(0, 'rgba(255,240,190,0.9)');
    glow.addColorStop(0.4, 'rgba(255,190,120,0.38)');
    glow.addColorStop(1, 'rgba(255,170,110,0)');
    ctx.fillStyle = glow; ctx.fillRect(sunX - sunR * 3.5, sunY - sunR * 3.5, sunR * 7, sunR * 7);
    const sunGrad = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
    sunGrad.addColorStop(0, '#fffdf2'); sunGrad.addColorStop(0.55, '#ffe9a8');
    sunGrad.addColorStop(1, '#ffb35c');
    ctx.fillStyle = sunGrad;
    ctx.beginPath(); ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2); ctx.fill();
    // Puffy white clouds with peach bellies.
    for (let i = 0; i < 7; i++) {
      const cx = ((i * 347 + game.time * (6 + i * 2) - this.camAngle * 300) % (w + 440) + w + 440) % (w + 440) - 220;
      const cy = 34 + (i % 3) * 48 + Math.sin(i * 2.7) * 9;
      const s = 0.85 + (i % 4) * 0.28;
      ctx.fillStyle = 'rgba(255,190,150,0.75)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 9 * s, 68 * s, 20 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 46 * s, cy + 13 * s, 46 * s, 15 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.96)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 68 * s, 21 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 44 * s, cy + 6 * s, 42 * s, 16 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 46 * s, cy + 5 * s, 48 * s, 17 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 4 * s, cy - 14 * s, 40 * s, 18 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Layered island ridges: pale far, teal near, sunlit crest line.
    const ridge = (base, amp, color, seed, rim) => {
      const shift = -this.camAngle * (90 + seed * 60);
      ctx.beginPath();
      ctx.moveTo(-60, hor);
      const crest = [];
      for (let x = -60; x <= w + 60; x += 64) {
        const y = base - Math.abs(Math.sin((x + shift) * 0.0038 + seed * 9)) * amp
          - hash(Math.floor((x + shift) / 64) + seed * 100) * amp * 0.4;
        crest.push([x + 32, y]);
        ctx.lineTo(x + 32, y); ctx.lineTo(x + 64, base - amp * 0.22);
      }
      ctx.lineTo(w + 60, hor); ctx.closePath();
      ctx.fillStyle = color; ctx.fill();
      if (rim) {
        ctx.strokeStyle = rim; ctx.lineWidth = 2.6; ctx.lineJoin = 'round';
        ctx.beginPath();
        crest.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
        ctx.stroke();
      }
    };
    ridge(hor - 4, 84, 'rgba(110,190,205,0.65)', 1, 'rgba(255,225,170,0.7)');
    // The green island peak with a white waterfall, left of the sun.
    const vx = w * 0.30 - Math.sin(this.camAngle * 0.75) * 140;
    const peakY = hor - h * 0.225, baseHalf = w * 0.26, craterHalf = w * 0.030;
    const vGrad = ctx.createLinearGradient(0, peakY, 0, hor);
    vGrad.addColorStop(0, '#2a9d8f'); vGrad.addColorStop(1, '#17705f');
    ctx.fillStyle = vGrad;
    ctx.beginPath();
    ctx.moveTo(vx - baseHalf, hor);
    ctx.quadraticCurveTo(vx - baseHalf * 0.42, hor - h * 0.15, vx - craterHalf, peakY);
    ctx.lineTo(vx + craterHalf, peakY);
    ctx.quadraticCurveTo(vx + baseHalf * 0.42, hor - h * 0.15, vx + baseHalf, hor);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,214,150,0.35)';
    ctx.beginPath();
    ctx.moveTo(vx + craterHalf, peakY);
    ctx.quadraticCurveTo(vx + baseHalf * 0.42, hor - h * 0.15, vx + baseHalf, hor);
    ctx.lineTo(vx + baseHalf * 0.30, hor);
    ctx.quadraticCurveTo(vx + baseHalf * 0.16, hor - h * 0.13, vx, peakY + 6);
    ctx.closePath(); ctx.fill();
    // Waterfall ribbon + mist at the base.
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.moveTo(vx - 9, peakY + 8);
    ctx.quadraticCurveTo(vx - 16, hor - h * 0.11, vx - 24, hor - 4);
    ctx.lineTo(vx + 24, hor - 4);
    ctx.quadraticCurveTo(vx + 16, hor - h * 0.11, vx + 9, peakY + 8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(168,236,240,0.8)';
    ctx.beginPath();
    ctx.moveTo(vx - 3, peakY + 10);
    ctx.quadraticCurveTo(vx - 6, hor - h * 0.11, vx - 9, hor - 4);
    ctx.lineTo(vx + 9, hor - 4);
    ctx.quadraticCurveTo(vx + 6, hor - h * 0.11, vx + 3, peakY + 10);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(vx, hor - 6, craterHalf * 2.6, 13, 0, 0, Math.PI * 2); ctx.fill();
    ridge(hor + 2, 46, '#1d7a6b', 2, 'rgba(255,214,150,0.85)');
    // Hot-air balloons and gulls.
    for (let i = 0; i < 2; i++) {
      const bx = ((i * 640 + 200 - this.camAngle * 210) % (w + 260) + w + 260) % (w + 260) - 130;
      const by = 80 + i * 54 + Math.sin(game.time * 0.5 + i * 2) * 8;
      const cols = [['#ff5a5f', '#ffffff'], ['#2ec5e8', '#ffd23e']][i];
      for (let sIdx = 0; sIdx < 5; sIdx++) {
        ctx.fillStyle = cols[sIdx % 2];
        ctx.beginPath();
        ctx.ellipse(bx, by, 30 - Math.abs(sIdx - 2) * 7, 36, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(90,50,20,0.9)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx - 14, by + 30); ctx.lineTo(bx - 8, by + 48);
      ctx.moveTo(bx + 14, by + 30); ctx.lineTo(bx + 8, by + 48);
      ctx.stroke();
      ctx.fillStyle = '#8a5a2b'; ctx.fillRect(bx - 10, by + 48, 20, 14);
    }
    ctx.strokeStyle = 'rgba(20,70,90,0.85)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const bx = ((i * 269 + game.time * 26) % (w + 160)) - 80;
      const by = 56 + (i % 3) * 30 + Math.sin(game.time * 3 + i) * 4;
      const flap = Math.sin(game.time * 9 + i * 1.7) * 5;
      ctx.beginPath();
      ctx.moveTo(bx - 11, by + flap); ctx.quadraticCurveTo(bx - 4, by - 5, bx, by);
      ctx.quadraticCurveTo(bx + 4, by - 5, bx + 11, by + flap);
      ctx.stroke();
    }
  }

  drawSea(game) {
    const { ctx, w, h } = this;
    const sea = ctx.createLinearGradient(0, this.horizon, 0, h);
    sea.addColorStop(0, '#7fe0dd');
    sea.addColorStop(0.35, '#2fc4c9');
    sea.addColorStop(1, '#0e8fb5');
    ctx.fillStyle = sea;
    ctx.fillRect(0, this.horizon, w, h - this.horizon);
    // Sun glitter bands rushing toward the camera.
    const base = Math.floor((game.player.progress * game.track.length) / 150);
    for (let i = 0; i < 14; i++) {
      const depth = 90 + i * 95;
      const y1 = this.horizon + this.camH * (this.focal / depth);
      const y2 = this.horizon + this.camH * (this.focal / (depth + 95));
      if (y2 > h) continue;
      if ((base + i) % 2 === 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        ctx.fillRect(0, y2, w, Math.max(1, y1 - y2));
      }
    }
    // White foam flecks scattered on the water.
    for (let i = 0; i < 40; i++) {
      const frac = hash(i * 3.7), side = i % 2 ? 1 : -1;
      const lat = side * (ROAD_HALF + 150 + hash(i * 9.1) * 640);
      const p0 = pointAt(game.track, frac, lat);
      const a = this.project(p0.x, p0.y);
      if (!a || a.depth > 2600 || a.depth < 320) continue;
      const len = (52 + hash(i * 5) * 90) * a.scale;
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = Math.max(1, 3.2 * a.scale); ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x - len / 2, a.y);
      ctx.quadraticCurveTo(a.x, a.y - len * 0.08, a.x + len / 2, a.y);
      ctx.stroke();
    }
  }

  drawLagoon(game) {
    // Infield lagoon: pale cyan disc, foam rim, coral islets.
    const pts = [];
    for (let i = 0; i < 44; i++) {
      const a = i / 44 * Math.PI * 2;
      const p = this.project(Math.cos(a) * 470, -60 + Math.sin(a) * 360);
      if (p && p.depth < 3200) pts.push(p);
    }
    if (pts.length < 8) return;
    const { ctx } = this;
    ctx.fillStyle = '#a8ecf0';
    ctx.beginPath();
    pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 4; ctx.stroke();
    for (let i = 0; i < 9; i++) {
      const a = hash(i * 17) * Math.PI * 2, rr = 0.25 + hash(i * 23) * 0.6;
      const p = this.project(Math.cos(a) * 470 * rr, -60 + Math.sin(a) * 360 * rr);
      if (!p || p.depth > 3000) continue;
      ctx.fillStyle = ['#ff8fab', '#ffb35c', '#ff5a5f'][i % 3];
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 46 * p.scale, 14 * p.scale, hash(i) * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.ellipse(p.x - 10 * p.scale, p.y - 4 * p.scale, 18 * p.scale, 5 * p.scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }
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
    const step = 6;
    const segs = [];
    for (let i = 0; i < samples.length; i += step) {
      const a = samples[i], b = samples[(i + step) % samples.length];
      const mid = this.project((a.x + b.x) / 2, (a.y + b.y) / 2);
      if (!mid || mid.depth > 3000) continue;
      segs.push({ i, a, b, depth: mid.depth });
    }
    segs.sort((s1, s2) => s2.depth - s1.depth);
    const { ctx } = this;
    for (const seg of segs) {
      const { a, b, i } = seg;
      const band = Math.floor(i / step);
      // Sand shoulder, then coral/white kerbs, then pale slate asphalt.
      let q = this.roadQuad(a, b, ROAD_HALF + 46);
      if (q) this.quad(q, band % 2 ? '#ffd9a0' : '#ffe6ba');
      q = this.roadQuad(a, b, ROAD_HALF + 16);
      if (q) this.quad(q, Math.floor(band / 2) % 2 ? '#ff5a5f' : '#ffffff');
      q = this.roadQuad(a, b, ROAD_HALF);
      if (q) this.quad(q, band % 2 ? '#54677c' : '#5f7389');
      // Bright edge lines.
      for (const side of [-1, 1]) {
        const e1 = this.project(a.x + a.nx * side * (ROAD_HALF - 9), a.y + a.ny * side * (ROAD_HALF - 9));
        const e2 = this.project(b.x + b.nx * side * (ROAD_HALF - 9), b.y + b.ny * side * (ROAD_HALF - 9));
        if (e1 && e2) {
          ctx.lineCap = 'round';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(1.2, 6 * e1.scale);
          ctx.beginPath(); ctx.moveTo(e1.x, e1.y); ctx.lineTo(e2.x, e2.y); ctx.stroke();
        }
      }
      // Lane dashes at thirds — reads as a wide three-lane circuit.
      if (band % 3 === 0) {
        for (const lat of [-ROAD_HALF / 3, ROAD_HALF / 3]) {
          const c1 = this.project(a.x + a.nx * lat, a.y + a.ny * lat);
          const c2 = this.project(b.x + b.nx * lat, b.y + b.ny * lat);
          if (c1 && c2) {
            ctx.strokeStyle = 'rgba(255,255,255,0.9)';
            ctx.lineWidth = Math.max(1, 7 * c1.scale);
            ctx.beginPath(); ctx.moveTo(c1.x, c1.y); ctx.lineTo(c2.x, c2.y); ctx.stroke();
          }
        }
      }
      if (band % 9 === 4) {
        const m1 = this.project(a.x - a.nx * 52, a.y - a.ny * 52);
        const m2 = this.project(a.x + a.nx * 52, a.y + a.ny * 52);
        const tip = this.project(a.x + a.tx * 40, a.y + a.ty * 40);
        if (m1 && m2 && tip) {
          ctx.strokeStyle = 'rgba(255,210,62,0.75)';
          ctx.lineWidth = Math.max(1, 8 * m1.scale); ctx.lineJoin = 'round';
          ctx.beginPath(); ctx.moveTo(m1.x, m1.y); ctx.lineTo(tip.x, tip.y); ctx.lineTo(m2.x, m2.y); ctx.stroke();
        }
      }
    }
    this.drawStartLine(game);
  }

  drawStartLine(game) {
    const s = game.track.samples[0];
    const cells = 12, cell = (ROAD_HALF * 2) / cells;
    for (let c = 0; c < cells; c++) {
      const lat = -ROAD_HALF + c * cell;
      const p1 = this.project(s.x + s.nx * lat, s.y + s.ny * lat);
      const p2 = this.project(s.x + s.nx * (lat + cell), s.y + s.ny * (lat + cell));
      const p3 = this.project(s.x + s.tx * 30 + s.nx * (lat + cell), s.y + s.ty * 30 + s.ny * (lat + cell));
      const p4 = this.project(s.x + s.tx * 30 + s.nx * lat, s.y + s.ty * 30 + s.ny * lat);
      if (p1 && p2 && p3 && p4 && p1.depth < 3000) {
        this.quad([p1, p2, p3, p4], c % 2 ? '#173042' : '#ffffff');
      }
    }
  }

  drawPads(game) {
    for (const pad of game.pads) {
      const c = Math.cos(pad.angle), s = Math.sin(pad.angle);
      const corners = [[-62, -44], [62, -44], [62, 44], [-62, 44]].map(([lx, ly]) =>
        this.project(pad.x + lx * c - ly * s, pad.y + lx * s + ly * c));
      if (corners.some((p) => !p) || corners[0].depth > 2600) continue;
      this.quad(corners, '#0b5e73');
      const pulse = 0.75 + Math.sin(game.time * 8) * 0.25;
      for (let i = 0; i < 3; i++) {
        const tri = [[-44 + i * 32, -30], [-14 + i * 32, 0], [-44 + i * 32, 30], [-30 + i * 32, 0]]
          .map(([lx, ly]) => this.project(pad.x + lx * c - ly * s, pad.y + lx * s + ly * c));
        if (tri.every(Boolean)) this.quad(tri, `rgba(64,224,255,${pulse})`);
      }
    }
  }

  // --- billboard entities, far to near -------------------------------------
  drawEntities(game, dt) {
    const ents = [];
    const add = (kind, x, y, obj, minDepth = 300) => {
      const p = this.project(x, y);
      if (p && p.depth < 2900 && p.depth > minDepth && p.x > -340 && p.x < this.w + 340) {
        ents.push({ kind, p, obj });
      }
    };
    for (const t of game.scenery.trees) if (hash(t.x * 0.013 + t.y * 0.007) > 0.38) add('tree', t.x, t.y, t, 500);
    for (const r of game.scenery.rocks) add('rock', r.x, r.y, r, 380);
    for (const f of game.scenery.flowers) if (hash(f.x * 0.017) > 0.3) add('coral', f.x, f.y, f, 500);
    for (const b of game.world.boxes) if (b.active) add('box', b.x, b.y, b, 500);
    for (const b of game.world.bananas) add('banana', b.x, b.y, b, 420);
    for (const o of game.world.orbs) add('orb', o.x, o.y, o, 340);
    for (const kart of game.karts) add('kart', kart.x, kart.y, kart, 60);
    for (let i = 0; i < SIGN_TEXT.length; i++) {
      const frac = 0.04 + i * 0.12;
      const side = i % 2 ? 1 : -1;
      const pos = pointAt(game.track, frac, side * (ROAD_HALF + 128));
      add('sign', pos.x, pos.y, { text: SIGN_TEXT[i], color: SIGN_COLORS[i % SIGN_COLORS.length] }, 620);
    }
    for (const frac of [0, 0.25, 0.5, 0.75]) {
      const pos = pointAt(game.track, frac, 0);
      add('arch', pos.x, pos.y, { ...pos, frac }, 60);
    }
    // Bunting flag poles flanking the circuit — festive, light, sparse.
    for (let i = 0; i < 28; i++) {
      const side = i % 2 ? 1 : -1;
      const pos = pointAt(game.track, i / 28 + 0.017, side * (ROAD_HALF + 72));
      add('flag', pos.x, pos.y, { seed: i }, 400);
    }
    // Sailboats anchored off the coast.
    for (let i = 0; i < 5; i++) {
      const side = i % 2 ? 1 : -1;
      const pos = pointAt(game.track, 0.09 + i * 0.19, side * (ROAD_HALF + 520));
      add('boat', pos.x, pos.y, { seed: i }, 700);
    }
    const g = pointAt(game.track, 0.958, -(ROAD_HALF + 460));
    add('stand', g.x, g.y, g, 680);
    ents.sort((a, b) => b.p.depth - a.p.depth);
    for (const e of ents) {
      if (e.kind === 'tree') this.drawTree(e.p, e.obj, game.time);
      else if (e.kind === 'rock') this.drawRock(e.p, e.obj);
      else if (e.kind === 'coral') this.drawCoral(e.p, e.obj, game.time);
      else if (e.kind === 'box') this.drawBox(e.p, e.obj, game.time);
      else if (e.kind === 'banana') this.drawBanana(e.p, e.obj);
      else if (e.kind === 'orb') this.drawOrb(e.p, e.obj, game.time);
      else if (e.kind === 'sign') this.drawSign(e.p, e.obj);
      else if (e.kind === 'arch') this.drawArch(game, e.obj);
      else if (e.kind === 'stand') this.drawStand(e.p, e.obj, game.time);
      else if (e.kind === 'flag') this.drawFlag(e.p, e.obj, game.time);
      else if (e.kind === 'boat') this.drawBoat(e.p, e.obj, game.time);
      else if (e.kind === 'kart') this.drawKart(e.p, e.obj, game.time, game.state === 'menu');
    }
    void dt;
  }

  shadow(p, rx) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(8,60,80,0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x + rx * 0.16, p.y, rx, rx * 0.30, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawFlag(p, t, time) {
    const { ctx } = this;
    const s = p.scale;
    if (s < 0.07) return;
    this.shadow(p, 22 * s);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.6, 7 * s); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - 108 * s); ctx.stroke();
    const cols = CONFETTI;
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = cols[(t.seed + i) % cols.length];
      const fy = p.y - 108 * s + i * 26 * s;
      const wave = Math.sin(time * 6 + i * 1.4 + t.seed) * 7 * s;
      const dir = t.seed % 2 ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(p.x, fy);
      ctx.lineTo(p.x + dir * 54 * s, fy + 12 * s + wave);
      ctx.lineTo(p.x, fy + 24 * s);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.arc(p.x, p.y - 112 * s, Math.max(1.6, 7 * s), 0, Math.PI * 2); ctx.fill();
  }

  drawBoat(p, t, time) {
    const { ctx } = this;
    const s = p.scale;
    if (s < 0.05) return;
    const bob = Math.sin(time * 1.6 + t.seed * 2.2) * 5 * s;
    const y = p.y + bob;
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 4 * s, 74 * s, 10 * s, 0, 0, Math.PI * 2); ctx.fill();
    // Hull.
    ctx.fillStyle = ['#ff5a5f', '#0096c7', '#ffb35c'][t.seed % 3];
    ctx.beginPath();
    ctx.moveTo(p.x - 62 * s, y - 16 * s);
    ctx.lineTo(p.x + 62 * s, y - 16 * s);
    ctx.lineTo(p.x + 40 * s, y + 8 * s);
    ctx.lineTo(p.x - 40 * s, y + 8 * s);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = Math.max(1.4, 5 * s); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(p.x, y - 14 * s); ctx.lineTo(p.x, y - 128 * s); ctx.stroke();
    // White sails with a coral stripe.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(p.x + 4 * s, y - 126 * s);
    ctx.quadraticCurveTo(p.x + 52 * s, y - 70 * s, p.x + 46 * s, y - 20 * s);
    ctx.lineTo(p.x + 4 * s, y - 20 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff8fab';
    ctx.beginPath();
    ctx.moveTo(p.x - 4 * s, y - 118 * s);
    ctx.quadraticCurveTo(p.x - 42 * s, y - 66 * s, p.x - 36 * s, y - 20 * s);
    ctx.lineTo(p.x - 4 * s, y - 20 * s);
    ctx.closePath(); ctx.fill();
  }

  drawTree(p, t, time) {
    const { ctx } = this;
    const s = p.scale, hgt = t.r * 3.7 * s;
    if (hgt < 9) return;
    this.shadow(p, t.r * 1.6 * s);
    if (t.hue > 0.4) {
      // Green palm, sunlit fronds, coconuts.
      const sway = Math.sin(time * 1.3 + t.hue * 9) * 3 * s;
      const topX = p.x + sway + t.r * 0.4 * s, topY = p.y - hgt;
      ctx.strokeStyle = '#9a6a3b'; ctx.lineWidth = Math.max(1.4, 8 * s); ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.quadraticCurveTo(p.x + sway * 0.4, p.y - hgt * 0.55, topX, topY);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = -Math.PI * 0.94 + i * (Math.PI * 0.88 / 7);
        const len = t.r * 2.7 * s;
        ctx.strokeStyle = i % 2 ? '#1faa59' : '#2ecc71';
        ctx.lineWidth = Math.max(1.4, 7 * s);
        ctx.beginPath();
        ctx.moveTo(topX, topY);
        ctx.quadraticCurveTo(
          topX + Math.cos(a) * len * 0.6, topY + Math.sin(a) * len * 0.6 - len * 0.18,
          topX + Math.cos(a) * len, topY + Math.sin(a) * len + len * 0.34,
        );
        ctx.stroke();
      }
      ctx.fillStyle = '#7a4a21';
      for (const off of [-0.35, 0.15, 0.55]) {
        ctx.beginPath();
        ctx.arc(topX + off * t.r * s, topY + t.r * 0.34 * s, Math.max(1.2, 5.5 * s), 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Beach umbrella over a sand mound.
      const cols = [['#ff5a5f', '#ffffff'], ['#2ec5e8', '#ffffff'], ['#ffd23e', '#ff8a2a']][Math.floor(t.hue * 7) % 3];
      ctx.fillStyle = '#ffe6ba';
      ctx.beginPath(); ctx.ellipse(p.x, p.y, t.r * 1.7 * s, t.r * 0.42 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.4, 6 * s); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + t.r * 0.22 * s, p.y - hgt * 0.82); ctx.stroke();
      const ux = p.x + t.r * 0.22 * s, uy = p.y - hgt * 0.82, ur = t.r * 2.1 * s;
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = cols[i % 2];
        ctx.beginPath();
        ctx.moveTo(ux, uy - ur * 0.34);
        const a0 = Math.PI + (i / 6) * Math.PI, a1 = Math.PI + ((i + 1) / 6) * Math.PI;
        ctx.lineTo(ux + Math.cos(a0) * ur, uy + Math.sin(a0) * ur * 0.42);
        ctx.quadraticCurveTo(ux + Math.cos((a0 + a1) / 2) * ur * 0.94, uy + Math.sin((a0 + a1) / 2) * ur * 0.42 + ur * 0.10,
          ux + Math.cos(a1) * ur, uy + Math.sin(a1) * ur * 0.42);
        ctx.closePath(); ctx.fill();
      }
    }
  }

  drawRock(p, r) {
    const { ctx } = this;
    const s = p.scale, rad = r.r * 1.9 * s;
    if (rad < 3.5) return;
    this.shadow(p, rad);
    ctx.fillStyle = '#ff9e7a';
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = r.a + i / 7 * Math.PI * 2, rr = rad * (0.72 + ((i * 37) % 10) / 26);
      const x = p.x + Math.cos(a) * rr, y = p.y - Math.abs(Math.sin(a)) * rr * 0.9;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(p.x - rad * 0.3, p.y - rad * 0.58, rad * 0.42, rad * 0.24, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff5a5f';
    ctx.beginPath(); ctx.arc(p.x + rad * 0.34, p.y - rad * 0.4, rad * 0.16, 0, Math.PI * 2); ctx.fill();
  }

  drawCoral(p, f, time) {
    const { ctx } = this;
    const s = p.scale;
    if (s < 0.09) return;
    const pulse = 0.85 + Math.sin(time * 3.4 + f.x * 0.02) * 0.15;
    this.shadow(p, 24 * s);
    ctx.fillStyle = `rgba(255,255,255,${0.35 * pulse})`;
    ctx.beginPath(); ctx.arc(p.x, p.y - 22 * s, 32 * s, 0, Math.PI * 2); ctx.fill();
    const cols = ['#ff5a5f', '#ff8fab', '#ffb35c', '#c77dff', '#ff7a59'];
    for (const [off, hf, lean] of [[-0.5, 0.66, -0.34], [0, 1, 0.05], [0.5, 0.76, 0.36]]) {
      const bx = p.x + off * 22 * s, bh = 66 * s * hf, bw = 9.5 * s;
      ctx.fillStyle = cols[f.c];
      ctx.beginPath();
      ctx.moveTo(bx - bw, p.y); ctx.lineTo(bx + lean * bh, p.y - bh);
      ctx.lineTo(bx + bw, p.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.moveTo(bx, p.y); ctx.lineTo(bx + lean * bh, p.y - bh); ctx.lineTo(bx + bw, p.y);
      ctx.closePath(); ctx.fill();
    }
  }

  drawBox(p, b, time) {
    const { ctx } = this;
    const s = p.scale;
    const bob = Math.sin(time * 4 + b.x * 0.01) * 10 * s;
    const size = 62 * s;
    if (size < 6) return;
    this.shadow(p, 34 * s);
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath(); ctx.arc(p.x, p.y - 64 * s + bob, size * 0.85, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(p.x, p.y - 64 * s + bob);
    ctx.rotate(Math.sin(time * 2.4 + b.y * 0.01) * 0.28);
    const grad = ctx.createLinearGradient(-size / 2, -size / 2, size / 2, size / 2);
    grad.addColorStop(0, '#2ec5e8'); grad.addColorStop(0.5, '#7b2ff7'); grad.addColorStop(1, '#ff5a8f');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.4, 4.5 * s);
    ctx.beginPath(); ctx.roundRect(-size / 2, -size / 2, size, size, size * 0.24); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath(); ctx.roundRect(-size / 2, -size / 2, size, size * 0.42, size * 0.24); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(size * 0.8)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, size * 0.05);
    ctx.restore();
  }

  drawBanana(p, b) {
    const { ctx } = this;
    const s = p.scale;
    if (s < 0.08) return;
    this.shadow(p, 28 * s);
    ctx.save();
    ctx.translate(p.x, p.y - 16 * s);
    ctx.rotate(Math.sin(b.age * 3) * 0.25);
    ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 14 * s; ctx.lineCap = 'round';
    for (const off of [-0.5, 0, 0.5]) {
      ctx.beginPath();
      ctx.arc(off * 17 * s, -8 * s, 26 * s, 0.3 + off, Math.PI - 0.3 + off);
      ctx.stroke();
    }
    ctx.strokeStyle = '#fff3a3'; ctx.lineWidth = 5 * s;
    ctx.beginPath(); ctx.arc(0, -8 * s, 26 * s, 0.6, Math.PI - 0.8); ctx.stroke();
    ctx.restore();
  }

  drawOrb(p, o, time) {
    // Coral orb: glossy pink sphere with a white star sparkle + trail.
    const { ctx } = this;
    const s = p.scale;
    const y = p.y - 38 * s + Math.sin(time * 9 + o.x) * 4 * s;
    for (let i = 1; i <= 3; i++) {
      ctx.fillStyle = `rgba(255,143,171,${0.55 - i * 0.14})`;
      ctx.beginPath();
      ctx.ellipse(p.x - i * 30 * s, y + Math.sin(time * 16 + i) * 4 * s, (30 - i * 6) * s, (17 - i * 3) * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const grad = ctx.createRadialGradient(p.x - 10 * s, y - 12 * s, 4 * s, p.x, y, 30 * s);
    grad.addColorStop(0, '#ffd6e0'); grad.addColorStop(0.5, '#ff5a8f'); grad.addColorStop(1, '#d90452');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.2, 3 * s);
    ctx.beginPath(); ctx.arc(p.x, y, 28 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(p.x, y - 15 * s); ctx.lineTo(p.x + 4 * s, y - 4 * s); ctx.lineTo(p.x + 15 * s, y);
    ctx.lineTo(p.x + 4 * s, y + 4 * s); ctx.lineTo(p.x, y + 15 * s); ctx.lineTo(p.x - 4 * s, y + 4 * s);
    ctx.lineTo(p.x - 15 * s, y); ctx.lineTo(p.x - 4 * s, y - 4 * s);
    ctx.closePath(); ctx.fill();
  }

  drawSign(p, sign) {
    const { ctx } = this;
    const s = p.scale, wdt = 232 * s, hgt = 86 * s;
    if (wdt < 30) return;
    this.shadow(p, 70 * s);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(p.x - 6 * s, p.y - 126 * s, 12 * s, 126 * s);
    ctx.fillStyle = 'rgba(255,255,255,0.97)';
    ctx.beginPath();
    ctx.roundRect(p.x - wdt / 2, p.y - 126 * s - hgt, wdt, hgt, 14 * s);
    ctx.fill();
    ctx.strokeStyle = sign.color; ctx.lineWidth = Math.max(1.6, 6 * s);
    ctx.stroke();
    ctx.fillStyle = sign.color;
    ctx.font = `900 ${Math.round(43 * s)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(sign.text, p.x, p.y - 126 * s - hgt / 2 + 2 * s);
  }

  drawArch(game, arch) {
    const { ctx } = this;
    const s = game.track.samples[Math.floor(arch.frac * game.track.count) % game.track.count];
    const lat = ROAD_HALF + 56;
    const left = this.project(s.x - s.nx * lat, s.y - s.ny * lat);
    const right = this.project(s.x + s.nx * lat, s.y + s.ny * lat);
    if (!left || !right || left.depth > 2800) return;
    const topL = this.project(s.x - s.nx * lat, s.y - s.ny * lat, 262);
    const topR = this.project(s.x + s.nx * lat, s.y + s.ny * lat, 262);
    if (!topL || !topR) return;
    const scale = left.scale;
    for (const [base, top] of [[left, topL], [right, topR]]) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(base.x - 13 * scale, top.y, 26 * scale, base.y - top.y);
      ctx.fillStyle = '#ff5a5f';
      const segH = (base.y - top.y) / 6;
      for (let i = 0; i < 6; i += 2) ctx.fillRect(base.x - 13 * scale, top.y + i * segH, 26 * scale, segH);
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath(); ctx.arc(base.x, top.y - 10 * scale, Math.max(2, 13 * scale), 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.2, 3 * scale); ctx.stroke();
    }
    // White banner, coral frame, big navy title — readable at thumbnail.
    const bh = 78 * scale;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ff5a5f'; ctx.lineWidth = Math.max(1.8, 6 * scale);
    ctx.beginPath();
    ctx.moveTo(topL.x - 24 * scale, topL.y);
    ctx.lineTo(topR.x + 24 * scale, topR.y);
    ctx.lineTo(topR.x + 24 * scale, topR.y + bh);
    ctx.lineTo(topL.x - 24 * scale, topL.y + bh);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    const cells = 16;
    for (let i = 0; i < cells; i++) {
      const t0 = i / cells, t1 = (i + 1) / cells;
      ctx.fillStyle = i % 2 ? '#173042' : '#ffffff';
      ctx.beginPath();
      ctx.moveTo(topL.x + (topR.x - topL.x) * t0, topL.y + (topR.y - topL.y) * t0 + bh);
      ctx.lineTo(topL.x + (topR.x - topL.x) * t1, topL.y + (topR.y - topL.y) * t1 + bh);
      ctx.lineTo(topL.x + (topR.x - topL.x) * t1, topL.y + (topR.y - topL.y) * t1 + bh + 16 * scale);
      ctx.lineTo(topL.x + (topR.x - topL.x) * t0, topL.y + (topR.y - topL.y) * t0 + bh + 16 * scale);
      ctx.closePath(); ctx.fill();
    }
    const midX = (topL.x + topR.x) / 2, midY = (topL.y + topR.y) / 2 + bh / 2;
    const label = arch.frac === 0 || arch.frac === 0.5 ? 'CORAL SUNRISE GP' : '★ SEASIDE RING ★';
    const fontSize = Math.max(10, Math.min(56 * scale, Math.abs(topR.x - topL.x) / 10.6));
    ctx.font = `900 ${Math.round(fontSize)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e63946';
    ctx.fillText(label, midX, midY + fontSize * 0.06);
    ctx.fillStyle = '#173042';
    ctx.fillText(label, midX, midY - fontSize * 0.03);
    for (const [px, py, dir] of [[left.x, topL.y + bh, -1], [right.x, topR.y + bh, 1]]) {
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = CONFETTI[(i + (dir > 0 ? 3 : 0)) % CONFETTI.length];
        const fy = py + 10 * scale + i * 34 * scale;
        const wave = Math.sin(game.time * 6 + i * 1.4 + px) * 6 * scale;
        ctx.beginPath();
        ctx.moveTo(px, fy);
        ctx.lineTo(px + dir * 52 * scale, fy + 13 * scale + wave);
        ctx.lineTo(px, fy + 27 * scale);
        ctx.closePath(); ctx.fill();
      }
    }
  }

  drawStand(p, g, time) {
    const { ctx } = this;
    const s = p.scale, wdt = 540 * s, hgt = 200 * s;
    if (wdt < 70) return;
    void g;
    this.shadow(p, wdt * 0.52);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(p.x - wdt / 2, p.y);
    ctx.lineTo(p.x - wdt * 0.42, p.y - hgt);
    ctx.lineTo(p.x + wdt * 0.42, p.y - hgt);
    ctx.lineTo(p.x + wdt / 2, p.y);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#bdeef2'; ctx.lineWidth = Math.max(1.4, 4 * s); ctx.stroke();
    const crowd = ['#ff6b81', '#ffd23e', '#2ecc71', '#2ec5e8', '#ff8a2a', '#c77dff', '#ff5a5f'];
    for (let r = 0; r < 7; r++) {
      const y = p.y - hgt * 0.14 - r * hgt * 0.115;
      const rowW = wdt * (0.92 - r * 0.024);
      for (let c = 0; c < 38; c++) {
        ctx.fillStyle = crowd[(r * 7 + c * 3) % crowd.length];
        ctx.beginPath();
        ctx.arc(p.x - rowW / 2 + (c + 0.5) * rowW / 38,
          y + Math.sin(time * 5 + c * 1.7 + r * 2) * 2.4 * s,
          Math.max(1.2, 7.5 * s), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const grad = ctx.createLinearGradient(p.x - wdt / 2, 0, p.x + wdt / 2, 0);
    grad.addColorStop(0, '#ff5a5f'); grad.addColorStop(0.5, '#ff8a2a'); grad.addColorStop(1, '#ff5a5f');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.4, 4 * s);
    ctx.beginPath();
    ctx.roundRect(p.x - wdt * 0.48, p.y - hgt - 56 * s, wdt * 0.96, 52 * s, 11 * s);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(34 * s)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('CORAL SUNRISE GP', p.x, p.y - hgt - 29 * s);
  }

  // --- the kart: compact body, SMALL low spoiler, big readable driver ----
  drawKart(p, kart, time, hideTag = false) {
    const { ctx } = this;
    const fade = kart.isPlayer ? 1 : Math.max(0, Math.min(1, (p.depth - 402) / 64));
    if (fade <= 0.01) return;
    ctx.globalAlpha = fade;
    const s = Math.min(p.scale, 1.65);
    const speedF = Math.min(1, kart.speed / 380);
    const bounce = Math.abs(Math.sin(time * 14 + kart.wobble)) * 3.2 * s * speedF;
    let yaw = kart.angle - this.camAngle;
    while (yaw > Math.PI) yaw -= Math.PI * 2;
    while (yaw < -Math.PI) yaw += Math.PI * 2;
    const lean = Math.max(-1, Math.min(1, Math.sin(yaw) * 1.7)) + (kart.drift || 0) * 0.4;
    const W = 136 * s;
    ctx.save();
    ctx.translate(p.x, p.y - bounce);
    // Soft colored shadow pool (no neon underglow in daylight).
    ctx.fillStyle = kart.color;
    ctx.globalAlpha = 0.20;
    ctx.beginPath(); ctx.ellipse(0, bounce + 2 * s, W * 0.60, 15 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    this.shadow({ x: 0, y: bounce }, W * 0.52);
    if (kart.spin > 0) ctx.rotate(Math.sin(time * 22) * 0.34);
    else ctx.rotate(lean * 0.085);
    const squash = kart.boost > 0 ? 1.035 : 1;
    ctx.scale(squash, 1 / Math.sqrt(squash));
    // Drift smoke: white puffs off the rear tires.
    if (kart.driftCharge > 0.1 || kart.drift) {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const puff = ((time * 2.6 + i * 0.33 + kart.wobble) % 1);
          ctx.fillStyle = `rgba(255,255,255,${0.5 * (1 - puff)})`;
          ctx.beginPath();
          ctx.arc(side * W * (0.44 + puff * 0.14), -8 * s + puff * 16 * s,
            (9 + puff * 17) * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // Boost flames: cyan core, orange shell — pops against pale road.
    if (kart.boost > 0) {
      for (const ex of [-0.21, 0.21]) {
        const flick = (54 + Math.sin(time * 46 + kart.wobble + ex * 11) * 14
          + Math.sin(time * 71 + ex * 5) * 9) * s;
        const layers = [
          [1, 'rgba(255,138,42,0.85)'], [0.72, '#ffd23e'], [0.48, '#40e0ff'], [0.28, '#ffffff'],
        ];
        for (const [f, style] of layers) {
          ctx.fillStyle = style;
          const fw = 23 * s * f + 3 * s, fl = flick * (0.55 + f * 0.45);
          ctx.beginPath();
          ctx.moveTo(ex * W - fw, -16 * s);
          ctx.quadraticCurveTo(ex * W - fw * 0.55, fl * 0.55, ex * W + (ex > 0 ? 7 : -7) * s, fl);
          ctx.quadraticCurveTo(ex * W + fw * 0.55, fl * 0.55, ex * W + fw, -16 * s);
          ctx.quadraticCurveTo(ex * W, -6 * s, ex * W - fw, -16 * s);
          ctx.fill();
        }
      }
    }
    // Drift sparks.
    if (kart.driftCharge > 0.1 || kart.drift) {
      const sparkColor = kart.driftCharge > 1.05 ? '#0096c7' : kart.driftCharge > 0.45 ? '#ff8a2a' : '#ffd23e';
      ctx.lineCap = 'round';
      for (let i = 0; i < 11; i++) {
        const side = i % 2 ? 1 : -1;
        const sx0 = side * W * 0.48, sy0 = -6 * s;
        const len = (22 + ((i * 41 + Math.floor(time * 34)) % 40)) * s;
        ctx.strokeStyle = sparkColor;
        ctx.lineWidth = Math.max(1.2, 3.4 * s);
        ctx.beginPath(); ctx.moveTo(sx0, sy0);
        ctx.lineTo(sx0 + side * len * 0.85, sy0 + len * 0.5); ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sx0 + side * len * 0.9, sy0 + len * 0.54, Math.max(1, 2.6 * s), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Tires: chunky black with white-wall rings and colored hubs.
    for (const side of [-1, 1]) {
      const fx = side * W * 0.475 + lean * 7 * s;
      ctx.fillStyle = '#1c2733';
      ctx.beginPath(); ctx.roundRect(fx - 11 * s, -54 * s, 22 * s, 36 * s, 9 * s); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(fx, -36 * s, 7 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = kart.color;
      ctx.beginPath(); ctx.arc(fx, -36 * s, 4 * s, 0, Math.PI * 2); ctx.fill();
    }
    for (const side of [-1, 1]) {
      const tx = side * W * 0.46;
      ctx.fillStyle = '#1c2733';
      ctx.beginPath(); ctx.roundRect(tx - 19 * s, -52 * s, 38 * s, 54 * s, 14 * s); ctx.fill();
      ctx.fillStyle = '#33465c';
      ctx.beginPath(); ctx.roundRect(tx - 19 * s, -52 * s, 13 * s, 54 * s, 10 * s); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.4, 4.2 * s);
      ctx.beginPath(); ctx.arc(tx, -24 * s, 11.5 * s, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = kart.accent;
      ctx.beginPath(); ctx.arc(tx, -24 * s, 7.5 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#173042';
      ctx.beginPath(); ctx.arc(tx, -24 * s, 3.6 * s, 0, Math.PI * 2); ctx.fill();
    }
    // Body: glossy three-tone with a white center stripe.
    const bodyGrad = ctx.createLinearGradient(0, -76 * s, 0, 0);
    bodyGrad.addColorStop(0, shade(kart.color, 1.28));
    bodyGrad.addColorStop(0.5, kart.color);
    bodyGrad.addColorStop(1, shade(kart.color, 0.66));
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = 'rgba(23,48,66,0.45)'; ctx.lineWidth = Math.max(1.4, 3.2 * s);
    ctx.beginPath();
    ctx.moveTo(-W * 0.47, -10 * s);
    ctx.quadraticCurveTo(-W * 0.50, -44 * s, -W * 0.38, -58 * s);
    ctx.quadraticCurveTo(-W * 0.20, -70 * s, 0, -70 * s);
    ctx.quadraticCurveTo(W * 0.20, -70 * s, W * 0.38, -58 * s);
    ctx.quadraticCurveTo(W * 0.50, -44 * s, W * 0.47, -10 * s);
    ctx.quadraticCurveTo(0, 4 * s, -W * 0.47, -10 * s);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    for (const side of [-1, 1]) {
      ctx.fillStyle = shade(kart.color, 0.68);
      ctx.beginPath();
      ctx.moveTo(side * W * 0.47, -12 * s);
      ctx.quadraticCurveTo(side * W * 0.50, -42 * s, side * W * 0.385, -56 * s);
      ctx.lineTo(side * W * 0.30, -50 * s);
      ctx.quadraticCurveTo(side * W * 0.36, -30 * s, side * W * 0.34, -12 * s);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = kart.accent;
      ctx.beginPath();
      ctx.moveTo(side * W * 0.455, -33 * s);
      ctx.lineTo(side * W * 0.335, -43 * s);
      ctx.lineTo(side * W * 0.335, -34 * s);
      ctx.lineTo(side * W * 0.45, -25 * s);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.roundRect(-12 * s, -70 * s, 24 * s, 40 * s, 8 * s); ctx.fill();
    ctx.fillStyle = kart.accent;
    ctx.beginPath(); ctx.roundRect(-5 * s, -70 * s, 10 * s, 40 * s, 4 * s); ctx.fill();
    // Rear grille + tail-light bar + exhausts.
    ctx.fillStyle = '#173042';
    ctx.beginPath(); ctx.roundRect(-W * 0.33, -29 * s, W * 0.66, 18 * s, 7 * s); ctx.fill();
    ctx.fillStyle = '#ff2e4d';
    ctx.beginPath(); ctx.roundRect(-W * 0.33, -37 * s, W * 0.66, 8.5 * s, 4 * s); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.roundRect(-W * 0.33, -37 * s, W * 0.66, 3.2 * s, 2 * s); ctx.fill();
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#5b7186';
      ctx.beginPath(); ctx.arc(side * W * 0.21, -14 * s, 9.5 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = kart.boost > 0 ? '#40e0ff' : '#173042';
      ctx.beginPath(); ctx.arc(side * W * 0.21, -14 * s, 6 * s, 0, Math.PI * 2); ctx.fill();
    }
    if (s > 0.5) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(-W * 0.25, -52 * s, 11.5 * s, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(23,48,66,0.4)'; ctx.lineWidth = Math.max(1, 2 * s); ctx.stroke();
      ctx.fillStyle = '#173042';
      ctx.font = `900 ${Math.round(15 * s)}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(`${kart.place}`, -W * 0.25, -51 * s);
    }
    // Seat + driver: big suit torso, arms, gloves on the wheel.
    ctx.fillStyle = '#173042';
    ctx.beginPath(); ctx.roundRect(-30 * s, -92 * s, 60 * s, 42 * s, 15 * s); ctx.fill();
    ctx.fillStyle = kart.accent;
    ctx.beginPath(); ctx.ellipse(lean * 7 * s, -74 * s, 27 * s, 22 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = shade(kart.color, 0.9);
    ctx.beginPath(); ctx.ellipse(lean * 7 * s, -68 * s, 27 * s, 13 * s, 0, 0, Math.PI); ctx.fill();
    ctx.strokeStyle = kart.accent; ctx.lineWidth = 12 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-18 * s, -74 * s); ctx.lineTo(-34 * s + lean * 9 * s, -56 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(18 * s, -74 * s); ctx.lineTo(34 * s + lean * 9 * s, -56 * s); ctx.stroke();
    ctx.strokeStyle = '#173042'; ctx.lineWidth = 5 * s;
    ctx.beginPath(); ctx.ellipse(lean * 9 * s, -60 * s, 17 * s, 7.5 * s, lean * 0.25, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * 34 * s + lean * 9 * s, -56 * s, 8 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(23,48,66,0.35)'; ctx.lineWidth = Math.max(1, 2 * s); ctx.stroke();
    }
    // Helmet: large, glossy, stripe + small fin, white shine.
    const hx = lean * 10 * s, hy = -106 * s, hr = 28 * s;
    const helmGrad = ctx.createRadialGradient(hx - hr * 0.4, hy - hr * 0.5, hr * 0.2, hx, hy, hr * 1.15);
    helmGrad.addColorStop(0, shade(kart.helmet, 1.3));
    helmGrad.addColorStop(0.6, kart.helmet);
    helmGrad.addColorStop(1, shade(kart.helmet, 0.62));
    ctx.fillStyle = helmGrad;
    ctx.strokeStyle = 'rgba(23,48,66,0.4)'; ctx.lineWidth = Math.max(1.2, 3 * s);
    ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.ellipse(hx, hy - 3 * s, 9 * s, hr * 0.94, lean * 0.18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.ellipse(hx - 12 * s, hy - 13 * s, 7.5 * s, 12 * s, -0.5, 0, Math.PI * 2); ctx.fill();
    // SMALL low spoiler behind the seat — never covers the driver.
    ctx.fillStyle = '#173042';
    ctx.fillRect(-W * 0.23, -100 * s, 6 * s, 30 * s);
    ctx.fillRect(W * 0.23 - 6 * s, -100 * s, 6 * s, 30 * s);
    const wingGrad = ctx.createLinearGradient(0, -112 * s, 0, -98 * s);
    wingGrad.addColorStop(0, shade(kart.color, 1.25));
    wingGrad.addColorStop(1, shade(kart.color, 0.68));
    ctx.fillStyle = wingGrad;
    ctx.strokeStyle = 'rgba(23,48,66,0.45)'; ctx.lineWidth = Math.max(1.2, 2.8 * s);
    ctx.beginPath(); ctx.roundRect(-W * 0.34, -112 * s, W * 0.68, 14 * s, 7 * s); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.roundRect(-W * 0.34, -106 * s, W * 0.68, 4.5 * s, 2 * s); ctx.fill();
    // Shield bubble.
    if (kart.shield > 0) {
      ctx.fillStyle = 'rgba(89,194,255,0.16)';
      ctx.strokeStyle = 'rgba(0,150,199,0.9)'; ctx.lineWidth = Math.max(1.6, 4.5 * s);
      ctx.beginPath(); ctx.ellipse(0, -60 * s, W * 0.58, 72 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath(); ctx.ellipse(-W * 0.34, -108 * s, 13 * s, 22 * s, -0.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = fade;
    // Single slim position / name tag.
    if (s > 0.36 && !hideTag) {
      ctx.save();
      ctx.translate(p.x, p.y - bounce - 152 * s);
      const fs = Math.round(15 * Math.min(s, 1.15));
      ctx.font = `900 ${fs}px system-ui, sans-serif`;
      const label = `${kart.place}  ${kart.name}`;
      const tw = ctx.measureText(label).width + 24;
      const th = 29 * Math.min(s, 1.15);
      ctx.fillStyle = kart.isPlayer ? 'rgba(230,57,70,0.97)' : 'rgba(255,255,255,0.94)';
      ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(23,48,66,0.35)';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.roundRect(-tw / 2, -th / 2, tw, th, th / 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = kart.isPlayer ? '#ffffff' : '#173042';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 1);
      if (kart.isPlayer) {
        ctx.fillStyle = '#e63946';
        ctx.beginPath();
        ctx.moveTo(-10, th / 2 + 2); ctx.lineTo(10, th / 2 + 2); ctx.lineTo(0, th / 2 + 16);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawParticles(dt) {
    const { ctx } = this;
    this.particles = this.particles.filter((pt) => (pt.life -= dt) > 0);
    const drawn = [];
    for (const pt of this.particles) {
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.z = Math.max(2, (pt.z || 10) + (pt.vz || 0) * dt);
      if (pt.vz) pt.vz -= 240 * dt;
      const p = this.project(pt.x, pt.y, pt.z);
      if (p) drawn.push({ pt, p });
    }
    drawn.sort((a, b) => b.p.depth - a.p.depth);
    for (const { pt, p } of drawn) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.max) * 0.85;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1, Math.min(9, pt.r * p.scale)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawSpeedLines(game) {
    const { ctx, w, h } = this;
    ctx.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + Math.sin(game.time * 9 + i * 2.1) * 0.06;
      const r0 = h * (0.38 + ((i * 53) % 40) / 130);
      const len = 36 + ((i * 37) % 52);
      const x0 = w / 2 + Math.cos(a) * r0, y0 = h / 2 + Math.sin(a) * r0 * 0.72;
      const x1 = w / 2 + Math.cos(a) * (r0 + len), y1 = h / 2 + Math.sin(a) * (r0 + len) * 0.72;
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 2.4 + (i % 3);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
  }

  panel(x, y, w, h) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.strokeStyle = 'rgba(23,48,66,0.18)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ff5a5f';
    ctx.beginPath(); ctx.roundRect(x, y, w, 5, 2.5); ctx.fill();
  }

  drawHud(game) {
    if (game.state === 'menu') return;
    const { ctx, w, h } = this;
    const player = game.player;
    // Slim position / lap / time, top-left.
    this.panel(16, 16, 212, 86);
    ctx.fillStyle = '#e63946';
    ctx.font = '900 56px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(`${player.place}`, 32, 60);
    ctx.fillStyle = '#5b7186'; ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText(`/ ${game.karts.length}`, 82, 70);
    ctx.fillStyle = '#173042'; ctx.font = '900 25px system-ui, sans-serif';
    ctx.fillText(`LAP ${Math.min(player.lap, game.totalLaps)}/${game.totalLaps}`, 122, 44);
    ctx.font = '700 19px system-ui, sans-serif'; ctx.fillStyle = '#5b7186';
    ctx.fillText(game.formatTime(game.raceTime), 122, 76);
    // Item slot, top-center, compact.
    this.panel(w / 2 - 82, 16, 164, 80);
    ctx.textAlign = 'center';
    if (player.item) {
      const info = ITEM_INFO[player.item];
      ctx.save();
      ctx.translate(w / 2, 47);
      ctx.rotate(Math.sin(game.time * 5) * 0.10);
      ctx.fillStyle = info.color;
      ctx.font = '900 38px system-ui, sans-serif';
      ctx.fillText(info.icon, 0, 0);
      ctx.restore();
      ctx.fillStyle = '#173042'; ctx.font = '900 16px system-ui, sans-serif';
      ctx.fillText(info.label, w / 2, 80);
    } else {
      ctx.fillStyle = 'rgba(23,48,66,0.35)';
      ctx.font = '900 36px system-ui, sans-serif';
      ctx.fillText('?', w / 2, 47);
      ctx.font = '800 14px system-ui, sans-serif';
      ctx.fillText('ITEM', w / 2, 80);
    }
    // Compact standings, top-right.
    const rows = [...game.karts].sort((a, b) => a.place - b.place);
    this.panel(w - 188, 16, 172, 34 + rows.length * 23);
    ctx.textAlign = 'left'; ctx.font = '900 14px system-ui, sans-serif';
    ctx.fillStyle = '#e63946'; ctx.fillText('STANDINGS', w - 172, 38);
    rows.forEach((k, i) => {
      const y = 62 + i * 23;
      if (k.isPlayer) {
        ctx.fillStyle = 'rgba(255,90,95,0.18)';
        ctx.beginPath(); ctx.roundRect(w - 180, y - 11, 156, 22, 7); ctx.fill();
      }
      ctx.fillStyle = k.color;
      ctx.beginPath(); ctx.roundRect(w - 172, y - 8, 18, 16, 5); ctx.fill();
      ctx.fillStyle = k.isPlayer ? '#e63946' : '#173042';
      ctx.font = k.isPlayer ? '900 15px system-ui, sans-serif' : '700 14px system-ui, sans-serif';
      ctx.fillText(`${k.place}. ${k.name}`, w - 146, y + 1);
    });
    // Speedometer, bottom-right, slim.
    const kmh = Math.round(player.speed * 0.42);
    this.panel(w - 188, h - 112, 172, 96);
    const gx = w - 102, gy = h - 58;
    ctx.strokeStyle = 'rgba(23,48,66,0.15)'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(gx, gy, 38, Math.PI * 0.85, Math.PI * 2.15); ctx.stroke();
    ctx.strokeStyle = player.boost > 0 ? '#0096c7' : '#ff8a2a';
    const frac = Math.min(1, kmh / 265);
    ctx.beginPath(); ctx.arc(gx, gy, 38, Math.PI * 0.85, Math.PI * (0.85 + 1.3 * frac)); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = player.boost > 0 ? '#0096c7' : '#173042';
    ctx.font = '900 40px system-ui, sans-serif';
    ctx.fillText(`${kmh}`, gx, gy - 5);
    ctx.font = '800 13px system-ui, sans-serif'; ctx.fillStyle = '#5b7186';
    ctx.fillText('km/h', gx, gy + 21);
    if (player.driftCharge > 0.08) {
      ctx.fillStyle = 'rgba(23,48,66,0.15)';
      ctx.beginPath(); ctx.roundRect(w - 172, h - 30, 140, 10, 5); ctx.fill();
      ctx.fillStyle = player.driftCharge > 1.05 ? '#0096c7' : '#ffb300';
      ctx.beginPath();
      ctx.roundRect(w - 172, h - 30, 140 * Math.min(1, player.driftCharge / 1.3), 10, 5);
      ctx.fill();
    }
    this.drawMinimap(game);
    ctx.textAlign = 'center';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(11,94,115,0.75)';
    const hint = 'WASD / Arrows drive · SHIFT drift · E item · P pause';
    ctx.strokeText(hint, w / 2, h - 20);
    ctx.fillText(hint, w / 2, h - 20);
  }

  drawMinimap(game) {
    const { ctx, h } = this;
    const size = 156, x0 = 16, y0 = h - size - 16;
    this.panel(x0, y0, size, size);
    const samples = game.track.samples;
    const sx = (x) => x0 + size / 2 + x * 0.062;
    const sy = (y) => y0 + size / 2 + y * 0.062;
    ctx.strokeStyle = '#ffd9a0'; ctx.lineWidth = 13; ctx.lineJoin = 'round';
    ctx.beginPath();
    samples.forEach((sm, i) => { if (i % 6) return; if (i === 0) ctx.moveTo(sx(sm.x), sy(sm.y)); else ctx.lineTo(sx(sm.x), sy(sm.y)); });
    ctx.closePath(); ctx.stroke();
    ctx.strokeStyle = '#5f7389'; ctx.lineWidth = 8;
    ctx.stroke();
    ctx.fillStyle = '#a8ecf0';
    ctx.beginPath(); ctx.ellipse(sx(0), sy(-60), 24, 17, 0, 0, Math.PI * 2); ctx.fill();
    for (const b of game.world.boxes) {
      if (!b.active) continue;
      ctx.fillStyle = '#ff5a8f';
      ctx.beginPath(); ctx.arc(sx(b.x), sy(b.y), 3.2, 0, Math.PI * 2); ctx.fill();
    }
    for (const k of game.karts) {
      ctx.fillStyle = k.color;
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = k.isPlayer ? 3 : 1.6;
      ctx.beginPath(); ctx.arc(sx(k.x), sy(k.y), k.isPlayer ? 8 : 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#e63946'; ctx.font = '900 13px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('SEASIDE RING', x0 + 12, y0 + size - 12);
  }

  drawMenu(game) {
    const { ctx, w, h } = this;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const ribbonY = h * 0.085;
    for (let i = 0; i < 46; i++) {
      ctx.fillStyle = i % 2 ? '#173042' : '#ffffff';
      ctx.fillRect(w / 2 - 460 + i * 20, ribbonY, 20, 15);
      ctx.fillStyle = i % 2 ? '#ffffff' : '#173042';
      ctx.fillRect(w / 2 - 460 + i * 20, ribbonY + 15, 20, 15);
    }
    ctx.font = '900 112px system-ui, sans-serif';
    ctx.lineWidth = 16; ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.strokeText('CORAL SUNRISE', w / 2, h * 0.245);
    const grad = ctx.createLinearGradient(0, h * 0.17, 0, h * 0.32);
    grad.addColorStop(0, '#ff8a2a'); grad.addColorStop(0.55, '#ff5a5f'); grad.addColorStop(1, '#e63946');
    ctx.fillStyle = grad;
    ctx.fillText('CORAL SUNRISE', w / 2, h * 0.245);
    ctx.font = '900 84px system-ui, sans-serif';
    ctx.lineWidth = 14;
    ctx.strokeText('GP', w / 2, h * 0.245 + 92);
    ctx.fillStyle = '#173042';
    ctx.fillText('GP', w / 2, h * 0.245 + 92);
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillStyle = '#173042';
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    const sub = '8 karts · 3 laps · sunrise boosts, coral orbs and drift sparks';
    ctx.strokeText(sub, w / 2, h * 0.245 + 152);
    ctx.fillText(sub, w / 2, h * 0.245 + 152);
    const bw = 380, bh = 86, bx = w / 2 - bw / 2, by = h * 0.68;
    const pulse = 1 + Math.sin(game.time * 4) * 0.02;
    ctx.save();
    ctx.translate(w / 2, by + bh / 2); ctx.scale(pulse, pulse); ctx.translate(-w / 2, -(by + bh / 2));
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.roundRect(bx - 10, by - 8, bw + 20, bh + 16, 30); ctx.fill();
    const btnGrad = ctx.createLinearGradient(bx, by, bx, by + bh);
    btnGrad.addColorStop(0, '#ff8a2a'); btnGrad.addColorStop(1, '#e63946');
    ctx.fillStyle = btnGrad;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 25); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = '900 40px system-ui, sans-serif';
    ctx.fillText('▶  START RACE', w / 2, by + bh / 2 + 2);
    ctx.restore();
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillStyle = '#173042';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    const hint = 'WASD / Arrows drive · SHIFT drift for boost · E or click uses item';
    ctx.strokeText(hint, w / 2, by + bh + 44);
    ctx.fillText(hint, w / 2, by + bh + 44);
    game.menuButton = { x: bx / w, y: by / h, w: bw / w, h: bh / h };
  }

  drawCountdown(game) {
    const { ctx, w, h } = this;
    const n = Math.ceil(game.countdown);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const lit = game.countdown > 2.4 ? 1 : game.countdown > 1.2 ? 2 : 3;
    this.panel(w / 2 - 122, h * 0.13, 244, 80);
    for (let i = 0; i < 3; i++) {
      const on = i < lit;
      ctx.fillStyle = on ? (game.countdown <= 0.15 ? 'rgba(46,213,115,0.35)' : 'rgba(255,46,77,0.35)') : 'rgba(23,48,66,0.12)';
      ctx.beginPath(); ctx.arc(w / 2 - 66 + i * 66, h * 0.13 + 42, 31, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = on ? (game.countdown <= 0.15 ? '#2ed573' : '#ff2e4d') : 'rgba(23,48,66,0.18)';
      ctx.beginPath(); ctx.arc(w / 2 - 66 + i * 66, h * 0.13 + 42, 24, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.arc(w / 2 - 74 + i * 66, h * 0.13 + 33, 7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.font = '900 124px system-ui, sans-serif';
    ctx.lineWidth = 20; ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    const text = game.countdown > 0.15 ? `${Math.min(3, n)}` : 'GO!';
    ctx.strokeText(text, w / 2, h * 0.43);
    const grad = ctx.createLinearGradient(0, h * 0.35, 0, h * 0.55);
    if (text === 'GO!') { grad.addColorStop(0, '#2ed573'); grad.addColorStop(1, '#06a77d'); }
    else { grad.addColorStop(0, '#ff8a2a'); grad.addColorStop(1, '#e63946'); }
    ctx.fillStyle = grad;
    ctx.fillText(text, w / 2, h * 0.43);
    ctx.font = '900 33px system-ui, sans-serif';
    ctx.fillStyle = '#173042';
    ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.strokeText('GET READY…', w / 2, h * 0.43 + 84);
    ctx.fillText('GET READY…', w / 2, h * 0.43 + 84);
  }

  drawResults(game) {
    const { ctx, w, h } = this;
    ctx.fillStyle = 'rgba(23,48,66,0.28)';
    ctx.fillRect(0, 0, w, h);
    const pw = 600, ph = 530, px = w / 2 - pw / 2, py = h / 2 - ph / 2;
    this.panel(px, py, pw, ph);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const grad = ctx.createLinearGradient(0, py + 26, 0, py + 100);
    grad.addColorStop(0, '#ff8a2a'); grad.addColorStop(1, '#e63946');
    ctx.fillStyle = grad; ctx.font = '900 56px system-ui, sans-serif';
    ctx.fillText(game.player.place === 1 ? '★ YOU WIN! ★' : `FINISHED ${game.player.place}${['st', 'nd', 'rd'][game.player.place - 1] || 'th'}`, w / 2, py + 62);
    const rows = [...game.karts].sort((a, b) => a.place - b.place);
    rows.forEach((k, i) => {
      const y = py + 126 + i * 42;
      ctx.fillStyle = k.isPlayer ? 'rgba(255,90,95,0.20)' : 'rgba(23,48,66,0.06)';
      ctx.beginPath(); ctx.roundRect(px + 36, y - 19, pw - 72, 38, 12); ctx.fill();
      ctx.fillStyle = ['#ffd23e', '#dfe6e9', '#e8a06a'][i] || 'rgba(23,48,66,0.18)';
      ctx.beginPath(); ctx.arc(px + 62, y, 15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5b3a00'; ctx.textAlign = 'center';
      ctx.font = '900 16px system-ui, sans-serif';
      ctx.fillText(`${i + 1}`, px + 62, y + 1);
      ctx.textAlign = 'left';
      ctx.fillStyle = k.color;
      ctx.beginPath(); ctx.roundRect(px + 92, y - 13, 32, 26, 7); ctx.fill();
      ctx.fillStyle = '#173042'; ctx.font = '900 25px system-ui, sans-serif';
      ctx.fillText(`${k.place}.  ${k.name}`, px + 140, y + 1);
      ctx.textAlign = 'right'; ctx.font = '700 22px system-ui, sans-serif'; ctx.fillStyle = '#5b7186';
      ctx.fillText(k.finished ? game.formatTime(k.finishTime) : 'racing…', px + pw - 54, y + 1);
      ctx.textAlign = 'center';
    });
    ctx.fillStyle = '#173042'; ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText('Press R or click to race again', w / 2, py + ph - 34);
  }

  overlay(title, sub) {
    const { ctx, w, h } = this;
    ctx.fillStyle = 'rgba(23,48,66,0.35)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff'; ctx.font = '900 84px system-ui, sans-serif';
    ctx.fillText(title, w / 2, h * 0.44);
    ctx.font = '700 25px system-ui, sans-serif'; ctx.fillStyle = '#ffe3b3';
    ctx.fillText(sub, w / 2, h * 0.44 + 64);
  }

  drawBanner(text) {
    const { ctx, w, h } = this;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 68px system-ui, sans-serif';
    ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.strokeText(text, w / 2, h * 0.30);
    const grad = ctx.createLinearGradient(0, h * 0.24, 0, h * 0.36);
    grad.addColorStop(0, '#ff8a2a'); grad.addColorStop(1, '#e63946');
    ctx.fillStyle = grad;
    ctx.fillText(text, w / 2, h * 0.30);
  }
}
