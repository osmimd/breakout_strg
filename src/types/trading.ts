export type TradeMode = 'Backtest Replay' | 'Live / Prop';

export type SetupType = 'OCO_Both' | 'Long_Only' | 'Short_Only' | 'No_Trade';

export type TradeDirection = 'LONG' | 'SHORT' | 'NONE';

export type OrderType = 'Stop' | 'Limit' | 'NONE';

export type YNFlag = 'Y' | 'N';

export type WeekdayName = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';

export type VariantId = 'baseline' | 'upgradeA' | 'upgradeB' | 'altNoBE' | 'upgradeD';

export const VARIANT_IDS: VariantId[] = [
  'baseline',
  'upgradeA',
  'upgradeB',
  'altNoBE',
  'upgradeD',
];

export type ConfluenceTag =
  | 'Clean Trend'
  | 'Choppy Range'
  | 'High-Impact News'
  | 'HTF Liquidity Sweep'
  | 'Candle > 60pt'
  | 'SMT Divergence'
  | 'Rule Break / FOMO';

export const ALL_CONFLUENCE_TAGS: ConfluenceTag[] = [
  'Clean Trend',
  'Choppy Range',
  'High-Impact News',
  'HTF Liquidity Sweep',
  'Candle > 60pt',
  'SMT Divergence',
  'Rule Break / FOMO',
];

export interface StrategySettings {
  accountSize: number;         // default 2500 ($)
  riskPercent: number;         // default 0.50 (%)
  halfZonePts: number;         // default 30 (points)
  extTargetR: number;          // default 1.5 (R)
  beTriggerR: number;          // default 0.75 (R)
  spreadPts: number;           // default 1.5 (points)
  tickSize: number;            // default 0.1
  propTargetPct: number;       // default 10 (%)
  propTrailingDdPct: number;   // default 6 (%)
  propDailyLossPct: number;    // default 3 (%)
}

export interface DerivedSettings extends StrategySettings {
  riskDollars: number;         // accountSize * (riskPercent / 100) -> $12.50
  slPts: number;               // halfZonePts * 2 -> 60 pts
  invalidationPts: number;     // slPts -> 60 pts beyond zone edge (90 pts from mid)
  extTpPts: number;            // slPts * extTargetR -> 90 pts
  beTriggerPts: number;        // slPts * beTriggerR -> 45 pts
  spreadR: number;             // spreadPts / slPts -> 0.025R
}

export interface ComplianceChecks {
  anchored0955: boolean;
  waited1015: boolean;
  checkedInvalidation: boolean;
  maxOneTrade: boolean;
  followedSpreadEod: boolean;
}

export type ExitOutcome = 'TP' | 'SL' | 'BE' | 'EOD';
export interface FirstExits {
  baseline?: ExitOutcome;
  extended?: ExitOutcome;
  withBE?: ExitOutcome;
}

export interface TradeEntry {
  // Immutable execution assumptions for this entry, retained through edits/backups.
  settingsSnapshot?: StrategySettings;
  settingsInferred?: boolean;
  firstExits?: FirstExits;
  id: string;
  date: string;                // YYYY-MM-DD
  mode: TradeMode;
  refHigh: number;             // 09:55 NY High
  refLow: number;              // 09:55 NY Low
  waitHigh?: number | null;    // Optional 10:00-10:15 Wait Window High
  waitLow?: number | null;     // Optional 10:00-10:15 Wait Window Low
  setupType: SetupType;
  direction: TradeDirection;
  orderType: OrderType;
  hit45: YNFlag;               // Hit +0.75R (+45 pt)?
  beStopped: YNFlag;           // Returned to entry after +0.75R?
  hit60: YNFlag;               // Hit +1.0R (+60 pt)?
  hit90: YNFlag;               // Hit +1.5R (+90 pt)?
  hitSL: YNFlag;               // Hit SL (-60 pt)?
  eodPts: number | null;       // 16:00 NY EOD Points
  complianceChecks: ComplianceChecks;
  complianceScore: number;     // 0 - 100
  tags: ConfluenceTag[];
  screenshotUrl?: string;      // TradingView snapshot URL or compressed data URL
  notes: string;
  isSample?: boolean;
  createdAt: number;
}

export interface CalculatedZoneLevels {
  candleRange: number;
  mid: number;
  upper: number;               // Long Entry / Short SL
  lower: number;               // Short Entry / Long SL
  elimUp: number;              // upper + invalidationPts
  elimDown: number;            // lower - invalidationPts
  longBeTrigger: number;       // upper + beTriggerPts
  longTp10: number;            // upper + slPts
  longTp15: number;            // upper + extTpPts
  shortBeTrigger: number;      // lower - beTriggerPts
  shortTp10: number;           // lower - slPts
  shortTp15: number;           // lower - extTpPts
  exceedsFullZone: boolean;    // candleRange > slPts
}

export interface WaitWindowEvaluation {
  longEliminated: boolean;
  shortEliminated: boolean;
  recommendedSetup: SetupType;
  explanation: string;
}

export interface VariantGrades {
  baseline: number | null;
  upgradeA: number | null;
  upgradeB: number | null;
  altNoBE: number | null;
  upgradeD: number | null;
}

export interface EvaluatedTrade extends TradeEntry {
  weekday: WeekdayName;
  levels: CalculatedZoneLevels;
  grades: VariantGrades;
  riskDollars: number;
}

export interface VariantDefinition {
  id: VariantId;
  name: string;
  shortName: string;
  subtitle: string;
  description: string;
  color: string;
  benchmark3YrR: string;
  benchmark3YrPF: string;
  benchmark3YrWR: string;
}

export interface VariantStats {
  variantId: VariantId;
  trades: number;
  wins: number;
  losses: number;
  breakevens: number;
  winRate: number;             // 0 to 100 (%)
  netR: number;
  netDollars: number;
  expectancyR: number;
  profitFactor: number;        // Infinity represented as 99.99 or handled in display
  profitFactorDisplay: string;
  cumR: number;
  peakR: number;
  currentDrawdownR: number;
  maxDrawdownR: number;        // <= 0
  maxDrawdownDollars: number;
  maxDrawdownPct: number;      // % of peak equity
  endingEquity: number;
  peakEquity: number;
  currentStreak: number;       // >0 win streak, <0 loss streak
  maxWinStreak: number;
  maxLossStreak: number;
  avgCompliance: number;
}

export interface EquityCurvePoint {
  date: string;
  label: string;
  baseline: number;
  upgradeA: number;
  upgradeB: number;
  altNoBE: number;
  upgradeD: number;
}

export interface WeekdayPerformancePoint {
  weekday: string;
  shortDay: string;
  trades: number;
  wins: number;
  winRate: number;
  netR: number;
  netDollars: number;
}

export interface SplitPerformanceItem {
  label: string;
  trades: number;
  wins: number;
  winRate: number;
  netR: number;
  expectancyR: number;
}

export interface TagPerformanceItem {
  tag: ConfluenceTag;
  trades: number;
  wins: number;
  winRate: number;
  netR: number;
  expectancyR: number;
}
