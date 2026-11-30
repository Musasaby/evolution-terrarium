// ===== 水の中の力：浮力（水面より下の体節を持ち上げる）と抵抗 =====
import { CFG } from './config.js';
import { qRot } from './math.js';

const G = 9.81;
const AXIS = { x: 0, y: 1, z: 0 }; // 体節の長軸（カプセルの向き）

// 体節の浸かった割合（0〜1）。中心の高さ y・半径 r の球として近似する
export function submerged(y, r, wl) { return Math.min(1, Math.max(0, (wl - (y - r)) / (2 * r))); }

// 水面 wl より下の体節に、浮力（体節の質量 × G × BUOYANCY × 浸かった割合）と
// 向きで変わる抵抗（長軸に沿う動きは小さく、横切る動きは大きく抑える）を力でかける。物理ステップの前に毎ステップ呼ぶ
// wetK: 長軸に沿う抵抗の倍率（1 − AQUA_WATER_CUT × aqua）。横切る抵抗には掛けない。省略時は 1（祖先の試走）
// c.masses（体節ごとの質量）と c.pos・c.rot（姿勢の写し）を使う。戻り値は中心が水面より下の体節の数
export function applyWater(c, wl, wetK = 1) {
  let sub = 0;
  for (let i = 0; i < c.bodies.length; i++) {
    const b = c.bodies[i], P = c.pos[i];
    b.resetForces(false);
    if (P.y < wl) sub++;
    const s = submerged(P.y, c.genome.parts[i].r, wl);
    if (s <= 0) continue;
    const m = c.masses[i] * s, v = b.linvel(), a = qRot(c.rot[i], AXIS);
    const vp = v.x * a.x + v.y * a.y + v.z * a.z, px = vp * a.x, py = vp * a.y, pz = vp * a.z;
    const kPar = CFG.WATER_DRAG_PAR * wetK, kPerp = CFG.WATER_DRAG_PERP;
    b.addForce({
      x: -m * (kPar * px + kPerp * (v.x - px)),
      y: -m * (kPar * py + kPerp * (v.y - py)) + c.masses[i] * G * CFG.BUOYANCY * s,
      z: -m * (kPar * pz + kPerp * (v.z - pz)),
    }, true);
  }
  return sub;
}
