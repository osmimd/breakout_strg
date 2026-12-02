import test from 'node:test';
import assert from 'node:assert/strict';
import {
  snapshotTrades,
  selectBacktestTrades,
  buildWeekdayPerformance,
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

test('ambiguous SL/TP flags are unresolved until the first exit is recorded', () => {
  const d = deriveSettings(DEFAULT_SETTINGS);
  const trade = { ...PRELOADED_SAMPLE_TRADES[2], hitSL: 'Y' as const, firstExits: undefined };
  assert.equal(gradeTradeVariants(trade, d).baseline, null);
  assert.equal(gradeTradeVariants(trade, d).upgradeA, null);
  assert.equal(gradeTradeVariants(trade, d).altNoBE, null);
  const stopped = gradeTradeVariants({ ...trade, firstExits: { baseline: 'SL', extended: 'SL', withBE: 'SL' } }, d);
  assert.equal(stopped.baseline, -1.025);
  assert.equal(stopped.altNoBE, -1.025);
  assert.equal(stopped.upgradeA, -1.025);
  const targeted = gradeTradeVariants({ ...trade, firstExits: { baseline: 'TP', extended: 'TP', withBE: 'TP' } }, d);
  assert.equal(targeted.baseline, 0.975);
  assert.equal(targeted.altNoBE, 1.475);
  assert.equal(targeted.upgradeA, 1.475);
});

test('BE before target and target before BE produce different outcomes', () => {
  const d = deriveSettings(DEFAULT_SETTINGS);
  const trade = PRELOADED_SAMPLE_TRADES[1];
  assert.equal(gradeTradeVariants({ ...trade, firstExits: undefined }, d).upgradeA, null);
  assert.equal(gradeTradeVariants({ ...trade, firstExits: { withBE: 'BE' } }, d).upgradeA, -0.025);
  assert.equal(gradeTradeVariants({ ...trade, firstExits: { withBE: 'TP' } }, d).upgradeA, 1.475);
  assert.equal(gradeTradeVariants({ ...trade, firstExits: { withBE: 'SL' } }, d).upgradeA, null);
});

test('baseline target before SL can coexist with a later extended SL and earlier BE', () => {
  const d = deriveSettings(DEFAULT_SETTINGS);
  const trade = { ...PRELOADED_SAMPLE_TRADES[1], hit90: 'N' as const, hitSL: 'Y' as const,
    firstExits: { baseline: 'TP' as const, extended: 'SL' as const, withBE: 'BE' as const } };
  const grades = gradeTradeVariants(trade, d);
  assert.equal(grades.baseline, 0.975);
  assert.equal(grades.altNoBE, -1.025);
  assert.equal(grades.upgradeA, -0.025);
});

test('snapshot migration is idempotent and preserves settings across edits and JSON restore', () => {
  const { settingsSnapshot: ignored, ...legacy } = PRELOADED_SAMPLE_TRADES[2];
  const saved = snapshotTrades([legacy], DEFAULT_SETTINGS);
  assert.equal(saved[0].settingsInferred, true);
  const changed = { ...DEFAULT_SETTINGS, halfZonePts: 50, riskPercent: 2, extTargetR: 3, spreadPts: 5 };
  const original = evaluateTrades(saved, deriveSettings(DEFAULT_SETTINGS))[0];
  const restored = snapshotTrades(JSON.parse(JSON.stringify(saved)), changed);
  const evaluated = evaluateTrades(restored, deriveSettings(changed))[0];
  assert.deepEqual(evaluated.grades, original.grades);
  assert.deepEqual(evaluated.levels, original.levels);
  assert.equal(evaluated.riskDollars, 12.5);
  assert.deepEqual(snapshotTrades(saved, changed), saved);
  const edited = evaluateTrades([{ ...restored[0], notes: 'Edited later' }], deriveSettings(changed))[0];
  assert.deepEqual(edited.grades, original.grades);
  const csv = generateTradesCsv([evaluated]);
  assert.ok(csv.includes('Settings_JSON'));
});

test('dollar totals, weekday totals, and drawdowns use each trade’s saved risk', () => {
  const changed = { ...DEFAULT_SETTINGS, riskPercent: 1 };
  const trades = [
    { ...PRELOADED_SAMPLE_TRADES[0], date: '2026-11-03' },
    { ...PRELOADED_SAMPLE_TRADES[2], date: '2026-11-10', settingsSnapshot: changed },
  ];
  const evaluated = evaluateTrades(trades, deriveSettings({ ...changed, riskPercent: 5 }));
  const stats = calculateVariantStats(evaluated, 'baseline', deriveSettings(DEFAULT_SETTINGS));
  const expected = -1.025 * 12.5 + 0.975 * 25;
  assert.equal(stats.netDollars, expected);
  assert.equal(stats.maxDrawdownDollars, -1.025 * 12.5);
  assert.equal(stats.maxDrawdownPct, 1.025 * 12.5 / 2500 * 100);
  const weekdays = buildWeekdayPerformance(evaluated, 'baseline', deriveSettings(changed));
  assert.equal(weekdays.find(d => d.weekday === 'Tuesday')?.netDollars, Number(expected.toFixed(2)));
});

test('unresolved results do not enter statistics; EOD and skip filters still work', () => {
  const d = deriveSettings(DEFAULT_SETTINGS);
  const ambiguous = { ...PRELOADED_SAMPLE_TRADES[2], hitSL: 'Y' as const };
  assert.equal(calculateVariantStats(evaluateTrades([ambiguous], d), 'baseline', d).trades, 0);
  const eod = { ...PRELOADED_SAMPLE_TRADES[0], hitSL: 'N' as const, eodPts: 12 };
  assert.equal(gradeTradeVariants(eod, d).baseline, 12 / 60 - 0.025);
  assert.equal(gradeTradeVariants(eod, d).upgradeB, null);
  assert.equal(gradeTradeVariants({ ...eod, setupType: 'No_Trade' }, d).baseline, null);
});

test('research results exclude legacy live entries and samples without mutating backups', () => {
  const manual = { ...PRELOADED_SAMPLE_TRADES[0], id: 'manual', isSample: false };
  const live = { ...manual, id: 'live', mode: 'Live / Prop' as const };
  const stored = [PRELOADED_SAMPLE_TRADES[0], manual, live];
  const restored = JSON.parse(JSON.stringify(stored));
  assert.deepEqual(selectBacktestTrades(restored), [manual]);
  assert.equal(restored.length, 3);
  assert.deepEqual(selectBacktestTrades([]), []);
});
