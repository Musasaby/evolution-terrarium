// 湖の形の確認（計画時の一時スクリプト。T6 で正式に入れる）
//   node tools/lake-shape-check.mjs <シード,...>
// 世界を作った直後の地形について、水面（1.2 m）より低い格子の割合・最も低い地面・水際の最大勾配と、
// 湖ごとの岸の坂（36 方向それぞれで水際から外へ 8 m の範囲の 2 m 区間の平均勾配の最大）を出す
import RAPIER from '@dimforge/rapier3d-compat';
import { Sim } from '../src/sim/index.js';

await RAPIER.init();
const seeds = (process.argv[2] ?? '1,2').split(',').map(Number);
const WL = 1.2;
for (const seed of seeds) {
  const sim = new Sim(RAPIER, seed);
  const t = sim.terrain, H = t.H, W = t.W, N = t.N, cell = t.S / N;
  let wet = 0, min = Infinity, maxSlope = 0;
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const h = H[i * W + j];
    if (h < WL) wet++;
    min = Math.min(min, h);
    if (i < N && j < N && Math.abs(h - WL) < 1) {
      const gx = (H[(i + 1) * W + j] - h) / cell, gz = (H[i * W + j + 1] - h) / cell;
      maxSlope = Math.max(maxSlope, Math.atan(Math.hypot(gx, gz)) * 180 / Math.PI);
    }
  }
  console.log(`seed ${seed}: 湖 ${t.lakes.length} 個・水面より低い格子 ${(wet / (W * W) * 100).toFixed(1)}%・最も低い地面 ${min.toFixed(1)} m・水際の最大勾配 ${maxSlope.toFixed(0)}°`);
  // 湖ごとの岸の坂：中心から 36 方向へ 0.25 m 刻みで進み、最初に水面以上になった点を水際とする。
  // そこから外へ 8 m の範囲で 0.5 m ずつずらした 2 m 区間の平均勾配の最大を、その方向の坂とする。
  const DIRS = 36;
  t.lakes.forEach((lk, li) => {
    const slopes = [];
    for (let a = 0; a < DIRS; a++) {
      const ang = (a + 0.5) / DIRS * Math.PI * 2;
      const dx = Math.cos(ang), dz = Math.sin(ang);
      let ds = -1;
      const dMax = lk.radius * 3;
      for (let d = 0.25; d <= dMax; d += 0.25) {
        if (sim.heightAt(lk.x + dx * d, lk.z + dz * d) >= WL) { ds = d; break; }
      }
      if (ds < 0) continue;   // 水際が見つからない方向は割合の分母から外す
      let maxS = 0;
      for (let off = 0; off + 2 <= 8 + 1e-9; off += 0.5) {
        const h1 = sim.heightAt(lk.x + dx * (ds + off), lk.z + dz * (ds + off));
        const h2 = sim.heightAt(lk.x + dx * (ds + off + 2), lk.z + dz * (ds + off + 2));
        maxS = Math.max(maxS, Math.atan2(h2 - h1, 2) * 180 / Math.PI);
      }
      slopes.push(maxS);
    }
    const p40 = slopes.length ? slopes.filter(s => s >= 40).length / slopes.length * 100 : 0;
    const p55 = slopes.length ? slopes.filter(s => s >= 55).length / slopes.length * 100 : 0;
    const mx = slopes.length ? Math.max(...slopes) : 0;
    console.log(`  湖${li + 1}: 40° 以上 ${p40.toFixed(1)}%・55° 以上 ${p55.toFixed(1)}%・最大 ${mx.toFixed(0)}°`);
  });
}
