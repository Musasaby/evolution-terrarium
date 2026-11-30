// ===== シミュレーションコアの公開窓口 =====
// 描画や UI はここからだけ import する（内部ファイルの構成を変えても外側に影響しないように）。
export { Sim } from './sim.js';
export { trialSwim } from './founder.js';
export { Climate } from './climate.js';
export { Archipelago } from './archipelago.js';
export { ParallelArchipelago, createPort, runIslandRequest } from './parallel-archipelago.js';
export { IslandHost, islandSpecs, isMigrationStep, stepsToNextMigration, migrationSeed, migrationSource } from './island-host.js';
export { DEFAULT_SETTINGS, normalizeSettings, SETTING_PRESETS } from './world-settings.js';
export { CFG, SCHEDULE, NI, NH, NO } from './config.js';
export { PLANT_SPECIES } from './plant-species.js';
export { makeRng } from './random.js';
export { qRot } from './math.js';
export { computeDiversity, computeArchipelagoDiversity, islandDiversityGroups, combineArchipelagoDiversity } from './diversity.js';
export { interfertile } from './speciation.js';
export { SectionProfiler, NULL_PROFILER } from './profiler.js';
export {
  NMARK, randomGenome, cloneGenome, recombine, mutate,
  markerDivergence, morphDistance, geneDistance, compatibility, recognizes, genomeStats, capsuleHalf,
  nicheDistance, dietEfficiency, dietName,
} from './genetics.js';
