// ===== 地形：高さ場の生成・隆起と侵食・水域からの距離 =====
// 高さ場（H）だけを持つ独立した部品。物理エンジンの当たり判定は Sim 側が H から作る。
import { CFG } from './config.js';
import { clamp, sat } from './math.js';
import { DEFAULT_SETTINGS, worldGeometry } from './world-settings.js';

const BASE_WATER = 1.2;  // 初期の湖面（climate.js の baseWater と同じ値）

const SHORE = 1.10;    // 水際（u = 距離 / radius）。今の深い窪みで実際に水際になっていた位置にほぼ合わせる（面積を保つ）
const RIM = 1.75;     // 水際の外で、元の地面の高さに戻りきる位置
const SHORE_SLOPE = Math.tan(CFG.SHORE_MAX_SLOPE * Math.PI / 180);   // 水際から外へ登る坂の上限（高さ ÷ 距離）
// 湖 1 つ分の窪みを当てた高さ。h: それまでの高さ / d: 湖の中心からの距離 m / radius: 湖の半径
function lakeHeight(h, d, radius) {
  const u = d / radius;
  if (u < SHORE) {
    const x = u / SHORE;
    const bed = BASE_WATER - CFG.LAKE_DEPTH * (1 - x * x) ** 2;   // 水際で傾き 0、中央で深さ LAKE_DEPTH
    return Math.min(h, bed);
  }
  let hh = h;
  if (u < RIM && h > BASE_WATER) {
    const t = (u - SHORE) / (RIM - SHORE), s = t * t * (3 - 2 * t);   // smoothstep
    hh = BASE_WATER + (h - BASE_WATER) * s;
  }
  // 水際から外は、上限の坂（RIM より外も含む）を超えて高くしない
  return Math.min(hh, BASE_WATER + SHORE_SLOPE * (d - SHORE * radius));
}

export class Terrain {
  constructor(rng, noise, settings = DEFAULT_SETTINGS) {
    this.rng = rng;
    this.settings = settings;
    const g = worldGeometry(settings.size);
    this.S = g.size; this.N = g.grid; this.W = g.grid + 1; this.edge = g.edge; this.k = g.k;
    const W = this.W;
    this.H = new Float32Array(W * W);
    this.soil = new Uint8Array(W * W);   // 土壌の種類(0=岩場, 1=砂地, 2=肥沃, 3=泥炭)
    this.distWater = new Float32Array(W * W);
    this.hotspots = [];
    this.rivers = [];    // 川の線分（湖の中心どうしをつなぐ。{ x1, z1, x2, z2 }）
    this.generate(noise);
  }

  // 湖がない場合の高さ（湖の深さの決定に使う）
  baseHeight(x, z, nz) {
    const S = this.S;
    let h = 3 + nz(x * 0.027, z * 0.027, 4) * 5;
    for (const mtn of this.mtns) {
      const dm = Math.hypot(x - mtn.x, z - mtn.z);
      const ridge = 1 - Math.abs(nz(x * 0.04 + 50, z * 0.04, 3)) * 2;
      h += mtn.height * Math.exp(-(dm * dm) / (mtn.radius * mtn.radius)) * (0.55 + 0.55 * ridge);
    }
    const edge = Math.max(Math.abs(x), Math.abs(z)) / (S / 2);
    return h + Math.max(0, edge - 0.85) * 40;
  }

  generate(nz) {
    const rng = this.rng, cfg = this.settings, N = this.N, W = this.W, S = this.S, k0 = this.k;
    // 山（既定は 1〜3 個）：高さと裾野の広さも世界ごとにばらつく（個数を指定しても乱数は 1 回引き、消費順を保つ）
    this.mtns = [];
    const nmRand = 1 + Math.floor(rng() * 3);
    const nm = cfg.mtnCount ?? nmRand;
    for (let k = 0; k < nm; k++) {
      this.mtns.push({
        x: rng.range(18 * k0, 34 * k0) * (rng() < 0.5 ? -1 : 1),
        z: rng.range(18 * k0, 34 * k0) * (rng() < 0.5 ? -1 : 1),
        height: rng.range(14, 26) * cfg.mtnHeight,
        radius: rng.range(18, 30),
      });
    }
    // 湖（既定は 1〜3 個）：標高の低い平地に置き、水際で傾きが 0 になる遠浅の窪みにする
    this.lakes = [];
    const nlRand = 1 + Math.floor(rng() * 3);
    const nl = cfg.lakeCount ?? nlRand;
    const lakeFrac = CFG.LAKE_FRAC * cfg.lakeSize;
    for (let k = 0; k < nl; k++) {
      // 候補から標高の最も低い平地を選ぶ（既に置いた湖が半径に入る場所は避ける）
      // 面積は世界の面積（S*S）に対する割合で決める（格子の解像度によらない）
      const rExp = Math.sqrt((lakeFrac / nl) * S * S / Math.PI) / 0.85;
      let bx = 0, bz = 0, bb = Infinity, fb = Infinity, fx = 0, fz = 0;
      for (let tryK = 0; tryK < 10; tryK++) {
        const x = rng.range(-28 * k0, 28 * k0), z = rng.range(-28 * k0, 28 * k0);
        let far = true;
        for (const lk of this.lakes) {
          if (Math.hypot(x - lk.x, z - lk.z) < (lk.radius + rExp) * 0.8) far = false;
        }
        const base = this.baseHeight(x, z, nz);
        if (base < fb) { fb = base; fx = x; fz = z; }
        if (!far) continue;
        if (base < bb) { bb = base; bx = x; bz = z; }
      }
      if (!isFinite(bb)) { bb = fb; bx = fx; bz = fz; }
      const water = (lakeFrac / nl) * S * S * rng.range(0.9, 1.1);
      const radius = Math.sqrt(water / Math.PI) / 0.85;
      rng.range(2.2, 3.0);   // かつて深さの倍率に使っていた乱数（消費順を保つため呼ぶだけ）
      this.lakes.push({ x: bx, z: bz, depth: CFG.LAKE_DEPTH, radius });
    }
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const x = -S / 2 + i * S / N, z = -S / 2 + j * S / N;
      // 基本土高（山・ノイズ・端の盛り上がり）から湖の遠浅の窪みを当てる
      let h = this.baseHeight(x, z, nz);
      for (const lk of this.lakes) {
        h = lakeHeight(h, Math.hypot(x - lk.x, z - lk.z), lk.radius);
      }
      this.H[i * W + j] = h;
    }
    // 川（任意機能。CFG.RIVER が有効で湖が 2 つ以上のとき、湖どうしをつなぐ細い水路を掘る）
    if (CFG.RIVER) this.generateRivers();
    this.generateSoil(nz);
  }

  // 湖どうしをつなぐ水路。幅 1〜2 格子・底を湖面より 2 低くする
  // （隆起と侵食の 1 年あたりの合計の上限は ±0.04 × 1 年分の更新 45 回 = 1.8 なので、埋まり切らない）
  generateRivers() {
    const N = this.N, W = this.W, S = this.S;
    if (this.lakes.length < 2) return;
    const W1 = W, halfW = (S / N) * 0.98, bottom = BASE_WATER - 2;
    // 全部の湖が 1 本につながるように、湖ごとに既に置いた湖で最も近いものへ線を引く
    for (let k = 1; k < this.lakes.length; k++) {
      let near = 0, nd = Infinity;
      for (let l = 0; l < k; l++) {
        const d = Math.hypot(this.lakes[k].x - this.lakes[l].x, this.lakes[k].z - this.lakes[l].z);
        if (d < nd) { nd = d; near = l; }
      }
      const a = this.lakes[k], b = this.lakes[near];
      this.rivers.push({ x1: a.x, z1: a.z, x2: b.x, z2: b.z });
      const dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz;
      for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
        const x = -S / 2 + i * S / N, z = -S / 2 + j * S / N;
        // 線分の区間内だけを掘る（延長線上の湖の外は掘らない）
        const tt = clamp(((x - a.x) * dx + (z - a.z) * dz) / len2, 0, 1);
        const px = x - (a.x + dx * tt), pz = z - (a.z + dz * tt);
        if (px * px + pz * pz <= halfW * halfW) {
          const id = i * W1 + j;
          this.H[id] = Math.min(this.H[id], bottom);
        }
      }
    }
  }

  // 土壌(0=岩場, 1=砂地, 2=肥沃, 3=泥炭)。生成時に決める静的な格子(自己の侵食では変わらない)。
  // ノイズの場の分位数で陸地を重み（settings.soil）の比に分ける。既定は均等で、どの土壌も陸地の約 25%
  generateSoil(nz) {
    const N = this.N, W = this.W, S = this.S, W1 = W, rng = this.rng;
    const score = new Float32Array(W * W);
    const land = [];
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const id = i * W1 + j, x = -S / 2 + i * S / N, z = -S / 2 + j * S / N;
      score[id] = nz(x * 0.06 + 91, z * 0.06 - 53, 3) + 0.5 * nz(x * 0.21, z * 0.21, 2) + rng() * 0.12;
      if (this.H[id] >= BASE_WATER) land.push(id);
    }
    const s = land.map(id => score[id]).sort((a, b) => a - b);
    const q = n => s[Math.min(s.length - 1, Math.floor(s.length * n))];
    const w = this.settings.soil, tot = w[0] + w[1] + w[2] + w[3];
    const t0 = q(w[0] / tot), t1 = q((w[0] + w[1]) / tot), t2 = q((w[0] + w[1] + w[2]) / tot);
    for (let id = 0; id < W * W; id++) {
      const v = score[id];
      this.soil[id] = v < t0 ? 0 : v < t1 ? 1 : v < t2 ? 2 : 3;
    }
  }

  heightAt(x, z) {
    const N = this.N, W = this.W, S = this.S;
    const fx = clamp((x + S / 2) / S * N, 0, N - 1e-4), fz = clamp((z + S / 2) / S * N, 0, N - 1e-4);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, H = this.H;
    // 三角形分割に合わせず双線形で近似
    return (H[i * W + j] * (1 - u) + H[(i + 1) * W + j] * u) * (1 - v) + (H[i * W + j + 1] * (1 - u) + H[(i + 1) * W + j + 1] * u) * v;
  }

  // 土壌の種類(0=岩場, 1=砂地, 2=肥沃, 3=泥炭)。静的な格子を引くだけ
  soilAt(x, z) {
    const N = this.N, W = this.W, S = this.S;
    const i = clamp(Math.round((x + S / 2) / S * N), 0, N), j = clamp(Math.round((z + S / 2) / S * N), 0, N);
    return this.soil[i * W + j];
  }

  // 隆起と侵食（数秒ごと）。高さが変わったら true を返す
  // t: 現在時刻 / humidity: 湿度（雨による侵食の強さ） / log: 出来事の記録
  update(t, humidity, log) {
    const H = this.H, rng = this.rng, N = this.N, W = this.W, S = this.S, edge = this.edge;
    if (this.hotspots.length < 2 && rng() < 0.08) {
      const hs = { x: rng.range(-edge, edge), z: rng.range(-edge, edge), r: rng.range(8, 18), rate: rng.range(0.006, 0.016) * (rng() < 0.75 ? 1 : -1), until: t + CFG.YEAR * rng.range(1, 3), vx: rng.gauss() * 0.01, vz: rng.gauss() * 0.01 };
      this.hotspots.push(hs);
      log(hs.rate > 0 ? '地殻が隆起を始めた' : '大地が沈降を始めた', 'env');
    }
    this.hotspots = this.hotspots.filter(h => h.until > t);
    const D = new Float32Array(H.length);
    for (const hs of this.hotspots) {
      hs.x += hs.vx * 5; hs.z += hs.vz * 5;
      for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
        const x = -S / 2 + i * S / N, z = -S / 2 + j * S / N;
        const d2 = (x - hs.x) ** 2 + (z - hs.z) ** 2;
        if (d2 < 9 * hs.r * hs.r) D[i * W + j] += hs.rate * Math.exp(-d2 / (hs.r * hs.r));
      }
    }
    // 熱的侵食 + 雨による侵食
    const talus = 0.9, k = 0.01 + 0.03 * humidity;
    for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) {
      const id = i * W + j, h = H[id];
      for (const nb of [id + 1, id - 1, id + W, id - W]) {
        const dh = h - H[nb];
        if (dh > talus) { const m = (dh - talus) * k; D[id] -= m; D[nb] += m; }
      }
    }
    let maxd = 0;
    for (let i = 0; i < H.length; i++) { const d = clamp(D[i], -0.04, 0.04); H[i] = clamp(H[i] + d, -8, 40); maxd = Math.max(maxd, Math.abs(d)); }
    return maxd > 1e-4;
  }

  // 水域からの距離（チャンファー距離変換）
  computeMoisture(waterLevel) {
    const N = this.N, W = this.W, S = this.S;
    const H = this.H, cell = S / N, D = this.distWater;
    for (let i = 0; i < D.length; i++) D[i] = H[i] < waterLevel ? 0 : 1e9;
    const d1 = cell, d2 = cell * 1.414;
    for (let i = 0; i < W; i++) for (let j = 0; j < W; j++) {
      const id = i * W + j; let v = D[id];
      if (i > 0) { v = Math.min(v, D[id - W] + d1); if (j > 0) v = Math.min(v, D[id - W - 1] + d2); if (j < N) v = Math.min(v, D[id - W + 1] + d2); }
      if (j > 0) v = Math.min(v, D[id - 1] + d1);
      D[id] = v;
    }
    for (let i = N; i >= 0; i--) for (let j = N; j >= 0; j--) {
      const id = i * W + j; let v = D[id];
      if (i < N) { v = Math.min(v, D[id + W] + d1); if (j < N) v = Math.min(v, D[id + W + 1] + d2); if (j > 0) v = Math.min(v, D[id + W - 1] + d2); }
      if (j < N) v = Math.min(v, D[id + 1] + d1);
      D[id] = v;
    }
  }

  // 湿り気（0〜1）：水辺に近いほど、湿度が高いほど湿る
  moistureAt(x, z, climate) {
    const N = this.N, W = this.W, S = this.S;
    const i = clamp(Math.round((x + S / 2) / S * N), 0, N), j = clamp(Math.round((z + S / 2) / S * N), 0, N);
    const d = this.distWater[i * W + j];
    const h = this.H[i * W + j] - climate.water;
    return sat(0.15 + 0.5 * climate.humidity + 0.55 * Math.exp(-d / 10) - Math.max(0, h - 8) * 0.015);
  }
}
