import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  ListOrdered,
  PlusCircle,
  Settings,
} from 'lucide-react';
import {
  StrategySettings,
  TradeEntry,
  VariantId,
} from './types/trading';
import {
  DEFAULT_SETTINGS,
  PRELOADED_SAMPLE_TRADES,
} from './utils/sampleData';
import {
  VARIANT_DEFINITIONS,
  calculateVariantStats,
  deriveSettings,
  evaluateTrades,
  snapshotTrades,
  formatR,
} from './utils/tradingEngine';
import { LogTradeTab } from './components/LogTradeTab';
import { DashboardTab } from './components/DashboardTab';
import { TradesTab } from './components/TradesTab';
import { RulesTab } from './components/RulesTab';
import { SettingsTab } from './components/SettingsTab';

type TabId = 'log' | 'dashboard' | 'trades' | 'rules' | 'settings';

const STORAGE_KEY_TRADES = 'nas100_5m_journal_trades_v1';
const STORAGE_KEY_SETTINGS = 'nas100_5m_journal_settings_v1';
const STORAGE_KEY_VARIANT = 'nas100_5m_journal_active_variant_v1';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('log');

  const [settings, setSettings] = useState<StrategySettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_SETTINGS);
      if (saved) {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
      }
    } catch {
      // ignore localStorage read errors
    }
    return DEFAULT_SETTINGS;
  });

  const [trades, setTrades] = useState<TradeEntry[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_TRADES);
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return snapshotTrades(parsed, settings);
        }
      }
    } catch {
      // ignore localStorage read errors
    }
    // Pre-seed on first launch (only if empty / never initialized)
    localStorage.setItem(
      STORAGE_KEY_TRADES,
      JSON.stringify(snapshotTrades(PRELOADED_SAMPLE_TRADES, DEFAULT_SETTINGS))
    );
    return snapshotTrades(PRELOADED_SAMPLE_TRADES, DEFAULT_SETTINGS);
  });

  const [activeVariant, setActiveVariant] = useState<VariantId>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_VARIANT) as VariantId | null;
      if (saved && VARIANT_DEFINITIONS[saved]) {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'upgradeB';
  });

  const [editingTrade, setEditingTrade] = useState<TradeEntry | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(settings));
    } catch {
      // ignore quota errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_TRADES, JSON.stringify(trades));
    } catch {
      // ignore quota errors
    }
  }, [trades]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_VARIANT, activeVariant);
    } catch {
      // ignore
    }
  }, [activeVariant]);

  const derived = useMemo(() => deriveSettings(settings), [settings]);
  const evaluatedTrades = useMemo(
    () => evaluateTrades(trades, derived),
    [trades, derived]
  );

  const activeVariantStats = useMemo(
    () => calculateVariantStats(evaluatedTrades, activeVariant, derived),
    [evaluatedTrades, activeVariant, derived]
  );

  const handleSaveTrade = (trade: TradeEntry) => {
    setTrades((prev) => {
      const exists = prev.some((t) => t.id === trade.id);
      if (exists) {
        return prev.map((t) => (t.id === trade.id ? trade : t));
      }
      return [...prev, trade];
    });
    setEditingTrade(null);
  };

  const handleEditTrade = (trade: TradeEntry) => {
    setEditingTrade(trade);
    setActiveTab('log');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteTrade = (tradeId: string) => {
    setTrades((prev) => prev.filter((t) => t.id !== tradeId));
    if (editingTrade?.id === tradeId) {
      setEditingTrade(null);
    }
  };

  const handleClearSampleTrades = () => {
    setTrades((prev) => prev.filter((t) => !t.isSample));
  };

  const handleLoadSampleTrades = () => {
    setTrades((prev) => {
      const nonSample = prev.filter((t) => !t.isSample);
      return [...snapshotTrades(PRELOADED_SAMPLE_TRADES, DEFAULT_SETTINGS), ...nonSample];
    });
  };

  const handleRestoreBackup = (data: {
    settings?: StrategySettings;
    trades: TradeEntry[];
  }) => {
    if (data.settings) {
      setSettings({ ...DEFAULT_SETTINGS, ...data.settings });
    }
    setTrades(snapshotTrades(data.trades, { ...DEFAULT_SETTINGS, ...(data.settings || settings) }));
  };

  const navItems: {
    id: TabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'log', label: 'Log', icon: PlusCircle },
    { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
    { id: 'trades', label: 'Trades', icon: ListOrdered },
    { id: 'rules', label: 'Rules', icon: BookOpen },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#0B1120] text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar Navigation */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#111827] border-r border-[#334155] p-4 justify-between z-30">
        <div className="space-y-6">
          <div className="px-2 pt-1">
            <div className="text-base font-bold tracking-tight text-slate-100">
              NAS100 5M Breakout
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              09:55 NY Multi-Variant Journal
            </div>
          </div>

          <nav className="space-y-1.5" aria-label="Sidebar Navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                    active
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'trades' && (
                    <span className="font-mono text-[11px] opacity-80">
                      {evaluatedTrades.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Desktop Sidebar Summary Footer */}
        <div className="bg-[#0B1120] border border-[#334155] rounded-xl p-3 space-y-1.5 text-xs">
          <div className="text-slate-400 font-medium">
            Active: {VARIANT_DEFINITIONS[activeVariant].shortName}
          </div>
          <div className="flex items-center justify-between font-mono tabular-nums">
            <span className="text-slate-300">Net R:</span>
            <span
              className={`font-bold ${
                activeVariantStats.netR >= 0
                  ? 'text-emerald-400'
                  : 'text-rose-400'
              }`}
            >
              {formatR(activeVariantStats.netR)}
            </span>
          </div>
          <div className="flex items-center justify-between font-mono tabular-nums">
            <span className="text-slate-300">Equity:</span>
            <span className="font-bold text-slate-100">
              ${activeVariantStats.endingEquity.toFixed(2)}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Compact Top Header Bar */}
        <header className="sticky top-0 z-20 h-14 bg-[#0B1120]/95 backdrop-blur-md border-b border-[#334155] px-4 lg:px-8 flex items-center justify-between gap-4">
          <span className="text-sm sm:text-base font-bold tracking-tight text-slate-100 whitespace-nowrap truncate">
            NAS100 5M Breakout Journal
          </span>

          <div className="flex items-center gap-3 shrink-0 text-xs font-mono tabular-nums">
            <span className="text-slate-400 hidden sm:inline">
              {VARIANT_DEFINITIONS[activeVariant].shortName}:
            </span>
            <span
              className={`font-bold ${
                activeVariantStats.netR >= 0
                  ? 'text-emerald-400'
                  : 'text-rose-400'
              }`}
            >
              {formatR(activeVariantStats.netR)}
            </span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-200 font-semibold">
              ${activeVariantStats.endingEquity.toFixed(0)}
            </span>
          </div>
        </header>

        {/* Active Tab Viewport */}
        <main className="flex-1 max-w-6xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 pt-4">
          {trades.some(t => t.settingsInferred) && (
            <p className="mb-4 rounded-xl bg-amber-500/10 p-3 text-xs text-amber-200">
              Older entries had no settings history. Their settings were frozen using the saved settings available when upgraded (or restored). Earlier settings cannot be recovered automatically.
            </p>
          )}
          {evaluatedTrades.some(t => t.direction !== 'NONE' && t.setupType !== 'No_Trade' &&
            (t.grades.baseline === null || t.grades.upgradeA === null ||
              (t.weekday !== 'Monday' && t.grades.altNoBE === null))) && (
            <p className="mb-4 rounded-xl bg-amber-500/10 p-3 text-xs text-amber-200">
              Some trades need exit details. Edit those entries to confirm the first exit or EOD points. Unresolved variant results are excluded from statistics.
            </p>
          )}
          {activeTab === 'log' && (
            <LogTradeTab
              derived={derived}
              key={editingTrade?.id ?? "new"}
              editingTrade={editingTrade}
              onSaveTrade={handleSaveTrade}
              onCancelEdit={() => setEditingTrade(null)}
            />
          )}

          {activeTab === 'dashboard' && (
            <DashboardTab
              evaluatedTrades={evaluatedTrades}
              derived={derived}
              activeVariant={activeVariant}
              onSelectVariant={setActiveVariant}
              onSwitchToLog={() => setActiveTab('log')}
            />
          )}

          {activeTab === 'trades' && (
            <TradesTab
              evaluatedTrades={evaluatedTrades}
              onEditTrade={handleEditTrade}
              onDeleteTrade={handleDeleteTrade}
              onSwitchToLog={() => setActiveTab('log')}
            />
          )}

          {activeTab === 'rules' && <RulesTab derived={derived} />}

          {activeTab === 'settings' && (
            <SettingsTab
              settings={settings}
              derived={derived}
              evaluatedTrades={evaluatedTrades}
              onUpdateSettings={setSettings}
              onClearSampleTrades={handleClearSampleTrades}
              onRestoreBackup={handleRestoreBackup}
              onLoadSampleTrades={handleLoadSampleTrades}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (5 Tabs, >=44px touch targets) */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#111827]/95 backdrop-blur-md border-t border-[#334155] grid grid-cols-5 items-center px-1"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`min-h-[48px] flex flex-col items-center justify-center rounded-xl transition-colors cursor-pointer ${
                active ? 'text-sky-400' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-semibold tracking-tight mt-0.5 whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
