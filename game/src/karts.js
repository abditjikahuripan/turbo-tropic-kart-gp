// Kart physics and rival AI: arcade drift handling, off-road slowdown,
// boost pads, spin-outs, shield saves and rubber-banded computer racers
// that follow the racing line, dodge bananas and use their items.
import { ROAD_HALF, nearestSample, pointAt } from './track.js';

export const RACERS = [
  { name: 'YOU', color: '#ff4757', accent: '#ffffff', helmet: '#ffd23e' },
  { name: 'MANGO', color: '#ff9f1a', accent: '#5b2d00', helmet: '#2ed573' },
  { name: 'CORAL', color: '#ff6b9d', accent: '#ffffff', helmet: '#3742fa' },
  { name: 'LAGOON', color: '#1e90ff', accent: '#dff6ff', helmet: '#ff6b81' },
  { name: 'PALM', color: '#2ed573', accent: '#064e2b', helmet: '#ffa502' },
  { name: 'SUNSET', color: '#e84118', accent: '#ffeaa7', helmet: '#00d2ff' },
  { name: 'ORCHID', color: '#a55eea', accent: '#ffffff', helmet: '#7bed9f' },
  { name: 'SANDY', color: '#eccc68', accent: '#7a4a00', helmet: '#ff4757' },
];

export function makeKart(spec, slot, isPlayer, skill) {
  return {
    ...spec, isPlayer, skill,
    x: slot.x, y: slot.y, angle: slot.angle, vx: 0, vy: 0, speed: 0,
    sampleIdx: slot.idx, frac: 0, lateral: 0, offroad: false,
    lap: 1, progress: 0, place: 8, finished: false, finishTime: 0,
    item: null, itemTimer: 0, boost: 0, spin: 0, shield: 0, drift: 0,
    driftCharge: 0, aiOffset: 0, aiThink: Math.random() * 2, wobble: Math.random() * 9,
    bestLap: 0, lapStart: 0, lastFrac: 0, checkpoint: 0,
  };
}

const MAX_SPEED = 430;

export function driveKart(kart, control, dt, track, pads, events) {
  const speed = Math.hypot(kart.vx, kart.vy);
  const forward = Math.cos(kart.angle) * kart.vx + Math.sin(kart.angle) * kart.vy;
  kart.boost = Math.max(0, kart.boost - dt);
  kart.shield = Math.max(0, kart.shield - dt);
  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.angle += dt * 11;
    kart.vx *= Math.pow(0.12, dt);
    kart.vy *= Math.pow(0.12, dt);
  } else {
    const steerAuthority = Math.min(1, Math.abs(forward) / 130);
    const drifting = control.drift && Math.abs(control.steer) > 0.25 && forward > 190;
    kart.drift = drifting ? control.steer : 0;
    kart.angle += control.steer * dt * (drifting ? 3.1 : 2.35) * steerAuthority * (forward < 0 ? -1 : 1);
    if (drifting) {
      kart.driftCharge = Math.min(1.6, kart.driftCharge + dt);
      events.onDrift(kart);
    } else if (kart.driftCharge > 0.45) {
      kart.boost = Math.max(kart.boost, kart.driftCharge > 1.05 ? 1.15 : 0.6);
      kart.driftCharge = 0;
      events.onBoost(kart, 'drift');
    } else kart.driftCharge = Math.max(0, kart.driftCharge - dt * 2);

    const topSpeed = (kart.offroad ? 215 : MAX_SPEED) + (kart.boost > 0 ? 190 : 0);
    const accel = control.throttle > 0 ? 335 : control.throttle < 0 ? 260 : 0;
    kart.vx += Math.cos(kart.angle) * accel * control.throttle * dt;
    kart.vy += Math.sin(kart.angle) * accel * control.throttle * dt;
    if (kart.boost > 0) {
      kart.vx += Math.cos(kart.angle) * 520 * dt;
      kart.vy += Math.sin(kart.angle) * 520 * dt;
      events.onBoostTrail(kart);
    }
    // Grip: bleed sideways velocity, less while drifting so the kart slides.
    const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
    const fSpeed = fx * kart.vx + fy * kart.vy;
    const latX = kart.vx - fx * fSpeed, latY = kart.vy - fy * fSpeed;
    const grip = Math.pow(drifting ? 0.55 : 0.02, dt);
    kart.vx = fx * fSpeed + latX * grip;
    kart.vy = fy * fSpeed + latY * grip;
    const drag = Math.pow(kart.offroad ? 0.32 : 0.72, dt);
    kart.vx *= drag; kart.vy *= drag;
    const now = Math.hypot(kart.vx, kart.vy);
    if (now > topSpeed) { kart.vx *= topSpeed / now; kart.vy *= topSpeed / now; }
  }
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.speed = Math.hypot(kart.vx, kart.vy);

  const near = nearestSample(track, kart.x, kart.y, kart.sampleIdx);
  kart.sampleIdx = near.idx;
  kart.lateral = near.lateral;
  kart.offroad = near.dist > ROAD_HALF + 6;
  updateProgress(kart, near.frac, events);

  for (const pad of pads) {
    if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 58 && kart.boost <= 0.05) {
      kart.boost = 0.85;
      events.onBoost(kart, 'pad');
    }
  }
}

function updateProgress(kart, frac, events) {
  const prev = kart.lastFrac;
  if (prev > 0.82 && frac < 0.18 && kart.checkpoint >= 2) {
    kart.lap++;
    kart.checkpoint = 0;
    events.onLap(kart);
  } else if (prev < 0.18 && frac > 0.82 && kart.lap > 1) {
    kart.lap--;
    kart.checkpoint = 2;
  }
  if (frac > 0.3 && frac < 0.45) kart.checkpoint = Math.max(kart.checkpoint, 1);
  if (frac > 0.62 && frac < 0.78) kart.checkpoint = Math.max(kart.checkpoint, 2);
  kart.lastFrac = frac;
  kart.frac = frac;
  kart.progress = (kart.lap - 1) + frac;
}

export function aiControl(kart, dt, track, world, playerProgress) {
  kart.aiThink -= dt;
  if (kart.aiThink <= 0) {
    kart.aiThink = 1.4 + Math.random() * 1.8;
    kart.aiOffset = (Math.random() * 2 - 1) * 52;
    if (kart.item && Math.random() < 0.75) kart.wantItem = true;
  }
  let offset = kart.aiOffset;
  for (const b of world.bananas) {
    const dx = b.x - kart.x, dy = b.y - kart.y;
    const ahead = dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle);
    if (ahead > 0 && ahead < 150 && Math.abs(dx * -Math.sin(kart.angle) + dy * Math.cos(kart.angle)) < 55) {
      offset += (kart.lateral > 0 ? -58 : 58);
    }
  }
  const look = 0.012 + Math.min(0.02, kart.speed / 22000);
  const target = pointAt(track, kart.frac + look, offset);
  const want = Math.atan2(target.y - kart.y, target.x - kart.x);
  let d = want - kart.angle;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  const rubber = Math.max(-0.06, Math.min(0.09, (playerProgress - kart.progress) * 0.35));
  const pace = kart.skill + rubber;
  return {
    steer: Math.max(-1, Math.min(1, d * 2.4)),
    throttle: Math.abs(d) > 1.15 ? 0.25 : pace,
    drift: Math.abs(d) > 0.62 && kart.speed > 260,
  };
}

export function collideKarts(karts, events) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 52) {
        const push = (52 - d) / 2, ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        const bump = 46;
        a.vx -= ux * bump; a.vy -= uy * bump;
        b.vx += ux * bump; b.vy += uy * bump;
        if (a.isPlayer || b.isPlayer) events.onBump();
      }
    }
  }
}
