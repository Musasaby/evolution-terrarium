// ===== シミュレーションの設定値と、神経回路の寸法 =====
// 値を調整するときはこのファイルだけを触ればよい。

export const CFG = {
  BASE_SIZE: 120,      // 既定の世界の一辺（実際の広さは世界の設定 size。world-settings.js）
  BASE_GRID: 64,       // 既定の世界の地形の分割数（1 格子の大きさの基準）
  DT: 1 / 30,          // 物理ステップ
  YEAR: 300,           // 1年の長さ（シム秒）
  MAXP: 10,            // 最大パーツ数
  MAX_POP: 200,        // 以下、個体数・植物数の上限は既定の広さでの値（広さに比例して増減する）
  MIN_POP: 30,         // これを下回ると新種の群れが移入する
  INIT_SPECIES: 14,
  GROUP: 8,            // 1種あたりの初期個体数
  MIGRATE_MIN_SPECIES: 6, // 移住で選ぶ個体の種について、その島での個体数がこれ未満の種からは移住させない
  MATE_E: 0.55,        // 繁殖に必要なエネルギー（最大値に対する割合）
  INVEST: 0.35,        // 繁殖で親が差し出すエネルギーの割合
  CHILD_COST: 0.19,    // 子1体に必要なエネルギー（子の最大エネルギーに対する割合）
  MAX_LITTER: 8,
  MATE_COST: 0.08,     // 繁殖行為そのものに使うエネルギー（各親の最大エネルギーに対する割合）
  MAX_PLANTS: 2000,
  MAX_SOFT_PLANTS: 1000, // 草類（soft）の上限。MAX_SOFT_PLANTS + MAX_HARD_PLANTS === MAX_PLANTS
  MAX_HARD_PLANTS: 1000, // 木類（soft でない）の上限
  GROUND_FRICTION: 2.0, // 地面（地形の当たり判定）の摩擦係数。体節は 1.0。大きいほど坂を登りやすい
  DENSITY: 40,
  FOOD_GAIN: 4.5,      // 食べた量に対して得られるエネルギーの倍率
  GRAZE_FLOOR: 0.2,    // 草がここまで食べ尽くされると、しばらく回復を待つ
  RECOVER: [10, 20],   // 食べ尽くされた草が再び育ち始めるまでの秒数
  CANOPY: 0.9,         // 木の葉に届く高さ（地面からの m）
  LAKE_FRAC: 0.08,     // 湖の面積合計の、世界の面積に対する割合（湖の数は 1〜3 個で別に決まる）
  LAKE_DEPTH: 3,       // 湖の中央の水深（m。底は湖面 1.2 m からこれだけ下。「転落」の判定 y < -20 より十分浅く保つ）
  SHORE_MAX_SLOPE: 35, // 湖の水際から外へ登る坂の上限（度）。急すぎる崖と、周囲の半分以上が急な湖をなくす
  SENSE_R: 14,
  FERTILE: 0.5,        // 雑種の生存力がこれ以上なら「同じ種」とみなす
  // 食性（遺伝子 diet: 0=草, 0.5=木の葉, 1=肉）。得意な食べ物ほど多くのエネルギーを得る
  DIET_FLOOR: 0.7,     // 苦手な食べ物から得られる効率
  DIET_PEAK: 0.6,      // 得意な食べ物で上乗せされる効率
  DIET_WIDTH: 0.35,    // 得意の幅
  DIET_SENSE: 0.8,     // これより効率の低い植物は「食べ物」として感じ取らない
  // 適温（遺伝子 topt）と耐温幅（遺伝子 tTol）。topt ± tTol の外で寒さ・暑さのコストがかかる
  COMFORT: 12,         // tTol を持たない古いゲノムの既定値
  TTOL_COST: 0.006,    // 耐温幅 tTol が 1 広いほど基礎代謝がこの割合だけ増える
  // 水中の費用（浸かった体の割合に比例。水棲適応 aqua で下がる）
  WATER_COST: 0.3,     // 水中の費用の基本値（1 秒あたり。浸かった体の割合を掛ける）
  WATER_COST_VOL: 1.6, // 体積 1 あたりの上乗せ
  BUOYANCY: 1.5,       // 浮力の強さ（体の重さに対する割合。1 を超えると水面に浮く）
  WATER_DRAG_PERP: 20, // 水の抵抗：体節の長軸を横切る動きの係数（1 秒あたり）。水棲適応では弱めない
  WATER_DRAG_PAR: 0.5, // 水の抵抗：長軸に沿う動きの係数。横切る動きより小さいので、くねらせると前に進む
  SWIM_W: 20,          // 祖先の評価での泳ぎの重み（trialSwim の m/秒に掛ける）
  FOUNDER_POP: 14,     // 祖先の事前進化の候補数（1 世代あたり）
  FOUNDER_GENS: 6,     // 祖先の事前進化の世代数
  // 水棲適応（遺伝子 aqua）。水中の費用と減衰が aqua に応じて下がる代わりに、陸では基礎代謝が増える
  AQUA_WATER_CUT: 0.8, // 水中の費用・減衰が aqua に応じて最大この割合だけ下がる
  AQUA_LAND_COST: 0.25, // 陸にいる分だけ、基礎代謝が aqua × この割合ずつ増える
  FLOAT_FEED_MIN: 0.2, // 水棲度 0 の個体が浮草から得られる割合（水棲度 1 で 1 倍）
  // 息：水中（水面 +0.3 m より下）にいる間だけ息を使い、尽きると溺れる。水棲度 aqua が高いほど長く持つ
  BREATH: 105,         // 水棲度 0 の個体が水中で息の続く秒数（T50 の採った組 (2) の上陸までの時間の 90 % の値 104.8 秒を整数に切り上げ）
  BREATH_AQUA: 4,      // 水棲度 1 で息の続く時間が (1 + この値) 倍になる
  LAND_TAXIS: 2,       // 水上で陸の方へ曲がる強さ（taxis に掛ける倍率）
  LAND_GO: 0.5,        // 水上で歩みを速める強さ
  // ニッチ距離（生き方の違いを系統の隔たりとして数える重み。生態的種分化の強さ）
  NICHE_DIET: 0.7,     // 食性 diet の差（0〜1）に掛かる重み
  NICHE_TOPT: 1 / 25,  // 適温 topt の差（℃）に掛かる重み
  NICHE_TTOL: 1 / 14,  // 耐温幅 tTol の差（℃）に掛かる重み
  NICHE_AQUA: 1,       // 水棲適応 aqua の差（0〜1）に掛かる重み
  // 密集：半径 CROWD_R 内の同種が CROWD_FREE 体を超えると、1体ごとに基礎代謝が CROWD_K 倍ずつ増える
  CROWD_R: 6,
  CROWD_FREE: 6,
  CROWD_K: 0.06,
  CROWD_GO: 1.5, // 密集しているほど推進を強める量（神経の出力に足す値の上限）
  // 疫病：全個体に占める割合が PLAGUE_SHARE を超えた種で流行しうる
  PLAGUE_SHARE: 0.3,
  PLAGUE_P: 0.15,      // 判定1回あたりの発生確率＝(割合−PLAGUE_SHARE)×これ
  PLAGUE_DUR: 45,      // 流行の長さ（シム秒）
  PLAGUE_IMMUNE: 150,  // 流行後、再流行しない期間
  PLAGUE_K: 0.35,      // 流行中の消耗（基礎代謝に対する倍率。密集しているほど増える）
  // 捕食と死骸：生きた獲物を削った分に対する取り込みの割合と、死骸に残るエネルギー
  PRED_GAIN: 0.9,      // 生きた獲物から削ったエネルギーの、捕食者が得る割合
  PRED_GAIN_CORPSE: 0.8, // 死骸を削ったエネルギーの、食べた側が得る割合
  CORPSE_E: 0.7,       // 死骸に残るエネルギー（最大エネルギーに対する割合。持っていた分に加算される）
  // 川（湖をつなぐ水路）の有効・無効。効果が計測で確認できたときだけ採用する（既定値は T10 で決める）
  RIVER: false,
};

// 処理の間隔（ステップ数）。step() のスケジュールはここで決まる
export const SCHEDULE = {
  CLIMATE: 4,
  PLANTS: 40,
  TERRAIN: 200,
  MOISTURE: 120,
  HOUSEKEEPING: 80,
  STATS: 80,
  SPECIES: 400,        // SPECIES_OFFSET ステップずらして実行
  SPECIES_OFFSET: 200,
  SENSE: 4,            // 各個体が周囲を感知する間隔
};

export const MAXJ = CFG.MAXP - 1;           // 関節の最大数
export const NMEM = 2;                      // 記憶ニューロン数

// 神経回路の寸法
export const NI = 20 + MAXJ + NMEM;         // 入力
export const NH = 12;                       // 隠れ層
export const NO = MAXJ + NMEM + 2;          // 関節 + 記憶 + 旋回 + 推進
export const O_TURN = MAXJ + NMEM, O_GO = MAXJ + NMEM + 1;
export const NW1 = NI * NH, NW2 = NH * NO, NWB = NW1 + NH + NW2 + NO;
