import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  FirstExits,
  ExitOutcome,
  ALL_CONFLUENCE_TAGS,
  ComplianceChecks,
  ConfluenceTag,
  DerivedSettings,
  OrderType,
  SetupType,
  TradeDirection,
  TradeEntry,
  TradeMode,
  VARIANT_IDS,
  YNFlag,
} from '../types/trading';
import {
  VARIANT_DEFINITIONS,
  calculateComplianceScore,
  calculateZoneLevels,
  evaluateWaitWindowInvalidation,
  formatPointsWithTicks,
  formatR,
  getWeekdayFromDateString,
  gradeTradeVariants,
  exitCandidates,
  deriveSettings,
} from '../utils/tradingEngine';
import { LiveSessionStrip } from './LiveSessionStrip';

interface LogTradeTabProps {
  derived: DerivedSettings;
  editingTrade: TradeEntry | null;
  onSaveTrade: (trade: TradeEntry) => void;
  onCancelEdit: () => void;
}

const DEFAULT_COMPLIANCE: ComplianceChecks = {
  anchored0955: true,
  waited1015: true,
  checkedInvalidation: true,
  maxOneTrade: true,
  followedSpreadEod: true,
};

interface ScenarioPreset {
  id: string;
  label: string;
  sub: string;
  flags: {
    hit45: YNFlag;
    beStopped: YNFlag;
    hit60: YNFlag;
    hit90: YNFlag;
    hitSL: YNFlag;
  };
  firstExits?: FirstExits;
  focusEod?: boolean;
}

const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: 'clean-15r',
    label: 'Clean 1.5R Win',
    sub: 'Y · N · Y · Y · N',
    flags: { hit45: 'Y', beStopped: 'N', hit60: 'Y', hit90: 'Y', hitSL: 'N' },
  },
  {
    id: 'be-then-15r',
    firstExits: { withBE: 'BE' },
    label: 'BE Stop → 1.5R',
    sub: 'Y · Y · Y · Y · N',
    flags: { hit45: 'Y', beStopped: 'Y', hit60: 'Y', hit90: 'Y', hitSL: 'N' },
  },
  {
    id: '10r-rev-sl',
    firstExits: { baseline: 'TP', withBE: 'BE' },
    label: '1.0R → Reversed to SL',
    sub: 'Y · Y · Y · N · Y',
    flags: { hit45: 'Y', beStopped: 'Y', hit60: 'Y', hit90: 'N', hitSL: 'Y' },
  },
  {
    id: 'be-then-sl',
    firstExits: { withBE: 'BE' },
    label: 'BE Stop → SL',
    sub: 'Y · Y · N · N · Y',
    flags: { hit45: 'Y', beStopped: 'Y', hit60: 'N', hit90: 'N', hitSL: 'Y' },
  },
  {
    id: 'direct-sl',
    label: 'Direct SL',
    sub: 'N · N · N · N · Y',
    flags: { hit45: 'N', beStopped: 'N', hit60: 'N', hit90: 'N', hitSL: 'Y' },
  },
  {
    id: 'eod-close',
    label: 'EOD Close',
    sub: 'N · N · N · N · N',
    flags: { hit45: 'N', beStopped: 'N', hit60: 'N', hit90: 'N', hitSL: 'N' },
    focusEod: true,
  },
];

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const LogTradeTab: React.FC<LogTradeTabProps> = ({
  derived: currentDerived,
  editingTrade,
  onSaveTrade,
  onCancelEdit,
}) => {
  const derived = editingTrade?.settingsSnapshot ? deriveSettings(editingTrade.settingsSnapshot) : currentDerived;
  const [firstExits, setFirstExits] = useState<FirstExits>({});
  const [mode, setMode] = useState<TradeMode>('Backtest Replay');
  const [date, setDate] = useState<string>(getTodayIsoDate);
  const [refHighStr, setRefHighStr] = useState<string>('28204.92');
  const [refLowStr, setRefLowStr] = useState<string>('28133.79');
  const [showWaitWindow, setShowWaitWindow] = useState<boolean>(false);
  const [waitHighStr, setWaitHighStr] = useState<string>('');
  const [waitLowStr, setWaitLowStr] = useState<string>('');

  const [setupType, setSetupType] = useState<SetupType>('OCO_Both');
  const [direction, setDirection] = useState<TradeDirection>('LONG');
  const [orderType, setOrderType] = useState<OrderType>('Stop');

  const [hit45, setHit45] = useState<YNFlag>('Y');
  const [beStopped, setBeStopped] = useState<YNFlag>('N');
  const [hit60, setHit60] = useState<YNFlag>('Y');
  const [hit90, setHit90] = useState<YNFlag>('Y');
  const [hitSL, setHitSL] = useState<YNFlag>('N');
  const [eodPtsStr, setEodPtsStr] = useState<string>('');
  const [activePresetId, setActivePresetId] = useState<string | null>('clean-15r');

  const [complianceChecks, setComplianceChecks] =
    useState<ComplianceChecks>(DEFAULT_COMPLIANCE);
  const [tags, setTags] = useState<ConfluenceTag[]>(['Clean Trend']);
  const [screenshotUrl, setScreenshotUrl] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  const [copiedLevels, setCopiedLevels] = useState<boolean>(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const eodInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync editingTrade when loaded from Trades tab
  useEffect(() => {
    if (editingTrade) {
      setFirstExits(editingTrade.firstExits || {});
      setMode(editingTrade.mode);
      setDate(editingTrade.date);
      setRefHighStr(String(editingTrade.refHigh));
      setRefLowStr(String(editingTrade.refLow));
      const hasWait =
        (editingTrade.waitHigh !== null && editingTrade.waitHigh !== undefined) ||
        (editingTrade.waitLow !== null && editingTrade.waitLow !== undefined);
      setShowWaitWindow(Boolean(hasWait));
      setWaitHighStr(
        editingTrade.waitHigh !== null && editingTrade.waitHigh !== undefined
          ? String(editingTrade.waitHigh)
          : ''
      );
      setWaitLowStr(
        editingTrade.waitLow !== null && editingTrade.waitLow !== undefined
          ? String(editingTrade.waitLow)
          : ''
      );
      setSetupType(editingTrade.setupType);
      setDirection(editingTrade.direction);
      setOrderType(editingTrade.orderType);
      setHit45(editingTrade.hit45);
      setBeStopped(editingTrade.hit45 === 'N' ? 'N' : editingTrade.beStopped);
      setHit60(editingTrade.hit60);
      setHit90(editingTrade.hit90);
      setHitSL(editingTrade.hitSL);
      setEodPtsStr(
        editingTrade.eodPts !== null && editingTrade.eodPts !== undefined
          ? String(editingTrade.eodPts)
          : ''
      );
      setComplianceChecks(editingTrade.complianceChecks || DEFAULT_COMPLIANCE);
      setTags(editingTrade.tags || []);
      setScreenshotUrl(editingTrade.screenshotUrl || '');
      setNotes(editingTrade.notes || '');
      setActivePresetId(null);
      setValidationError(null);
    }
  }, [editingTrade]);

  const refHigh = parseFloat(refHighStr);
  const refLow = parseFloat(refLowStr);
  const validPrices =
    !Number.isNaN(refHigh) &&
    !Number.isNaN(refLow) &&
    refHigh > 0 &&
    refLow > 0 &&
    refHigh >= refLow;

  const levels = calculateZoneLevels(
    validPrices ? refHigh : 28200,
    validPrices ? refLow : 28140,
    derived
  );

  const waitHigh = waitHighStr.trim() !== '' ? parseFloat(waitHighStr) : null;
  const waitLow = waitLowStr.trim() !== '' ? parseFloat(waitLowStr) : null;

  const waitEvaluation = validPrices
    ? evaluateWaitWindowInvalidation(waitHigh, waitLow, levels)
    : null;

  // Automatically update setupType when wait window inputs change
  useEffect(() => {
    if (waitEvaluation) {
      setSetupType(waitEvaluation.recommendedSetup);
      if (waitEvaluation.recommendedSetup === 'No_Trade') {
        setDirection('NONE');
        setOrderType('NONE');
      } else if (
        waitEvaluation.recommendedSetup === 'Long_Only' &&
        direction === 'SHORT'
      ) {
        setDirection('LONG');
      } else if (
        waitEvaluation.recommendedSetup === 'Short_Only' &&
        direction === 'LONG'
      ) {
        setDirection('SHORT');
      }
    }
  }, [waitEvaluation?.recommendedSetup]);

  // Enforce BE Stopped = 'N' if Hit +0.75R is 'N'
  const handleHit45Change = (val: YNFlag) => {
    setHit45(val);
    if (val === 'N') {
      setBeStopped('N');
    }
    setFirstExits({});
    setActivePresetId(null);
  };

  const applyPreset = (preset: ScenarioPreset) => {
    setFirstExits(preset.firstExits || {});
    setHit45(preset.flags.hit45);
    setBeStopped(preset.flags.beStopped);
    setHit60(preset.flags.hit60);
    setHit90(preset.flags.hit90);
    setHitSL(preset.flags.hitSL);
    setActivePresetId(preset.id);
    if (preset.focusEod) {
      setTimeout(() => {
        eodInputRef.current?.focus();
      }, 50);
    } else {
      setEodPtsStr('');
    }
  };

  const weekday = getWeekdayFromDateString(date);
  const isMonday = weekday === 'Monday';

  const eodPts =
    eodPtsStr.trim() !== '' && !Number.isNaN(parseFloat(eodPtsStr))
      ? parseFloat(eodPtsStr)
      : null;

  const needsEodHighlight =
    direction !== 'NONE' &&
    setupType !== 'No_Trade' &&
    hit60 === 'N' &&
    hit90 === 'N' &&
    hitSL === 'N' &&
    !(hit45 === 'Y' && beStopped === 'Y');

  const previewGrades = gradeTradeVariants(
    {
      date,
      firstExits,
      setupType,
      direction,
      orderType,
      hit45,
      beStopped: hit45 === 'N' ? 'N' : beStopped,
      hit60,
      hit90,
      hitSL,
      eodPts,
    },
    derived
  );

  const complianceScore = calculateComplianceScore(complianceChecks);

  const handleCopyLevels = () => {
    if (!validPrices) return;
    const text = [
      `NAS100 09:55 NY Levels (${date} · ${weekday})`,
      `09:55 High: ${refHigh.toFixed(2)} | Low: ${refLow.toFixed(2)} | Range: ${levels.candleRange.toFixed(2)} pts`,
      `50% Midpoint: ${levels.mid.toFixed(2)}`,
      `Upper Edge (Long Entry / Short SL): ${levels.upper.toFixed(2)}`,
      `Lower Edge (Short Entry / Long SL): ${levels.lower.toFixed(2)}`,
      `Upside Invalidation (+${derived.invalidationPts}pt): ${levels.elimUp.toFixed(2)}`,
      `Downside Invalidation (-${derived.invalidationPts}pt): ${levels.elimDown.toFixed(2)}`,
      `Long Targets -> BE (+${derived.beTriggerPts}pt): ${levels.longBeTrigger.toFixed(2)} | 1.0R (+${derived.slPts}pt): ${levels.longTp10.toFixed(2)} | 1.5R (+${derived.extTpPts}pt): ${levels.longTp15.toFixed(2)}`,
      `Short Targets -> BE (-${derived.beTriggerPts}pt): ${levels.shortBeTrigger.toFixed(2)} | 1.0R (-${derived.slPts}pt): ${levels.shortTp10.toFixed(2)} | 1.5R (-${derived.extTpPts}pt): ${levels.shortTp15.toFixed(2)}`,
    ].join('\n');

    navigator.clipboard?.writeText(text);
    setCopiedLevels(true);
    setTimeout(() => setCopiedLevels(false), 2000);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 800;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.7);
          setScreenshotUrl(compressedDataUrl);
        }
      };
      if (typeof ev.target?.result === 'string') {
        img.src = ev.target.result;
      }
    };
    reader.readAsDataURL(file);
  };

  const toggleTag = (tag: ConfluenceTag) => {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (!date) {
      setValidationError('Please select a valid trading date.');
      return;
    }
    if (Number.isNaN(refHigh) || Number.isNaN(refLow) || refHigh <= 0 || refLow <= 0) {
      setValidationError('Please enter valid 09:55 NY High and Low prices.');
      return;
    }
    if (refHigh < refLow) {
      setValidationError('09:55 NY High must be greater than or equal to 09:55 NY Low.');
      return;
    }

    const entry: TradeEntry = {
      firstExits: { ...firstExits },
      settingsSnapshot: editingTrade?.settingsSnapshot || { ...derived },
      settingsInferred: editingTrade?.settingsInferred ?? false,
      id: editingTrade ? editingTrade.id : `trade-${Date.now()}`,
      date,
      mode,
      refHigh,
      refLow,
      waitHigh,
      waitLow,
      setupType,
      direction,
      orderType,
      hit45,
      beStopped: hit45 === 'N' ? 'N' : beStopped,
      hit60,
      hit90,
      hitSL,
      eodPts,
      complianceChecks,
      complianceScore,
      tags,
      screenshotUrl: screenshotUrl.trim() || undefined,
      notes: notes.trim(),
      isSample: false,
      createdAt: editingTrade ? editingTrade.createdAt : Date.now(),
    };

    onSaveTrade(entry);
    setSaveFeedback(
      editingTrade
        ? `Updated trade for ${date} (${weekday})`
        : `Logged trade for ${date} (${weekday})`
    );
    setTimeout(() => setSaveFeedback(null), 3500);
  };

  const getRBadgeTone = (r: number | null) => {
    if (r === null) return 'bg-slate-800/90 text-slate-400 border-slate-700';
    if (r > 0) return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40';
    if (r < -0.1) return 'bg-rose-500/15 text-rose-300 border-rose-500/40';
    return 'bg-amber-500/15 text-amber-300 border-amber-500/40';
  };

  return (
    <form onSubmit={handleSave} className="space-y-4 pb-24 lg:pb-10">
      {editingTrade?.settingsSnapshot && (
        <p className="text-xs text-sky-200">Using this trade’s saved settings: {derived.slPts} point stop, {derived.extTargetR}R extended target, ${derived.riskDollars.toFixed(2)} risk. Global setting changes apply to new entries.</p>
      )}
      {/* 1. Live Session Status Strip */}
      <LiveSessionStrip />

      {/* Editing Banner if active */}
      {editingTrade && (
        <div className="bg-sky-500/15 border border-sky-500/40 rounded-xl p-3.5 flex items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-sky-200 font-medium">
            Editing trade from <span className="font-mono font-semibold">{editingTrade.date}</span>
          </div>
          <button
            type="button"
            onClick={onCancelEdit}
            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Cancel Edit
          </button>
        </div>
      )}

      {/* 2. Mode & Date Header */}
      <div className="bg-[#111827] border border-[#334155] rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Mode Segmented Toggle */}
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Session Mode
            </label>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#0B1120] border border-[#334155] rounded-xl">
              {(['Backtest Replay', 'Live / Prop'] as TradeMode[]).map((m) => {
                const active = mode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? m === 'Live / Prop'
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-sky-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Date Picker + Weekday Display */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="trade-date-input" className="text-xs font-medium text-slate-400">
                Session Date (NY)
              </label>
              <span className="text-xs font-mono font-semibold text-sky-400">
                {weekday}
              </span>
            </div>
            <input
              id="trade-date-input"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[46px] px-3.5 py-2.5 bg-[#0B1120] border border-sky-500/40 focus:border-sky-400 rounded-xl text-sm font-mono tabular-nums text-sky-100 focus:outline-none"
            />
          </div>
        </div>

        {/* Monday Notice */}
        {isMonday && (
          <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/40 text-amber-300 text-xs font-medium">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Monday — Skipped by Upgrade B &amp; Alt No-BE</span>
          </div>
        )}
      </div>

      {/* Main 2-Column Responsive Split on Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Column: Section 1 (09:55 Candle & Live Calculator) + Section 2 (Entry Details) */}
        <div className="lg:col-span-6 space-y-4">
          {/* 3. Section 1 — 09:55 NY Reference Candle & Auto Zone Calculator */}
          <div className="bg-[#111827] border border-[#334155] rounded-2xl p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calculator className="w-4 h-4 text-sky-400" />
                <h2 className="text-sm font-bold text-slate-100">
                  1. 09:55 NY Reference Candle &amp; Zone Calculator
                </h2>
              </div>
              <button
                type="button"
                onClick={handleCopyLevels}
                disabled={!validPrices}
                className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[#1E293B] hover:bg-slate-700 border border-[#334155] text-xs font-semibold text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
                aria-label="Copy calculated zone levels"
              >
                {copiedLevels ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-300">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-sky-400" />
                    <span>Copy Levels</span>
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="ref-high-input"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  09:55 High
                </label>
                <input
                  id="ref-high-input"
                  type="text"
                  inputMode="decimal"
                  value={refHighStr}
                  onChange={(e) => setRefHighStr(e.target.value)}
                  placeholder="28204.92"
                  className="w-full min-h-[46px] px-3.5 py-2.5 bg-[#0B1120] border border-sky-500/40 focus:border-sky-400 rounded-xl text-base font-mono tabular-nums font-semibold text-sky-200 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="ref-low-input"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  09:55 Low
                </label>
                <input
                  id="ref-low-input"
                  type="text"
                  inputMode="decimal"
                  value={refLowStr}
                  onChange={(e) => setRefLowStr(e.target.value)}
                  placeholder="28133.79"
                  className="w-full min-h-[46px] px-3.5 py-2.5 bg-[#0B1120] border border-sky-500/40 focus:border-sky-400 rounded-xl text-base font-mono tabular-nums font-semibold text-sky-200 focus:outline-none"
                />
              </div>
            </div>

            {/* Optional Collapsible Wait Window Inputs (10:00–10:15) */}
            <div className="border-t border-[#334155]/70 pt-3">
              <button
                type="button"
                onClick={() => setShowWaitWindow((prev) => !prev)}
                className="w-full min-h-[40px] flex items-center justify-between text-xs font-semibold text-sky-400 hover:text-sky-300 transition-colors cursor-pointer"
                aria-expanded={showWaitWindow}
              >
                <span>
                  Optional: 10:00–10:15 Wait Window High/Low (Auto-Invalidation Check)
                </span>
                {showWaitWindow ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>

              {showWaitWindow && (
                <div className="mt-3 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="wait-high-input"
                        className="block text-xs text-slate-400 mb-1"
                      >
                        Wait Window High (10:00–10:15)
                      </label>
                      <input
                        id="wait-high-input"
                        type="text"
                        inputMode="decimal"
                        value={waitHighStr}
                        onChange={(e) => setWaitHighStr(e.target.value)}
                        placeholder={`e.g. ${levels.elimUp.toFixed(2)}`}
                        className="w-full min-h-[44px] px-3 py-2 bg-[#0B1120] border border-[#334155] focus:border-sky-400 rounded-xl text-sm font-mono tabular-nums text-sky-200 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="wait-low-input"
                        className="block text-xs text-slate-400 mb-1"
                      >
                        Wait Window Low (10:00–10:15)
                      </label>
                      <input
                        id="wait-low-input"
                        type="text"
                        inputMode="decimal"
                        value={waitLowStr}
                        onChange={(e) => setWaitLowStr(e.target.value)}
                        placeholder={`e.g. ${levels.elimDown.toFixed(2)}`}
                        className="w-full min-h-[44px] px-3 py-2 bg-[#0B1120] border border-[#334155] focus:border-sky-400 rounded-xl text-sm font-mono tabular-nums text-sky-200 focus:outline-none"
                      />
                    </div>
                  </div>

                  {waitEvaluation && (
                    <div className="px-3 py-2 rounded-xl bg-sky-500/10 border border-sky-500/30 text-xs text-sky-200 flex items-start gap-2">
                      <Sparkles className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold">
                          Auto-Selected {waitEvaluation.recommendedSetup}:
                        </span>{' '}
                        {waitEvaluation.explanation}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Live Calculated Levels Card */}
            <div className="bg-[#0B1120] border border-[#334155] rounded-xl p-3.5 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="text-xs text-slate-400">
                  09:55 Range:{' '}
                  <span className="font-mono tabular-nums font-semibold text-slate-200">
                    {formatPointsWithTicks(levels.candleRange, derived.tickSize)}
                  </span>
                </div>
                {levels.exceedsFullZone && (
                  <span className="text-xs font-medium text-amber-300 bg-amber-500/15 border border-amber-500/40 px-2 py-0.5 rounded-md">
                    High Vol: Candle exceeds full zone (&gt;{derived.slPts}pt)
                  </span>
                )}
              </div>

              {/* Core Zone Trio */}
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-[#111827] border border-emerald-500/30 rounded-lg p-2">
                  <div className="text-[11px] text-emerald-400 font-medium">
                    Upper Edge (Long)
                  </div>
                  <div className="text-sm sm:text-base font-mono tabular-nums font-bold text-emerald-300 mt-0.5">
                    {levels.upper.toFixed(2)}
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    +{derived.halfZonePts}pt / Short SL
                  </div>
                </div>

                <div className="bg-[#111827] border border-sky-500/30 rounded-lg p-2">
                  <div className="text-[11px] text-sky-400 font-medium">
                    50% Midpoint
                  </div>
                  <div className="text-sm sm:text-base font-mono tabular-nums font-bold text-sky-200 mt-0.5">
                    {levels.mid.toFixed(2)}
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    Anchor Reference
                  </div>
                </div>

                <div className="bg-[#111827] border border-rose-500/30 rounded-lg p-2">
                  <div className="text-[11px] text-rose-400 font-medium">
                    Lower Edge (Short)
                  </div>
                  <div className="text-sm sm:text-base font-mono tabular-nums font-bold text-rose-300 mt-0.5">
                    {levels.lower.toFixed(2)}
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    -{derived.halfZonePts}pt / Long SL
                  </div>
                </div>
              </div>

              {/* Detailed Long vs Short Targets & Invalidation Table */}
              <div className="grid grid-cols-2 gap-2.5 pt-1 text-xs">
                <div className="bg-[#111827]/90 border border-[#334155]/80 rounded-lg p-2.5 space-y-1.5">
                  <div className="font-semibold text-emerald-400 border-b border-slate-800 pb-1">
                    LONG Ladder (Entry {levels.upper.toFixed(2)})
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Up Invalidation:</span>
                    <span className="font-mono tabular-nums text-amber-300">
                      {levels.elimUp.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">
                      BE Trigger (+{derived.beTriggerPts}pt):
                    </span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {levels.longBeTrigger.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">
                      1.0R TP (+{derived.slPts}pt):
                    </span>
                    <span className="font-mono tabular-nums text-emerald-300">
                      {levels.longTp10.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">
                      1.5R TP (+{derived.extTpPts}pt):
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-emerald-400">
                      {levels.longTp15.toFixed(2)}
                    </span>
                  </div>
                </div>

                <div className="bg-[#111827]/90 border border-[#334155]/80 rounded-lg p-2.5 space-y-1.5">
                  <div className="font-semibold text-rose-400 border-b border-slate-800 pb-1">
                    SHORT Ladder (Entry {levels.lower.toFixed(2)})
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Dn Invalidation:</span>
                    <span className="font-mono tabular-nums text-amber-300">
                      {levels.elimDown.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">
                      BE Trigger (-{derived.beTriggerPts}pt):
                    </span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {levels.shortBeTrigger.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">
                      1.0R TP (-{derived.slPts}pt):
                    </span>
                    <span className="font-mono tabular-nums text-emerald-300">
                      {levels.shortTp10.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">
                      1.5R TP (-{derived.extTpPts}pt):
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-emerald-400">
                      {levels.shortTp15.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4. Section 2 — Entry Details (Large Segmented Toggles) */}
          <div className="bg-[#111827] border border-[#334155] rounded-2xl p-4 space-y-4">
            <h2 className="text-sm font-bold text-slate-100">
              2. 10:15 NY Entry Details
            </h2>

            {/* Setup Type */}
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Setup Type (after 10:00–10:15 Wait Window)
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {(
                  ['OCO_Both', 'Long_Only', 'Short_Only', 'No_Trade'] as SetupType[]
                ).map((st) => {
                  const active = setupType === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setSetupType(st);
                        if (st === 'No_Trade') {
                          setDirection('NONE');
                          setOrderType('NONE');
                        } else if (st === 'Long_Only') {
                          setDirection('LONG');
                        } else if (st === 'Short_Only') {
                          setDirection('SHORT');
                        }
                      }}
                      className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-600 text-white border-sky-400 shadow-sm'
                          : 'bg-[#0B1120] text-slate-300 border-[#334155] hover:border-slate-500'
                      }`}
                    >
                      {st.replace('_', ' ')}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Direction */}
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Triggered Direction
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['LONG', 'SHORT', 'NONE'] as TradeDirection[]).map((dir) => {
                  const active = direction === dir;
                  let activeClass = 'bg-slate-700 text-white border-slate-500';
                  if (dir === 'LONG') {
                    activeClass =
                      'bg-emerald-600 text-white border-emerald-400 shadow-sm';
                  } else if (dir === 'SHORT') {
                    activeClass = 'bg-rose-600 text-white border-rose-400 shadow-sm';
                  }
                  return (
                    <button
                      key={dir}
                      type="button"
                      onClick={() => {
                        setDirection(dir);
                        if (dir === 'NONE') setOrderType('NONE');
                        else if (orderType === 'NONE') setOrderType('Stop');
                      }}
                      className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                        active
                          ? activeClass
                          : 'bg-[#0B1120] text-slate-300 border-[#334155] hover:border-slate-500'
                      }`}
                    >
                      {dir}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Order Type */}
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Order Type at 10:15 NY
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['Stop', 'Limit', 'NONE'] as OrderType[]).map((ot) => {
                  const active = orderType === ot;
                  return (
                    <button
                      key={ot}
                      type="button"
                      onClick={() => setOrderType(ot)}
                      className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-600 text-white border-sky-400 shadow-sm'
                          : 'bg-[#0B1120] text-slate-300 border-[#334155] hover:border-slate-500'
                      }`}
                    >
                      {ot}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Section 3 (Price Path & Presets) + Section 4 (Compliance, Tags, Screenshot, Notes) */}
        <div className="lg:col-span-6 space-y-4">
          {/* 5. Section 3 — Price Path (10:15–16:00 NY) with One-Tap Scenario Presets */}
          <div className="bg-[#111827] border border-[#334155] rounded-2xl p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-100">
                3. Price Path (10:15–16:00 NY)
              </h2>
              <span className="text-[11px] text-slate-400">
                1-Tap Scenario Presets
              </span>
            </div>

            {/* Quick-Fill Scenario Presets */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {SCENARIO_PRESETS.map((preset) => {
                const isSelected = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className={`min-h-[48px] px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-center ${
                      isSelected
                        ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                        : 'bg-[#0B1120] border-[#334155] text-slate-200 hover:border-slate-500'
                    }`}
                  >
                    <div className="text-xs font-semibold leading-tight">
                      {preset.label}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                      {preset.sub}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Individual Y/N Toggles */}
            <div className="space-y-2.5 pt-1">
              {[
                {
                  label: `Hit +${derived.beTriggerR}R (+${derived.beTriggerPts} pt)?`,
                  sub: 'Reached breakeven activation trigger',
                  value: hit45,
                  onChange: handleHit45Change,
                  disabled: false,
                },
                {
                  label: `BE Stopped (returned to entry after +${derived.beTriggerPts} pt)?`,
                  sub:
                    hit45 === 'N'
                      ? 'Auto-disabled when +0.75R was not reached'
                      : 'Returned to entry after activation; confirm the first exit below',
                  value: hit45 === 'N' ? 'N' : beStopped,
                  onChange: (v: YNFlag) => {
                    setBeStopped(v);
                    setFirstExits({});
                    setActivePresetId(null);
                  },
                  disabled: hit45 === 'N',
                },
                {
                  label: `Hit +1.0R (+${derived.slPts} pt)?`,
                  sub: 'Baseline & Upgrade D target reached',
                  value: hit60,
                  onChange: (v: YNFlag) => {
                    setHit60(v);
                    setFirstExits({});
                    setActivePresetId(null);
                  },
                  disabled: false,
                },
                {
                  label: `Hit +${derived.extTargetR}R (+${derived.extTpPts} pt)?`,
                  sub: 'Extended target reached (Upgrade A/B & Alt No-BE)',
                  value: hit90,
                  onChange: (v: YNFlag) => {
                    setHit90(v);
                    setFirstExits({});
                    setActivePresetId(null);
                  },
                  disabled: false,
                },
                {
                  label: `Hit SL (-${derived.slPts} pt)?`,
                  sub: 'Opposite zone edge stop loss touched',
                  value: hitSL,
                  onChange: (v: YNFlag) => {
                    setHitSL(v);
                    setFirstExits({});
                    setActivePresetId(null);
                  },
                  disabled: false,
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className={`flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#0B1120] border border-[#334155] ${
                    item.disabled ? 'opacity-50' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-200">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {item.sub}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 shrink-0 w-28">
                    {(['Y', 'N'] as YNFlag[]).map((flag) => {
                      const active = item.value === flag;
                      return (
                        <button
                          key={flag}
                          type="button"
                          disabled={item.disabled}
                          onClick={() => item.onChange(flag)}
                          aria-label={`${item.label} ${flag}`}
                          className={`min-h-[44px] rounded-lg text-xs font-mono font-bold border transition-colors cursor-pointer disabled:cursor-not-allowed ${
                            active
                              ? flag === 'Y'
                                ? 'bg-emerald-600 text-white border-emerald-400'
                                : 'bg-slate-700 text-slate-100 border-slate-500'
                              : 'bg-[#111827] text-slate-400 border-[#334155]'
                          }`}
                        >
                          {flag}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {direction !== 'NONE' && setupType !== 'No_Trade' && (
              <div className="space-y-3 rounded-xl border border-amber-500/40 p-3">
                <h3 className="text-sm font-semibold">Confirm the first exit</h3>
                <p className="text-xs text-slate-400">For each strategy, select what ended the trade first. Later price moves do not change that result. Leave unknown ordering unresolved; it will not count in statistics.</p>
                {([
                  ['baseline', '1R target, no breakeven'],
                  ['extended', `${derived.extTargetR}R target, no breakeven`],
                  ['withBE', `${derived.extTargetR}R target, with breakeven`],
                ] as const).map(([kind, label]) => {
                  const candidates = exitCandidates({ date, setupType, direction, orderType, hit45, beStopped, hit60, hit90, hitSL, eodPts }, kind);
                  return (
                    <label key={kind} className="block text-xs text-slate-200">
                      {label}
                      <select aria-label={`First exit: ${label}`} value={firstExits[kind] || ''}
                        onChange={e => setFirstExits(prev => ({ ...prev, [kind]: (e.target.value || undefined) as ExitOutcome | undefined }))}
                        className="mt-1 block w-full min-h-[44px] rounded-lg bg-slate-800 px-3">
                        <option value="">{candidates.length === 1 ? `Only recorded exit: ${candidates[0]}` : 'Unknown — excluded until resolved'}</option>
                        {candidates.map(exit => <option key={exit} value={exit}>{exit === 'TP' ? 'Target hit first' : exit === 'SL' ? 'Stop loss hit first' : exit === 'BE' ? 'Breakeven stop hit first' : 'Closed at end of day'}</option>)}
                      </select>
                    </label>
                  );
                })}
              </div>
            )}

            {/* 16:00 NY EOD Points Input */}
            <div
              className={`p-3 rounded-xl border transition-colors ${
                needsEodHighlight
                  ? 'bg-amber-500/10 border-amber-400'
                  : 'bg-[#0B1120] border-[#334155]'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="eod-pts-input"
                  className="text-xs font-semibold text-slate-200"
                >
                  16:00 NY EOD Points (if neither TP nor SL hit)
                </label>
                {needsEodHighlight && (
                  <span className="text-[11px] font-semibold text-amber-300">
                    Required for EOD exit
                  </span>
                )}
              </div>
              <input
                ref={eodInputRef}
                id="eod-pts-input"
                type="text"
                inputMode="decimal"
                value={eodPtsStr}
                onChange={(e) => setEodPtsStr(e.target.value)}
                placeholder="e.g. +24.5 or -18.0 (leave blank if TP/SL hit)"
                className="w-full min-h-[44px] px-3.5 py-2 bg-[#111827] border border-sky-500/40 focus:border-sky-400 rounded-xl text-sm font-mono tabular-nums text-sky-200 focus:outline-none"
              />
            </div>
          </div>

          {/* 6. Section 4 — Rule Compliance Checklist, Tags & Screenshot */}
          <div className="bg-[#111827] border border-[#334155] rounded-2xl p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-100">
                4. Discipline Checklist, Tags &amp; Chart
              </h2>
              <span
                className={`text-xs font-mono font-bold px-2.5 py-1 rounded-md border ${
                  complianceScore === 100
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : complianceScore >= 80
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                    : 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                }`}
              >
                Compliance: {complianceScore}%
              </span>
            </div>

            {/* 5-Item Tap Checklist */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(
                [
                  ['anchored0955', 'Anchored to 09:55 NY'],
                  ['waited1015', 'Waited full 10:00–10:15'],
                  ['checkedInvalidation', 'Checked ±60pt invalidation'],
                  ['maxOneTrade', 'Max 1 trade/day'],
                  ['followedSpreadEod', 'Followed spread/EOD rule'],
                ] as [keyof ComplianceChecks, string][]
              ).map(([key, label]) => {
                const checked = complianceChecks[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      setComplianceChecks((prev) => ({
                        ...prev,
                        [key]: !prev[key],
                      }))
                    }
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer text-left ${
                      checked
                        ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                        : 'bg-[#0B1120] border-[#334155] text-slate-400'
                    }`}
                  >
                    <div
                      className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${
                        checked
                          ? 'bg-emerald-500 text-slate-950'
                          : 'border border-slate-600'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3 stroke-[3]" />}
                    </div>
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Confluence / Regime Tag Chips */}
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-2">
                Confluence &amp; Market Regime Tags
              </label>
              <div className="flex flex-wrap gap-1.5">
                {ALL_CONFLUENCE_TAGS.map((tag) => {
                  const active = tags.includes(tag);
                  const isWarningTag =
                    tag === 'Rule Break / FOMO' || tag === 'Choppy Range';
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                        active
                          ? isWarningTag
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                            : 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-[#0B1120] border-[#334155] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* TradingView Screenshot URL or Compressed Gallery Upload */}
            <div className="space-y-2">
              <label
                htmlFor="screenshot-url-input"
                className="block text-xs font-medium text-slate-400"
              >
                TradingView Snapshot Link or Chart Screenshot
              </label>
              <div className="flex gap-2">
                <input
                  id="screenshot-url-input"
                  type="text"
                  value={
                    screenshotUrl.startsWith('data:image')
                      ? '[Uploaded Compressed Chart Image]'
                      : screenshotUrl
                  }
                  onChange={(e) => setScreenshotUrl(e.target.value)}
                  readOnly={screenshotUrl.startsWith('data:image')}
                  placeholder="https://www.tradingview.com/x/..."
                  className="flex-1 min-h-[44px] px-3 py-2 bg-[#0B1120] border border-[#334155] focus:border-sky-400 rounded-xl text-xs font-mono text-slate-200 focus:outline-none"
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-[#1E293B] hover:bg-slate-700 border border-[#334155] text-xs font-semibold text-sky-300 flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Upload</span>
                </button>
                {screenshotUrl && (
                  <button
                    type="button"
                    onClick={() => setScreenshotUrl('')}
                    aria-label="Clear screenshot"
                    className="min-h-[44px] px-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 hover:bg-rose-500/25 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              {screenshotUrl.startsWith('data:image') && (
                <div className="relative rounded-xl overflow-hidden border border-[#334155] max-h-40 bg-[#0B1120]">
                  <img
                    src={screenshotUrl}
                    alt="Uploaded TradingView chart preview"
                    className="w-full h-36 object-cover"
                  />
                </div>
              )}
            </div>

            {/* Freeform Notes */}
            <div>
              <label
                htmlFor="trade-notes-input"
                className="block text-xs font-medium text-slate-400 mb-1.5"
              >
                Session Execution Notes
              </label>
              <textarea
                id="trade-notes-input"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Observations on 10:00–10:15 sweep, entry fill, price action..."
                className="w-full px-3.5 py-2.5 bg-[#0B1120] border border-[#334155] focus:border-sky-400 rounded-xl text-xs text-slate-200 focus:outline-none resize-y"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Validation or Save Feedback */}
      {validationError && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs font-semibold text-rose-300 flex items-center justify-between">
          <span>{validationError}</span>
          <button
            type="button"
            onClick={() => setValidationError(null)}
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {saveFeedback && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs font-semibold text-emerald-300 flex items-center gap-2">
          <Check className="w-4 h-4" />
          <span>{saveFeedback}</span>
        </div>
      )}

      {/* 7. Live Variant Preview Strip & Save Button */}
      <div className="bg-[#111827] border border-sky-500/40 rounded-2xl p-4 shadow-xl space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-sky-400" />
            <span className="text-xs font-bold text-slate-200">
              Auto-Graded 5-Variant Net R Preview
            </span>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            1R = ${derived.riskDollars.toFixed(2)} ({derived.slPts} pts)
          </span>
        </div>

        <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5">
          {VARIANT_IDS.map((vid) => {
            const def = VARIANT_DEFINITIONS[vid];
            const r = previewGrades[vid];
            return (
              <div
                key={vid}
                className={`rounded-xl border p-2 text-center ${getRBadgeTone(r)}`}
              >
                <div className="text-[10px] font-semibold truncate opacity-85">
                  {def.shortName}
                </div>
                <div className="text-xs sm:text-sm font-mono tabular-nums font-bold mt-0.5">
                  {formatR(r)}
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="submit"
          className="w-full min-h-[48px] py-3 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>
            {editingTrade ? 'Update Trade & Recalculate Variants' : 'Log Trade & Grade All 5 Variants'}
          </span>
        </button>
      </div>
    </form>
  );
};
