// ===== 植物種の定義 =====
// temp: 最適気温範囲, moist: 最適湿度範囲, maxE: 最大エネルギー
// hh: 高さの半分, col: 当たり判定の半径, soft: 踏み込んで食べられる(センサー), wet: 水辺に生える
// soil: 土壌ごとの係数(0=岩場, 1=砂地, 2=肥沃, 3=泥炭)。適性に掛かる
// minAlt: 湖面(基準)からこの高さ(m)以上にしか生えない
// float: [最小, 最大] の水深(m)の水面に浮かんで生える
export const PLANT_SPECIES = [
  { name: '草',     temp: [4, 30],   moist: [0.3, 0.85], maxE: 32,  grow: 1.4, spread: 4,  rate: 0.10, life: 160, col: 0.9, hh: 0.35, soft: true, soil: [0.9, 1.0, 1.05, 0.95] },
  { name: '花',     temp: [10, 28],  moist: [0.4, 0.8],  maxE: 22,  grow: 0.8, spread: 6,  rate: 0.08, life: 120, col: 0.55,  hh: 0.3, soft: true, soil: [0.85, 1.0, 1.15, 0.85] },
  { name: '葦',     temp: [8, 34],   moist: [0.82, 1.0], maxE: 30,  grow: 0.55, spread: 3,  rate: 0.09, life: 200, col: 0.6, hh: 0.9, wet: true, soft: true, soil: [0.55, 0.5, 0.85, 1.25] },
  { name: '低木',   temp: [0, 30],   moist: [0.35, 0.8], maxE: 60,  grow: 0.5, spread: 5,  rate: 0.04, life: 400, col: 0.6,  hh: 0.5, soil: [0.95, 0.9, 1.15, 0.85] },
  { name: '広葉樹', temp: [8, 27],   moist: [0.55, 1.0], maxE: 160, grow: 0.25,spread: 7,  rate: 0.025,life: 900, col: 0.45, hh: 1.6, soil: [0.8, 0.8, 1.2, 1.05] },
  { name: '針葉樹', temp: [-8, 16],  moist: [0.3, 0.9],  maxE: 140, grow: 0.22,spread: 7,  rate: 0.025,life: 900, col: 0.4,  hh: 1.6, soil: [1.2, 0.85, 1.0, 0.9] },
  { name: 'サボテン',temp: [18, 45], moist: [0.0, 0.3],  maxE: 80,  grow: 0.3, spread: 6,  rate: 0.03, life: 600, col: 0.4,  hh: 0.9, soil: [1.0, 1.2, 0.7, 0.4] },
  { name: '苔',     temp: [-15, 12], moist: [0.3, 1.0],  maxE: 16,  grow: 1.4, spread: 4,  rate: 0.10, life: 140, col: 0.9,  hh: 0.12, soft: true, soil: [1.0, 0.65, 0.9, 1.2] },
  { name: '高山草', temp: [-12, 14], moist: [0.2, 0.9],  maxE: 40,  grow: 1.5, spread: 4,  rate: 0.10, life: 160, col: 0.9,  hh: 0.2, soft: true, minAlt: 7, soil: [1.1, 0.9, 1.0, 1.0] },
  { name: '浮草', temp: [6, 32], moist: [0.6, 1.0], maxE: 40, grow: 1.2, spread: 4, rate: 0.10, life: 150, col: 0.8, hh: 0.08, soft: true, float: [0.4, 8], soil: [1, 1, 1, 1] },
];

// 値 v が範囲 [a, b] にどれだけ合うか（範囲内で 1、外れるほどガウス的に減る）
export const fit = (v, [a, b], soft) => v >= a && v <= b ? 1 : Math.exp(-(((v < a ? a - v : v - b) / soft) ** 2));
