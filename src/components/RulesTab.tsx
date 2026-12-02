import React, { useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  Grid,
  Info,
} from 'lucide-react';
import { DerivedSettings, VARIANT_IDS } from '../types/trading';
import { VARIANT_DEFINITIONS } from '../utils/tradingEngine';

interface RulesTabProps {
  derived: DerivedSettings;
}

const SESSION_CLOCK_ROWS = [
  {
    event: '09:30 NY Cash Open',
    ny: '09:30',
    uk: '14:30',
    eatWinter: '17:30 EAT',
    eatSummer: '16:30 EAT',
    role: 'Equities open; sit on hands and let opening volatility print.',
  },
  {
    event: '09:55 Ref Candle',
    ny: '09:55 – 10:00',
    uk: '14:55 – 15:00',
    eatWinter: '17:55 – 18:00',
    eatSummer: '16:55 – 17:00',
    role: 'Anchor candle. Measure exact High & Low at 10:00 close to get 50% Midpoint.',
  },
  {
    event: '10:00–10:15 Wait Window',
    ny: '10:00 – 10:15',
    uk: '15:00 – 15:15',
    eatWinter: '18:00 – 18:15',
    eatSummer: '17:00 – 17:15',
    role: 'Mandatory 3-candle wait. Check if price sweeps ±60pt invalidation levels.',
  },
  {
    event: '10:15 Order Placement',
    ny: '10:15',
    uk: '15:15',
    eatWinter: '18:15 EAT',
    eatSummer: '17:15 EAT',
    role: 'Place Stop (if inside zone) or Limit (if outside zone) at ±30pt edges.',
  },
  {
    event: '16:00 EOD Cutoff',
    ny: '16:00',
    uk: '21:00',
    eatWinter: '00:00 EAT',
    eatSummer: '23:00 EAT',
    role: 'Close any open trade at market and cancel unfilled pending orders.',
  },
];

const MECHANICAL_STEPS = [
  {
    step: '01. Anchor the 09:55 NY 5M Candle',
    detail:
      'Wait for the 09:55–10:00 NY 5-minute candle to close completely. Enable TradingView Magnet Mode and record the exact High and Low to compute the 50% Midpoint.',
  },
  {
    step: '02. Plot the ±30 Point Entry & Stop Zone',
    detail:
      'Add +30.0 pts (300 ticks) above Midpoint for Upper Edge (Long Entry / Short SL) and subtract -30.0 pts (300 ticks) below Midpoint for Lower Edge (Short Entry / Long SL). Total zone width = 60.0 pts (1.0R).',
  },
  {
    step: '03. Sit Through the 10:00–10:15 Wait Window',
    detail:
      'Never enter between 10:00 and 10:15 NY (the 10:00, 10:05, and 10:10 5M candles). Observe how price interacts with the zone and invalidation levels.',
  },
  {
    step: '04. Check ±60pt Invalidation Rules',
    detail:
      'If 10:00–10:15 High reaches Upper Edge + 60pt (Mid + 90pt), Longs are eliminated (Short_Only). If 10:00–10:15 Low reaches Lower Edge - 60pt (Mid - 90pt), Shorts are eliminated (Long_Only). If both are breached, take No_Trade.',
  },
  {
    step: '05. Determine Stop vs. Limit Order Type at 10:15 NY',
    detail:
      'At 10:15 NY open: if price is inside the ±30pt zone, place Stop orders at valid edges. If price is already above Upper Edge (and < +60pt invalidation), place a Long Limit pullback order at Upper Edge (and vice versa for Short Limit).',
  },
  {
    step: '06. Execute OCO & Manage Breakeven at +0.75R (+45pt)',
    detail:
      'Maximum 1 trade per day. Once one direction triggers, immediately cancel the opposite pending order. For Upgrade A & Upgrade B, move SL to exact Entry price once trade reaches +0.75R (+45.0 pts / 450 ticks).',
  },
  {
    step: '07. Hold to Target (+60pt / +90pt) or 16:00 NY EOD',
    detail:
      'Hold until TP (+1.0R = 60pt for Baseline/D, +1.5R = 90pt for Upgrades A/B/Alt) or SL (-60pt) is hit. If still open at 16:00 NY close, flatten at market and log net EOD points.',
  },
];

const GRADING_MATRIX_SCENARIOS = [
  {
    scenario: 'Clean 1.5R Win',
    desc: 'Reaches +45pt, never pulls back to entry, hits +60pt and +90pt.',
    hit45: 'Y',
    beStopped: 'N',
    hit60: 'Y',
    hit90: 'Y',
    hitSL: 'N',
    outcomes: 'Base: +0.98R | Up A/B: +1.48R | Alt: +1.48R',
  },
  {
    scenario: 'BE Stop → Later 1.5R',
    desc: 'Hits +45pt, pulls back to entry (stopped at BE), then rallies to +90pt.',
    hit45: 'Y',
    beStopped: 'Y',
    hit60: 'Y',
    hit90: 'Y',
    hitSL: 'N',
    outcomes: 'Base: +0.98R | Up A/B: -0.03R (BE) | Alt: +1.48R',
  },
  {
    scenario: '1.0R Hit → Reversed to SL',
    desc: 'Hits +45pt and +60pt, fails before +90pt, reverses through entry to -60pt SL.',
    hit45: 'Y',
    beStopped: 'Y',
    hit60: 'Y',
    hit90: 'N',
    hitSL: 'Y',
    outcomes: 'Base: +0.98R | Up A/B: -0.03R (BE) | Alt: -1.03R',
  },
  {
    scenario: 'BE Stop → Reversed to SL',
    desc: 'Reaches +45pt (not +60pt), reverses through entry all the way to -60pt SL.',
    hit45: 'Y',
    beStopped: 'Y',
    hit60: 'N',
    hit90: 'N',
    hitSL: 'Y',
    outcomes: 'Base: -1.03R | Up A/B: -0.03R (BE) | Alt: -1.03R',
  },
  {
    scenario: 'Direct Stop Loss',
    desc: 'Never reaches +45pt; goes straight to opposite zone edge (-60pt SL).',
    hit45: 'N',
    beStopped: 'N',
    hit60: 'N',
    hit90: 'N',
    hitSL: 'Y',
    outcomes: 'Base: -1.03R | Up A/B: -1.03R | Alt: -1.03R',
  },
  {
    scenario: '16:00 NY EOD Close',
    desc: 'Meanders all afternoon without touching TP or SL (nor BE stop).',
    hit45: 'N',
    beStopped: 'N',
    hit60: 'N',
    hit90: 'N',
    hitSL: 'N',
    outcomes: 'All active variants: (EOD_Pts / 60) - 0.025R',
  },
];

export const RulesTab: React.FC<RulesTabProps> = ({ derived }) => {
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});

  const toggleStep = (idx: number) => {
    setCheckedSteps((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  return (
    <div className="space-y-4 pb-24 lg:pb-10">
      {/* 1. Session Clock Reference Table */}
      <div className="bg-[#111827] border border-[#334155] rounded-2xl p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-sky-400" />
          <h2 className="text-sm font-bold text-slate-100">
            Session Clock Reference Table (NY · UK · Ethiopia EAT)
          </h2>
        </div>
        <p className="text-xs text-slate-400">
          Always keep your TradingView chart timezone locked to{' '}
          <span className="font-mono text-sky-300 font-semibold">
            UTC-5 / UTC-4 (America/New_York)
          </span>
          . Ethiopia (EAT, UTC+3) does not observe DST, so NY candle times shift
          by 1 hour between US Winter (EST) and US Summer (EDT).
        </p>

        <div className="overflow-x-auto -mx-4 px-4">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#334155] text-slate-400">
                <th className="py-2.5 pr-3">Session Milestone</th>
                <th className="py-2.5 px-2.5">NY Chart Time</th>
                <th className="py-2.5 px-2.5">UK Video Time</th>
                <th className="py-2.5 px-2.5">Ethiopia Winter (EST)</th>
                <th className="py-2.5 px-2.5">Ethiopia Summer (EDT)</th>
                <th className="py-2.5 pl-2.5">Action Required</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#334155]/60">
              {SESSION_CLOCK_ROWS.map((row) => (
                <tr key={row.event} className="hover:bg-slate-800/40">
                  <td className="py-2.5 pr-3 font-semibold text-slate-100 whitespace-nowrap">
                    {row.event}
                  </td>
                  <td className="py-2.5 px-2.5 font-mono tabular-nums font-bold text-sky-300 whitespace-nowrap">
                    {row.ny}
                  </td>
                  <td className="py-2.5 px-2.5 font-mono tabular-nums text-slate-300 whitespace-nowrap">
                    {row.uk}
                  </td>
                  <td className="py-2.5 px-2.5 font-mono tabular-nums text-amber-300 whitespace-nowrap">
                    {row.eatWinter}
                  </td>
                  <td className="py-2.5 px-2.5 font-mono tabular-nums text-emerald-300 whitespace-nowrap">
                    {row.eatSummer}
                  </td>
                  <td className="py-2.5 pl-2.5 text-slate-300 min-w-[220px]">
                    {row.role}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. TradingView Points vs. Ticks Guide */}
      <div className="bg-[#111827] border border-sky-500/40 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-bold text-slate-100">
              TradingView Points vs. Ticks Conversion Guide (NAS100USD)
            </h2>
          </div>
          <span className="text-xs font-mono text-sky-300">
            Tick Size = {derived.tickSize} (1 Point = {Math.round(1 / derived.tickSize)} Ticks)
          </span>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          On OANDA, Pepperstone, and CFD feeds where{' '}
          <span className="font-mono text-sky-300">NAS100USD</span> quotes with{' '}
          <strong>0.1 decimal precision</strong>, TradingView&apos;s Long/Short
          Position tool inputs distances in <strong>Ticks</strong> (10× Points):
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono tabular-nums">
          <div className="bg-[#0B1120] border border-[#334155] rounded-xl p-3">
            <div className="text-[11px] text-slate-400 font-sans">
              Half-Zone (Mid → Edge)
            </div>
            <div className="text-base font-bold text-sky-300 mt-0.5">
              {derived.halfZonePts.toFixed(1)} pts
            </div>
            <div className="text-xs text-slate-300">
              = {Math.round(derived.halfZonePts / derived.tickSize)} ticks
            </div>
          </div>

          <div className="bg-[#0B1120] border border-[#334155] rounded-xl p-3">
            <div className="text-[11px] text-slate-400 font-sans">
              BE Trigger (+{derived.beTriggerR}R)
            </div>
            <div className="text-base font-bold text-amber-300 mt-0.5">
              {derived.beTriggerPts.toFixed(1)} pts
            </div>
            <div className="text-xs text-slate-300">
              = {Math.round(derived.beTriggerPts / derived.tickSize)} ticks
            </div>
          </div>

          <div className="bg-[#0B1120] border border-[#334155] rounded-xl p-3">
            <div className="text-[11px] text-slate-400 font-sans">
              Full Zone / 1.0R SL &amp; TP
            </div>
            <div className="text-base font-bold text-emerald-300 mt-0.5">
              {derived.slPts.toFixed(1)} pts
            </div>
            <div className="text-xs text-slate-300">
              = {Math.round(derived.slPts / derived.tickSize)} ticks
            </div>
          </div>

          <div className="bg-[#0B1120] border border-[#334155] rounded-xl p-3">
            <div className="text-[11px] text-slate-400 font-sans">
              Extended {derived.extTargetR}R Target
            </div>
            <div className="text-base font-bold text-emerald-400 mt-0.5">
              {derived.extTpPts.toFixed(1)} pts
            </div>
            <div className="text-xs text-slate-300">
              = {Math.round(derived.extTpPts / derived.tickSize)} ticks
            </div>
          </div>
        </div>

        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-sky-500/10 border border-sky-500/30 text-xs text-sky-200">
          <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
          <div>
            <strong>Pro Tip — Enable TradingView Weak/Strong Magnet:</strong> Turn
            on the Magnet icon on the left drawing toolbar before anchoring your
            Fib Retracement (`0`, `0.5`, `1`) to the 09:55 NY High and Low wicks so
            your 50% Midpoint is accurate to the exact 0.01 point.
          </div>
        </div>
      </div>

      {/* 3. 7-Step Mechanical Replay Checklist */}
      <div className="bg-[#111827] border border-[#334155] rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-bold text-slate-100">
              7-Step Mechanical Replay &amp; Live Playbook
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            Tap steps to check off during live session
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {MECHANICAL_STEPS.map((item, idx) => {
            const done = Boolean(checkedSteps[idx]);
            return (
              <button
                key={item.step}
                type="button"
                onClick={() => toggleStep(idx)}
                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer flex items-start gap-3 ${
                  done
                    ? 'bg-emerald-500/10 border-emerald-500/40'
                    : 'bg-[#0B1120] border-[#334155] hover:border-slate-500'
                }`}
              >
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    done ? 'text-emerald-400' : 'text-slate-600'
                  }`}
                />
                <div className="space-y-1">
                  <div className="text-xs font-bold text-slate-100">
                    {item.step}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {item.detail}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Y/N Path Grading Matrix */}
      <div className="bg-[#111827] border border-[#334155] rounded-2xl p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Grid className="w-4 h-4 text-amber-400" />
          <h2 className="text-sm font-bold text-slate-100">
            Y/N Price-Path Grading Cheat Sheet (6 Common Scenarios)
          </h2>
        </div>
        <p className="text-xs text-slate-400">
          Use this reference matrix when logging trades manually to see how a
          single set of 5 Y/N flags grades all 5 strategy variants simultaneously.
        </p>

        <div className="overflow-x-auto -mx-4 px-4">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#334155] text-slate-400">
                <th className="py-2.5 pr-3">Price Action Scenario</th>
                <th className="py-2.5 px-2 text-center">Hit45</th>
                <th className="py-2.5 px-2 text-center">BE_Stop</th>
                <th className="py-2.5 px-2 text-center">Hit60</th>
                <th className="py-2.5 px-2 text-center">Hit90</th>
                <th className="py-2.5 px-2 text-center">HitSL</th>
                <th className="py-2.5 pl-3">Auto-Graded Net R Outcomes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#334155]/60">
              {GRADING_MATRIX_SCENARIOS.map((row) => (
                <tr key={row.scenario} className="hover:bg-slate-800/40">
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-slate-100">
                      {row.scenario}
                    </div>
                    <div className="text-[11px] text-slate-400">{row.desc}</div>
                  </td>
                  {(['hit45', 'beStopped', 'hit60', 'hit90', 'hitSL'] as const).map(
                    (k) => (
                      <td
                        key={k}
                        className="py-2.5 px-2 text-center font-mono font-bold"
                      >
                        <span
                          className={`inline-block w-6 py-0.5 rounded ${
                            row[k] === 'Y'
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {row[k]}
                        </span>
                      </td>
                    )
                  )}
                  <td className="py-2.5 pl-3 font-mono tabular-nums text-sky-300 whitespace-nowrap">
                    {row.outcomes}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. 5-Variant Definitions & 3-Year Historical Benchmark Table */}
      <div className="bg-[#111827] border border-[#334155] rounded-2xl p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Award className="w-4 h-4 text-emerald-400" />
          <h2 className="text-sm font-bold text-slate-100">
            5-Variant Definitions &amp; 3-Year Historical Quantitative Benchmark
          </h2>
        </div>

        <div className="overflow-x-auto -mx-4 px-4">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#334155] text-slate-400">
                <th className="py-2.5 pr-3">Variant</th>
                <th className="py-2.5 px-2.5">Rule Specification</th>
                <th className="py-2.5 px-2.5 text-right">3-Yr Net R</th>
                <th className="py-2.5 px-2.5 text-right">3-Yr PF</th>
                <th className="py-2.5 pl-2.5 text-right">3-Yr WR%</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#334155]/60">
              {VARIANT_IDS.map((vid) => {
                const def = VARIANT_DEFINITIONS[vid];
                const isPrimary = vid === 'upgradeB';
                return (
                  <tr
                    key={vid}
                    className={
                      isPrimary ? 'bg-emerald-500/10' : 'hover:bg-slate-800/40'
                    }
                  >
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: def.color }}
                        />
                        <div>
                          <div className="font-bold text-slate-100">
                            {def.name}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {def.subtitle}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-2.5 text-slate-300 max-w-md">
                      {def.description}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums font-bold text-emerald-400 whitespace-nowrap">
                      {def.benchmark3YrR}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums font-semibold text-sky-300 whitespace-nowrap">
                      {def.benchmark3YrPF}
                    </td>
                    <td className="py-3 pl-2.5 text-right font-mono tabular-nums text-slate-200 whitespace-nowrap">
                      {def.benchmark3YrWR}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
