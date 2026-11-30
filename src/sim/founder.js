// ===== 祖先の用意：平地での試走による短い事前進化 =====
// 本番の世界とは別の小さな物理世界をつくって試走させる。sim からは R・rng・個体の雛形づくりだけを使う。
import { CFG } from './config.js';
import { qRot, qAxis, clamp } from './math.js';
import { randomGenome, cloneGenome, mutate, genomeStats } from './genetics.js';
import { buildBody, readPose, readJointAngles, driveMotors, clampVel, travelDir } from './body.js';
import { think } from './brain.js';
import { makeCreatureState } from './creatures.js';
import { applyWater } from './water.js';

function trialWorld(R, half) {
  const w = new R.World({ x: 0, y: -9.81, z: 0 }); w.timestep = CFG.DT;
  w.createCollider(R.ColliderDesc.cuboid(half, 0.5, half).setTranslation(0, -0.5, 0).setFriction(CFG.GROUND_FRICTION));
  return w;
}
// 試走用の個体（ID は消費しない）
// yaw は関数で受け取る（乱数を引く順番を「個体の雛形 → 向き」に保つため）
function trialCreature(sim, w, genome, yaw, lift = 0, group = null) {
  const c = makeCreatureState(sim, genome, {});
  sim.nextCreatureId--;
  Object.assign(c, buildBody(sim.R, w, genome, 0, 0, () => 0, yaw(), lift, group));
  return c;
}
function tick(c, w) {
  readPose(c);
  readJointAngles(c);
  think(c, CFG.DT);
  driveMotors(c);
  w.step();
  clampVel(c);
}

// 底のない静水(水面 y = 0)での試走。落ち着くまで 2 秒待ち、その後 secs 秒の重心の水平移動 / 秒を返す
// still: 関節を動かさない(漂流を測る)。wetK: applyWater に渡す倍率
export function trialSwim(sim, genome, secs = 6, { still = false, wetK = 1 } = {}) {
  const w = new sim.R.World({ x: 0, y: -9.81, z: 0 }); w.timestep = CFG.DT;
  const c = trialCreature(sim, w, genome, () => 0, 0, 1);   // group 1: 自分の体節どうしをぶつけない(本番と同じ)
  c.masses = c.bodies.map((b) => b.mass());
  c.energy = c.maxE * 0.6;
  c.sense = { ps: 0, pc: 1, pp: 0.5, cs: 0, cc: 0, cp: 0, kin: 1, size: 0, waterAhead: 1, slope: 0, temp: 0, up: 1, ls: 0, lc: 0 };
  const centroid = () => {
    let x = 0, z = 0, m = 0;
    for (let i = 0; i < c.bodies.length; i++) {
      const p = c.bodies[i].translation(), wgt = c.masses[i];
      x += p.x * wgt; z += p.z * wgt; m += wgt;
    }
    return m > 0 ? { x: x / m, z: z / m } : { x: 0, z: 0 };
  };
  const settle = Math.round(2 / CFG.DT);
  const n = Math.round(secs / CFG.DT);
  let p0 = null;
  for (let i = 0; i < settle + n; i++) {
    readPose(c);
    if (i === settle) p0 = centroid();
    if (!still) { readJointAngles(c); think(c, CFG.DT); driveMotors(c); }
    applyWater(c, 0, wetK);
    w.step();
    clampVel(c);
  }
  const p1 = centroid();
  const d = p0 ? Math.hypot(p1.x - p0.x, p1.z - p0.z) / secs : 0;
  w.free();
  return isFinite(d) ? d : 0;
}

// 平地での試走距離
export function trialDistance(sim, genome, secs = 8) {
  const rng = sim.rng;
  const w = trialWorld(sim.R, 50);
  const c = trialCreature(sim, w, genome, () => 0);
  const rs = () => rng.range(-1, 1);
  c.sense = { ps: rs(), pc: rs(), pp: rng(), cs: rs(), cc: rs(), cp: rng() * 0.5, kin: rs(), size: rs() * 0.5, waterAhead: 0, slope: 0, temp: rs() * 0.5, up: 0, ls: 0, lc: 0 };
  c.energy = c.maxE * 0.5;
  const n = secs / CFG.DT;
  let p0 = null;
  for (let i = 0; i < n; i++) {
    tick(c, w);
    if (i === 40) p0 = c.bodies[0].translation();
  }
  const p1 = c.bodies[0].translation();
  const d = Math.hypot(p1.x - p0.x, p1.z - p0.z);
  const bad = !isFinite(d) || p1.y > 5;
  w.free();
  return bad ? 0 : d;
}

// 坂と浅瀬の試走
const RAMP_X = 1, RAMP_DEG = 15, RAMP_L = 20, TRIAL_WL = 0.5;
const RAMP_A = RAMP_DEG * Math.PI / 180;
const rampH = (x) => x <= RAMP_X ? 0 : Math.min((x - RAMP_X) * Math.tan(RAMP_A), RAMP_L * Math.sin(RAMP_A));
function climbWorld(R) {
  const w = trialWorld(R, 50);
  // 厚さ 1 m の板を RAMP_A だけ傾けて置く。上面が (RAMP_X, 0) から始まるように中心を決める
  const cx = RAMP_X + Math.cos(RAMP_A) * RAMP_L / 2 + Math.sin(RAMP_A) * 0.5;
  const cy = Math.sin(RAMP_A) * RAMP_L / 2 - Math.cos(RAMP_A) * 0.5;
  w.createCollider(R.ColliderDesc.cuboid(RAMP_L / 2, 0.5, 10).setTranslation(cx, cy, 0)
    .setRotation(qAxis({ x: 0, y: 0, z: 1 }, RAMP_A)).setFriction(CFG.GROUND_FRICTION));
  return w;
}
// 浅瀬から坂を登る試走。根の体節が最も遠くまで進んだ所の坂の高さ rampH(x)（m）を返す
export function trialClimb(sim, genome, secs = 4) {
  const rng = sim.rng;
  const w = climbWorld(sim.R);
  const c = trialCreature(sim, w, genome, () => rng.range(-0.5, 0.5));
  c.masses = c.bodies.map((b) => b.mass());
  readPose(c);
  c.energy = c.maxE * 0.5;
  const s = c.sense = { ps: 0, pc: 0, pp: 0, cs: 0, cc: 0, cp: 0, kin: 1, size: 0, waterAhead: 0, slope: 0, temp: 0, up: 0, ls: 0, lc: 0 };
  const tx = RAMP_X + RAMP_L * Math.cos(RAMP_A), tz = 0;
  let best = 0;
  for (let i = 0; i < secs / CFG.DT; i++) {
    if (i % 4 === 0) {
      const pos = c.bodies[0].translation(), q = c.bodies[0].rotation(), f = travelDir(c, q);
      const ax = pos.x + f.x * 2.5;
      s.waterAhead = rampH(ax) < TRIAL_WL ? 1 : 0;
      s.slope = clamp((rampH(ax) - rampH(pos.x)) / 2.5, -1, 1);
      const fx = f.x, fz = f.z;
      const dx = tx - pos.x, dz = tz - pos.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
      s.ps = fx * uz - fz * ux; s.pc = fx * ux + fz * uz; s.pp = Math.max(0.05, 1 - l / CFG.SENSE_R);
      s.up = qRot(q, { x: 0, y: 0, z: 1 }).y;
    }
    applyWater(c, TRIAL_WL);
    tick(c, w);
    const x = c.bodies[0].translation().x;
    if (isFinite(x)) best = Math.max(best, rampH(x));
  }
  w.free();
  return best;
}

// 平地での試走：感覚で示した目標方向へどれだけ近づけるか
export function trialSteer(sim, genome, phases = 4, secs = 3.5) {
  const rng = sim.rng;
  const w = trialWorld(sim.R, 80);
  const c = trialCreature(sim, w, genome, () => rng() * 6.28);
  c.energy = c.maxE * 0.6;
  const s = c.sense = { ps: 0, pc: 0, pp: 0, cs: 0, cc: 0, cp: 0, kin: 1, size: 0, waterAhead: 0, slope: 0, temp: 0, up: 0, ls: 0, lc: 0 };
  let score = 0;
  const settle = 30;
  for (let i = 0; i < settle; i++) tick(c, w);
  for (let ph = 0; ph < phases; ph++) {
    const p0 = c.bodies[0].translation();
    const a = rng() * Math.PI * 2;
    const tx = p0.x + Math.cos(a) * 12, tz = p0.z + Math.sin(a) * 12;
    for (let i = 0; i < secs / CFG.DT; i++) {
      if (i % 4 === 0) {
        const pos = c.bodies[0].translation(), q = c.bodies[0].rotation();
        const hd = travelDir(c, q), fx = hd.x, fz = hd.z;
        const dx = tx - pos.x, dz = tz - pos.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
        // 目標を「食べ物」として感じさせる
        s.ps = fx * uz - fz * ux; s.pc = fx * ux + fz * uz; s.pp = Math.max(0.05, 1 - l / CFG.SENSE_R);
        s.cs = 0; s.cc = 0; s.cp = 0;
        s.up = qRot(q, { x: 0, y: 0, z: 1 }).y;
      }
      tick(c, w);
    }
    const p1 = c.bodies[0].translation();
    const d0 = Math.hypot(tx - p0.x, tz - p0.z), d1 = Math.hypot(tx - p1.x, tz - p1.z);
    if (!isFinite(d1)) { score = -99; break; }
    score += d0 - d1;
  }
  w.free();
  return score;
}

// 祖先は「平地をどれだけ進めるか」で短い事前進化をさせて用意する
export function evolvedFounder(sim, pop = CFG.FOUNDER_POP, gens = CFG.FOUNDER_GENS) {
  const rng = sim.rng;
  // 体の大きさあたりの前進距離で評価する
  const CLIMB_W = 1;
  const score = (g) => trialDistance(sim, g, 4) / (0.6 + Math.sqrt(genomeStats(g).vol)) + CLIMB_W * trialClimb(sim, g, 4) + CFG.SWIM_W * trialSwim(sim, g, 6);
  let cands = [];
  for (let i = 0; i < pop; i++) { const g = randomGenome(rng); cands.push({ g, f: score(g) }); }
  for (let gen = 1; gen < gens; gen++) {
    cands.sort((x, y) => y.f - x.f);
    const elite = cands.slice(0, 3);
    cands = elite.slice();
    while (cands.length < pop) {
      const p = rng.pick(elite), g = cloneGenome(p.g);
      g.marks = p.g.marks.slice();
      mutate(g, rng, 2);
      cands.push({ g, f: score(g) });
    }
  }
  cands.sort((x, y) => y.f - x.f);
  // 走性の向き（右に曲がるか左に曲がるか）は体のつくり次第なので、試して合う向きを選ぶ
  const g = cands[0].g;
  let bestT = 0, bestS = -Infinity;
  for (const tx of [-2, 0, 2]) { g.taxis = tx; const sc = trialSteer(sim, g, 4, 4) + trialSteer(sim, g, 4, 4); if (sc > bestS) { bestS = sc; bestT = tx; } }
  g.taxis = bestT + rng.gauss() * 0.3;
  return g;
}
