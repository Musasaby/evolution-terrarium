// 泳ぐ速さを測る道具（ブラウザ不要・sim は変えない）
//   npm run check:swim                       … 既定 4500 ステップ・シード 1,2
//   node tools/swim-check.mjs 4500 1,2        … ステップ数とシードを指定（カンマ区切りで複数可）
//
// シードごとに Sim を進め、開始時と指定ステップ後の 2 時点で、生きている個体を配列の順に
// 等間隔で最大 30 体選んでゲノムを写し取る。世界を進め終えてから、底のない静水（水面 y = 0）で
// 60 秒の試走を泳ぐ・関節を止める（still）の 2 通りで行い、重心の水平移動 / 秒を比べる。
// 停止の値が小さければ、泳ぎの値は漂流ではなく自分の動きで進んだ分に近い。
import RAPIER from '@dimforge/rapier3d-compat';
import { Sim, CFG, cloneGenome, trialSwim } from '../src/sim/index.js';

const MAX = 30;      // 1 時点で測る個体数
const SECS = 60;     // 試走の秒数

// 連続値（速さなど）は隣り合う値を線形補間する
function pct(xs, q) {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return lo === hi ? s[lo] : s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

// 整数値（体節数）は補間しない最近順位法
function rank(xs, q) {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)];
}

// 生きている個体を配列の順に等間隔で最大 MAX 体選ぶ
function pick(list) {
  const n = Math.min(MAX, list.length);
  const out = [];
  for (let i = 0; i < n; i++) out.push(list[Math.floor(i * list.length / n)]);
  return out;
}

function snapshot(sim) {
  const live = sim.creatures.filter((c) => c.alive && !c.dead);
  return pick(live).map((c) => ({ genome: cloneGenome(c.genome), aqua: c.aqua ?? 0 }));
}

function measure(sim, snaps) {
  const swim = [], still = [], parts = [];
  for (const s of snaps) {
    const wetK = 1 - CFG.AQUA_WATER_CUT * s.aqua;
    swim.push(trialSwim(sim, s.genome, SECS, { wetK }));
    still.push(trialSwim(sim, s.genome, SECS, { still: true, wetK }));
    parts.push(s.genome.parts.length);
  }
  return { swim, still, parts };
}

function report(seed, steps, snaps, m) {
  const f = (xs, q) => pct(xs, q).toFixed(3);
  console.log(`seed ${seed} / ${steps} ステップ（${snaps.length} 体）: 泳ぎ m/秒 10/50/90% ${f(m.swim, 0.1)} / ${f(m.swim, 0.5)} / ${f(m.swim, 0.9)}・停止 ${f(m.still, 0.1)} / ${f(m.still, 0.5)} / ${f(m.still, 0.9)}・体節数 中央値 ${rank(m.parts, 0.5)}`);
}

const args = process.argv.slice(2);
const steps = +(args[0] ?? 4500);
const seeds = (args[1] ?? '1,2').split(',').map(Number).filter((v) => isFinite(v) && v > 0);
await RAPIER.init();

for (const seed of seeds) {
  const sim = new Sim(RAPIER, seed);
  const atStart = snapshot(sim);
  for (let i = 0; i < steps; i++) sim.step();
  const atEnd = snapshot(sim);
  // 2 時点分を写し取ってから測る（試走の乱数消費が世界の進行に影響しないように）
  report(seed, 0, atStart, measure(sim, atStart));
  report(seed, steps, atEnd, measure(sim, atEnd));
}
