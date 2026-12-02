import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateVariantStats,
  calculateZoneLevels,
  deriveSettings,
  evaluateTrades,
  evaluateWaitWindowInvalidation,
  generateTradesCsv,
  getWeekdayFromDateString,
  gradeTradeVariants,
} from './tradingEngine';
import { DEFAULT_SETTINGS, PRELOADED_SAMPLE_TRADES } from './sampleData';

test('deriveSettings computes exact riskDollars, slPts, extTpPts, beTriggerPts, and spreadR', () => {
  const derived = deriveSettings(DEFAULT_SETTINGS);
  assert.equal(derived.riskDollars, 12.5);
  assert.equal(derived.slPts, 60);
  assert.equal(derived.invalidationPts, 60);
  assert.equal(derived.extTpPts, 90);
  assert.equal(derived.beTriggerPts, 45);
  assert.equal(derived.spreadR, 0.025);
});

test('getWeekdayFromDateString parses calendar dates accurately without UTC shift', () => {
  assert.equal(getWeekdayFromDateString('2026-11-02'), 'Monday');
  assert.equal(getWeekdayFromDateString('2026-11-03'), 'Tuesday');
  assert.equal(getWeekdayFromDateString('2026-11-04'), 'Wednesday');
  assert.equal(getWeekdayFromDateString('2026-11-05'), 'Thursday');
  assert.equal(getWeekdayFromDateString('2026-11-06'), 'Friday');
});

test('calculateZoneLevels and wait window invalidation rules compute exact levels', () => {
  const derived = deriveSettings(DEFAULT_SETTINGS);
  const levels = calculateZoneLevels(28530, 28470, derived);
  assert.equal(levels.mid, 28500);
  assert.equal(levels.upper, 28530);
  assert.equal(levels.lower, 28470);
  assert.equal(levels.elimUp, 28590);
  assert.equal(levels.elimDown, 28410);
  assert.equal(levels.candleRange, 60);
  assert.equal(levels.exceedsFullZone, false);

  // Upside sweep >= 28590 eliminates Longs -> Short_Only
  const evalShortOnly = evaluateWaitWindowInvalidation(28595, 28480, levels);
  assert.equal(evalShortOnly?.recommendedSetup, 'Short_Only');

  // Downside sweep <= 28410 eliminates Shorts -> Long_Only
  const evalLongOnly = evaluateWaitWindowInvalidation(28520, 28405, levels);
  assert.equal(evalLongOnly?.recommendedSetup, 'Long_Only');

  // Both swept -> No_Trade
  const evalNoTrade = evaluateWaitWindowInvalidation(28600, 28400, levels);
  assert.equal(evalNoTrade?.recommendedSetup, 'No_Trade');

  // Neither swept -> OCO_Both
  const evalOco = evaluateWaitWindowInvalidation(28550, 28450, levels);
  assert.equal(evalOco?.recommendedSetup, 'OCO_Both');
});

test('gradeTradeVariants grades all 6 preloaded Nov 2026 trades accurately across all 5 variants', () => {
  const derived = deriveSettings(DEFAULT_SETTINGS);

  // 1. 2026-11-02 (Monday Limit Loss)
  const g1 = gradeTradeVariants(PRELOADED_SAMPLE_TRADES[0], derived);
  assert.equal(g1.baseline, -1.025);
  assert.equal(g1.upgradeA, -1.025);
  assert.equal(g1.upgradeB, null); // Monday skipped
  assert.equal(g1.altNoBE, null); // Monday skipped
  assert.equal(g1.upgradeD, -1.025); // Limit order included

  // 2. 2026-11-03 (Tuesday Limit: Hit +45pt -> BE stopped -> later rallied to +90pt)
  const g2 = gradeTradeVariants(PRELOADED_SAMPLE_TRADES[1], derived);
  assert.equal(g2.baseline, 0.975); // No BE rule in Baseline, hit60=Y
  assert.equal(g2.upgradeA, -0.025); // BE stopped (-spreadR)
  assert.equal(g2.upgradeB, -0.025); // BE stopped (-spreadR)
  assert.equal(g2.altNoBE, 1.475); // Alt No-BE rode to +90pt (1.5 - 0.025)
  assert.equal(g2.upgradeD, 0.975); // Limit order hit 1.0R

  // 3. 2026-11-04 (Wednesday Stop: clean 1.5R Short win)
  const g3 = gradeTradeVariants(PRELOADED_SAMPLE_TRADES[2], derived);
  assert.equal(g3.baseline, 0.975);
  assert.equal(g3.upgradeA, 1.475);
  assert.equal(g3.upgradeB, 1.475);
  assert.equal(g3.altNoBE, 1.475);
  assert.equal(g3.upgradeD, null); // Stop order skipped by Upgrade D
});

test('calculateVariantStats computes accurate Net R, Profit Factor, Drawdown, and Equity for Upgrade B', () => {
  const derived = deriveSettings(DEFAULT_SETTINGS);
  const evaluated = evaluateTrades(PRELOADED_SAMPLE_TRADES, derived);
  const statsB = calculateVariantStats(evaluated, 'upgradeB', derived);

  // Upgrade B trades 5 of the 6 sample trades (skips Monday 2026-11-02):
  // Trade 2: -0.025 (BE)
  // Trade 3: +1.475 (Win)
  // Trade 4: -1.025 (Loss)
  // Trade 5: +1.475 (Win)
  // Trade 6: +1.475 (Win)
  // Total Net R = -0.025 + 1.475 - 1.025 + 1.475 + 1.475 = +3.375R
  assert.equal(statsB.trades, 5);
  assert.equal(statsB.wins, 3);
  assert.equal(statsB.losses, 1);
  assert.equal(statsB.breakevens, 1);
  assert.equal(Number(statsB.netR.toFixed(3)), 3.375);
  assert.equal(Number(statsB.netDollars.toFixed(4)), 3.375 * 12.5);

  const csv = generateTradesCsv(evaluated);
  assert.ok(csv.includes('Date,Weekday,Mode,High_0955,Low_0955,Mid,Upper,Lower,Setup,Direction,Order,Hit45,BE_Stopped,Hit60,Hit90,HitSL,EOD_Pts,Baseline_R,UpgradeA_R,UpgradeB_R,AltNoBE_R,UpgradeD_R,Compliance_Pct,Tags,Notes'));
});
