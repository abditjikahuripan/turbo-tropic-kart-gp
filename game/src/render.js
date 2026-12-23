// VOLCANO DRIFT GP renderer: pseudo-3D chase camera low behind the
// player's kart on a basalt circuit floating over a lava field at dusk.
// Huge banded sun, erupting volcano, neon signs, torch-lit kerbs and
// drift fire — everything drawn from code, no image assets, no network.
import { ROAD_HALF, pointAt } from './track.js';
import { ITEM_INFO } from './items.js';

const EMBER_COLORS = ['#ffd23e', '#ff9f1a', '#ff5a00', '#fff3b0', '#ff2e88'];
const SIGN_TEXT = ['VOLCANO!', 'LAVA BOOST', 'DRIFT!', 'MAGMA GP', 'ITEMS →', 'GO GO GO', 'ERUPTION!', '★ FAST ★'];
const SIGN_COLORS = ['#ff5a00', '#ffb300', '#ff2e88', '#00e5ff', '#7bed9f', '#ff4757'];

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
        life: 1.6, max: 1.6, color: EMBER_COLORS[i % EMBER_COLORS.length], r: 4 + Math.random() * 4,
      });
    }
  }
  embers(game) {
    // Ambient ash and embers drifting up through the headlights.
    if (this.particles.length > 460) return;
    const p = game.player;
    for (let i = 0; i < 2; i++) {
      const ahead = 120 + Math.random() * 900;
      const side = (Math.random() - 0.5) * 1100;
      this.particles.push({
        x: p.x + this.fx * ahead + this.rx * side,
        y: p.y + this.fy * ahead + this.ry * side,
        z: 10 + Math.random() * 160,
        vx: (Math.random() - 0.5) * 26, vy: (Math.random() - 0.5) * 26,
        vz: 34 + Math.random() * 55,
        life: 1.5, max: 1.5,
        color: EMBER_COLORS[Math.floor(Math.random() * EMBER_COLORS.length)],
        r: 2 + Math.random() * 3.4,
      });
    }
  }

  // --- camera + projection -------------------------------------------------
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
    const back = menu ? 540 : 358;
    const lift = menu ? 310 : 202;
    this.fx = Math.cos(this.camAngle); this.fy = Math.sin(this.camAngle);
    this.rx = -this.fy; this.ry = this.fx;
    // Lateral offset keeps the player kart off dead-center, road sweeping in.
    const sideOff = menu ? 0 : 34;
    this.cx = player.x - this.fx * back + this.rx * sideOff;
    this.cy = player.y - this.fy * back + this.ry * sideOff;
    this.camH = lift;
    this.horizon = this.h * 0.365;
    const kick = player.boost > 0 && game.state === 'race' ? 0.055 : 0;
    this.focal = this.h * (0.90 + kick);
    this.shake = (player.boost > 0 || player.drift) && game.state === 'race' && !game.shot
      ? Math.sin(game.time * 47) * 1.6 : 0;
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
    this.embers(game);
    this.drawSky(game);
    this.drawGround(game);
    this.drawLavaLake(game);
    this.drawRoad(game);
    this.drawPads(game);
    this.drawEntities(game, dt);
    this.drawParticles(dt);
    if (game.player.boost > 0 && game.state === 'race') this.drawSpeedLines(game);
    const vg = ctx.createRadialGradient(w / 2, h * 0.46, h * 0.40, w / 2, h * 0.52, h * 0.98);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(18,2,28,0.42)');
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
    const hor = this.horizon;
    const sky = ctx.createLinearGradient(0, 0, 0, hor * 1.06);
    sky.addColorStop(0, '#0d0524'); sky.addColorStop(0.34, '#34104f');
    sky.addColorStop(0.62, '#7c1d52'); sky.addColorStop(0.85, '#d63d2a');
    sky.addColorStop(1, '#ff9a3c');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, hor + 2);
    // Early stars in the indigo.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 90; i++) {
      const sx = hash(i * 3 + 1) * w, sy = hash(i * 7 + 2) * hor * 0.52;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(game.time * 1.6 + i));
      ctx.globalAlpha = tw * (1 - sy / (hor * 0.6));
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
    // The huge banded dusk sun, sinking behind the volcano.
    const sunX = w * 0.615 - Math.sin(this.camAngle) * 130;
    const sunY = hor - h * 0.085, sunR = h * 0.175;
    const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, sunR * 3.1);
    glow.addColorStop(0, 'rgba(255,190,80,0.75)');
    glow.addColorStop(0.4, 'rgba(255,110,50,0.32)');
    glow.addColorStop(1, 'rgba(255,80,40,0)');
    ctx.fillStyle = glow; ctx.fillRect(sunX - sunR * 3.2, sunY - sunR * 3.2, sunR * 6.4, sunR * 6.4);
    ctx.save();
    ctx.beginPath(); ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2); ctx.clip();
    const sunGrad = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
    sunGrad.addColorStop(0, '#fff6c8'); sunGrad.addColorStop(0.45, '#ffd23e');
    sunGrad.addColorStop(0.78, '#ff7a1a'); sunGrad.addColorStop(1, '#ff3d5e');
    ctx.fillStyle = sunGrad; ctx.fillRect(sunX - sunR, sunY - sunR, sunR * 2, sunR * 2);
    ctx.fillStyle = 'rgba(60,10,60,0.55)';
    for (let i = 0; i < 5; i++) {
      const by = sunY + sunR * (0.18 + i * 0.17);
      ctx.fillRect(sunX - sunR, by, sunR * 2, 3 + i * 2.6);
    }
    ctx.restore();
    // Dark cloud silhouettes with ember under-rims.
    for (let i = 0; i < 7; i++) {
      const cx = ((i * 347 + game.time * (5 + i * 2) - this.camAngle * 300) % (w + 420) + w + 420) % (w + 420) - 210;
      const cy = 30 + (i % 3) * 46 + Math.sin(i * 2.7) * 9;
      const s = 0.8 + (i % 4) * 0.26;
      ctx.fillStyle = 'rgba(255,110,50,0.5)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 7 * s, 66 * s, 19 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 44 * s, cy + 11 * s, 44 * s, 14 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(32,10,48,0.92)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 66 * s, 20 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 42 * s, cy + 6 * s, 40 * s, 15 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 44 * s, cy + 5 * s, 46 * s, 16 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Layered ridges, far to near, with a hot rim on the crest.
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
        ctx.strokeStyle = rim; ctx.lineWidth = 2.4; ctx.lineJoin = 'round';
        ctx.beginPath();
        crest.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
        ctx.stroke();
      }
    };
    ridge(hor - 6, 96, 'rgba(84,32,86,0.75)', 1, 'rgba(255,140,70,0.35)');
    // The volcano itself, dead ahead of the sun, lava running down its flanks.
    const vx = w * 0.365 - Math.sin(this.camAngle * 0.75) * 150;
    const peakY = hor - h * 0.255, baseHalf = w * 0.30, craterHalf = w * 0.038;
    const vGrad = ctx.createLinearGradient(0, peakY, 0, hor);
    vGrad.addColorStop(0, '#3a1440'); vGrad.addColorStop(1, '#170826');
    ctx.fillStyle = vGrad;
    ctx.beginPath();
    ctx.moveTo(vx - baseHalf, hor);
    ctx.quadraticCurveTo(vx - baseHalf * 0.42, hor - h * 0.17, vx - craterHalf, peakY);
    ctx.lineTo(vx + craterHalf, peakY);
    ctx.quadraticCurveTo(vx + baseHalf * 0.42, hor - h * 0.17, vx + baseHalf, hor);
    ctx.closePath(); ctx.fill();
    // Slope facets catching the last light.
    ctx.fillStyle = 'rgba(255,110,60,0.16)';
    ctx.beginPath();
    ctx.moveTo(vx + craterHalf, peakY);
    ctx.quadraticCurveTo(vx + baseHalf * 0.42, hor - h * 0.17, vx + baseHalf, hor);
    ctx.lineTo(vx + baseHalf * 0.30, hor);
    ctx.quadraticCurveTo(vx + baseHalf * 0.16, hor - h * 0.15, vx, peakY + 6);
    ctx.closePath(); ctx.fill();
    // Crater glow and lava rivers.
    const craterGlow = ctx.createRadialGradient(vx, peakY, 2, vx, peakY, craterHalf * 3.4);
    craterGlow.addColorStop(0, 'rgba(255,220,120,0.95)');
    craterGlow.addColorStop(0.35, 'rgba(255,110,20,0.55)');
    craterGlow.addColorStop(1, 'rgba(255,80,0,0)');
    ctx.fillStyle = craterGlow;
    ctx.fillRect(vx - craterHalf * 3.5, peakY - craterHalf * 2.2, craterHalf * 7, craterHalf * 4.4);
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.ellipse(vx, peakY + 2, craterHalf * 0.92, craterHalf * 0.30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath(); ctx.ellipse(vx, peakY + 1, craterHalf * 0.5, craterHalf * 0.17, 0, 0, Math.PI * 2); ctx.fill();
    for (const [off, len, wid] of [[-0.55, 0.92, 8], [-0.12, 1.0, 11], [0.34, 0.8, 7], [0.72, 0.55, 6]]) {
      const flick = 0.8 + Math.sin(game.time * 3.1 + off * 17) * 0.2;
      for (const [lw, style] of [[wid * 3.2, 'rgba(255,90,0,0.26)'], [wid * 1.5, `rgba(255,110,0,${flick})`], [wid * 0.55, '#ff9a3c']]) {
        ctx.strokeStyle = style; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(vx + off * craterHalf, peakY + 4);
        for (let i = 1; i <= 4; i++) {
          const t = i / 4;
          const px = vx + off * craterHalf + off * baseHalf * 0.44 * t + Math.sin(t * 5 + off * 20) * 7;
          const py = peakY + (hor - peakY) * len * (t * t * 0.35 + t * 0.65);
          ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }
    // Eruption plume: dark smoke boiling up, lit from beneath.
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const px = vx + Math.sin(game.time * 0.7 + i * 1.3) * 16 + t * 74;
      const py = peakY - 14 - t * h * 0.125;
      const r = 20 + t * 52;
      ctx.fillStyle = `rgba(255,100,40,${0.20 * (1 - t)})`;
      ctx.beginPath(); ctx.arc(px, py + r * 0.34, r * 0.94, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(26,10,36,${0.88 - t * 0.3})`;
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(px - r * 0.55, py + r * 0.22, r * 0.66, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 22; i++) {
      const a = hash(i * 13) * Math.PI * 2, rr = hash(i * 29) * craterHalf * 2.6;
      const ey = peakY - 8 - ((game.time * (26 + hash(i) * 30) + hash(i * 7) * 130) % 130);
      ctx.fillStyle = EMBER_COLORS[i % EMBER_COLORS.length];
      ctx.beginPath(); ctx.arc(vx + Math.cos(a) * rr, ey, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    ridge(hor + 2, 54, '#1d0b33', 2, 'rgba(255,110,50,0.5)');
    // Two dusk balloons and bird silhouettes.
    for (let i = 0; i < 2; i++) {
      const bx = ((i * 640 + 200 - this.camAngle * 210) % (w + 260) + w + 260) % (w + 260) - 130;
      const by = 84 + i * 52 + Math.sin(game.time * 0.5 + i * 2) * 8;
      const cols = [['#ff3d5e', '#ffd23e'], ['#7c1d52', '#ff9a3c']][i];
      for (let sIdx = 0; sIdx < 5; sIdx++) {
        ctx.fillStyle = cols[sIdx % 2];
        ctx.beginPath();
        ctx.ellipse(bx, by, 30 - Math.abs(sIdx - 2) * 7, 36, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(20,6,26,0.55)';
      ctx.beginPath(); ctx.ellipse(bx, by, 30, 36, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(20,10,20,0.9)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx - 14, by + 30); ctx.lineTo(bx - 8, by + 48);
      ctx.moveTo(bx + 14, by + 30); ctx.lineTo(bx + 8, by + 48);
      ctx.stroke();
      ctx.fillStyle = '#2a1408'; ctx.fillRect(bx - 10, by + 48, 20, 14);
    }
    ctx.strokeStyle = 'rgba(16,4,24,0.9)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const bx = ((i * 269 + game.time * 26) % (w + 160)) - 80;
      const by = 58 + (i % 3) * 30 + Math.sin(game.time * 3 + i) * 4;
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
    ground.addColorStop(0, '#4a1a3d'); ground.addColorStop(0.45, '#2c1030');
    ground.addColorStop(1, '#180820');
    ctx.fillStyle = ground;
    ctx.fillRect(0, this.horizon, w, h - this.horizon);
    // Ash bands rushing toward the camera.
    const base = Math.floor((game.player.progress * game.track.length) / 150);
    for (let i = 0; i < 14; i++) {
      const depth = 90 + i * 95;
      const y1 = this.horizon + this.camH * (this.focal / depth);
      const y2 = this.horizon + this.camH * (this.focal / (depth + 95));
      if (y2 > h) continue;
      if ((base + i) % 2 === 0) {
        ctx.fillStyle = 'rgba(255,140,80,0.045)';
        ctx.fillRect(0, y2, w, Math.max(1, y1 - y2));
      }
    }
    // Glowing lava cracks scattered across the ash field.
    for (let i = 0; i < 46; i++) {
      const frac = hash(i * 3.7), side = i % 2 ? 1 : -1;
      const lat = side * (ROAD_HALF + 95 + hash(i * 9.1) * 620);
      const p0 = pointAt(game.track, frac, lat);
      const a = this.project(p0.x, p0.y);
      if (!a || a.depth > 2600 || a.depth < 300) continue;
      const pulse = 0.55 + Math.sin(game.time * 2.4 + i * 1.7) * 0.3;
      const len = (46 + hash(i * 5) * 90) * a.scale;
      const ang = hash(i * 11) * Math.PI;
      for (const [lw, style] of [[7 * a.scale, `rgba(255,90,0,${0.28 * pulse})`], [2.6 * a.scale, `rgba(255,170,40,${pulse})`]]) {
        ctx.strokeStyle = style; ctx.lineWidth = Math.max(1, lw); ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x - Math.cos(ang) * len / 2, a.y - Math.sin(ang) * len * 0.16);
        ctx.lineTo(a.x + Math.cos(ang + 0.5) * len * 0.18, a.y + len * 0.05);
        ctx.lineTo(a.x + Math.cos(ang) * len / 2, a.y + Math.sin(ang) * len * 0.16);
        ctx.stroke();
      }
    }
  }

  drawLavaLake(game) {
    // The molten lake in the infield: bright core, dark crust plates.
    const pts = [];
    for (let i = 0; i < 44; i++) {
      const a = i / 44 * Math.PI * 2;
      const p = this.project(Math.cos(a) * 470, -60 + Math.sin(a) * 360);
      if (p && p.depth < 3200) pts.push(p);
    }
    if (pts.length < 8) return;
    const { ctx } = this;
    const pulse = 0.85 + Math.sin(game.time * 2.2) * 0.15;
    ctx.fillStyle = `rgba(255,90,0,${0.55 * pulse})`;
    ctx.beginPath();
    pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff7a00';
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = p.x * 0.94 + this.w * 0.03, y = p.y * 0.94 + this.horizon * 0.06;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,210,62,0.8)'; ctx.lineWidth = 3; ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = hash(i * 17) * Math.PI * 2, rr = 0.25 + hash(i * 23) * 0.6;
      const p = this.project(Math.cos(a) * 470 * rr, -60 + Math.sin(a) * 360 * rr);
      if (!p || p.depth > 3000) continue;
      ctx.fillStyle = 'rgba(30,10,26,0.85)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 52 * p.scale, 15 * p.scale, hash(i) * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,170,40,0.7)'; ctx.lineWidth = Math.max(1, 2.4 * p.scale);
      ctx.stroke();
    }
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
      // Molten runoff: the circuit floats on lava.
      let q = this.roadQuad(a, b, ROAD_HALF + 52);
      if (q) this.quad(q, band % 2 ? '#c33d00' : '#e64e00');
      q = this.roadQuad(a, b, ROAD_HALF + 30);
      if (q) this.quad(q, band % 2 ? '#ff7a00' : '#ff8f1a');
      // Kerbs and basalt asphalt.
      q = this.roadQuad(a, b, ROAD_HALF + 15);
      if (q) this.quad(q, Math.floor(band / 2) % 2 ? '#e84118' : '#f5f0e8');
      q = this.roadQuad(a, b, ROAD_HALF);
      if (q) this.quad(q, band % 2 ? '#241a33' : '#2c2140');
      // Neon edge lines with a hot glow pass.
      for (const side of [-1, 1]) {
        const e1 = this.project(a.x + a.nx * side * (ROAD_HALF - 10), a.y + a.ny * side * (ROAD_HALF - 10));
        const e2 = this.project(b.x + b.nx * side * (ROAD_HALF - 10), b.y + b.ny * side * (ROAD_HALF - 10));
        if (e1 && e2) {
          ctx.lineCap = 'round';
          ctx.strokeStyle = 'rgba(255,122,0,0.4)';
          ctx.lineWidth = Math.max(1.4, 13 * e1.scale);
          ctx.beginPath(); ctx.moveTo(e1.x, e1.y); ctx.lineTo(e2.x, e2.y); ctx.stroke();
          ctx.strokeStyle = '#ffb347';
          ctx.lineWidth = Math.max(1, 5.5 * e1.scale);
          ctx.beginPath(); ctx.moveTo(e1.x, e1.y); ctx.lineTo(e2.x, e2.y); ctx.stroke();
        }
      }
      // Center dashes.
      if (band % 3 === 0) {
        const c1 = this.project(a.x, a.y), c2 = this.project(b.x, b.y);
        if (c1 && c2) {
          ctx.strokeStyle = 'rgba(255,246,220,0.92)';
          ctx.lineWidth = Math.max(1, 8 * c1.scale);
          ctx.beginPath(); ctx.moveTo(c1.x, c1.y); ctx.lineTo(c2.x, c2.y); ctx.stroke();
        }
      }
      // Painted chevrons on the racing line every few bands.
      if (band % 9 === 4) {
        const m1 = this.project(a.x - a.nx * 44, a.y - a.ny * 44);
        const m2 = this.project(a.x + a.nx * 44, a.y + a.ny * 44);
        const tip = this.project(a.x + a.tx * 34, a.y + a.ty * 34);
        if (m1 && m2 && tip) {
          ctx.strokeStyle = 'rgba(255,210,62,0.55)';
          ctx.lineWidth = Math.max(1, 7 * m1.scale); ctx.lineJoin = 'round';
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
        this.quad([p1, p2, p3, p4], c % 2 ? '#14101c' : '#ffffff');
      }
    }
  }

  drawPads(game) {
    for (const pad of game.pads) {
      const c = Math.cos(pad.angle), s = Math.sin(pad.angle);
      const corners = [[-58, -42], [58, -42], [58, 42], [-58, 42]].map(([lx, ly]) =>
        this.project(pad.x + lx * c - ly * s, pad.y + lx * s + ly * c));
      if (corners.some((p) => !p) || corners[0].depth > 2600) continue;
      this.quad(corners, '#2a0a1e');
      const pulse = 0.7 + Math.sin(game.time * 8) * 0.3;
      for (let i = 0; i < 3; i++) {
        const tri = [[-40 + i * 30, -29], [-12 + i * 30, 0], [-40 + i * 30, 29], [-27 + i * 30, 0]]
          .map(([lx, ly]) => this.project(pad.x + lx * c - ly * s, pad.y + lx * s + ly * c));
        if (tri.every(Boolean)) this.quad(tri, `rgba(255,${150 + i * 30},30,${pulse})`);
      }
    }
  }

  // --- billboard entities, far to near -------------------------------------
  drawEntities(game, dt) {
    const ents = [];
    const add = (kind, x, y, obj, minDepth = 300) => {
      const p = this.project(x, y);
      if (p && p.depth < 2900 && p.depth > minDepth && p.x > -320 && p.x < this.w + 320) {
        ents.push({ kind, p, obj });
      }
    };
    for (const t of game.scenery.trees) add('tree', t.x, t.y, t, 425);
    for (const r of game.scenery.rocks) add('rock', r.x, r.y, r, 340);
    for (const f of game.scenery.flowers) add('crystal', f.x, f.y, f, 435);
    for (const b of game.world.boxes) if (b.active) add('box', b.x, b.y, b, 470);
    for (const b of game.world.bananas) add('banana', b.x, b.y, b, 390);
    for (const o of game.world.orbs) add('orb', o.x, o.y, o, 320);
    for (const kart of game.karts) add('kart', kart.x, kart.y, kart, 60);
    for (let i = 0; i < SIGN_TEXT.length; i++) {
      const frac = 0.04 + i * 0.12;
      const side = i % 2 ? 1 : -1;
      const pos = pointAt(game.track, frac, side * (ROAD_HALF + 118));
      add('sign', pos.x, pos.y, { text: SIGN_TEXT[i], color: SIGN_COLORS[i % SIGN_COLORS.length] }, 560);
    }
    for (const frac of [0, 0.25, 0.5, 0.75]) {
      const pos = pointAt(game.track, frac, 0);
      add('arch', pos.x, pos.y, { ...pos, frac }, 60);
    }
    // Torch line flanking the whole circuit.
    for (let i = 0; i < 44; i++) {
      const side = i % 2 ? 1 : -1;
      const pos = pointAt(game.track, i / 44 + 0.011, side * (ROAD_HALF + 66));
      add('torch', pos.x, pos.y, { seed: i }, 345);
    }
    const g = pointAt(game.track, 0.958, -(ROAD_HALF + 440));
    add('stand', g.x, g.y, g, 640);
    ents.sort((a, b) => b.p.depth - a.p.depth);
    for (const e of ents) {
      if (e.kind === 'tree') this.drawTree(e.p, e.obj, game.time);
      else if (e.kind === 'rock') this.drawRock(e.p, e.obj);
      else if (e.kind === 'crystal') this.drawCrystal(e.p, e.obj, game.time);
      else if (e.kind === 'box') this.drawBox(e.p, e.obj, game.time);
      else if (e.kind === 'banana') this.drawBanana(e.p, e.obj);
      else if (e.kind === 'orb') this.drawOrb(e.p, e.obj, game.time);
      else if (e.kind === 'sign') this.drawSign(e.p, e.obj);
      else if (e.kind === 'arch') this.drawArch(game, e.obj);
      else if (e.kind === 'stand') this.drawStand(e.p, e.obj, game.time);
      else if (e.kind === 'torch') this.drawTorch(e.p, e.obj, game.time);
      else if (e.kind === 'kart') this.drawKart(e.p, e.obj, game.time, game.state === 'menu');
    }
    void dt;
  }

  shadow(p, rx) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(8,2,14,0.5)';
    ctx.beginPath();
    ctx.ellipse(p.x + rx * 0.16, p.y, rx, rx * 0.30, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  flame(x, y, s, time, seed = 0) {
    // Layered teardrop flame with a soft halo — no shadowBlur needed.
    const { ctx } = this;
    const flick = 1 + Math.sin(time * 13 + seed * 7) * 0.14 + Math.sin(time * 29 + seed) * 0.07;
    const hgt = 46 * s * flick, wid = 17 * s;
    ctx.fillStyle = 'rgba(255,110,20,0.20)';
    ctx.beginPath(); ctx.arc(x, y - hgt * 0.42, wid * 2.5, 0, Math.PI * 2); ctx.fill();
    for (const [f, style] of [[1, '#ff5a00'], [0.68, '#ff9f1a'], [0.4, '#ffd23e'], [0.2, '#fff6c8']]) {
      ctx.fillStyle = style;
      ctx.beginPath();
      ctx.moveTo(x - wid * f, y);
      ctx.quadraticCurveTo(x - wid * f * 0.9, y - hgt * f * 0.55, x + Math.sin(time * 17 + seed) * 4 * s, y - hgt * f);
      ctx.quadraticCurveTo(x + wid * f * 0.9, y - hgt * f * 0.55, x + wid * f, y);
      ctx.quadraticCurveTo(x, y + 5 * s, x - wid * f, y);
      ctx.fill();
    }
  }

  drawTorch(p, t, time) {
    const { ctx } = this;
    const s = p.scale;
    if (s < 0.06) return;
    this.shadow(p, 26 * s);
    ctx.strokeStyle = '#4a2438'; ctx.lineWidth = Math.max(1.6, 9 * s); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - 92 * s); ctx.stroke();
    ctx.fillStyle = '#3a1a2e';
    ctx.beginPath();
    ctx.moveTo(p.x - 13 * s, p.y - 92 * s); ctx.lineTo(p.x + 13 * s, p.y - 92 * s);
    ctx.lineTo(p.x + 7 * s, p.y - 74 * s); ctx.lineTo(p.x - 7 * s, p.y - 74 * s);
    ctx.closePath(); ctx.fill();
    this.flame(p.x, p.y - 90 * s, s * 0.92, time, t.seed);
  }

  drawTree(p, t, time) {
    const { ctx } = this;
    const s = p.scale, hgt = t.r * 3.7 * s;
    if (hgt < 9) return;
    this.shadow(p, t.r * 1.6 * s);
    if (t.hue > 0.45) {
      // Charred palm silhouette, fronds rimmed by the sunset.
      const sway = Math.sin(time * 1.3 + t.hue * 9) * 3 * s;
      const topX = p.x + sway + t.r * 0.4 * s, topY = p.y - hgt;
      for (const [off, style, lw] of [[2.2 * s, 'rgba(255,110,50,0.65)', 7 * s], [0, '#150722', 7.5 * s]]) {
        ctx.strokeStyle = style; ctx.lineWidth = Math.max(1.3, lw); ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x + off, p.y);
        ctx.quadraticCurveTo(p.x + sway * 0.4 + off, p.y - hgt * 0.55, topX + off, topY);
        ctx.stroke();
        for (let i = 0; i < 8; i++) {
          const a = -Math.PI * 0.94 + i * (Math.PI * 0.88 / 7);
          const len = t.r * 2.7 * s;
          ctx.beginPath();
          ctx.moveTo(topX + off, topY);
          ctx.quadraticCurveTo(
            topX + Math.cos(a) * len * 0.6 + off, topY + Math.sin(a) * len * 0.6 - len * 0.18,
            topX + Math.cos(a) * len + off, topY + Math.sin(a) * len + len * 0.34,
          );
          ctx.stroke();
        }
      }
      ctx.fillStyle = '#ff7a00';
      for (const off of [-0.35, 0.15, 0.55]) {
        ctx.beginPath();
        ctx.arc(topX + off * t.r * s, topY + t.r * 0.34 * s, Math.max(1.2, 5 * s), 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Obsidian spire cluster with a glowing seam.
      const spikes = [[-0.9, 0.62], [0, 1.0], [0.85, 0.74], [0.4, 0.45]];
      for (const [off, hf] of spikes) {
        const bx = p.x + off * t.r * 1.5 * s, bh = hgt * hf, bw = t.r * 1.05 * s;
        ctx.fillStyle = '#1b0b2e';
        ctx.beginPath();
        ctx.moveTo(bx - bw, p.y); ctx.lineTo(bx - bw * 0.18, p.y - bh);
        ctx.lineTo(bx + bw * 0.3, p.y - bh * 0.86); ctx.lineTo(bx + bw, p.y);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(140,80,220,0.35)';
        ctx.beginPath();
        ctx.moveTo(bx - bw * 0.18, p.y - bh); ctx.lineTo(bx + bw * 0.3, p.y - bh * 0.86);
        ctx.lineTo(bx + bw * 0.34, p.y); ctx.lineTo(bx - bw * 0.1, p.y);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,122,0,0.85)';
        ctx.lineWidth = Math.max(1, 2.6 * s); ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx + bw * 0.05, p.y - bh * 0.82);
        ctx.lineTo(bx - bw * 0.12, p.y - bh * 0.45);
        ctx.lineTo(bx + bw * 0.16, p.y - bh * 0.12);
        ctx.stroke();
      }
    }
  }

  drawRock(p, r) {
    const { ctx } = this;
    const s = p.scale, rad = r.r * 1.9 * s;
    if (rad < 3.5) return;
    this.shadow(p, rad);
    ctx.fillStyle = '#241233';
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = r.a + i / 7 * Math.PI * 2, rr = rad * (0.72 + ((i * 37) % 10) / 26);
      const x = p.x + Math.cos(a) * rr, y = p.y - Math.abs(Math.sin(a)) * rr * 0.9;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,130,70,0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x - rad * 0.3, p.y - rad * 0.58, rad * 0.42, rad * 0.24, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,140,30,0.9)';
    ctx.lineWidth = Math.max(1, 2.6 * s); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x - rad * 0.5, p.y - rad * 0.28);
    ctx.lineTo(p.x - rad * 0.08, p.y - rad * 0.52);
    ctx.lineTo(p.x + rad * 0.42, p.y - rad * 0.3);
    ctx.stroke();
  }

  drawCrystal(p, f, time) {
    const { ctx } = this;
    const s = p.scale;
    if (s < 0.09) return;
    const pulse = 0.8 + Math.sin(time * 3.4 + f.x * 0.02) * 0.2;
    this.shadow(p, 24 * s);
    ctx.fillStyle = `rgba(255,110,20,${0.22 * pulse})`;
    ctx.beginPath(); ctx.arc(p.x, p.y - 24 * s, 34 * s, 0, Math.PI * 2); ctx.fill();
    const cols = ['#ff5a00', '#ffb300', '#ff2e88', '#ffd23e', '#ff7a00'];
    for (const [off, hf, lean] of [[-0.5, 0.66, -0.34], [0, 1, 0.05], [0.5, 0.76, 0.36]]) {
      const bx = p.x + off * 22 * s, bh = 70 * s * hf, bw = 9.5 * s;
      ctx.fillStyle = cols[f.c];
      ctx.beginPath();
      ctx.moveTo(bx - bw, p.y); ctx.lineTo(bx + lean * bh, p.y - bh);
      ctx.lineTo(bx + bw, p.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,246,200,0.45)';
      ctx.beginPath();
      ctx.moveTo(bx, p.y); ctx.lineTo(bx + lean * bh, p.y - bh); ctx.lineTo(bx + bw, p.y);
      ctx.closePath(); ctx.fill();
    }
  }

  drawBox(p, b, time) {
    const { ctx } = this;
    const s = p.scale;
    const bob = Math.sin(time * 4 + b.x * 0.01) * 10 * s;
    const size = 64 * s;
    if (size < 6) return;
    this.shadow(p, 36 * s);
    ctx.fillStyle = 'rgba(255,170,40,0.22)';
    ctx.beginPath(); ctx.arc(p.x, p.y - 66 * s + bob, size * 0.85, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(p.x, p.y - 66 * s + bob);
    ctx.rotate(Math.sin(time * 2.4 + b.y * 0.01) * 0.28);
    const grad = ctx.createLinearGradient(-size / 2, -size / 2, size / 2, size / 2);
    grad.addColorStop(0, '#ffd23e'); grad.addColorStop(0.5, '#ff5a00'); grad.addColorStop(1, '#ff2e88');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#fff6c8'; ctx.lineWidth = Math.max(1.4, 4.5 * s);
    ctx.beginPath(); ctx.roundRect(-size / 2, -size / 2, size, size, size * 0.24); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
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
    const { ctx } = this;
    const s = p.scale;
    const y = p.y - 38 * s + Math.sin(time * 9 + o.x) * 4 * s;
    ctx.fillStyle = 'rgba(255,110,20,0.32)';
    ctx.beginPath(); ctx.arc(p.x, y, 48 * s, 0, Math.PI * 2); ctx.fill();
    // Flame trail.
    for (let i = 1; i <= 3; i++) {
      ctx.fillStyle = `rgba(255,${140 - i * 30},20,${0.5 - i * 0.13})`;
      ctx.beginPath();
      ctx.ellipse(p.x - i * 30 * s, y + Math.sin(time * 16 + i) * 4 * s, (30 - i * 6) * s, (17 - i * 3) * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#2a1030';
    ctx.beginPath(); ctx.arc(p.x, y, 28 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ff8f1a'; ctx.lineWidth = Math.max(1.2, 3.4 * s); ctx.lineCap = 'round';
    for (const [x1, y1, x2, y2] of [[-18, -12, -2, 2], [-2, 2, 14, -8], [-2, 2, 4, 18], [-16, 10, -2, 2]]) {
      ctx.beginPath();
      ctx.moveTo(p.x + x1 * s, y + y1 * s);
      ctx.lineTo(p.x + x2 * s, y + y2 * s);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.arc(p.x - 3 * s, y + 1 * s, 6 * s, 0, Math.PI * 2); ctx.fill();
  }

  drawSign(p, sign) {
    const { ctx } = this;
    const s = p.scale, wdt = 232 * s, hgt = 88 * s;
    if (wdt < 30) return;
    this.shadow(p, 70 * s);
    ctx.fillStyle = '#1c0b28';
    ctx.fillRect(p.x - 6 * s, p.y - 128 * s, 12 * s, 128 * s);
    ctx.fillStyle = 'rgba(18,6,28,0.94)';
    ctx.beginPath();
    ctx.roundRect(p.x - wdt / 2, p.y - 128 * s - hgt, wdt, hgt, 14 * s);
    ctx.fill();
    ctx.strokeStyle = sign.color; ctx.lineWidth = Math.max(1.6, 6 * s);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = Math.max(1, 2 * s);
    ctx.beginPath();
    ctx.roundRect(p.x - wdt / 2 + 7 * s, p.y - 128 * s - hgt + 7 * s, wdt - 14 * s, hgt - 14 * s, 10 * s);
    ctx.stroke();
    ctx.fillStyle = sign.color;
    ctx.font = `900 ${Math.round(44 * s)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(sign.text, p.x, p.y - 128 * s - hgt / 2 + 2 * s);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = `900 ${Math.round(44 * s)}px system-ui, sans-serif`;
    ctx.globalAlpha = 0.28;
    ctx.fillText(sign.text, p.x, p.y - 128 * s - hgt / 2 + 2 * s);
    ctx.globalAlpha = 1;
  }

  drawArch(game, arch) {
    const { ctx } = this;
    const s = game.track.samples[Math.floor(arch.frac * game.track.count) % game.track.count];
    const lat = ROAD_HALF + 54;
    const left = this.project(s.x - s.nx * lat, s.y - s.ny * lat);
    const right = this.project(s.x + s.nx * lat, s.y + s.ny * lat);
    if (!left || !right || left.depth > 2800) return;
    const topL = this.project(s.x - s.nx * lat, s.y - s.ny * lat, 258);
    const topR = this.project(s.x + s.nx * lat, s.y + s.ny * lat, 258);
    if (!topL || !topR) return;
    const scale = left.scale;
    // Truss poles with cross braces and torch crowns.
    for (const [base, top] of [[left, topL], [right, topR]]) {
      ctx.fillStyle = '#1c0b28';
      ctx.fillRect(base.x - 14 * scale, top.y, 28 * scale, base.y - top.y);
      ctx.strokeStyle = 'rgba(255,150,70,0.55)';
      ctx.lineWidth = Math.max(1, 3.4 * scale);
      const segH = (base.y - top.y) / 5;
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        ctx.moveTo(base.x - 14 * scale, top.y + i * segH);
        ctx.lineTo(base.x + 14 * scale, top.y + (i + 1) * segH);
        ctx.moveTo(base.x + 14 * scale, top.y + i * segH);
        ctx.lineTo(base.x - 14 * scale, top.y + (i + 1) * segH);
      }
      ctx.stroke();
      this.flame(base.x, top.y - 6 * scale, scale * 0.85, game.time, arch.frac * 40 + base.x);
    }
    // Banner.
    const grad = ctx.createLinearGradient(left.x, 0, right.x, 0);
    grad.addColorStop(0, '#8e1020'); grad.addColorStop(0.38, '#e63d00');
    grad.addColorStop(0.62, '#ff8f1a'); grad.addColorStop(1, '#8e1020');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#fff6c8'; ctx.lineWidth = Math.max(1.6, 5 * scale);
    const bh = 72 * scale;
    ctx.beginPath();
    ctx.moveTo(topL.x - 22 * scale, topL.y);
    ctx.lineTo(topR.x + 22 * scale, topR.y);
    ctx.lineTo(topR.x + 22 * scale, topR.y + bh);
    ctx.lineTo(topL.x - 22 * scale, topL.y + bh);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    const cells = 16;
    for (let i = 0; i < cells; i++) {
      const t0 = i / cells, t1 = (i + 1) / cells;
      ctx.fillStyle = i % 2 ? '#14101c' : '#ffffff';
      ctx.beginPath();
      ctx.moveTo(topL.x + (topR.x - topL.x) * t0, topL.y + (topR.y - topL.y) * t0 + bh);
      ctx.lineTo(topL.x + (topR.x - topL.x) * t1, topL.y + (topR.y - topL.y) * t1 + bh);
      ctx.lineTo(topL.x + (topR.x - topL.x) * t1, topL.y + (topR.y - topL.y) * t1 + bh + 17 * scale);
      ctx.lineTo(topL.x + (topR.x - topL.x) * t0, topL.y + (topR.y - topL.y) * t0 + bh + 17 * scale);
      ctx.closePath(); ctx.fill();
    }
    const midX = (topL.x + topR.x) / 2, midY = (topL.y + topR.y) / 2 + bh / 2;
    const label = arch.frac === 0 || arch.frac === 0.5 ? 'VOLCANO DRIFT GP' : '★ MAGMA RING ★';
    const fontSize = Math.max(10, Math.min(54 * scale, Math.abs(topR.x - topL.x) / 10.2));
    ctx.font = `900 ${Math.round(fontSize)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(2, fontSize * 0.16);
    ctx.strokeStyle = 'rgba(40,4,16,0.9)';
    ctx.strokeText(label, midX, midY);
    ctx.fillStyle = '#fff6c8';
    ctx.fillText(label, midX, midY);
    // Pennant strings sagging from the banner corners.
    for (const [px, py, dir] of [[left.x, topL.y + bh, -1], [right.x, topR.y + bh, 1]]) {
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = SIGN_COLORS[(i + (dir > 0 ? 3 : 0)) % SIGN_COLORS.length];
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
    const s = p.scale, wdt = 540 * s, hgt = 205 * s;
    if (wdt < 70) return;
    void g;
    this.shadow(p, wdt * 0.52);
    ctx.fillStyle = '#22102f';
    ctx.beginPath();
    ctx.moveTo(p.x - wdt / 2, p.y);
    ctx.lineTo(p.x - wdt * 0.42, p.y - hgt);
    ctx.lineTo(p.x + wdt * 0.42, p.y - hgt);
    ctx.lineTo(p.x + wdt / 2, p.y);
    ctx.closePath(); ctx.fill();
    const crowd = ['#ff6b81', '#ffd23e', '#7bed9f', '#70a1ff', '#ffffff', '#ffa502', '#ff2e88'];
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
    // String lights under the roof banner.
    for (let i = 0; i <= 24; i++) {
      const lx = p.x - wdt * 0.45 + (i / 24) * wdt * 0.9;
      const ly = p.y - hgt - 6 * s + Math.sin(i / 24 * Math.PI * 4) * 7 * s;
      ctx.fillStyle = i % 2 ? '#ffd23e' : '#ff7a00';
      ctx.beginPath(); ctx.arc(lx, ly, Math.max(1.2, 4 * s), 0, Math.PI * 2); ctx.fill();
    }
    const grad = ctx.createLinearGradient(p.x - wdt / 2, 0, p.x + wdt / 2, 0);
    grad.addColorStop(0, '#8e1020'); grad.addColorStop(0.5, '#ff7a00'); grad.addColorStop(1, '#8e1020');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#fff6c8'; ctx.lineWidth = Math.max(1.4, 4 * s);
    ctx.beginPath();
    ctx.roundRect(p.x - wdt * 0.48, p.y - hgt - 56 * s, wdt * 0.96, 52 * s, 11 * s);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff6c8';
    ctx.font = `900 ${Math.round(34 * s)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('VOLCANO DRIFT GP', p.x, p.y - hgt - 29 * s);
  }

  // --- the kart: wide, low, three-tone, seen from behind in 3/4 view -------
  drawKart(p, kart, time, hideTag = false) {
    const { ctx } = this;
    // Karts well behind the player would fill the foreground; fade them
    // out like a real chase camera losing sight of them.
    const fade = kart.isPlayer ? 1 : Math.max(0, Math.min(1, (p.depth - 286) / 52));
    if (fade <= 0.01) return;
    ctx.globalAlpha = fade;
    const s = Math.min(p.scale, 1.9);
    const speedF = Math.min(1, kart.speed / 380);
    const bounce = Math.abs(Math.sin(time * 14 + kart.wobble)) * 3.4 * s * speedF;
    let yaw = kart.angle - this.camAngle;
    while (yaw > Math.PI) yaw -= Math.PI * 2;
    while (yaw < -Math.PI) yaw += Math.PI * 2;
    const lean = Math.max(-1, Math.min(1, Math.sin(yaw) * 1.7)) + (kart.drift || 0) * 0.4;
    const W = 150 * s;
    ctx.save();
    ctx.translate(p.x, p.y - bounce);
    // Neon underglow pooling on the basalt.
    ctx.fillStyle = kart.color;
    ctx.globalAlpha = 0.30;
    ctx.beginPath(); ctx.ellipse(0, bounce + 2 * s, W * 0.62, 17 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.22;
    ctx.beginPath(); ctx.ellipse(0, bounce + 2 * s, W * 0.82, 24 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    this.shadow({ x: 0, y: bounce }, W * 0.54);
    if (kart.spin > 0) ctx.rotate(Math.sin(time * 22) * 0.34);
    else ctx.rotate(lean * 0.085);
    const squash = kart.boost > 0 ? 1.035 : 1;
    ctx.scale(squash, 2 - squash > 0 ? 1 / Math.sqrt(squash) : 1);
    // Drift smoke boiling off the rear tires.
    if (kart.driftCharge > 0.1 || kart.drift) {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const puff = ((time * 2.6 + i * 0.33 + kart.wobble) % 1);
          ctx.fillStyle = `rgba(190,170,210,${0.22 * (1 - puff)})`;
          ctx.beginPath();
          ctx.arc(side * W * (0.44 + puff * 0.14), -8 * s + puff * 16 * s,
            (9 + puff * 17) * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // Boost flames: huge layered cones streaming at the camera.
    if (kart.boost > 0) {
      for (const ex of [-0.21, 0.21]) {
        const flick = (60 + Math.sin(time * 46 + kart.wobble + ex * 11) * 16
          + Math.sin(time * 71 + ex * 5) * 10) * s;
        const layers = [
          [1, 'rgba(255,46,136,0.5)'], [0.74, '#ff7a00'], [0.5, '#ffd23e'], [0.3, '#7ee8fa'],
        ];
        for (const [f, style] of layers) {
          ctx.fillStyle = style;
          const fw = 25 * s * f + 3 * s, fl = flick * (0.55 + f * 0.45);
          ctx.beginPath();
          ctx.moveTo(ex * W - fw, -16 * s);
          ctx.quadraticCurveTo(ex * W - fw * 0.55, fl * 0.55, ex * W + (ex > 0 ? 7 : -7) * s, fl);
          ctx.quadraticCurveTo(ex * W + fw * 0.55, fl * 0.55, ex * W + fw, -16 * s);
          ctx.quadraticCurveTo(ex * W, -6 * s, ex * W - fw, -16 * s);
          ctx.fill();
        }
      }
    }
    // Drift sparks spraying sideways.
    if (kart.driftCharge > 0.1 || kart.drift) {
      const sparkColor = kart.driftCharge > 1.05 ? '#40e0ff' : kart.driftCharge > 0.45 ? '#ffd23e' : '#ffffff';
      ctx.lineCap = 'round';
      for (let i = 0; i < 11; i++) {
        const side = i % 2 ? 1 : -1;
        const sx0 = side * W * 0.48, sy0 = -6 * s;
        const len = (22 + ((i * 41 + Math.floor(time * 34)) % 40)) * s;
        ctx.strokeStyle = 'rgba(255,140,30,0.5)';
        ctx.lineWidth = Math.max(1.4, 6 * s);
        ctx.beginPath(); ctx.moveTo(sx0, sy0);
        ctx.lineTo(sx0 + side * len * 0.85, sy0 + len * 0.5); ctx.stroke();
        ctx.strokeStyle = sparkColor;
        ctx.lineWidth = Math.max(1.2, 3.2 * s);
        ctx.beginPath(); ctx.moveTo(sx0, sy0);
        ctx.lineTo(sx0 + side * len * 0.85, sy0 + len * 0.5); ctx.stroke();
        ctx.fillStyle = '#fff6c8';
        ctx.beginPath();
        ctx.arc(sx0 + side * len * 0.9, sy0 + len * 0.54, Math.max(1, 2.6 * s), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Front tires peeking out, then chunky rear tires with glowing rims.
    for (const side of [-1, 1]) {
      const fx = side * W * 0.475 + lean * 7 * s;
      ctx.fillStyle = '#10121a';
      ctx.beginPath(); ctx.roundRect(fx - 12 * s, -58 * s, 24 * s, 38 * s, 9 * s); ctx.fill();
      ctx.fillStyle = shade(kart.color, 0.75);
      ctx.beginPath(); ctx.arc(fx, -38 * s, 7.5 * s, 0, Math.PI * 2); ctx.fill();
    }
    for (const side of [-1, 1]) {
      const tx = side * W * 0.46;
      ctx.fillStyle = '#0d0f16';
      ctx.beginPath(); ctx.roundRect(tx - 20 * s, -54 * s, 40 * s, 56 * s, 14 * s); ctx.fill();
      ctx.fillStyle = '#232838';
      ctx.beginPath(); ctx.roundRect(tx - 20 * s, -54 * s, 14 * s, 56 * s, 10 * s); ctx.fill();
      ctx.fillStyle = 'rgba(255,150,80,0.35)';
      ctx.beginPath(); ctx.roundRect(tx + (side > 0 ? 11 : -15) * s, -54 * s, 4 * s, 56 * s, 2 * s); ctx.fill();
      // Tread chevrons.
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = Math.max(1, 3 * s);
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(tx - 13 * s, (-46 + i * 13) * s);
        ctx.lineTo(tx, (-40 + i * 13) * s);
        ctx.lineTo(tx + 13 * s, (-46 + i * 13) * s);
        ctx.stroke();
      }
      ctx.strokeStyle = kart.accent; ctx.lineWidth = Math.max(1.4, 4.4 * s);
      ctx.beginPath(); ctx.arc(tx, -25 * s, 11 * s, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#e8edf2';
      ctx.beginPath(); ctx.arc(tx, -25 * s, 7.5 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = kart.color;
      ctx.beginPath(); ctx.arc(tx, -25 * s, 3.8 * s, 0, Math.PI * 2); ctx.fill();
    }
    // Body: wide rear deck, three-tone paint, side pods.
    const bodyGrad = ctx.createLinearGradient(0, -78 * s, 0, 0);
    bodyGrad.addColorStop(0, shade(kart.color, 1.22));
    bodyGrad.addColorStop(0.5, kart.color);
    bodyGrad.addColorStop(1, shade(kart.color, 0.58));
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = 'rgba(10,2,16,0.55)'; ctx.lineWidth = Math.max(1.4, 3.4 * s);
    ctx.beginPath();
    ctx.moveTo(-W * 0.47, -10 * s);
    ctx.quadraticCurveTo(-W * 0.50, -46 * s, -W * 0.38, -60 * s);
    ctx.quadraticCurveTo(-W * 0.20, -72 * s, 0, -72 * s);
    ctx.quadraticCurveTo(W * 0.20, -72 * s, W * 0.38, -60 * s);
    ctx.quadraticCurveTo(W * 0.50, -46 * s, W * 0.47, -10 * s);
    ctx.quadraticCurveTo(0, 4 * s, -W * 0.47, -10 * s);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Side pods in shadow tone with an accent slash.
    for (const side of [-1, 1]) {
      ctx.fillStyle = shade(kart.color, 0.62);
      ctx.beginPath();
      ctx.moveTo(side * W * 0.47, -12 * s);
      ctx.quadraticCurveTo(side * W * 0.50, -44 * s, side * W * 0.385, -58 * s);
      ctx.lineTo(side * W * 0.30, -52 * s);
      ctx.quadraticCurveTo(side * W * 0.36, -30 * s, side * W * 0.34, -12 * s);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = kart.accent;
      ctx.beginPath();
      ctx.moveTo(side * W * 0.455, -34 * s);
      ctx.lineTo(side * W * 0.335, -44 * s);
      ctx.lineTo(side * W * 0.335, -35 * s);
      ctx.lineTo(side * W * 0.45, -26 * s);
      ctx.closePath(); ctx.fill();
    }
    // Sunset rim light along the deck edge.
    ctx.strokeStyle = 'rgba(255,170,90,0.8)';
    ctx.lineWidth = Math.max(1.2, 3 * s); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-W * 0.38, -60 * s);
    ctx.quadraticCurveTo(0, -76 * s, W * 0.38, -60 * s);
    ctx.stroke();
    // Center stripe, rear grille, full-width tail-light bar, exhausts.
    ctx.fillStyle = kart.accent;
    ctx.beginPath(); ctx.roundRect(-13 * s, -72 * s, 26 * s, 44 * s, 8 * s); ctx.fill();
    ctx.fillStyle = '#160a20';
    ctx.beginPath(); ctx.roundRect(-W * 0.33, -30 * s, W * 0.66, 19 * s, 7 * s); ctx.fill();
    const tail = ctx.createLinearGradient(-W * 0.33, 0, W * 0.33, 0);
    tail.addColorStop(0, '#ff2e4d'); tail.addColorStop(0.5, '#ff7a3c'); tail.addColorStop(1, '#ff2e4d');
    ctx.fillStyle = 'rgba(255,60,60,0.35)';
    ctx.beginPath(); ctx.roundRect(-W * 0.345, -40 * s, W * 0.69, 13 * s, 6 * s); ctx.fill();
    ctx.fillStyle = tail;
    ctx.beginPath(); ctx.roundRect(-W * 0.33, -38 * s, W * 0.66, 9 * s, 4.5 * s); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.roundRect(-W * 0.33, -38 * s, W * 0.66, 3.4 * s, 2 * s); ctx.fill();
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#39404f';
      ctx.beginPath(); ctx.arc(side * W * 0.21, -14 * s, 10 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c9d4e0';
      ctx.beginPath(); ctx.arc(side * W * 0.21 - 3 * s, -17 * s, 4 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = kart.boost > 0 ? '#ffd23e' : '#0a0c12';
      ctx.beginPath(); ctx.arc(side * W * 0.21, -14 * s, 6.4 * s, 0, Math.PI * 2); ctx.fill();
    }
    // Number roundel on the deck.
    if (s > 0.5) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(-W * 0.25, -54 * s, 11.5 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1c0b28';
      ctx.font = `900 ${Math.round(15 * s)}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(`${kart.place}`, -W * 0.25, -53 * s);
    }
    // Seat, driver suit, arms to the wheel.
    ctx.fillStyle = '#1a0f26';
    ctx.beginPath(); ctx.roundRect(-31 * s, -94 * s, 62 * s, 44 * s, 15 * s); ctx.fill();
    ctx.fillStyle = shade(kart.accent, 0.92);
    ctx.beginPath(); ctx.ellipse(lean * 7 * s, -76 * s, 27 * s, 22 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = shade(kart.color, 0.85);
    ctx.beginPath(); ctx.ellipse(lean * 7 * s, -70 * s, 27 * s, 13 * s, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.roundRect(lean * 7 * s - 24 * s, -84 * s, 48 * s, 9 * s, 4 * s); ctx.fill();
    ctx.strokeStyle = shade(kart.accent, 0.92); ctx.lineWidth = 12 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-18 * s, -76 * s); ctx.lineTo(-34 * s + lean * 9 * s, -58 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(18 * s, -76 * s); ctx.lineTo(34 * s + lean * 9 * s, -58 * s); ctx.stroke();
    ctx.strokeStyle = '#160a20'; ctx.lineWidth = 5 * s;
    ctx.beginPath(); ctx.ellipse(lean * 9 * s, -62 * s, 17 * s, 7.5 * s, lean * 0.25, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#160a20';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * 34 * s + lean * 9 * s, -58 * s, 8 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    // Helmet: gradient shell, center stripe, mohawk fin, sunset rim.
    const hx = lean * 10 * s, hy = -108 * s, hr = 27 * s;
    const helmGrad = ctx.createRadialGradient(hx - hr * 0.4, hy - hr * 0.5, hr * 0.2, hx, hy, hr * 1.15);
    helmGrad.addColorStop(0, shade(kart.helmet, 1.25));
    helmGrad.addColorStop(0.6, kart.helmet);
    helmGrad.addColorStop(1, shade(kart.helmet, 0.55));
    ctx.fillStyle = helmGrad;
    ctx.strokeStyle = 'rgba(10,2,16,0.5)'; ctx.lineWidth = Math.max(1.2, 3 * s);
    ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.ellipse(hx, hy - 3 * s, 9 * s, hr * 0.94, lean * 0.18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = shade(kart.color, 0.7);
    ctx.beginPath();
    ctx.moveTo(hx - 4 * s, hy - hr * 0.92);
    ctx.quadraticCurveTo(hx + lean * 6 * s, hy - hr * 1.42, hx + 9 * s, hy - hr * 0.86);
    ctx.quadraticCurveTo(hx + 2 * s, hy - hr * 1.02, hx - 4 * s, hy - hr * 0.92);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,170,90,0.9)';
    ctx.lineWidth = Math.max(1.2, 3.4 * s);
    ctx.beginPath(); ctx.arc(hx, hy, hr - 2 * s, -2.35, -0.75); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.ellipse(hx - 12 * s, hy - 13 * s, 7.5 * s, 12 * s, -0.5, 0, Math.PI * 2); ctx.fill();
    // Spoiler: wide wing, endplates, accent stripe. No name here — the
    // position tag above is the single label.
    ctx.fillStyle = '#1a0f26';
    ctx.fillRect(-W * 0.31, -122 * s, 8 * s, 52 * s);
    ctx.fillRect(W * 0.31 - 8 * s, -122 * s, 8 * s, 52 * s);
    const wingGrad = ctx.createLinearGradient(0, -142 * s, 0, -120 * s);
    wingGrad.addColorStop(0, shade(kart.color, 1.25));
    wingGrad.addColorStop(1, shade(kart.color, 0.6));
    ctx.fillStyle = wingGrad;
    ctx.strokeStyle = 'rgba(10,2,16,0.55)'; ctx.lineWidth = Math.max(1.2, 3 * s);
    ctx.beginPath(); ctx.roundRect(-W * 0.52, -142 * s, W * 1.04, 21 * s, 9 * s); ctx.fill(); ctx.stroke();
    ctx.fillStyle = kart.accent;
    ctx.beginPath(); ctx.roundRect(-W * 0.52, -133 * s, W * 1.04, 6 * s, 3 * s); ctx.fill();
    for (const side of [-1, 1]) {
      ctx.fillStyle = shade(kart.color, 0.7);
      ctx.beginPath();
      ctx.roundRect(side * W * 0.52 - (side > 0 ? 7 * s : 0), -150 * s, 7 * s, 36 * s, 3 * s);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,170,90,0.85)';
    ctx.lineWidth = Math.max(1.2, 3 * s);
    ctx.beginPath(); ctx.moveTo(-W * 0.50, -141 * s); ctx.lineTo(W * 0.50, -141 * s); ctx.stroke();
    // Shield bubble.
    if (kart.shield > 0) {
      ctx.fillStyle = 'rgba(89,194,255,0.18)';
      ctx.strokeStyle = 'rgba(180,235,255,0.95)'; ctx.lineWidth = Math.max(1.6, 4.5 * s);
      ctx.beginPath(); ctx.ellipse(0, -62 * s, W * 0.60, 74 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.ellipse(-W * 0.36, -112 * s, 14 * s, 24 * s, -0.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = fade;
    // Single position / name tag.
    if (s > 0.34 && !hideTag) {
      ctx.save();
      ctx.translate(p.x, p.y - bounce - 172 * s);
      const fs = Math.round(16 * Math.min(s, 1.2));
      ctx.font = `900 ${fs}px system-ui, sans-serif`;
      const label = `${kart.place}  ${kart.name}`;
      const tw = ctx.measureText(label).width + 26;
      const th = 31 * Math.min(s, 1.2);
      ctx.fillStyle = kart.isPlayer ? 'rgba(230,50,30,0.96)' : 'rgba(20,8,32,0.85)';
      ctx.strokeStyle = kart.isPlayer ? '#ffd23e' : 'rgba(255,170,90,0.65)';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.roundRect(-tw / 2, -th / 2, tw, th, th / 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 1);
      if (kart.isPlayer) {
        ctx.fillStyle = '#ffd23e';
        ctx.beginPath();
        ctx.moveTo(-11, th / 2 + 2); ctx.lineTo(11, th / 2 + 2); ctx.lineTo(0, th / 2 + 18);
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
      ctx.globalAlpha = Math.max(0, pt.life / pt.max) * 0.78;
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
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + Math.sin(game.time * 9 + i * 2.1) * 0.06;
      const r0 = h * (0.36 + ((i * 53) % 40) / 130);
      const len = 38 + ((i * 37) % 56);
      const x0 = w / 2 + Math.cos(a) * r0, y0 = h / 2 + Math.sin(a) * r0 * 0.72;
      const x1 = w / 2 + Math.cos(a) * (r0 + len), y1 = h / 2 + Math.sin(a) * (r0 + len) * 0.72;
      ctx.strokeStyle = 'rgba(255,150,60,0.22)';
      ctx.lineWidth = 5 + (i % 3) * 2;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,246,220,0.42)';
      ctx.lineWidth = 2 + (i % 3);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
  }

  panel(x, y, w, h, fill = 'rgba(20,7,30,0.84)') {
    const { ctx } = this;
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, 'rgba(52,18,58,0.9)');
    grad.addColorStop(1, fill);
    ctx.fillStyle = grad;
    ctx.strokeStyle = 'rgba(255,150,70,0.6)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,190,120,0.10)';
    ctx.beginPath(); ctx.roundRect(x + 3, y + 3, w - 6, h * 0.42, 15); ctx.fill();
  }

  drawHud(game) {
    if (game.state === 'menu') return;
    const { ctx, w, h } = this;
    const player = game.player;
    this.panel(18, 18, 258, 110);
    const posGrad = ctx.createLinearGradient(0, 24, 0, 104);
    posGrad.addColorStop(0, '#ffe08a'); posGrad.addColorStop(1, '#ff7a00');
    ctx.fillStyle = posGrad;
    ctx.font = '900 68px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(`${player.place}`, 38, 66);
    ctx.fillStyle = '#ffffff'; ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText(`/ ${game.karts.length}`, 100, 76);
    ctx.font = '900 29px system-ui, sans-serif';
    ctx.fillText(`LAP ${Math.min(player.lap, game.totalLaps)}/${game.totalLaps}`, 144, 49);
    ctx.font = '700 21px system-ui, sans-serif'; ctx.fillStyle = '#ffc9a3';
    ctx.fillText(game.formatTime(game.raceTime), 144, 88);
    // Item slot, top center.
    this.panel(w / 2 - 100, 18, 200, 98);
    if (player.item) {
      ctx.strokeStyle = ITEM_INFO[player.item].color; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(w / 2 - 100, 18, 200, 98, 18); ctx.stroke();
    }
    ctx.textAlign = 'center';
    if (player.item) {
      const info = ITEM_INFO[player.item];
      ctx.save();
      ctx.translate(w / 2, 55);
      ctx.rotate(Math.sin(game.time * 5) * 0.10);
      ctx.fillStyle = info.color;
      ctx.font = '900 46px system-ui, sans-serif';
      ctx.fillText(info.icon, 0, 0);
      ctx.restore();
      ctx.fillStyle = '#ffffff'; ctx.font = '900 19px system-ui, sans-serif';
      ctx.fillText(info.label, w / 2, 94);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = '900 42px system-ui, sans-serif';
      ctx.fillText('?', w / 2, 55);
      ctx.font = '800 16px system-ui, sans-serif';
      ctx.fillText('ITEM', w / 2, 94);
    }
    // Live standings, top right.
    const rows = [...game.karts].sort((a, b) => a.place - b.place);
    this.panel(w - 226, 18, 208, 40 + rows.length * 28);
    ctx.textAlign = 'left'; ctx.font = '900 17px system-ui, sans-serif';
    ctx.fillStyle = '#ffb347'; ctx.fillText('STANDINGS', w - 206, 43);
    rows.forEach((k, i) => {
      const y = 74 + i * 28;
      if (k.isPlayer) {
        ctx.fillStyle = 'rgba(255,150,50,0.28)';
        ctx.beginPath(); ctx.roundRect(w - 214, y - 13, 192, 26, 8); ctx.fill();
      }
      ctx.fillStyle = k.color;
      ctx.beginPath(); ctx.roundRect(w - 206, y - 10, 22, 20, 6); ctx.fill();
      ctx.fillStyle = k.isPlayer ? '#ffd23e' : '#ffffff';
      ctx.font = k.isPlayer ? '900 18px system-ui, sans-serif' : '700 17px system-ui, sans-serif';
      ctx.fillText(`${k.place}. ${k.name}`, w - 176, y + 1);
    });
    // Speedometer, bottom right.
    const kmh = Math.round(player.speed * 0.42);
    this.panel(w - 226, h - 130, 208, 112);
    const gx = w - 122, gy = h - 68;
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(gx, gy, 45, Math.PI * 0.85, Math.PI * 2.15); ctx.stroke();
    ctx.strokeStyle = player.boost > 0 ? '#40e0ff' : '#ff8f1a';
    const frac = Math.min(1, kmh / 265);
    ctx.beginPath(); ctx.arc(gx, gy, 45, Math.PI * 0.85, Math.PI * (0.85 + 1.3 * frac)); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = player.boost > 0 ? '#40e0ff' : '#ffffff';
    ctx.font = '900 47px system-ui, sans-serif';
    ctx.fillText(`${kmh}`, gx, gy - 6);
    ctx.font = '800 15px system-ui, sans-serif'; ctx.fillStyle = '#ffc9a3';
    ctx.fillText('km/h', gx, gy + 25);
    if (player.driftCharge > 0.08) {
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.roundRect(w - 206, h - 34, 168, 11, 6); ctx.fill();
      ctx.fillStyle = player.driftCharge > 1.05 ? '#40e0ff' : '#ffd23e';
      ctx.beginPath();
      ctx.roundRect(w - 206, h - 34, 168 * Math.min(1, player.driftCharge / 1.3), 11, 6);
      ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.font = '900 13px system-ui, sans-serif';
      ctx.fillText('DRIFT BOOST', w - 122, h - 44);
    }
    this.drawMinimap(game);
    ctx.textAlign = 'center';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,240,225,0.94)';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(16,4,24,0.8)';
    const hint = 'WASD / Arrows drive · SHIFT drift · E item · P pause';
    ctx.strokeText(hint, w / 2, h - 24);
    ctx.fillText(hint, w / 2, h - 24);
  }

  drawMinimap(game) {
    const { ctx, h } = this;
    const size = 202, x0 = 18, y0 = h - size - 18;
    this.panel(x0, y0, size, size, 'rgba(24,8,34,0.8)');
    const samples = game.track.samples;
    const sx = (x) => x0 + size / 2 + x * 0.080;
    const sy = (y) => y0 + size / 2 + y * 0.080;
    ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 15; ctx.lineJoin = 'round';
    ctx.beginPath();
    samples.forEach((sm, i) => { if (i % 6) return; if (i === 0) ctx.moveTo(sx(sm.x), sy(sm.y)); else ctx.lineTo(sx(sm.x), sy(sm.y)); });
    ctx.closePath(); ctx.stroke();
    ctx.strokeStyle = '#2c2140'; ctx.lineWidth = 9.5;
    ctx.stroke();
    ctx.fillStyle = '#ff7a00';
    ctx.beginPath(); ctx.ellipse(sx(0), sy(-60), 30, 22, 0, 0, Math.PI * 2); ctx.fill();
    for (const b of game.world.boxes) {
      if (!b.active) continue;
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath(); ctx.arc(sx(b.x), sy(b.y), 3.6, 0, Math.PI * 2); ctx.fill();
    }
    for (const k of game.karts) {
      ctx.fillStyle = k.color;
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = k.isPlayer ? 3 : 1.6;
      ctx.beginPath(); ctx.arc(sx(k.x), sy(k.y), k.isPlayer ? 8.5 : 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#ffb347'; ctx.font = '900 15px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('MAGMA RING', x0 + 14, y0 + size - 14);
  }

  drawMenu(game) {
    const { ctx, w, h } = this;
    ctx.fillStyle = 'rgba(16,3,26,0.38)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const ribbonY = h * 0.115;
    for (let i = 0; i < 46; i++) {
      ctx.fillStyle = i % 2 ? '#14101c' : '#ffffff';
      ctx.fillRect(w / 2 - 460 + i * 20, ribbonY, 20, 16);
      ctx.fillStyle = i % 2 ? '#ffffff' : '#14101c';
      ctx.fillRect(w / 2 - 460 + i * 20, ribbonY + 16, 20, 16);
    }
    ctx.font = '900 118px system-ui, sans-serif';
    ctx.lineWidth = 17; ctx.strokeStyle = 'rgba(30,4,32,0.94)';
    ctx.strokeText('VOLCANO', w / 2, h * 0.265);
    const grad = ctx.createLinearGradient(0, h * 0.19, 0, h * 0.34);
    grad.addColorStop(0, '#fff6c8'); grad.addColorStop(0.45, '#ffd23e');
    grad.addColorStop(0.8, '#ff7a00'); grad.addColorStop(1, '#ff2e4d');
    ctx.fillStyle = grad;
    ctx.fillText('VOLCANO', w / 2, h * 0.265);
    ctx.font = '900 82px system-ui, sans-serif';
    ctx.lineWidth = 14;
    ctx.strokeText('DRIFT GP', w / 2, h * 0.265 + 96);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('DRIFT GP', w / 2, h * 0.265 + 96);
    ctx.font = '800 27px system-ui, sans-serif';
    ctx.fillStyle = '#ffe3c2';
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(16,4,24,0.85)';
    const sub = '8 karts · 3 laps · lava boosts, magma orbs and drift fire';
    ctx.strokeText(sub, w / 2, h * 0.265 + 158);
    ctx.fillText(sub, w / 2, h * 0.265 + 158);
    const bw = 380, bh = 86, bx = w / 2 - bw / 2, by = h * 0.66;
    const pulse = 1 + Math.sin(game.time * 4) * 0.02;
    ctx.save();
    ctx.translate(w / 2, by + bh / 2); ctx.scale(pulse, pulse); ctx.translate(-w / 2, -(by + bh / 2));
    ctx.fillStyle = 'rgba(255,90,0,0.35)';
    ctx.beginPath(); ctx.roundRect(bx - 10, by - 8, bw + 20, bh + 16, 30); ctx.fill();
    const btnGrad = ctx.createLinearGradient(bx, by, bx, by + bh);
    btnGrad.addColorStop(0, '#ff9f1a'); btnGrad.addColorStop(1, '#e63d00');
    ctx.fillStyle = btnGrad;
    ctx.strokeStyle = '#fff6c8'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 25); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = '900 40px system-ui, sans-serif';
    ctx.fillText('▶  START RACE', w / 2, by + bh / 2 + 2);
    ctx.restore();
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,240,225,0.96)';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(16,4,24,0.85)';
    const hint = 'WASD / Arrows drive · SHIFT drift for boost · E or click uses item';
    ctx.strokeText(hint, w / 2, by + bh + 46);
    ctx.fillText(hint, w / 2, by + bh + 46);
    game.menuButton = { x: bx / w, y: by / h, w: bw / w, h: bh / h };
  }

  drawCountdown(game) {
    const { ctx, w, h } = this;
    const n = Math.ceil(game.countdown);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const lit = game.countdown > 2.4 ? 1 : game.countdown > 1.2 ? 2 : 3;
    this.panel(w / 2 - 122, h * 0.145, 244, 80, 'rgba(20,7,30,0.92)');
    for (let i = 0; i < 3; i++) {
      const on = i < lit;
      ctx.fillStyle = on ? (game.countdown <= 0.15 ? 'rgba(46,213,115,0.35)' : 'rgba(255,46,77,0.35)') : 'rgba(255,255,255,0.10)';
      ctx.beginPath(); ctx.arc(w / 2 - 66 + i * 66, h * 0.145 + 40, 31, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = on ? (game.countdown <= 0.15 ? '#2ed573' : '#ff2e4d') : 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.arc(w / 2 - 66 + i * 66, h * 0.145 + 40, 24, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath(); ctx.arc(w / 2 - 74 + i * 66, h * 0.145 + 31, 7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.font = '900 166px system-ui, sans-serif';
    ctx.lineWidth = 20; ctx.strokeStyle = 'rgba(30,4,32,0.94)';
    const text = game.countdown > 0.15 ? `${Math.min(3, n)}` : 'GO!';
    ctx.strokeText(text, w / 2, h * 0.45);
    const grad = ctx.createLinearGradient(0, h * 0.35, 0, h * 0.55);
    if (text === 'GO!') { grad.addColorStop(0, '#b8ffc9'); grad.addColorStop(1, '#2ed573'); }
    else { grad.addColorStop(0, '#fff6c8'); grad.addColorStop(1, '#ff7a00'); }
    ctx.fillStyle = grad;
    ctx.fillText(text, w / 2, h * 0.45);
    ctx.font = '900 33px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(16,4,24,0.85)';
    ctx.strokeText('GET READY…', w / 2, h * 0.45 + 104);
    ctx.fillText('GET READY…', w / 2, h * 0.45 + 104);
  }

  drawResults(game) {
    const { ctx, w, h } = this;
    ctx.fillStyle = 'rgba(14,3,24,0.55)';
    ctx.fillRect(0, 0, w, h);
    const pw = 620, ph = 548, px = w / 2 - pw / 2, py = h / 2 - ph / 2;
    this.panel(px, py, pw, ph, 'rgba(22,8,34,0.96)');
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const grad = ctx.createLinearGradient(0, py + 26, 0, py + 100);
    grad.addColorStop(0, '#fff6c8'); grad.addColorStop(1, '#ff7a00');
    ctx.fillStyle = grad; ctx.font = '900 58px system-ui, sans-serif';
    ctx.fillText(game.player.place === 1 ? '★ YOU WIN! ★' : `FINISHED ${game.player.place}${['st', 'nd', 'rd'][game.player.place - 1] || 'th'}`, w / 2, py + 64);
    const rows = [...game.karts].sort((a, b) => a.place - b.place);
    rows.forEach((k, i) => {
      const y = py + 130 + i * 43;
      ctx.fillStyle = k.isPlayer ? 'rgba(255,150,50,0.26)' : 'rgba(255,255,255,0.06)';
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
      ctx.textAlign = 'right'; ctx.font = '700 22px system-ui, sans-serif'; ctx.fillStyle = '#ffc9a3';
      ctx.fillText(k.finished ? game.formatTime(k.finishTime) : 'racing…', px + pw - 54, y + 1);
      ctx.textAlign = 'center';
    });
    ctx.fillStyle = '#ffffff'; ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText('Press R or click to race again', w / 2, py + ph - 36);
  }

  overlay(title, sub) {
    const { ctx, w, h } = this;
    ctx.fillStyle = 'rgba(14,3,24,0.55)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff'; ctx.font = '900 84px system-ui, sans-serif';
    ctx.fillText(title, w / 2, h * 0.44);
    ctx.font = '700 25px system-ui, sans-serif'; ctx.fillStyle = '#ffc9a3';
    ctx.fillText(sub, w / 2, h * 0.44 + 64);
  }

  drawBanner(text) {
    const { ctx, w, h } = this;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 68px system-ui, sans-serif';
    ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(30,4,32,0.94)';
    ctx.strokeText(text, w / 2, h * 0.30);
    const grad = ctx.createLinearGradient(0, h * 0.24, 0, h * 0.36);
    grad.addColorStop(0, '#fff6c8'); grad.addColorStop(1, '#ff7a00');
    ctx.fillStyle = grad;
    ctx.fillText(text, w / 2, h * 0.30);
  }
}
