// Canvas renderer: tropical circuit, kerbs, scenery, detailed top-down
// karts with drivers, item boxes, particles, minimap and the race HUD.
// Everything is drawn from code, so the game needs no image assets.
import { ROAD_HALF } from './track.js';
import { ITEM_INFO } from './items.js';

const FLOWER_COLORS = ['#ff6b9d', '#ffd23e', '#ffffff', '#a55eea', '#ff8a2a'];

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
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
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.55, max: 0.55, color, r: 3 + Math.random() * 5 });
    }
  }
  trail(x, y, color) {
    this.particles.push({ x, y, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40, life: 0.4, max: 0.4, color, r: 5 + Math.random() * 7 });
  }
  draw(game, dt) {
    const { ctx, w, h, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cam = game.camera;
    const zoom = Math.max(0.52, Math.min(0.92, Math.min(w, h) / 980)) * (game.shot ? 1.06 : 1);
    this.zoom = zoom;
    // Grass base with mowed stripes in world space.
    ctx.fillStyle = '#37b24d';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-cam.x, -cam.y);
    this.drawGround(game);
    this.drawRoad(game);
    this.drawScenery(game, false);
    this.drawPadsAndBoxes(game);
    this.drawBananasAndOrbs(game);
    const sorted = [...game.karts].sort((a, b) => a.y - b.y);
    for (const kart of sorted) this.drawKart(kart, game.time);
    this.drawParticles(dt);
    this.drawScenery(game, true);
    ctx.restore();
    this.drawHud(game);
    if (game.state === 'menu') this.drawMenu(game);
    if (game.state === 'countdown') this.drawCountdown(game);
    if (game.state === 'paused') this.overlay('PAUSED', 'P or Esc to resume · R to restart');
    if (game.state === 'finished') this.drawResults(game);
    if (game.banner && game.banner.timer > 0) this.drawBanner(game.banner.text);
  }
  visible(game, x, y, pad = 160) {
    const cam = game.camera, z = this.zoom;
    return Math.abs(x - cam.x) < this.w / z / 2 + pad && Math.abs(y - cam.y) < this.h / z / 2 + pad;
  }
  drawGround(game) {
    const { ctx } = this;
    const cam = game.camera, z = this.zoom;
    const left = cam.x - this.w / z / 2 - 80, right = cam.x + this.w / z / 2 + 80;
    const top = cam.y - this.h / z / 2 - 80, bottom = cam.y + this.h / z / 2 + 80;
    ctx.fillStyle = '#2f9e44';
    const stripe = 240;
    for (let x = Math.floor(left / stripe) * stripe; x < right; x += stripe * 2) {
      ctx.fillRect(x, top, stripe, bottom - top);
    }
    // Lagoon in the middle of the circuit.
    const lake = ctx.createRadialGradient(0, -60, 60, 0, -60, 520);
    lake.addColorStop(0, '#4dd8ff'); lake.addColorStop(0.75, '#1e90ff'); lake.addColorStop(1, '#f7e3a1');
    ctx.fillStyle = lake;
    ctx.beginPath(); ctx.ellipse(0, -60, 470, 360, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 5;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(-40 + i * 26, -90 + i * 44, 300 - i * 34, 190 - i * 22, 0.2, 0.4, 2.4);
      ctx.stroke();
    }
    // Sandy runoff halo under the road.
    this.roadStrip(game, ROAD_HALF + 34, '#f2d492');
  }
  roadStrip(game, half, style) {
    const { ctx } = this;
    const samples = game.track.samples;
    ctx.fillStyle = style;
    ctx.beginPath();
    for (let i = 0; i <= samples.length; i++) {
      const s = samples[i % samples.length];
      const x = s.x + s.nx * half, y = s.y + s.ny * half;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (let i = samples.length; i >= 0; i--) {
      const s = samples[i % samples.length];
      ctx.lineTo(s.x - s.nx * half, s.y - s.ny * half);
    }
    ctx.closePath(); ctx.fill();
  }
  drawRoad(game) {
    const { ctx } = this;
    const samples = game.track.samples;
    // Red and white kerbs.
    for (let i = 0; i < samples.length; i += 6) {
      const s = samples[i];
      ctx.fillStyle = Math.floor(i / 6) % 2 ? '#e84118' : '#ffffff';
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(s.x + s.nx * side * (ROAD_HALF + 9), s.y + s.ny * side * (ROAD_HALF + 9));
        ctx.rotate(Math.atan2(s.ty, s.tx));
        ctx.fillRect(-26, -11, 52, 22);
        ctx.restore();
      }
    }
    this.roadStrip(game, ROAD_HALF, '#3d4451');
    this.roadStrip(game, ROAD_HALF - 10, '#454e5e');
    // Center dashes and edge lines.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < samples.length; i += 14) {
      const s = samples[i];
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.atan2(s.ty, s.tx));
      ctx.fillRect(-22, -4, 44, 8); ctx.restore();
    }
    ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 6;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i <= samples.length; i += 4) {
        const s = samples[i % samples.length];
        const x = s.x + s.nx * side * (ROAD_HALF - 14), y = s.y + s.ny * side * (ROAD_HALF - 14);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // Start / finish checker line and gantry.
    const s0 = samples[0];
    ctx.save();
    ctx.translate(s0.x, s0.y);
    ctx.rotate(Math.atan2(s0.ty, s0.tx));
    const cell = (ROAD_HALF * 2) / 10;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 10; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#111' : '#fff';
      ctx.fillRect(-cell * 1.5 + r * cell, -ROAD_HALF + c * cell, cell, cell);
    }
    ctx.fillStyle = '#22252d';
    ctx.fillRect(-14, -ROAD_HALF - 128, 28, 128);
    ctx.fillRect(-14, ROAD_HALF, 28, 128);
    const grad = ctx.createLinearGradient(0, -ROAD_HALF - 128, 0, ROAD_HALF + 128);
    grad.addColorStop(0, '#ff4757'); grad.addColorStop(0.5, '#ffd23e'); grad.addColorStop(1, '#1e90ff');
    ctx.fillStyle = grad;
    ctx.fillRect(-30, -ROAD_HALF - 132, 60, (ROAD_HALF + 132) * 2);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.save(); ctx.rotate(Math.PI / 2);
    ctx.fillText('★ TURBO TROPIC GP ★', 0, 2);
    ctx.restore();
    ctx.restore();
    // Grandstand beside the start straight.
    const g = samples[Math.floor(samples.length * 0.965)];
    if (this.visible(game, g.x, g.y, 420)) {
      ctx.save();
      ctx.translate(g.x + g.nx * -(ROAD_HALF + 190), g.y + g.ny * -(ROAD_HALF + 190));
      ctx.rotate(Math.atan2(g.ty, g.tx));
      ctx.fillStyle = '#57606f'; ctx.fillRect(-190, -70, 380, 140);
      const crowd = ['#ff6b81', '#ffd23e', '#7bed9f', '#70a1ff', '#ffffff', '#ffa502'];
      for (let r = 0; r < 6; r++) for (let c = 0; c < 34; c++) {
        ctx.fillStyle = crowd[(r * 7 + c * 3) % crowd.length];
        ctx.beginPath(); ctx.arc(-176 + c * 10.6, -52 + r * 20, 4.6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#ff4757'; ctx.fillRect(-205, -92, 410, 26);
      ctx.fillStyle = '#fff'; ctx.font = '900 21px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.fillText('TURBO TROPIC GRAND PRIX', 0, -72);
      ctx.restore();
    }
  }
  drawScenery(game, foreground) {
    const { ctx } = this;
    for (const f of game.scenery.flowers) {
      if (foreground || !this.visible(game, f.x, f.y, 60)) continue;
      ctx.fillStyle = FLOWER_COLORS[f.c];
      for (let p = 0; p < 5; p++) {
        const a = p / 5 * Math.PI * 2;
        ctx.beginPath(); ctx.arc(f.x + Math.cos(a) * 5, f.y + Math.sin(a) * 5, 4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath(); ctx.arc(f.x, f.y, 3.4, 0, Math.PI * 2); ctx.fill();
    }
    for (const r of game.scenery.rocks) {
      if (foreground || !this.visible(game, r.x, r.y, 80)) continue;
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath(); ctx.ellipse(r.x + 6, r.y + 8, r.r, r.r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#95a5a6';
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = r.a + i / 7 * Math.PI * 2, rad = r.r * (0.72 + ((i * 37) % 10) / 28);
        const x = r.x + Math.cos(a) * rad, y = r.y + Math.sin(a) * rad * 0.8;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#b8c6c7';
      ctx.beginPath(); ctx.ellipse(r.x - r.r * 0.25, r.y - r.r * 0.3, r.r * 0.45, r.r * 0.28, -0.5, 0, Math.PI * 2); ctx.fill();
    }
    for (const t of game.scenery.trees) {
      if (!this.visible(game, t.x, t.y, 120)) continue;
      const tall = t.r > 40;
      if (foreground !== tall) continue;
      ctx.fillStyle = 'rgba(0,0,0,0.20)';
      ctx.beginPath(); ctx.ellipse(t.x + 14, t.y + 18, t.r * 1.05, t.r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8d5a2b';
      ctx.fillRect(t.x - 5, t.y - 4, 10, 22);
      const greens = ['#1e8449', '#27ae60', '#2ecc71', '#16a085'];
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2 + t.hue * 3;
        ctx.fillStyle = greens[(i + Math.floor(t.hue * 4)) % greens.length];
        ctx.beginPath();
        ctx.arc(t.x + Math.cos(a) * t.r * 0.48, t.y + Math.sin(a) * t.r * 0.42 - 8, t.r * 0.58, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#58d68d';
      ctx.beginPath(); ctx.arc(t.x - t.r * 0.2, t.y - t.r * 0.42, t.r * 0.42, 0, Math.PI * 2); ctx.fill();
      if (t.hue > 0.72) {
        ctx.fillStyle = '#ff9f1a';
        for (let i = 0; i < 5; i++) {
          ctx.beginPath();
          ctx.arc(t.x + Math.cos(i * 2.4) * t.r * 0.55, t.y + Math.sin(i * 2.4) * t.r * 0.45, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  drawPadsAndBoxes(game) {
    const { ctx } = this;
    for (const pad of game.pads) {
      if (!this.visible(game, pad.x, pad.y, 120)) continue;
      ctx.save(); ctx.translate(pad.x, pad.y); ctx.rotate(pad.angle);
      ctx.fillStyle = '#123a6d';
      ctx.beginPath(); ctx.roundRect(-46, -34, 92, 68, 12); ctx.fill();
      const pulse = 0.65 + Math.sin(game.time * 7) * 0.35;
      ctx.fillStyle = `rgba(64,224,255,${pulse})`;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-34 + i * 26, -24); ctx.lineTo(-12 + i * 26, 0); ctx.lineTo(-34 + i * 26, 24);
        ctx.lineTo(-22 + i * 26, 0); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    for (const b of game.world.boxes) {
      if (!b.active || !this.visible(game, b.x, b.y, 120)) continue;
      const bob = Math.sin(game.time * 4 + b.x * 0.01) * 6;
      ctx.save(); ctx.translate(b.x, b.y + bob); ctx.rotate(Math.sin(game.time * 2.4 + b.y * 0.01) * 0.28);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(4, 34 - bob, 30, 10, 0, 0, Math.PI * 2); ctx.fill();
      const grad = ctx.createLinearGradient(-28, -28, 28, 28);
      grad.addColorStop(0, '#7ee8fa'); grad.addColorStop(0.5, '#d980fa'); grad.addColorStop(1, '#ff9f1a');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.roundRect(-28, -28, 56, 56, 13); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 42px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, 3);
      ctx.restore();
    }
  }
  drawBananasAndOrbs(game) {
    const { ctx } = this;
    for (const b of game.world.bananas) {
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.age * 1.5);
      ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, -4, 17, 0.25, Math.PI - 0.25); ctx.stroke();
      ctx.strokeStyle = '#fff3a3'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, -4, 17, 0.5, Math.PI - 0.7); ctx.stroke();
      ctx.restore();
    }
    for (const o of game.world.orbs) {
      ctx.fillStyle = 'rgba(126,224,129,0.35)';
      ctx.beginPath(); ctx.arc(o.x, o.y, 30, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6d4c2f';
      ctx.beginPath(); ctx.arc(o.x, o.y, 19, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8d6e63';
      ctx.beginPath(); ctx.arc(o.x - 6, o.y - 7, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2ed573';
      ctx.beginPath(); ctx.ellipse(o.x + 8, o.y - 17, 13, 6, -0.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  drawKart(kart, time) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(7, 13, 42, 25, kart.angle, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(kart.angle);
    if (kart.shield > 0) {
      ctx.fillStyle = 'rgba(89,194,255,0.28)';
      ctx.strokeStyle = 'rgba(180,235,255,0.9)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 0, 56, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    // Wheels.
    ctx.fillStyle = '#191c22';
    for (const [wx, wy] of [[24, -27], [24, 27], [-25, -29], [-25, 29]]) {
      ctx.beginPath(); ctx.roundRect(wx - 13, wy - 8, 26, 16, 6); ctx.fill();
      ctx.fillStyle = '#dfe6e9';
      ctx.beginPath(); ctx.arc(wx, wy, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#191c22';
    }
    // Body with nose, side pods, seat and spoiler.
    ctx.fillStyle = kart.color;
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(46, 0); ctx.quadraticCurveTo(40, -20, 14, -23);
    ctx.lineTo(-18, -25); ctx.quadraticCurveTo(-40, -22, -40, 0);
    ctx.quadraticCurveTo(-40, 22, -18, 25); ctx.lineTo(14, 23);
    ctx.quadraticCurveTo(40, 20, 46, 0);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = kart.accent;
    ctx.beginPath(); ctx.roundRect(8, -9, 34, 18, 8); ctx.fill();
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.roundRect(-48, -30, 14, 60, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#22252d';
    ctx.beginPath(); ctx.roundRect(-30, -17, 34, 34, 10); ctx.fill();
    // Driver suit, arms and helmet.
    ctx.strokeStyle = kart.accent; ctx.lineWidth = 10; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-6, -13); ctx.lineTo(14, -17); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6, 13); ctx.lineTo(14, 17); ctx.stroke();
    ctx.fillStyle = kart.accent;
    ctx.beginPath(); ctx.ellipse(-8, 0, 17, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = kart.helmet;
    ctx.beginPath(); ctx.arc(-4, 0, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(3, 0, 8, 11, 0, -1.25, 1.25); ctx.fill();
    ctx.fillStyle = '#22252d';
    ctx.beginPath(); ctx.ellipse(6, 0, 5, 9, 0, -1.2, 1.2); ctx.fill();
    // Exhaust flames while boosting.
    if (kart.boost > 0) {
      const flick = 26 + Math.sin(time * 42 + kart.wobble) * 10;
      for (const ey of [-11, 11]) {
        const grad = ctx.createLinearGradient(-42, ey, -42 - flick - 34, ey);
        grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.35, '#40e0ff'); grad.addColorStop(1, 'rgba(255,120,40,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(-42, ey - 8); ctx.lineTo(-42 - flick - 38, ey); ctx.lineTo(-42, ey + 8);
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();
    // Name and position tag.
    ctx.save();
    ctx.translate(kart.x, kart.y - 62);
    ctx.font = '800 19px system-ui, sans-serif';
    const label = `${kart.place} ${kart.name}`;
    const tw = ctx.measureText(label).width + 22;
    ctx.fillStyle = kart.isPlayer ? 'rgba(255,71,87,0.92)' : 'rgba(20,26,38,0.78)';
    ctx.beginPath(); ctx.roundRect(-tw / 2, -17, tw, 34, 17); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 1);
    if (kart.isPlayer) {
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath(); ctx.moveTo(-10, 20); ctx.lineTo(10, 20); ctx.lineTo(0, 34); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  drawParticles(dt) {
    const { ctx } = this;
    this.particles = this.particles.filter((p) => (p.life -= dt) > 0);
    for (const p of this.particles) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      ctx.globalAlpha = Math.max(0, p.life / p.max) * 0.75;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  panel(x, y, w, h, fill = 'rgba(13,22,38,0.78)') {
    const { ctx } = this;
    ctx.fillStyle = fill;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.fill(); ctx.stroke();
  }
  drawHud(game) {
    if (game.state === 'menu') return;
    const { ctx, w, h } = this;
    const player = game.player;
    // Position and lap, top left.
    this.panel(18, 18, 238, 104);
    ctx.fillStyle = '#ffd23e';
    ctx.font = '900 58px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(`${player.place}`, 38, 62);
    ctx.fillStyle = '#ffffff'; ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText(`/ ${game.karts.length}`, 92, 70);
    ctx.font = '900 27px system-ui, sans-serif';
    ctx.fillText(`LAP ${Math.min(player.lap, game.totalLaps)}/${game.totalLaps}`, 128, 48);
    ctx.font = '700 20px system-ui, sans-serif'; ctx.fillStyle = '#bfe9ff';
    ctx.fillText(game.formatTime(game.raceTime), 128, 82);
    // Item slot, top center.
    this.panel(w / 2 - 92, 18, 184, 92);
    ctx.textAlign = 'center';
    if (player.item) {
      const info = ITEM_INFO[player.item];
      ctx.fillStyle = info.color;
      ctx.font = '900 40px system-ui, sans-serif';
      ctx.fillText(info.icon, w / 2, 52);
      ctx.fillStyle = '#ffffff'; ctx.font = '900 19px system-ui, sans-serif';
      ctx.fillText(info.label, w / 2, 88);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = '900 38px system-ui, sans-serif';
      ctx.fillText('?', w / 2, 54);
      ctx.font = '800 16px system-ui, sans-serif';
      ctx.fillText('ITEM', w / 2, 88);
    }
    // Live standings, top right.
    const rows = [...game.karts].sort((a, b) => a.place - b.place);
    this.panel(w - 218, 18, 200, 34 + rows.length * 27);
    ctx.textAlign = 'left'; ctx.font = '900 17px system-ui, sans-serif';
    ctx.fillStyle = '#ffd23e'; ctx.fillText('STANDINGS', w - 198, 40);
    rows.forEach((k, i) => {
      const y = 68 + i * 27;
      ctx.fillStyle = k.color;
      ctx.beginPath(); ctx.roundRect(w - 198, y - 9, 20, 18, 5); ctx.fill();
      ctx.fillStyle = k.isPlayer ? '#ffd23e' : '#ffffff';
      ctx.font = k.isPlayer ? '900 18px system-ui, sans-serif' : '700 17px system-ui, sans-serif';
      ctx.fillText(`${k.place}. ${k.name}`, w - 170, y + 1);
    });
    // Speedometer, bottom right.
    const kmh = Math.round(player.speed * 0.42);
    this.panel(w - 218, h - 122, 200, 104);
    ctx.textAlign = 'center';
    ctx.fillStyle = player.boost > 0 ? '#40e0ff' : '#ffffff';
    ctx.font = '900 54px system-ui, sans-serif';
    ctx.fillText(`${kmh}`, w - 118, h - 82);
    ctx.font = '800 17px system-ui, sans-serif'; ctx.fillStyle = '#bfe9ff';
    ctx.fillText('km/h', w - 118, h - 42);
    if (player.driftCharge > 0.08) {
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.roundRect(w - 198, h - 34, 160, 10, 5); ctx.fill();
      ctx.fillStyle = player.driftCharge > 1.05 ? '#40e0ff' : '#ffd23e';
      ctx.beginPath(); ctx.roundRect(w - 198, h - 34, 160 * Math.min(1, player.driftCharge / 1.3), 10, 5); ctx.fill();
    }
    this.drawMinimap(game);
    // Controls reminder, bottom center.
    ctx.textAlign = 'center';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 6;
    ctx.fillText('WASD / Arrows drive · SHIFT drift · E item · P pause', w / 2, h - 24);
    ctx.shadowBlur = 0;
  }
  drawMinimap(game) {
    const { ctx, h } = this;
    const size = 196, x0 = 18, y0 = h - size - 18;
    this.panel(x0, y0, size, size, 'rgba(10,42,38,0.72)');
    const samples = game.track.samples;
    const sx = (x) => x0 + size / 2 + x * 0.078;
    const sy = (y) => y0 + size / 2 + y * 0.078;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 13; ctx.lineJoin = 'round';
    ctx.beginPath();
    samples.forEach((s, i) => { if (i === 0) ctx.moveTo(sx(s.x), sy(s.y)); else ctx.lineTo(sx(s.x), sy(s.y)); });
    ctx.closePath(); ctx.stroke();
    ctx.strokeStyle = '#3d4451'; ctx.lineWidth = 8;
    ctx.stroke();
    for (const b of game.world.boxes) {
      if (!b.active) continue;
      ctx.fillStyle = '#d980fa';
      ctx.beginPath(); ctx.arc(sx(b.x), sy(b.y), 3.4, 0, Math.PI * 2); ctx.fill();
    }
    for (const k of game.karts) {
      ctx.fillStyle = k.color;
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = k.isPlayer ? 3 : 1.6;
      ctx.beginPath(); ctx.arc(sx(k.x), sy(k.y), k.isPlayer ? 8 : 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#ffffff'; ctx.font = '900 15px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('COCONUT BAY', x0 + 14, y0 + 22);
  }
  drawMenu(game) {
    const { ctx, w, h } = this;
    ctx.fillStyle = 'rgba(6,30,34,0.34)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.font = '900 84px system-ui, sans-serif';
    ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(10,40,50,0.9)';
    const title = 'TURBO TROPIC';
    ctx.strokeText(title, w / 2, h * 0.24);
    const grad = ctx.createLinearGradient(w / 2 - 360, 0, w / 2 + 360, 0);
    grad.addColorStop(0, '#ffd23e'); grad.addColorStop(0.55, '#ff8a2a'); grad.addColorStop(1, '#ff4757');
    ctx.fillStyle = grad;
    ctx.fillText(title, w / 2, h * 0.24);
    ctx.font = '900 62px system-ui, sans-serif';
    ctx.strokeText('KART GP', w / 2, h * 0.24 + 72);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('KART GP', w / 2, h * 0.24 + 72);
    ctx.font = '800 25px system-ui, sans-serif';
    ctx.fillStyle = '#e8fbff';
    ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 8;
    ctx.fillText('8 karts · 3 laps · items, drifts and boost pads at Coconut Bay', w / 2, h * 0.24 + 128);
    ctx.shadowBlur = 0;
    const bw = 340, bh = 78, bx = w / 2 - bw / 2, by = h * 0.62;
    ctx.fillStyle = '#ff4757';
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 22); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = '900 36px system-ui, sans-serif';
    ctx.fillText('▶  START RACE', w / 2, by + bh / 2 + 2);
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText('WASD / Arrows drive · SHIFT drift for boost · E or click uses item', w / 2, by + bh + 42);
    game.menuButton = { x: bx / w, y: by / h, w: bw / w, h: bh / h };
  }
  drawCountdown(game) {
    const { ctx, w, h } = this;
    const n = Math.ceil(game.countdown);
    ctx.textAlign = 'center';
    ctx.font = '900 150px system-ui, sans-serif';
    ctx.lineWidth = 18; ctx.strokeStyle = 'rgba(10,40,50,0.9)';
    const text = game.countdown > 0.15 ? `${Math.min(3, n)}` : 'GO!';
    ctx.strokeText(text, w / 2, h * 0.42);
    ctx.fillStyle = text === 'GO!' ? '#2ed573' : '#ffd23e';
    ctx.fillText(text, w / 2, h * 0.42);
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('GET READY…', w / 2, h * 0.42 + 92);
  }
  drawResults(game) {
    const { ctx, w, h } = this;
    ctx.fillStyle = 'rgba(6,24,34,0.62)';
    ctx.fillRect(0, 0, w, h);
    const pw = 560, ph = 520, px = w / 2 - pw / 2, py = h / 2 - ph / 2;
    this.panel(px, py, pw, ph, 'rgba(13,26,46,0.94)');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e'; ctx.font = '900 54px system-ui, sans-serif';
    ctx.fillText(game.player.place === 1 ? '🏆 YOU WIN!' : `FINISHED ${game.player.place}${['st', 'nd', 'rd'][game.player.place - 1] || 'th'}`, w / 2, py + 62);
    const rows = [...game.karts].sort((a, b) => a.place - b.place);
    rows.forEach((k, i) => {
      const y = py + 122 + i * 42;
      ctx.fillStyle = k.isPlayer ? 'rgba(255,210,62,0.22)' : 'rgba(255,255,255,0.06)';
      ctx.beginPath(); ctx.roundRect(px + 36, y - 19, pw - 72, 38, 12); ctx.fill();
      ctx.fillStyle = k.color;
      ctx.beginPath(); ctx.roundRect(px + 52, y - 12, 30, 24, 7); ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff'; ctx.font = '900 24px system-ui, sans-serif';
      ctx.fillText(`${k.place}.  ${k.name}`, px + 98, y + 1);
      ctx.textAlign = 'right'; ctx.font = '700 21px system-ui, sans-serif'; ctx.fillStyle = '#bfe9ff';
      ctx.fillText(k.finished ? game.formatTime(k.finishTime) : 'racing…', px + pw - 54, y + 1);
      ctx.textAlign = 'center';
    });
    ctx.fillStyle = '#ffffff'; ctx.font = '800 23px system-ui, sans-serif';
    ctx.fillText('Press R or click to race again', w / 2, py + ph - 34);
  }
  overlay(title, sub) {
    const { ctx, w, h } = this;
    ctx.fillStyle = 'rgba(6,24,34,0.55)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff'; ctx.font = '900 76px system-ui, sans-serif';
    ctx.fillText(title, w / 2, h * 0.44);
    ctx.font = '700 24px system-ui, sans-serif'; ctx.fillStyle = '#bfe9ff';
    ctx.fillText(sub, w / 2, h * 0.44 + 58);
  }
  drawBanner(text) {
    const { ctx, w, h } = this;
    ctx.textAlign = 'center';
    ctx.font = '900 58px system-ui, sans-serif';
    ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(10,40,50,0.9)';
    ctx.strokeText(text, w / 2, h * 0.3);
    ctx.fillStyle = '#ffd23e';
    ctx.fillText(text, w / 2, h * 0.3);
  }
}
