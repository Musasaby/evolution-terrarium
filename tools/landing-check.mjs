// 入水した個体が上陸できない理由を測る道具（ブラウザ不要・sim は変えない）
//   node tools/landing-check.mjs 9000 1,2      … ステップ数とシードを指定（カンマ区切りで複数可）
//   node tools/landing-check.mjs 9000 1 --settings climate:cold  … 世界の設定（テンプレート ID か JSON）を指定
//
// 約 1 シム秒（30 ステップ）ごとに生きている個体の位置を調べ、入水 1 回ずつを
// 入水から上陸・死亡・計測の終わりまで追って、次を数える。
// ・状態: 地面の高さ g と根の体節（c.pos[0]）の高さ y から決める。g が水面 - 0.2 m より低く
//         y が水面 + 0.3 m より下なら「水中」、g が水面以上なら「陸」。どちらでもない水際の帯では
//         前のサンプルの状態を保つ（水面は sim.climate.water）
// ・入水 / 上陸: 陸→水中（入水）、水中→陸（上陸）に変わった回数。前回の位置を今の水面で
//         判定し直しても同じ状態になるなら、水位の変化による切り替わりとして数えない
// ・陸までの距離: 8 方向それぞれに 0.5 m 刻みで 30 m まで進み、sim.isWater が偽になった最初の
//         距離の最小値。30 m までに陸が無ければ 30。陸の方向はその最小の距離を与えた方向の単位ベクトル
// ・回の結果: 入水から上陸までを「上陸」、入水から死亡を観測するまでを「死亡」、
//         計測の終わりまで水中だった回を「終了時に水中」。死亡は c.dead を観測したときで、
//         死因 c.cause も数える。水位の変化で水中→陸に変わった回は、その時点で回を閉じ、
//         上陸・死亡・終了時に水中のどれにも入れず「水位の変化で中断」として回数だけを数える
//         （上陸・死亡の統計には含めない）
// ・入水時の陸までの距離 / 回の中での陸までの距離の最大: 入水したサンプル / 回の全サンプルの値
// ・水中の速さ: サンプルごとに 1 サンプル前からの水平の移動量 / 経過時間（m/秒）。回ごとにその中央値
// ・陸への向き: サンプルごとの移動の向きと陸の方向の内積（移動量 0.05 m 未満のサンプルは除く）の平均
// ・岸に着いた: 陸までの距離が 2 m 以下のサンプルが 1 つでもある回
// ・岸の坂: 岸に着いたサンプルで、陸の点の地面の高さと今の地面の高さの差を陸までの距離で割った値の
//         逆正接（度）。その回での最大を記録する
// ・入水時のエネルギーの割合 / 水棲度 / 体節数: 入水したサンプルの c.energy / c.maxE・c.aqua・c.nParts
//
// 状態の決め方（classify）と、水位の変化による切り替わりを入水・上陸に数えない扱いは
// tools/environment-check.mjs の同じ名前の関数と処理を写して使う。
import { extractSettings } from './settings-arg.mjs';

const SAMPLE = 30; // 調べる間隔（ステップ。約 1 シム秒）

// 連続値（速さなど）は隣り合う値を線形補間する
function pct(xs, q) {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return lo === hi ? s[lo] : s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

// 整数値（体節数など）は補間しない最近順位法。必ず元の値のどれかを返す
function rank(xs, q) {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)];
}

// 地面の高さ g と根の体節の高さ y、水面 wl から状態を決める。水際の帯では null（前の状態を保つ）
function classify(g, y, wl) {
  if (g < wl - 0.2 && y < wl + 0.3) return 'wet';
  if (g >= wl) return 'dry';
  return null;
}

// 8 方向に 0.5 m 刻みで 30 m まで進み、最初に陸になった距離の最小値と、その方向の単位ベクトル。
// 30 m までに陸が無ければ距離 30（方向は最初の 8 方向）
function landDist(sim, x, z) {
  let best = Infinity, bx = 1, bz = 0;
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4, dx = Math.cos(a), dz = Math.sin(a);
    for (let i = 1; i <= 60; i++) {
      const d = i * 0.5;
      if (!sim.isWater(x + dx * d, z + dz * d)) { if (d < best) { best = d; bx = dx; bz = dz; } break; }
    }
  }
  if (!Number.isFinite(best)) return { dist: 30, dx: bx, dz: bz };
  return { dist: best, dx: bx, dz: bz };
}

// 陸の点の地面の高さと今の地面の高さの差 / 陸までの距離 の逆正接（度）
function slopeDeg(gLand, gNow, dist) {
  return Math.atan2(gLand - gNow, dist) * 180 / Math.PI;
}

async function runSeed(RAPIER, Sim, steps, seed, settings) {
  const sim = new Sim(RAPIER, seed, { settings });
  const st = new Map(); // 個体 id → { state, x, z, y, done }
  const open = new Map(); // 個体 id → 入水中の回
  const runs = []; // 終わった回
  let entries = 0, exits = 0, levelSwitches = 0;

  const finish = (run, outcome) => {
    const speed = run.speeds.length ? pct(run.speeds, 0.5) : 0;
    const dir = run.dirs.length ? run.dirs.reduce((a, b) => a + b, 0) / run.dirs.length : null;
    runs.push({
      outcome, speed, dir,
      entryDist: run.entryDist, maxDist: run.maxDist,
      energyFrac: run.energyFrac, aqua: run.aqua, nParts: run.nParts,
      reached: run.reached, maxSlope: run.reached ? run.maxSlope : null,
      cause: run.cause,
    });
  };

  const enter = (c, p, g, t) => {
    const ld = landDist(sim, p.x, p.z);
    const run = {
      entryDist: ld.dist, maxDist: ld.dist,
      energyFrac: c.maxE ? c.energy / c.maxE : 0,
      aqua: c.aqua ?? 0, nParts: c.nParts,
      speeds: [], dirs: [], reached: false, maxSlope: -Infinity,
      lastX: p.x, lastZ: p.z, lastT: t, cause: undefined,
    };
    if (ld.dist <= 2) {
      run.reached = true;
      const gLand = sim.heightAt(p.x + ld.dx * ld.dist, p.z + ld.dz * ld.dist);
      run.maxSlope = Math.max(run.maxSlope, slopeDeg(gLand, g, ld.dist));
    }
    open.set(c.id, run);
    entries++;
  };

  const sample = (run, p, g, t) => {
    const ld = landDist(sim, p.x, p.z);
    if (ld.dist > run.maxDist) run.maxDist = ld.dist;
    const dx = p.x - run.lastX, dz = p.z - run.lastZ;
    const mv = Math.hypot(dx, dz), dt = t - run.lastT;
    if (dt > 0) run.speeds.push(mv / dt);
    if (mv >= 0.05) {
      const ux = dx / mv, uz = dz / mv;
      run.dirs.push(ux * ld.dx + uz * ld.dz);
    }
    if (ld.dist <= 2) {
      run.reached = true;
      const gLand = sim.heightAt(p.x + ld.dx * ld.dist, p.z + ld.dz * ld.dist);
      const sl = slopeDeg(gLand, g, ld.dist);
      if (sl > run.maxSlope) run.maxSlope = sl;
    }
    run.lastX = p.x; run.lastZ = p.z; run.lastT = t;
  };

  for (let s = 1; s <= steps; s++) {
    sim.step();
    if (s % SAMPLE) continue;
    const wl = sim.climate.water;
    for (const c of sim.creatures) {
      if (!c.alive) continue;
      const p = c.pos[0], e = st.get(c.id);
      if (c.dead) {
        if (e && !e.done) {
          e.done = true;
          const run = open.get(c.id);
          if (run) { run.cause = c.cause; finish(run, 'dead'); open.delete(c.id); }
        }
        continue;
      }
      const g = sim.heightAt(p.x, p.z);
      const next = classify(g, p.y, wl) ?? e?.state;
      let justEntered = false;
      if (!e) {
        const state = next ?? 'dry';
        st.set(c.id, { state, x: p.x, z: p.z, y: p.y, done: false });
      } else {
        if (next !== e.state) {
          // 前回の位置を今の水面で判定し直す。同じ状態になるなら水位の変化による切り替わり
          if (classify(sim.heightAt(e.x, e.z), e.y, wl) === next) {
            levelSwitches++;
            // 水位の変化で水中→陸になった回は、その時点で回を閉じる（上陸には数えない）
            if (next === 'dry') {
              const run = open.get(c.id);
              if (run) { finish(run, 'interrupted'); open.delete(c.id); }
            }
          }
          else if (next === 'wet') { enter(c, p, g, sim.t); justEntered = true; }
          else {
            exits++;
            const run = open.get(c.id);
            if (run) { finish(run, 'landed'); open.delete(c.id); }
          }
          e.state = next;
        }
        e.x = p.x; e.z = p.z; e.y = p.y;
      }
      if (!justEntered && e?.state === 'wet') {
        const run = open.get(c.id);
        if (run) sample(run, p, g, sim.t);
      }
    }
  }

  // 計測の終わりまで水中だった回
  for (const run of open.values()) finish(run, 'end');
  open.clear();

  return { seed, steps, entries, runs };
}

function fmt1(v) { return (Math.round(v * 10) / 10).toFixed(1); }
function fmt2(v) { return (Math.round(v * 100) / 100).toFixed(2); }

function summarize(rs) {
  const reachedRuns = rs.filter((r) => r.reached);
  const dirs = rs.map((r) => r.dir).filter((d) => d !== null);
  return {
    entryDist: pct(rs.map((r) => r.entryDist), 0.5),
    maxDist: pct(rs.map((r) => r.maxDist), 0.5),
    speed: pct(rs.map((r) => r.speed), 0.5),
    dir: dirs.length ? dirs.reduce((a, b) => a + b, 0) / dirs.length : 0,
    reachedRate: rs.length ? reachedRuns.length / rs.length : 0,
    slope: pct(reachedRuns.map((r) => r.maxSlope), 0.5),
    energy: pct(rs.map((r) => r.energyFrac), 0.5),
    aqua: pct(rs.map((r) => r.aqua), 0.5),
    parts: rank(rs.map((r) => r.nParts), 0.5),
  };
}

function countBy(runs, key) {
  const m = new Map();
  for (const r of runs) m.set(r[key], (m.get(r[key]) ?? 0) + 1);
  return m;
}

function fmtCounts(m) {
  if (m.size === 0) return 'なし';
  return [...m.entries()].map(([k, v]) => `${k} ${v}`).join('・');
}

function printStats(label, rs) {
  const a = summarize(rs);
  console.log(`  ${label}: 入水時の陸までの距離 中央値 ${fmt2(a.entryDist)} m・陸までの距離の最大 中央値 ${fmt2(a.maxDist)} m・水中の速さ 中央値 ${fmt2(a.speed)} m/秒・陸への向き ${fmt2(a.dir)}・岸に着いた ${fmt1(a.reachedRate * 100)}%・岸の坂 中央値 ${fmt1(a.slope)}°・入水時のエネルギーの割合 中央値 ${fmt2(a.energy)}・水棲度 中央値 ${fmt2(a.aqua)}・体節数 中央値 ${a.parts}`);
}

function printRuns(runs, entries) {
  const outcomes = countBy(runs, 'outcome');
  const landed = outcomes.get('landed') ?? 0;
  const dead = runs.filter((r) => r.outcome === 'dead');
  const deadN = outcomes.get('dead') ?? 0;
  const endN = outcomes.get('end') ?? 0;
  const interrupted = outcomes.get('interrupted') ?? 0;
  console.log(`  入水 ${entries}`);
  console.log(`  結果: 上陸 ${landed}・死亡 ${deadN}・終了時に水中 ${endN}`);
  console.log(`  水位の変化で中断 ${interrupted}`);
  console.log(`  死因: ${fmtCounts(countBy(dead, 'cause'))}`);
  printStats('上陸', runs.filter((r) => r.outcome === 'landed'));
  printStats('死亡', dead);
}

async function main() {
  const { args, settings, text: settingsText } = extractSettings(process.argv.slice(2));
  const steps = +(args[0] ?? 9000);
  const seeds = (args[1] ?? '1,2').split(',').map(Number).filter(Number.isFinite);

  const { default: RAPIER } = await import('@dimforge/rapier3d-compat');
  const { Sim } = await import('../src/sim/index.js');
  await RAPIER.init();
  if (settingsText) console.log(`世界の設定: ${settingsText}`);

  const all = [];
  let totalEntries = 0;
  for (const seed of seeds) {
    const r = await runSeed(RAPIER, Sim, steps, seed, settings);
    all.push(...r.runs);
    totalEntries += r.entries;
    console.log(`seed ${r.seed} / ${r.steps} ステップ`);
    printRuns(r.runs, r.entries);
  }

  console.log('合計');
  printRuns(all, totalEntries);

  const outcomes = countBy(all, 'outcome');
  const sum = (outcomes.get('landed') ?? 0) + (outcomes.get('dead') ?? 0) + (outcomes.get('end') ?? 0) + (outcomes.get('interrupted') ?? 0);
  console.log(`入水の照合: ${totalEntries} = 上陸 ${outcomes.get('landed') ?? 0} + 死亡 ${outcomes.get('dead') ?? 0} + 終了時に水中 ${outcomes.get('end') ?? 0} + 水位の変化で中断 ${outcomes.get('interrupted') ?? 0}（${totalEntries === sum ? '一致' : '不一致'}）`);

  const dead = all.filter((r) => r.outcome === 'dead');
  const stuckShore = dead.filter((r) => r.reached).length;
  const rate = dead.length ? (stuckShore / dead.length) * 100 : 0;
  console.log(`死亡のうち岸に着いたのに上陸しなかった割合: ${fmt1(rate)}%（${stuckShore} / ${dead.length}）`);
}

await main();
