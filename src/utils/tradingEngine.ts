import {
  CalculatedZoneLevels,
  ComplianceChecks,
  ConfluenceTag,
  DerivedSettings,
  EquityCurvePoint,
  EvaluatedTrade,
  SplitPerformanceItem,
  StrategySettings,
  TagPerformanceItem,
  TradeEntry,
  VariantDefinition,
  VariantGrades,
  VariantId,
  VariantStats,
  WaitWindowEvaluation,
  WeekdayName,
  WeekdayPerformancePoint,
  ALL_CONFLUENCE_TAGS,
  VARIANT_IDS,
} from '../types/trading';

export { VARIANT_IDS };

export const VARIANT_DEFINITIONS: Record<VariantId, VariantDefinition> = {
  baseline: {
    id: 'baseline',
    name: 'Baseline (Video 1.0R)',
    shortName: 'Baseline',
    subtitle: '1.0R Target · Stop & Limit · Mon–Fri',
    description: 'Original mechanical rules: ±30pt zone from 09:55 NY mid, 60pt SL (1R), fixed 60pt TP (1.0R), no breakeven stop, trades all 5 weekdays.',
    color: '#94A3B8',
    benchmark3YrR: '+2.84R',
    benchmark3YrPF: '1.01',
    benchmark3YrWR: '51.4%',
  },
  upgradeA: {
    id: 'upgradeA',
    name: 'Upgrade A (1.5R + BE @ 0.75R)',
    shortName: 'Upgrade A',
    subtitle: '1.5R Target · BE @ +45pt · Mon–Fri',
    description: 'Extends profit target to 1.5R (90pt) and moves stop loss to entry once price reaches +0.75R (+45pt). Trades Monday through Friday.',
    color: '#38BDF8',
    benchmark3YrR: '+42.17R',
    benchmark3YrPF: '1.16',
    benchmark3YrWR: '44.8%',
  },
  upgradeB: {
    id: 'upgradeB',
    name: 'Upgrade B (1.5R + BE, Skip Mon)',
    shortName: 'Upgrade B',
    subtitle: '1.5R Target · BE @ +45pt · Tue–Fri',
    description: 'Primary production variant: 1.5R target (90pt) with breakeven stop at +0.75R (+45pt) while skipping Mondays to eliminate low-expectancy opening week chop.',
    color: '#10B981',
    benchmark3YrR: '+47.67R',
    benchmark3YrPF: '1.22',
    benchmark3YrWR: '46.5%',
  },
  altNoBE: {
    id: 'altNoBE',
    name: 'Alt No-BE (1.5R, Skip Mon)',
    shortName: 'Alt No-BE',
    subtitle: '1.5R Target · No BE Move · Tue–Fri',
    description: 'Holds full 60pt stop loss without moving to breakeven at +45pt, capturing runners that pull back to entry before hitting +90pt (1.5R). Skips Mondays.',
    color: '#A855F7',
    benchmark3YrR: '+45.63R',
    benchmark3YrPF: '1.17',
    benchmark3YrWR: '42.9%',
  },
  upgradeD: {
    id: 'upgradeD',
    name: 'Upgrade D (Limit Only, 1.0R)',
    shortName: 'Upgrade D',
    subtitle: '1.0R Target · Limit Orders Only',
    description: 'Filters Baseline to only take Limit pullback entries at the ±30pt zone edge when price is already outside the zone at 10:15 NY.',
    color: '#F59E0B',
    benchmark3YrR: '+1.29R',
    benchmark3YrPF: '1.01',
    benchmark3YrWR: '51.1%',
  },
};

export function deriveSettings(settings: StrategySettings): DerivedSettings {
  const accountSize = Number(settings.accountSize) > 0 ? Number(settings.accountSize) : 2500;
  const riskPercent = Number(settings.riskPercent) > 0 ? Number(settings.riskPercent) : 0.5;
  const halfZonePts = Number(settings.halfZonePts) > 0 ? Number(settings.halfZonePts) : 30;
  const extTargetR = Number(settings.extTargetR) > 0 ? Number(settings.extTargetR) : 1.5;
  const beTriggerR = Number(settings.beTriggerR) > 0 ? Number(settings.beTriggerR) : 0.75;
  const spreadPts = Number(settings.spreadPts) >= 0 ? Number(settings.spreadPts) : 1.5;
  const tickSize = Number(settings.tickSize) > 0 ? Number(settings.tickSize) : 0.1;

  const riskDollars = accountSize * (riskPercent / 100);
  const slPts = halfZonePts * 2;
  const invalidationPts = slPts;
  const extTpPts = slPts * extTargetR;
  const beTriggerPts = slPts * beTriggerR;
  const spreadR = slPts > 0 ? spreadPts / slPts : 0;

  return {
    ...settings,
    accountSize,
    riskPercent,
    halfZonePts,
    extTargetR,
    beTriggerR,
    spreadPts,
    tickSize,
    riskDollars,
    slPts,
    invalidationPts,
    extTpPts,
    beTriggerPts,
    spreadR,
  };
}

/**
 * Derive Weekday strictly from YYYY-MM-DD calendar components without UTC shift bugs.
 */
export function getWeekdayFromDateString(dateStr: string): WeekdayName {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) {
    return 'Monday';
  }
  const [year, month, day] = parts;
  // Use local noon constructor so DST/UTC offset never shifts calendar day
  const d = new Date(year, month - 1, day, 12, 0, 0);
  const names: WeekdayName[] = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ];
  return names[d.getDay()] ?? 'Monday';
}

export function calculateZoneLevels(
  refHigh: number,
  refLow: number,
  derived: DerivedSettings
): CalculatedZoneLevels {
  const candleRange = Math.max(0, refHigh - refLow);
  const mid = (refHigh + refLow) / 2;
  const upper = mid + derived.halfZonePts;
  const lower = mid - derived.halfZonePts;
  const elimUp = upper + derived.invalidationPts;
  const elimDown = lower - derived.invalidationPts;

  const longBeTrigger = upper + derived.beTriggerPts;
  const longTp10 = upper + derived.slPts;
  const longTp15 = upper + derived.extTpPts;

  const shortBeTrigger = lower - derived.beTriggerPts;
  const shortTp10 = lower - derived.slPts;
  const shortTp15 = lower - derived.extTpPts;

  const exceedsFullZone = candleRange > derived.slPts;

  return {
    candleRange,
    mid,
    upper,
    lower,
    elimUp,
    elimDown,
    longBeTrigger,
    longTp10,
    longTp15,
    shortBeTrigger,
    shortTp10,
    shortTp15,
    exceedsFullZone,
  };
}

export function evaluateWaitWindowInvalidation(
  waitHigh: number | null | undefined,
  waitLow: number | null | undefined,
  levels: CalculatedZoneLevels
): WaitWindowEvaluation | null {
  const hasHigh = waitHigh !== null && waitHigh !== undefined && !Number.isNaN(waitHigh) && waitHigh > 0;
  const hasLow = waitLow !== null && waitLow !== undefined && !Number.isNaN(waitLow) && waitLow > 0;

  if (!hasHigh && !hasLow) {
    return null;
  }

  const longEliminated = hasHigh ? (waitHigh as number) >= levels.elimUp : false;
  const shortEliminated = hasLow ? (waitLow as number) <= levels.elimDown : false;

  if (longEliminated && shortEliminated) {
    return {
      longEliminated: true,
      shortEliminated: true,
      recommendedSetup: 'No_Trade',
      explanation: `Wait window breached both ±invalidation levels (≥ ${levels.elimUp.toFixed(2)} and ≤ ${levels.elimDown.toFixed(2)}) → No Trade today.`,
    };
  }
  if (longEliminated) {
    return {
      longEliminated: true,
      shortEliminated: false,
      recommendedSetup: 'Short_Only',
      explanation: `Wait High (${(waitHigh as number).toFixed(2)}) reached Upside Invalidation (≥ ${levels.elimUp.toFixed(2)}) → Longs eliminated, Short_Only active.`,
    };
  }
  if (shortEliminated) {
    return {
      longEliminated: false,
      shortEliminated: true,
      recommendedSetup: 'Long_Only',
      explanation: `Wait Low (${(waitLow as number).toFixed(2)}) reached Downside Invalidation (≤ ${levels.elimDown.toFixed(2)}) → Shorts eliminated, Long_Only active.`,
    };
  }

  return {
    longEliminated: false,
    shortEliminated: false,
    recommendedSetup: 'OCO_Both',
    explanation: `Wait range stayed inside invalidation boundaries (${levels.elimDown.toFixed(2)} – ${levels.elimUp.toFixed(2)}) → OCO_Both sides valid.`,
  };
}

export function calculateComplianceScore(checks: ComplianceChecks): number {
  const values = [
    checks.anchored0955,
    checks.waited1015,
    checks.checkedInvalidation,
    checks.maxOneTrade,
    checks.followedSpreadEod,
  ];
  const passed = values.filter(Boolean).length;
  return Math.round((passed / 5) * 100);
}

/**
 * Exact 5-Variant Auto-Grading Engine
 */
export function gradeTradeVariants(
  trade: Pick<
    TradeEntry,
    | 'date'
    | 'setupType'
    | 'direction'
    | 'orderType'
    | 'hit45'
    | 'beStopped'
    | 'hit60'
    | 'hit90'
    | 'hitSL'
    | 'eodPts'
  >,
  derived: DerivedSettings
): VariantGrades {
  if (trade.direction === 'NONE' || trade.setupType === 'No_Trade') {
    return {
      baseline: null,
      upgradeA: null,
      upgradeB: null,
      altNoBE: null,
      upgradeD: null,
    };
  }

  const weekday = getWeekdayFromDateString(trade.date);
  const { spreadR, slPts, extTargetR } = derived;
  const hasEod =
    trade.eodPts !== null &&
    trade.eodPts !== undefined &&
    !Number.isNaN(Number(trade.eodPts));
  const eodR = hasEod ? Number(trade.eodPts) / slPts - spreadR : null;

  // 1. Baseline (Video 1.0R)
  let baseline: number | null = null;
  if (trade.hit60 === 'Y') {
    baseline = 1 - spreadR;
  } else if (trade.hitSL === 'Y') {
    baseline = -1 - spreadR;
  } else if (eodR !== null) {
    baseline = eodR;
  }

  // 2. Upgrade A (1.5R + BE @ 0.75R)
  let upgradeA: number | null = null;
  if (trade.hit45 === 'Y' && trade.beStopped === 'Y') {
    upgradeA = 0 - spreadR;
  } else if (trade.hit90 === 'Y') {
    upgradeA = extTargetR - spreadR;
  } else if (trade.hitSL === 'Y') {
    upgradeA = -1 - spreadR;
  } else if (eodR !== null) {
    upgradeA = eodR;
  }

  // 3. Upgrade B (1.5R + BE, Skip Mondays)
  const upgradeB: number | null = weekday === 'Monday' ? null : upgradeA;

  // 4. Alt No-BE (1.5R, Skip Mondays)
  let altNoBE: number | null = null;
  if (weekday === 'Monday') {
    altNoBE = null;
  } else if (trade.hit90 === 'Y') {
    altNoBE = extTargetR - spreadR;
  } else if (trade.hitSL === 'Y') {
    altNoBE = -1 - spreadR;
  } else if (eodR !== null) {
    altNoBE = eodR;
  }

  // 5. Upgrade D (Limit Only, 1.0R)
  const upgradeD: number | null = trade.orderType !== 'Limit' ? null : baseline;

  return {
    baseline,
    upgradeA,
    upgradeB,
    altNoBE,
    upgradeD,
  };
}

export function evaluateTrades(
  trades: TradeEntry[],
  derived: DerivedSettings
): EvaluatedTrade[] {
  return [...trades]
    .sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.createdAt - b.createdAt;
    })
    .map((trade) => {
      const weekday = getWeekdayFromDateString(trade.date);
      const levels = calculateZoneLevels(trade.refHigh, trade.refLow, derived);
      const grades = gradeTradeVariants(trade, derived);
      return {
        ...trade,
        weekday,
        levels,
        grades,
      };
    });
}

export function calculateVariantStats(
  evaluatedTrades: EvaluatedTrade[],
  variantId: VariantId,
  derived: DerivedSettings
): VariantStats {
  const validTrades = evaluatedTrades.filter(
    (t) => t.grades[variantId] !== null && t.grades[variantId] !== undefined
  );

  let wins = 0;
  let losses = 0;
  let breakevens = 0;
  let grossProfitR = 0;
  let grossLossR = 0;
  let cumR = 0;
  let peakR = 0;
  let maxDrawdownR = 0;

  let currentStreak = 0;
  let maxWinStreak = 0;
  let maxLossStreak = 0;

  for (const t of validTrades) {
    const r = t.grades[variantId] as number;
    cumR += r;
    if (cumR > peakR) {
      peakR = cumR;
    }
    const ddR = cumR - peakR;
    if (ddR < maxDrawdownR) {
      maxDrawdownR = ddR;
    }

    if (r > 0) {
      wins += 1;
      grossProfitR += r;
      currentStreak = currentStreak > 0 ? currentStreak + 1 : 1;
      if (currentStreak > maxWinStreak) maxWinStreak = currentStreak;
    } else if (r < -0.1) {
      losses += 1;
      grossLossR += Math.abs(r);
      currentStreak = currentStreak < 0 ? currentStreak - 1 : -1;
      if (Math.abs(currentStreak) > maxLossStreak) {
        maxLossStreak = Math.abs(currentStreak);
      }
    } else if (r <= 0.001 && r >= -0.1) {
      breakevens += 1;
      // Breakeven does not reset or increment directional win/loss streak, or resets to 0:
      currentStreak = 0;
    }
  }

  const tradesCount = validTrades.length;
  const winRate = tradesCount > 0 ? (wins / tradesCount) * 100 : 0;
  const netR = cumR;
  const netDollars = netR * derived.riskDollars;
  const expectancyR = tradesCount > 0 ? netR / tradesCount : 0;

  let profitFactor = 0;
  let profitFactorDisplay = '0.00';
  if (grossLossR > 0) {
    profitFactor = grossProfitR / grossLossR;
    profitFactorDisplay = profitFactor.toFixed(2);
  } else if (grossProfitR > 0) {
    profitFactor = 99.99;
    profitFactorDisplay = '∞';
  }

  const currentDrawdownR = cumR - peakR;
  const maxDrawdownDollars = maxDrawdownR * derived.riskDollars;
  const endingEquity = derived.accountSize + netDollars;
  const peakEquity = derived.accountSize + peakR * derived.riskDollars;
  const maxDrawdownPct =
    peakEquity > 0 ? (Math.abs(maxDrawdownDollars) / peakEquity) * 100 : 0;

  const avgCompliance =
    evaluatedTrades.length > 0
      ? evaluatedTrades.reduce((acc, t) => acc + (t.complianceScore ?? 100), 0) /
        evaluatedTrades.length
      : 100;

  return {
    variantId,
    trades: tradesCount,
    wins,
    losses,
    breakevens,
    winRate,
    netR,
    netDollars,
    expectancyR,
    profitFactor,
    profitFactorDisplay,
    cumR,
    peakR,
    currentDrawdownR,
    maxDrawdownR,
    maxDrawdownDollars,
    maxDrawdownPct,
    endingEquity,
    peakEquity,
    currentStreak,
    maxWinStreak,
    maxLossStreak,
    avgCompliance,
  };
}

export function buildEquityCurveSeries(
  evaluatedTrades: EvaluatedTrade[]
): EquityCurvePoint[] {
  const running: Record<VariantId, number> = {
    baseline: 0,
    upgradeA: 0,
    upgradeB: 0,
    altNoBE: 0,
    upgradeD: 0,
  };

  const points: EquityCurvePoint[] = [
    {
      date: 'Start',
      label: 'Start',
      baseline: 0,
      upgradeA: 0,
      upgradeB: 0,
      altNoBE: 0,
      upgradeD: 0,
    },
  ];

  for (const t of evaluatedTrades) {
    for (const vid of VARIANT_IDS) {
      const r = t.grades[vid];
      if (r !== null && r !== undefined) {
        running[vid] = Number((running[vid] + r).toFixed(4));
      }
    }
    points.push({
      date: t.date,
      label: t.date.slice(5), // MM-DD
      baseline: Number(running.baseline.toFixed(3)),
      upgradeA: Number(running.upgradeA.toFixed(3)),
      upgradeB: Number(running.upgradeB.toFixed(3)),
      altNoBE: Number(running.altNoBE.toFixed(3)),
      upgradeD: Number(running.upgradeD.toFixed(3)),
    });
  }

  return points;
}

export function buildWeekdayPerformance(
  evaluatedTrades: EvaluatedTrade[],
  variantId: VariantId,
  derived: DerivedSettings
): WeekdayPerformancePoint[] {
  const days: { weekday: WeekdayName; shortDay: string }[] = [
    { weekday: 'Monday', shortDay: 'Mon' },
    { weekday: 'Tuesday', shortDay: 'Tue' },
    { weekday: 'Wednesday', shortDay: 'Wed' },
    { weekday: 'Thursday', shortDay: 'Thu' },
    { weekday: 'Friday', shortDay: 'Fri' },
  ];

  return days.map(({ weekday, shortDay }) => {
    const dayTrades = evaluatedTrades.filter(
      (t) => t.weekday === weekday && t.grades[variantId] !== null
    );
    const trades = dayTrades.length;
    const wins = dayTrades.filter((t) => (t.grades[variantId] as number) > 0).length;
    const netR = dayTrades.reduce((acc, t) => acc + (t.grades[variantId] as number), 0);
    const winRate = trades > 0 ? (wins / trades) * 100 : 0;
    return {
      weekday,
      shortDay,
      trades,
      wins,
      winRate,
      netR: Number(netR.toFixed(3)),
      netDollars: Number((netR * derived.riskDollars).toFixed(2)),
    };
  });
}

export function buildOrderAndSetupSplits(
  evaluatedTrades: EvaluatedTrade[],
  variantId: VariantId
): {
  orderSplits: SplitPerformanceItem[];
  setupSplits: SplitPerformanceItem[];
} {
  const orderTypes: ('Stop' | 'Limit')[] = ['Stop', 'Limit'];
  const setupTypes: ('OCO_Both' | 'Long_Only' | 'Short_Only')[] = [
    'OCO_Both',
    'Long_Only',
    'Short_Only',
  ];

  const orderSplits = orderTypes.map((ot) => {
    const matching = evaluatedTrades.filter(
      (t) => t.orderType === ot && t.grades[variantId] !== null
    );
    const trades = matching.length;
    const wins = matching.filter((t) => (t.grades[variantId] as number) > 0).length;
    const netR = matching.reduce((acc, t) => acc + (t.grades[variantId] as number), 0);
    return {
      label: `${ot} Orders`,
      trades,
      wins,
      winRate: trades > 0 ? (wins / trades) * 100 : 0,
      netR,
      expectancyR: trades > 0 ? netR / trades : 0,
    };
  });

  const setupSplits = setupTypes.map((st) => {
    const matching = evaluatedTrades.filter(
      (t) => t.setupType === st && t.grades[variantId] !== null
    );
    const trades = matching.length;
    const wins = matching.filter((t) => (t.grades[variantId] as number) > 0).length;
    const netR = matching.reduce((acc, t) => acc + (t.grades[variantId] as number), 0);
    return {
      label: st.replace('_', ' '),
      trades,
      wins,
      winRate: trades > 0 ? (wins / trades) * 100 : 0,
      netR,
      expectancyR: trades > 0 ? netR / trades : 0,
    };
  });

  return { orderSplits, setupSplits };
}

export function buildTagPerformance(
  evaluatedTrades: EvaluatedTrade[],
  variantId: VariantId
): TagPerformanceItem[] {
  const items: TagPerformanceItem[] = ALL_CONFLUENCE_TAGS.map((tag) => {
    const matching = evaluatedTrades.filter(
      (t) => t.tags?.includes(tag) && t.grades[variantId] !== null
    );
    const trades = matching.length;
    const wins = matching.filter((t) => (t.grades[variantId] as number) > 0).length;
    const netR = matching.reduce((acc, t) => acc + (t.grades[variantId] as number), 0);
    return {
      tag,
      trades,
      wins,
      winRate: trades > 0 ? (wins / trades) * 100 : 0,
      netR,
      expectancyR: trades > 0 ? netR / trades : 0,
    };
  });

  return items.sort((a, b) => {
    if (b.trades === 0 && a.trades > 0) return -1;
    if (a.trades === 0 && b.trades > 0) return 1;
    return b.netR - a.netR;
  });
}

export function formatR(r: number | null | undefined, digits = 2): string {
  if (r === null || r === undefined || Number.isNaN(r)) return 'SKIP';
  const sign = r > 0 ? '+' : '';
  return `${sign}${r.toFixed(digits)}R`;
}

export function formatDollars(amount: number): string {
  const sign = amount > 0 ? '+' : amount < 0 ? '-' : '';
  return `${sign}$${Math.abs(amount).toFixed(2)}`;
}

export function formatPointsWithTicks(pts: number, tickSize: number): string {
  const ticks = Math.round(pts / (tickSize || 0.1));
  return `${pts.toFixed(1)} pts (${ticks} ticks)`;
}

/**
 * Generates exact CSV matching NAS100_5M_Breakout_Journal.xlsx columns:
 * Date, Weekday, Mode, High_0955, Low_0955, Mid, Upper, Lower, Setup, Direction, Order,
 * Hit45, BE_Stopped, Hit60, Hit90, HitSL, EOD_Pts, Baseline_R, UpgradeA_R, UpgradeB_R,
 * AltNoBE_R, UpgradeD_R, Compliance_Pct, Tags, Notes
 */
export function generateTradesCsv(evaluatedTrades: EvaluatedTrade[]): string {
  const headers = [
    'Date',
    'Weekday',
    'Mode',
    'High_0955',
    'Low_0955',
    'Mid',
    'Upper',
    'Lower',
    'Setup',
    'Direction',
    'Order',
    'Hit45',
    'BE_Stopped',
    'Hit60',
    'Hit90',
    'HitSL',
    'EOD_Pts',
    'Baseline_R',
    'UpgradeA_R',
    'UpgradeB_R',
    'AltNoBE_R',
    'UpgradeD_R',
    'Compliance_Pct',
    'Tags',
    'Notes',
  ];

  const escapeCsvCell = (val: string | number | null | undefined): string => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = evaluatedTrades.map((t) => [
    t.date,
    t.weekday,
    t.mode,
    t.refHigh.toFixed(2),
    t.refLow.toFixed(2),
    t.levels.mid.toFixed(2),
    t.levels.upper.toFixed(2),
    t.levels.lower.toFixed(2),
    t.setupType,
    t.direction,
    t.orderType,
    t.hit45,
    t.beStopped,
    t.hit60,
    t.hit90,
    t.hitSL,
    t.eodPts !== null && t.eodPts !== undefined ? t.eodPts : '',
    t.grades.baseline !== null ? t.grades.baseline.toFixed(4) : '',
    t.grades.upgradeA !== null ? t.grades.upgradeA.toFixed(4) : '',
    t.grades.upgradeB !== null ? t.grades.upgradeB.toFixed(4) : '',
    t.grades.altNoBE !== null ? t.grades.altNoBE.toFixed(4) : '',
    t.grades.upgradeD !== null ? t.grades.upgradeD.toFixed(4) : '',
    t.complianceScore,
    (t.tags || []).join('; '),
    t.notes || '',
  ]);

  return [
    headers.join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ].join('\n');
}
