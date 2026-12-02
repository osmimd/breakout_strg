import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Sliders,
  Upload,
} from 'lucide-react';
import {
  DerivedSettings,
  EvaluatedTrade,
  StrategySettings,
  TradeEntry,
} from '../types/trading';
import { DEFAULT_SETTINGS } from '../utils/sampleData';
import { generateTradesCsv, selectBacktestTrades } from '../utils/tradingEngine';

interface SettingsTabProps {
  settings: StrategySettings;
  derived: DerivedSettings;
  evaluatedTrades: EvaluatedTrade[];
  onUpdateSettings: (newSettings: StrategySettings) => void;
  onClearSampleTrades: () => void;
  onRestoreBackup: (data: {
    settings?: StrategySettings;
    trades: TradeEntry[];
  }) => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  derived,
  evaluatedTrades,
  onUpdateSettings,
  onClearSampleTrades,
  onRestoreBackup,
}) => {
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const jsonFileInputRef = useRef<HTMLInputElement | null>(null);

  const sampleCount = evaluatedTrades.filter((t) => t.isSample).length;

  const handleFieldChange = (key: keyof StrategySettings, rawValue: string) => {
    const num = parseFloat(rawValue);
    onUpdateSettings({
      ...settings,
      [key]: Number.isNaN(num) ? 0 : num,
    });
  };

  const handleResetDefaults = () => {
    onUpdateSettings({ ...DEFAULT_SETTINGS });
    setStatusMsg('Restored default NAS100 backtest parameters.');
    setTimeout(() => setStatusMsg(null), 3000);
  };

  const handleExportCsv = () => {
    const backtestTrades = selectBacktestTrades(evaluatedTrades);
    const csvContent = generateTradesCsv(backtestTrades);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NAS100_5M_Breakout_Journal_${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg(
      `Exported ${backtestTrades.length} backtest trades to Excel-compatible CSV.`
    );
    setTimeout(() => setStatusMsg(null), 3000);
  };

  const handleExportJson = () => {
    const payload = {
      app: 'NAS100 5M Breakout Journal',
      version: 1,
      exportedAt: new Date().toISOString(),
      settings,
      trades: evaluatedTrades.map(
        ({ weekday: _w, levels: _l, grades: _g, riskDollars: _r, ...rawTrade }) => rawTrade
      ),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nas100_journal_backup_${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('Downloaded full JSON backup.');
    setTimeout(() => setStatusMsg(null), 3000);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || '{}'));
        if (!Array.isArray(parsed.trades)) {
          throw new Error('Invalid backup JSON: missing trades array.');
        }
        onRestoreBackup({
          settings: parsed.settings,
          trades: parsed.trades,
        });
        setStatusMsg(
          `Successfully restored ${parsed.trades.length} trades from JSON backup.`
        );
        setTimeout(() => setStatusMsg(null), 3500);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Could not parse JSON backup file.'
        );
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-4 pb-24 lg:pb-10">
      {statusMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs font-semibold text-emerald-300 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs font-semibold text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {sampleCount > 0 && (
        <div className="rounded-xl border border-slate-700 p-4 text-xs space-y-2">
          <p>{sampleCount} legacy sample entries are excluded from backtest results. Backups retain them until removed.</p>
          <button type="button" className="min-h-[44px] text-rose-300" onClick={onClearSampleTrades}>Remove legacy samples</button>
        </div>
      )}
      <p className="text-xs text-slate-400">Only your backtest entries appear in results. Full backups retain any legacy live entries and samples.</p>

      {/* 2. Editable Backtest Parameters */}
      <div className="bg-[#111827] border border-[#334155] rounded-2xl p-4 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-bold text-slate-100">
              Strategy &amp; Simulated Risk
            </h2>
          </div>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#1E293B] hover:bg-slate-700 border border-[#334155] text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div>
            <label
              htmlFor="setting-accountSize"
              className="block text-xs font-medium text-slate-300 mb-1"
            >
              Starting Account Size ($)
            </label>
            <input
              id="setting-accountSize"
              type="number"
              step="100"
              inputMode="decimal"
              value={settings.accountSize}
              onChange={(e) => handleFieldChange('accountSize', e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 bg-[#0B1120] border border-sky-500/40 focus:border-sky-400 rounded-xl text-sm font-mono tabular-nums text-sky-200 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="setting-riskPercent"
              className="block text-xs font-medium text-slate-300 mb-1"
            >
              Risk Per Trade (%)
            </label>
            <input
              id="setting-riskPercent"
              type="number"
              step="0.05"
              inputMode="decimal"
              value={settings.riskPercent}
              onChange={(e) => handleFieldChange('riskPercent', e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 bg-[#0B1120] border border-sky-500/40 focus:border-sky-400 rounded-xl text-sm font-mono tabular-nums text-sky-200 focus:outline-none"
            />
            <span className="text-[11px] font-mono text-emerald-400 mt-1 block">
              Derived 1R = ${derived.riskDollars.toFixed(2)}
            </span>
          </div>

          <div>
            <label
              htmlFor="setting-halfZonePts"
              className="block text-xs font-medium text-slate-300 mb-1"
            >
              Half-Zone Distance from Mid (pts)
            </label>
            <input
              id="setting-halfZonePts"
              type="number"
              step="1"
              inputMode="decimal"
              value={settings.halfZonePts}
              onChange={(e) => handleFieldChange('halfZonePts', e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 bg-[#0B1120] border border-sky-500/40 focus:border-sky-400 rounded-xl text-sm font-mono tabular-nums text-sky-200 focus:outline-none"
            />
            <span className="text-[11px] font-mono text-slate-400 mt-1 block">
              1R SL = {derived.slPts} pts · Invalidation = ±{derived.invalidationPts} pts
            </span>
          </div>

          <div>
            <label
              htmlFor="setting-extTargetR"
              className="block text-xs font-medium text-slate-300 mb-1"
            >
              Extended Target Multiple (R)
            </label>
            <input
              id="setting-extTargetR"
              type="number"
              step="0.1"
              inputMode="decimal"
              value={settings.extTargetR}
              onChange={(e) => handleFieldChange('extTargetR', e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 bg-[#0B1120] border border-sky-500/40 focus:border-sky-400 rounded-xl text-sm font-mono tabular-nums text-sky-200 focus:outline-none"
            />
            <span className="text-[11px] font-mono text-slate-400 mt-1 block">
              Derived Extended TP = {derived.extTpPts.toFixed(1)} pts
            </span>
          </div>

          <div>
            <label
              htmlFor="setting-beTriggerR"
              className="block text-xs font-medium text-slate-300 mb-1"
            >
              Breakeven Trigger Multiple (R)
            </label>
            <input
              id="setting-beTriggerR"
              type="number"
              step="0.05"
              inputMode="decimal"
              value={settings.beTriggerR}
              onChange={(e) => handleFieldChange('beTriggerR', e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 bg-[#0B1120] border border-sky-500/40 focus:border-sky-400 rounded-xl text-sm font-mono tabular-nums text-sky-200 focus:outline-none"
            />
            <span className="text-[11px] font-mono text-slate-400 mt-1 block">
              Derived BE Trigger = +{derived.beTriggerPts.toFixed(1)} pts
            </span>
          </div>

          <div>
            <label
              htmlFor="setting-spreadPts"
              className="block text-xs font-medium text-slate-300 mb-1"
            >
              Spread / Friction Allowance (pts)
            </label>
            <input
              id="setting-spreadPts"
              type="number"
              step="0.1"
              inputMode="decimal"
              value={settings.spreadPts}
              onChange={(e) => handleFieldChange('spreadPts', e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 bg-[#0B1120] border border-sky-500/40 focus:border-sky-400 rounded-xl text-sm font-mono tabular-nums text-sky-200 focus:outline-none"
            />
            <span className="text-[11px] font-mono text-slate-400 mt-1 block">
              Derived Spread Drag = {derived.spreadR.toFixed(4)}R / trade
            </span>
          </div>

          <div>
            <label
              htmlFor="setting-tickSize"
              className="block text-xs font-medium text-slate-300 mb-1"
            >
              TradingView Tick Size
            </label>
            <input
              id="setting-tickSize"
              type="number"
              step="0.01"
              inputMode="decimal"
              value={settings.tickSize}
              onChange={(e) => handleFieldChange('tickSize', e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 bg-[#0B1120] border border-sky-500/40 focus:border-sky-400 rounded-xl text-sm font-mono tabular-nums text-sky-200 focus:outline-none"
            />
          </div>


        </div>
      </div>

      {/* 3. CSV Export & JSON Backup/Restore */}
      <div className="bg-[#111827] border border-[#334155] rounded-2xl p-4 space-y-4">
        <div className="space-y-1">
          <h2 className="text-sm font-bold text-slate-100">
            Spreadsheet CSV Export &amp; Full JSON Backup
          </h2>
          <p className="text-xs text-slate-400">
            Export your backtest trade log with columns matching{' '}
            <span className="font-mono text-slate-300">
              NAS100_5M_Breakout_Journal.xlsx
            </span>{' '}
            or save a full offline JSON state snapshot.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[48px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white flex items-center justify-center gap-2 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Export CSV ({evaluatedTrades.length} Trades)</span>
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="min-h-[48px] px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download JSON Backup</span>
          </button>

          <div>
            <input
              ref={jsonFileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportJson}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => jsonFileInputRef.current?.click()}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#1E293B] hover:bg-slate-700 border border-[#334155] text-xs font-bold text-slate-100 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-sky-400" />
              <span>Restore JSON Backup</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
