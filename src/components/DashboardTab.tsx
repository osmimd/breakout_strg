import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Layers,
  ShieldAlert,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  DerivedSettings,
  EvaluatedTrade,
  TradeMode,
  VariantId,
} from '../types/trading';
import {
  VARIANT_DEFINITIONS,
  VARIANT_IDS,
  buildEquityCurveSeries,
  buildOrderAndSetupSplits,
  buildTagPerformance,
  buildWeekdayPerformance,
  calculateVariantStats,
  formatDollars,
  formatR,
} from '../utils/tradingEngine';

interface DashboardTabProps {
  evaluatedTrades: EvaluatedTrade[];
  derived: DerivedSettings;
  activeVariant: VariantId;
  onSelectVariant: (variant: VariantId) => void;
  onSwitchToLog: () => void;
}

type ModeFilter = 'All' | TradeMode;
type DateRangeFilter = 'All Time' | '30D' | '90D' | 'This Year';

export const DashboardTab: React.FC<DashboardTabProps> = ({
  evaluatedTrades,
  derived,
  activeVariant,
  onSelectVariant,
  onSwitchToLog,
}) => {
  const [modeFilter, setModeFilter] = useState<ModeFilter>('All');
  const [dateRangeFilter, setDateRangeFilter] =
    useState<DateRangeFilter>('All Time');
  const [visibleVariants, setVisibleVariants] = useState<
    Record<VariantId, boolean>
  >({
    baseline: true,
    upgradeA: true,
    upgradeB: true,
    altNoBE: true,
    upgradeD: false,
  });

  // Filtered trades by Mode and Date Range
  const filteredTrades = useMemo(() => {
    const now = new Date();
    return evaluatedTrades.filter((t) => {
      if (modeFilter !== 'All' && t.mode !== modeFilter) return false;
      if (dateRangeFilter === 'All Time') return true;

      const [y, m, d] = t.date.split('-').map(Number);
      const tradeDate = new Date(y, m - 1, d, 12, 0, 0);

      if (dateRangeFilter === 'This Year') {
        return y === now.getFullYear();
      }
      const diffDays =
        (now.getTime() - tradeDate.getTime()) / (1000 * 60 * 60 * 24);
      if (dateRangeFilter === '30D') return diffDays <= 30 && diffDays >= -365;
      if (dateRangeFilter === '90D') return diffDays <= 90 && diffDays >= -365;
      return true;
    });
  }, [evaluatedTrades, modeFilter, dateRangeFilter]);

  // Stats for all 5 variants
  const allVariantStats = useMemo(() => {
    return VARIANT_IDS.map((vid) =>
      calculateVariantStats(filteredTrades, vid, derived)
    );
  }, [filteredTrades, derived]);

  const activeStats = useMemo(() => {
    return (
      allVariantStats.find((s) => s.variantId === activeVariant) ||
      allVariantStats[2]
    );
  }, [allVariantStats, activeVariant]);

  const topVariantId = useMemo(() => {
    let bestId: VariantId = 'upgradeB';
    let bestR = -Infinity;
    for (const s of allVariantStats) {
      if (s.netR > bestR) {
        bestR = s.netR;
        bestId = s.variantId;
      }
    }
    return bestId;
  }, [allVariantStats]);

  // Equity curve data
  const equityData = useMemo(
    () => buildEquityCurveSeries(filteredTrades),
    [filteredTrades]
  );

  // Weekday performance (Upgrade A shows Mon-Fri drag clearly)
  const weekdayData = useMemo(
    () => buildWeekdayPerformance(filteredTrades, 'upgradeA', derived),
    [filteredTrades, derived]
  );

  // Order Type & Setup Splits for Active Variant
  const { orderSplits, setupSplits } = useMemo(
    () => buildOrderAndSetupSplits(filteredTrades, activeVariant),
    [filteredTrades, activeVariant]
  );

  // Confluence Tag Performance for Active Variant
  const tagPerformance = useMemo(
    () => buildTagPerformance(filteredTrades, activeVariant),
    [filteredTrades, activeVariant]
  );

  // Monthly P&L Calendar Heatmap month state (default to month of most recent trade)
  const initialCalendarMonth = useMemo(() => {
    if (filteredTrades.length > 0) {
      const latest = filteredTrades[filteredTrades.length - 1].date;
      return latest.slice(0, 7); // YYYY-MM
    }
    return '2026-11';
  }, [filteredTrades]);

  const [calendarMonth, setCalendarMonth] =
    useState<string>(initialCalendarMonth);

  const shiftMonth = (delta: number) => {
    const [y, m] = calendarMonth.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    const ny = d.getFullYear();
    const nm = String(d.getMonth() + 1).padStart(2, '0');
    setCalendarMonth(`${ny}-${nm}`);
  };

  const calendarCells = useMemo(() => {
    const [year, month] = calendarMonth.split('-').map(Number);
    const firstDay = new Date(year, month - 1, 1);
    const daysInMonth = new Date(year, month, 0).getDate();
    // Monday-based grid (Mon=0 ... Sun=6)
    const startOffset = (firstDay.getDay() + 6) % 7;

    const mapByDate = new Map<string, number>();
    for (const t of filteredTrades) {
      if (t.date.startsWith(calendarMonth)) {
        const r = t.grades[activeVariant];
        if (r !== null && r !== undefined) {
          mapByDate.set(t.date, (mapByDate.get(t.date) || 0) + r);
        }
      }
    }

    const cells: {
      day: number | null;
      dateStr?: string;
      r?: number | null;
    }[] = [];

    for (let i = 0; i < startOffset; i++) {
      cells.push({ day: null });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${calendarMonth}-${String(day).padStart(2, '0')}`;
      const r = mapByDate.has(dateStr) ? mapByDate.get(dateStr)! : null;
      cells.push({ day, dateStr, r });
    }
    return cells;
  }, [calendarMonth, filteredTrades, activeVariant]);

  // Prop Firm Challenge Calculations for Active Variant
  const propTargetDollars =
    derived.accountSize * (derived.propTargetPct / 100);
  const currentGainPct = (activeStats.netDollars / derived.accountSize) * 100;
  const targetProgressPct = Math.min(
    100,
    Math.max(0, (currentGainPct / derived.propTargetPct) * 100)
  );
  const dollarsRemainingToTarget = Math.max(
    0,
    propTargetDollars - activeStats.netDollars
  );

  // Trailing Drawdown from Peak Equity
  const currentTrailingDdDollars = Math.abs(
    activeStats.currentDrawdownR * derived.riskDollars
  );
  const maxAllowedTrailingDdDollars =
    activeStats.peakEquity * (derived.propTrailingDdPct / 100);
  const currentTrailingDdPct =
    activeStats.peakEquity > 0
      ? (currentTrailingDdDollars / activeStats.peakEquity) * 100
      : 0;
  const ddUsageRatio =
    derived.propTrailingDdPct > 0
      ? (currentTrailingDdPct / derived.propTrailingDdPct) * 100
      : 0;
  const remainingDdCushionDollars = Math.max(
    0,
    maxAllowedTrailingDdDollars - currentTrailingDdDollars
  );

  const toggleChartVariant = (vid: VariantId) => {
    setVisibleVariants((prev) => ({ ...prev, [vid]: !prev[vid] }));
  };

  if (evaluatedTrades.length === 0) {
    return (
      <div className="bg-[#111827] border border-[#334155] rounded-2xl p-8 text-center space-y-4">
        <BarChart3 className="w-10 h-10 text-sky-400 mx-auto" />
        <div className="space-y-1">
          <h2 className="text-base font-bold text-slate-100">
            No Trades Logged Yet
          </h2>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Log your first NAS100 09:55 NY breakout session to unlock 5-variant
            analytics, equity curves, and prop firm guardrails.
          </p>
        </div>
        <button
          type="button"
          onClick={onSwitchToLog}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white cursor-pointer"
        >
          Log First Trade
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-24 lg:pb-10">
      {/* Top Filter Bar */}
      <div className="bg-[#111827] border border-[#334155] rounded-2xl p-3.5 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Mode Filter */}
          <div>
            <span className="block text-[11px] font-medium text-slate-400 mb-1">
              Session Mode Filter
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#0B1120] border border-[#334155] rounded-xl">
              {(['All', 'Backtest Replay', 'Live / Prop'] as ModeFilter[]).map(
                (m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setModeFilter(m)}
                    className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer truncate ${
                      modeFilter === m
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {m}
                  </button>
                )
              )}
            </div>
          </div>

          {/* Date Range Filter */}
          <div>
            <span className="block text-[11px] font-medium text-slate-400 mb-1">
              Date Range
            </span>
            <div className="grid grid-cols-4 gap-1 p-1 bg-[#0B1120] border border-[#334155] rounded-xl">
              {(
                ['All Time', '30D', '90D', 'This Year'] as DateRangeFilter[]
              ).map((dr) => (
                <button
                  key={dr}
                  type="button"
                  onClick={() => setDateRangeFilter(dr)}
                  className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer truncate ${
                    dateRangeFilter === dr
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {dr}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Active Variant Selector */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-medium text-slate-400">
              Active Strategy Variant (Controls KPIs, Prop Tracker &amp; Heatmap)
            </span>
            <span className="text-[11px] font-mono text-emerald-400">
              {VARIANT_DEFINITIONS[activeVariant].subtitle}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
            {VARIANT_IDS.map((vid) => {
              const def = VARIANT_DEFINITIONS[vid];
              const active = activeVariant === vid;
              return (
                <button
                  key={vid}
                  type="button"
                  onClick={() => onSelectVariant(vid)}
                  className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer flex items-center justify-between sm:justify-center gap-1.5 ${
                    active
                      ? 'bg-emerald-600/20 border-emerald-400 text-emerald-200'
                      : 'bg-[#0B1120] border-[#334155] text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <span className="truncate">{def.shortName}</span>
                  {vid === 'upgradeB' && (
                    <span className="text-[10px] font-mono text-emerald-400 shrink-0">
                      ★
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Prop Firm Challenge Tracker Card */}
      <div className="bg-[#111827] border border-[#334155] rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-bold text-slate-100">
              Prop Firm Challenge Tracker ({VARIANT_DEFINITIONS[activeVariant].shortName})
            </h2>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-300">
            Account: <span className="font-bold">${derived.accountSize.toFixed(0)}</span> · Equity:{' '}
            <span className="font-bold text-emerald-300">
              ${activeStats.endingEquity.toFixed(2)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Profit Target Progress */}
          <div className="bg-[#0B1120] border border-[#334155] rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-medium">
                Profit Target (+{derived.propTargetPct}% / ${propTargetDollars.toFixed(2)})
              </span>
              <span
                className={`font-mono tabular-nums font-bold ${
                  currentGainPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {currentGainPct >= 0 ? '+' : ''}
                {currentGainPct.toFixed(2)}%
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${targetProgressPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums">
              <span>Current P&amp;L: {formatDollars(activeStats.netDollars)}</span>
              <span>Remaining: ${dollarsRemainingToTarget.toFixed(2)}</span>
            </div>
          </div>

          {/* Trailing Drawdown Safety Gauge */}
          <div className="bg-[#0B1120] border border-[#334155] rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-medium flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                Trailing Drawdown Limit (-{derived.propTrailingDdPct}%)
              </span>
              <span
                className={`font-mono tabular-nums font-bold ${
                  ddUsageRatio >= 75
                    ? 'text-rose-400'
                    : ddUsageRatio >= 50
                    ? 'text-amber-400'
                    : 'text-emerald-400'
                }`}
              >
                -{currentTrailingDdPct.toFixed(2)}% used
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  ddUsageRatio >= 75
                    ? 'bg-rose-500'
                    : ddUsageRatio >= 50
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(100, ddUsageRatio)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums">
              <span>
                Max Hist DD: {formatR(activeStats.maxDrawdownR)} (-
                {activeStats.maxDrawdownPct.toFixed(2)}%)
              </span>
              <span>Cushion: ${remainingDdCushionDollars.toFixed(2)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2x3 KPI Cards (Mobile Grid) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="bg-[#111827] border border-[#334155] rounded-xl p-3">
          <div className="text-[11px] text-slate-400 font-medium">
            Net R &amp; P&amp;L
          </div>
          <div
            className={`text-lg font-mono tabular-nums font-bold mt-0.5 ${
              activeStats.netR > 0
                ? 'text-emerald-400'
                : activeStats.netR < 0
                ? 'text-rose-400'
                : 'text-slate-200'
            }`}
          >
            {formatR(activeStats.netR)}
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-400">
            {formatDollars(activeStats.netDollars)}
          </div>
        </div>

        <div className="bg-[#111827] border border-[#334155] rounded-xl p-3">
          <div className="text-[11px] text-slate-400 font-medium">Win Rate</div>
          <div className="text-lg font-mono tabular-nums font-bold text-slate-100 mt-0.5">
            {activeStats.winRate.toFixed(1)}%
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-400">
            {activeStats.wins}W · {activeStats.losses}L · {activeStats.breakevens}BE
          </div>
        </div>

        <div className="bg-[#111827] border border-[#334155] rounded-xl p-3">
          <div className="text-[11px] text-slate-400 font-medium">
            Profit Factor
          </div>
          <div className="text-lg font-mono tabular-nums font-bold text-sky-300 mt-0.5">
            {activeStats.profitFactorDisplay}
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-400">
            {activeStats.trades} active trades
          </div>
        </div>

        <div className="bg-[#111827] border border-[#334155] rounded-xl p-3">
          <div className="text-[11px] text-slate-400 font-medium">
            Max Drawdown
          </div>
          <div className="text-lg font-mono tabular-nums font-bold text-rose-400 mt-0.5">
            {formatR(activeStats.maxDrawdownR)}
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-400">
            -{activeStats.maxDrawdownPct.toFixed(2)}% ({formatDollars(activeStats.maxDrawdownDollars)})
          </div>
        </div>

        <div className="bg-[#111827] border border-[#334155] rounded-xl p-3">
          <div className="text-[11px] text-slate-400 font-medium">
            Expectancy
          </div>
          <div
            className={`text-lg font-mono tabular-nums font-bold mt-0.5 ${
              activeStats.expectancyR >= 0 ? 'text-emerald-300' : 'text-rose-300'
            }`}
          >
            {formatR(activeStats.expectancyR)}
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-400">
            Max Streak: +{activeStats.maxWinStreak}W / -{activeStats.maxLossStreak}L
          </div>
        </div>

        <div className="bg-[#111827] border border-[#334155] rounded-xl p-3">
          <div className="text-[11px] text-slate-400 font-medium">
            Discipline Score
          </div>
          <div className="text-lg font-mono tabular-nums font-bold text-emerald-400 mt-0.5">
            {activeStats.avgCompliance.toFixed(0)}%
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-400">
            5-Rule Checklist Avg
          </div>
        </div>
      </div>

      {/* 5-Variant Comparison Table */}
      <div className="bg-[#111827] border border-[#334155] rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-bold text-slate-100">
              5-Variant Quantitative Comparison Matrix
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            Tap any row to set as Active Variant
          </span>
        </div>

        <div className="overflow-x-auto -mx-4 px-4">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#334155] text-slate-400 font-semibold">
                <th className="py-2.5 pr-3 sticky left-0 bg-[#111827] z-10">
                  Strategy Variant
                </th>
                <th className="py-2.5 px-2.5 text-right">Trades</th>
                <th className="py-2.5 px-2.5 text-right">WR%</th>
                <th className="py-2.5 px-2.5 text-right">Net R</th>
                <th className="py-2.5 px-2.5 text-right">Net $</th>
                <th className="py-2.5 px-2.5 text-right">Exp R</th>
                <th className="py-2.5 px-2.5 text-right">PF</th>
                <th className="py-2.5 px-2.5 text-right">Max DD</th>
                <th className="py-2.5 pl-2.5 text-right">Ending Equity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#334155]/60 font-mono tabular-nums">
              {allVariantStats.map((s) => {
                const def = VARIANT_DEFINITIONS[s.variantId];
                const isTop = s.variantId === topVariantId;
                const isSelected = s.variantId === activeVariant;
                return (
                  <tr
                    key={s.variantId}
                    onClick={() => onSelectVariant(s.variantId)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#132338]'
                        : 'hover:bg-slate-800/60'
                    }`}
                  >
                    <td
                      className={`py-2.5 pr-3 font-sans sticky left-0 z-10 whitespace-nowrap transition-colors ${
                        isSelected ? 'bg-[#132338]' : 'bg-[#111827]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: def.color }}
                        />
                        <span className="font-semibold text-slate-100">
                          {def.shortName}
                        </span>
                        {isTop && (
                          <span className="text-[10px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 rounded">
                            TOP
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-300">
                      {s.trades}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-200">
                      {s.winRate.toFixed(1)}%
                    </td>
                    <td
                      className={`py-2.5 px-2.5 text-right font-bold ${
                        s.netR > 0
                          ? 'text-emerald-400'
                          : s.netR < 0
                          ? 'text-rose-400'
                          : 'text-slate-300'
                      }`}
                    >
                      {formatR(s.netR)}
                    </td>
                    <td
                      className={`py-2.5 px-2.5 text-right ${
                        s.netDollars >= 0 ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {formatDollars(s.netDollars)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-200">
                      {formatR(s.expectancyR)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-sky-300 font-semibold">
                      {s.profitFactorDisplay}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-rose-400">
                      {formatR(s.maxDrawdownR)}
                    </td>
                    <td className="py-2.5 pl-2.5 text-right font-bold text-slate-100">
                      ${s.endingEquity.toFixed(2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Charts Grid: Multi-Variant Cumulative Equity Curve & Weekday Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* 1. Multi-Variant Cumulative Equity Curve (R) */}
        <div className="lg:col-span-7 bg-[#111827] border border-[#334155] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              <h2 className="text-sm font-bold text-slate-100">
                Multi-Variant Cumulative Equity Curve (R)
              </h2>
            </div>
          </div>

          {/* Toggleable Legend Chips */}
          <div className="flex flex-wrap gap-1.5">
            {VARIANT_IDS.map((vid) => {
              const def = VARIANT_DEFINITIONS[vid];
              const active = visibleVariants[vid];
              return (
                <button
                  key={vid}
                  type="button"
                  onClick={() => toggleChartVariant(vid)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-opacity cursor-pointer ${
                    active
                      ? 'bg-[#0B1120] border-[#334155] text-slate-100 opacity-100'
                      : 'bg-[#0B1120]/50 border-slate-800 text-slate-500 opacity-50'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-sm"
                    style={{ backgroundColor: def.color }}
                  />
                  <span>{def.shortName}</span>
                </button>
              );
            })}
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={equityData}
                margin={{ top: 10, right: 12, left: -15, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis
                  dataKey="label"
                  stroke="#94A3B8"
                  fontSize={11}
                  tickLine={false}
                />
                <YAxis
                  stroke="#94A3B8"
                  fontSize={11}
                  tickLine={false}
                  tickFormatter={(v) => `${v}R`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B1120',
                    borderColor: '#334155',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                  formatter={(value) => {
                    const num = Number(value ?? 0);
                    return [`${num >= 0 ? '+' : ''}${num.toFixed(2)}R`];
                  }}
                />
                <ReferenceLine y={0} stroke="#475569" strokeDasharray="3 3" />
                {VARIANT_IDS.map((vid) =>
                  visibleVariants[vid] ? (
                    <Line
                      key={vid}
                      type="monotone"
                      dataKey={vid}
                      name={VARIANT_DEFINITIONS[vid].shortName}
                      stroke={VARIANT_DEFINITIONS[vid].color}
                      strokeWidth={vid === activeVariant ? 3 : 1.75}
                      dot={{ r: 3 }}
                      activeDot={{ r: 5 }}
                    />
                  ) : null
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. Weekday Performance Bar Chart (Upgrade A) */}
        <div className="lg:col-span-5 bg-[#111827] border border-[#334155] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-sky-400" />
              <h2 className="text-sm font-bold text-slate-100">
                Weekday Net R (Upgrade A — Monday Drag)
              </h2>
            </div>
          </div>
          <p className="text-xs text-slate-400">
            Displays Mon–Fri performance before Upgrade B filters out Mondays.
          </p>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={weekdayData}
                margin={{ top: 10, right: 10, left: -15, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis
                  dataKey="shortDay"
                  stroke="#94A3B8"
                  fontSize={11}
                  tickLine={false}
                />
                <YAxis
                  stroke="#94A3B8"
                  fontSize={11}
                  tickLine={false}
                  tickFormatter={(v) => `${v}R`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B1120',
                    borderColor: '#334155',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                  formatter={(value, _name, item) => {
                    const num = Number(value ?? 0);
                    const p = item?.payload as
                      | { trades: number; winRate: number; weekday: string }
                      | undefined;
                    if (!p) return [`${num.toFixed(2)}R`, 'Net R'];
                    return [
                      `${num >= 0 ? '+' : ''}${num.toFixed(2)}R (${p.trades} trades · ${p.winRate.toFixed(0)}% WR)`,
                      p.weekday,
                    ];
                  }}
                />
                <ReferenceLine y={0} stroke="#475569" />
                <Bar dataKey="netR" radius={[6, 6, 0, 0]}>
                  {weekdayData.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={
                        entry.netR > 0
                          ? '#10B981'
                          : entry.netR < 0
                          ? '#F43F5E'
                          : '#64748B'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 3. Order Type & Setup Split Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[#111827] border border-[#334155] rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-bold text-slate-100">
              Order Type Split ({VARIANT_DEFINITIONS[activeVariant].shortName})
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {orderSplits.map((item) => (
              <div
                key={item.label}
                className="bg-[#0B1120] border border-[#334155] rounded-xl p-3 space-y-1"
              >
                <div className="text-xs font-semibold text-slate-300">
                  {item.label}
                </div>
                <div
                  className={`text-base font-mono tabular-nums font-bold ${
                    item.netR > 0
                      ? 'text-emerald-400'
                      : item.netR < 0
                      ? 'text-rose-400'
                      : 'text-slate-300'
                  }`}
                >
                  {formatR(item.netR)}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-400">
                  {item.trades} trades · {item.winRate.toFixed(0)}% WR
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-[#111827] border border-[#334155] rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-bold text-slate-100">
              Setup Type Split ({VARIANT_DEFINITIONS[activeVariant].shortName})
            </h2>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {setupSplits.map((item) => (
              <div
                key={item.label}
                className="bg-[#0B1120] border border-[#334155] rounded-xl p-2.5 space-y-1"
              >
                <div className="text-xs font-semibold text-slate-300 truncate">
                  {item.label}
                </div>
                <div
                  className={`text-sm sm:text-base font-mono tabular-nums font-bold ${
                    item.netR > 0
                      ? 'text-emerald-400'
                      : item.netR < 0
                      ? 'text-rose-400'
                      : 'text-slate-300'
                  }`}
                >
                  {formatR(item.netR)}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-400">
                  {item.trades}T · {item.winRate.toFixed(0)}%
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Split: Confluence Tag Performance Table + Monthly P&L Calendar Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* 4. Confluence Tag Performance Table */}
        <div className="lg:col-span-6 bg-[#111827] border border-[#334155] rounded-2xl p-4 space-y-3">
          <h2 className="text-sm font-bold text-slate-100">
            Confluence Tag Performance ({VARIANT_DEFINITIONS[activeVariant].shortName})
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#334155] text-slate-400">
                  <th className="py-2 pr-2">Confluence / Regime Tag</th>
                  <th className="py-2 px-2 text-right">Trades</th>
                  <th className="py-2 px-2 text-right">WR%</th>
                  <th className="py-2 px-2 text-right">Net R</th>
                  <th className="py-2 pl-2 text-right">Exp R</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#334155]/60 font-mono tabular-nums">
                {tagPerformance.map((tp) => (
                  <tr key={tp.tag}>
                    <td className="py-2 pr-2 font-sans font-medium text-slate-200">
                      {tp.tag}
                    </td>
                    <td className="py-2 px-2 text-right text-slate-400">
                      {tp.trades}
                    </td>
                    <td className="py-2 px-2 text-right text-slate-300">
                      {tp.trades > 0 ? `${tp.winRate.toFixed(0)}%` : '—'}
                    </td>
                    <td
                      className={`py-2 px-2 text-right font-bold ${
                        tp.netR > 0
                          ? 'text-emerald-400'
                          : tp.netR < 0
                          ? 'text-rose-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {tp.trades > 0 ? formatR(tp.netR) : '—'}
                    </td>
                    <td className="py-2 pl-2 text-right text-slate-300">
                      {tp.trades > 0 ? formatR(tp.expectancyR) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* 5. Monthly P&L Calendar Heatmap */}
        <div className="lg:col-span-6 bg-[#111827] border border-[#334155] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-sky-400" />
              <h2 className="text-sm font-bold text-slate-100">
                Monthly P&amp;L Calendar ({VARIANT_DEFINITIONS[activeVariant].shortName})
              </h2>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="min-h-[36px] min-w-[36px] rounded-lg bg-[#0B1120] border border-[#334155] hover:border-slate-500 flex items-center justify-center text-slate-300 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-mono font-bold text-slate-200 px-2">
                {calendarMonth}
              </span>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="min-h-[36px] min-w-[36px] rounded-lg bg-[#0B1120] border border-[#334155] hover:border-slate-500 flex items-center justify-center text-slate-300 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-slate-400">
            <div>Mon</div>
            <div>Tue</div>
            <div>Wed</div>
            <div>Thu</div>
            <div>Fri</div>
            <div>Sat</div>
            <div>Sun</div>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {calendarCells.map((cell, idx) => {
              if (cell.day === null) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="h-14 rounded-lg bg-[#0B1120]/30 border border-transparent"
                  />
                );
              }
              const r = cell.r;
              let cellTone = 'bg-[#0B1120] border-[#334155]/70 text-slate-400';
              if (r !== null && r !== undefined) {
                if (r > 0) {
                  cellTone =
                    'bg-emerald-500/20 border-emerald-500/50 text-emerald-200';
                } else if (r < -0.1) {
                  cellTone = 'bg-rose-500/20 border-rose-500/50 text-rose-200';
                } else {
                  cellTone =
                    'bg-amber-500/20 border-amber-500/50 text-amber-200';
                }
              }

              return (
                <div
                  key={cell.dateStr}
                  className={`h-14 rounded-lg border p-1.5 flex flex-col justify-between ${cellTone}`}
                >
                  <div className="text-[10px] font-mono opacity-80">
                    {cell.day}
                  </div>
                  {r !== null && r !== undefined && (
                    <div className="text-[11px] font-mono tabular-nums font-bold text-right truncate">
                      {r > 0 ? `+${r.toFixed(2)}` : r.toFixed(2)}R
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
