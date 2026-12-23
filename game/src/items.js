// Comeback items: sunrise boost, triple sunrise, banana peel, homing coral orb and
// a bubble shield. Leaders draw weaker items, tail-enders draw stronger ones.
export const ITEM_INFO = {
  boost: { label: 'SUNRISE BOOST', color: '#ff8a2a', icon: '»' },
  triple: { label: 'TRIPLE SUNRISE', color: '#e63946', icon: '»»' },
  banana: { label: 'BANANA', color: '#ffe45e', icon: '◠' },
  orb: { label: 'CORAL ORB', color: '#ff5a8f', icon: '●' },
  shield: { label: 'BUBBLE SHIELD', color: '#59c2ff', icon: '◎' },
};

export function rollItem(place, total, rand) {
  const back = total <= 1 ? 0 : (place - 1) / (total - 1);
  const table = [
    ['banana', 0.34 - back * 0.22],
    ['boost', 0.30],
    ['shield', 0.16],
    ['orb', 0.10 + back * 0.14],
    ['triple', 0.04 + back * 0.24],
  ];
  let r = rand();
  for (const [name, w] of table) { if (r < w) return name; r -= w; }
  return 'boost';
}

export class ItemWorld {
  constructor(boxes) {
    this.boxes = boxes.map((b) => ({ ...b, active: true, timer: 0 }));
    this.bananas = [];
    this.orbs = [];
  }
  reset() {
    for (const b of this.boxes) { b.active = true; b.timer = 0; }
    this.bananas.length = 0;
    this.orbs.length = 0;
  }
  update(dt, karts, events) {
    for (const b of this.boxes) {
      if (!b.active) { b.timer -= dt; if (b.timer <= 0) b.active = true; continue; }
      for (const k of karts) {
        if (k.finished || k.item) continue;
        if (Math.hypot(k.x - b.x, k.y - b.y) < 46) {
          b.active = false; b.timer = 6;
          events.onPickup(k);
          break;
        }
      }
    }
    for (let i = this.bananas.length - 1; i >= 0; i--) {
      const b = this.bananas[i];
      b.age += dt;
      for (const k of karts) {
        if (k === b.owner && b.age < 1.2) continue;
        if (Math.hypot(k.x - b.x, k.y - b.y) < 34) {
          this.bananas.splice(i, 1);
          events.onHit(k, 'banana');
          break;
        }
      }
    }
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.life -= dt;
      const target = o.target;
      if (target && !target.finished) {
        const want = Math.atan2(target.y - o.y, target.x - o.x);
        let d = want - o.angle;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        o.angle += Math.max(-2.6 * dt, Math.min(2.6 * dt, d));
      }
      o.x += Math.cos(o.angle) * 560 * dt;
      o.y += Math.sin(o.angle) * 560 * dt;
      let dead = o.life <= 0;
      for (const k of karts) {
        if (k === o.owner && o.life > 7.4) continue;
        if (Math.hypot(k.x - o.x, k.y - o.y) < 36) {
          events.onHit(k, 'orb');
          dead = true;
          break;
        }
      }
      if (dead) this.orbs.splice(i, 1);
    }
  }
  dropBanana(kart) {
    this.bananas.push({
      x: kart.x - Math.cos(kart.angle) * 52,
      y: kart.y - Math.sin(kart.angle) * 52,
      owner: kart, age: 0,
    });
  }
  launchOrb(kart, karts) {
    const ahead = karts
      .filter((k) => k !== kart && !k.finished && k.progress > kart.progress)
      .sort((a, b) => a.progress - b.progress)[0] || null;
    this.orbs.push({
      x: kart.x + Math.cos(kart.angle) * 52,
      y: kart.y + Math.sin(kart.angle) * 52,
      angle: kart.angle, owner: kart, target: ahead, life: 8,
    });
  }
}
