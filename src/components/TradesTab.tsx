import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Edit3,
  ExternalLink,
  Filter,
  Image as ImageIcon,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  ALL_CONFLUENCE_TAGS,
  ConfluenceTag,
  EvaluatedTrade,
  OrderType,
  TradeDirection,
  TradeEntry,
  TradeMode,
  VARIANT_IDS,
  WeekdayName,
} from '../types/trading';
import { VARIANT_DEFINITIONS, formatR } from '../utils/tradingEngine';

interface TradesTabProps {
  evaluatedTrades: EvaluatedTrade[];
  onEditTrade: (trade: TradeEntry) => void;
  onDeleteTrade: (tradeId: string) => void;
  onSwitchToLog: () => void;
}

export const TradesTab: React.FC<TradesTabProps> = ({
  evaluatedTrades,
  onEditTrade,
  onDeleteTrade,
  onSwitchToLog,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [dirFilter, setDirFilter] = useState<'ALL' | TradeDirection>('ALL');
  const [orderFilter, setOrderFilter] = useState<'ALL' | OrderType>('ALL');
  const [weekdayFilter, setWeekdayFilter] = useState<'ALL' | WeekdayName>('ALL');
  const [modeFilter, setModeFilter] = useState<'ALL' | TradeMode>('ALL');
  const [tagFilter, setTagFilter] = useState<'ALL' | ConfluenceTag>('ALL');
  const [sampleOnly, setSampleOnly] = useState<boolean>(false);

  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [modalImage, setModalImage] = useState<string | null>(null);

  // Reverse chronological for Trade History view
  const filteredTrades = useMemo(() => {
    return [...evaluatedTrades]
      .reverse()
      .filter((t) => {
        if (sampleOnly && !t.isSample) return false;
        if (dirFilter !== 'ALL' && t.direction !== dirFilter) return false;
        if (orderFilter !== 'ALL' && t.orderType !== orderFilter) return false;
        if (weekdayFilter !== 'ALL' && t.weekday !== weekdayFilter) return false;
        if (modeFilter !== 'ALL' && t.mode !== modeFilter) return false;
        if (tagFilter !== 'ALL' && !t.tags?.includes(tagFilter)) return false;

        if (searchQuery.trim() !== '') {
          const q = searchQuery.toLowerCase();
          const matchDate = t.date.toLowerCase().includes(q);
          const matchNotes = (t.notes || '').toLowerCase().includes(q);
          const matchWeekday = t.weekday.toLowerCase().includes(q);
          if (!matchDate && !matchNotes && !matchWeekday) return false;
        }
        return true;
      });
  }, [
    evaluatedTrades,
    searchQuery,
    dirFilter,
    orderFilter,
    weekdayFilter,
    modeFilter,
    tagFilter,
    sampleOnly,
  ]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const resetFilters = () => {
    setSearchQuery('');
    setDirFilter('ALL');
    setOrderFilter('ALL');
    setWeekdayFilter('ALL');
    setModeFilter('ALL');
    setTagFilter('ALL');
    setSampleOnly(false);
  };

  const getRBadgeStyle = (r: number | null) => {
    if (r === null) return 'bg-slate-800/80 text-slate-400 border-slate-700';
    if (r > 0) return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40';
    if (r < -0.1) return 'bg-rose-500/15 text-rose-300 border-rose-500/40';
    return 'bg-amber-500/15 text-amber-300 border-amber-500/40';
  };

  return (
    <div className="space-y-4 pb-24 lg:pb-10">
      {/* Search & Filter Controls */}
      <div className="bg-[#111827] border border-[#334155] rounded-2xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search date (YYYY-MM-DD), weekday, or notes..."
              aria-label="Search trades by date or notes"
              className="w-full min-h-[44px] pl-10 pr-9 py-2 bg-[#0B1120] border border-[#334155] focus:border-sky-400 rounded-xl text-xs text-slate-100 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search query"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setSampleOnly((prev) => !prev)}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
              sampleOnly
                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                : 'bg-[#0B1120] border-[#334155] text-slate-300 hover:border-slate-500'
            }`}
          >
            Sample Only ({evaluatedTrades.filter((t) => t.isSample).length})
          </button>
        </div>

        {/* Segmented Filter Controls (Zero native HTML selects, >=44px touch targets) */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {/* Direction Filter */}
            <div>
              <span className="block text-[11px] text-slate-400 mb-1">
                Direction
              </span>
              <div className="grid grid-cols-3 gap-1 bg-[#0B1120] p-1 rounded-xl border border-[#334155]">
                {(['ALL', 'LONG', 'SHORT'] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDirFilter(d)}
                    className={`min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      dirFilter === d
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            {/* Order Type Filter */}
            <div>
              <span className="block text-[11px] text-slate-400 mb-1">
                Order Type
              </span>
              <div className="grid grid-cols-3 gap-1 bg-[#0B1120] p-1 rounded-xl border border-[#334155]">
                {(['ALL', 'Stop', 'Limit'] as const).map((o) => (
                  <button
                    key={o}
                    type="button"
                    onClick={() => setOrderFilter(o)}
                    className={`min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      orderFilter === o
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {o}
                  </button>
                ))}
              </div>
            </div>

            {/* Session Mode Filter */}
            <div>
              <span className="block text-[11px] text-slate-400 mb-1">
                Session Mode
              </span>
              <div className="grid grid-cols-3 gap-1 bg-[#0B1120] p-1 rounded-xl border border-[#334155]">
                {(['ALL', 'Backtest Replay', 'Live / Prop'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setModeFilter(m)}
                    className={`min-h-[40px] px-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors truncate ${
                      modeFilter === m
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {m === 'Backtest Replay' ? 'Replay' : m === 'Live / Prop' ? 'Live' : 'ALL'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Weekday Segmented Toggle Strip */}
          <div>
            <span className="block text-[11px] text-slate-400 mb-1">
              Weekday
            </span>
            <div className="grid grid-cols-6 gap-1 bg-[#0B1120] p-1 rounded-xl border border-[#334155]">
              {(
                [
                  ['ALL', 'All'],
                  ['Monday', 'Mon'],
                  ['Tuesday', 'Tue'],
                  ['Wednesday', 'Wed'],
                  ['Thursday', 'Thu'],
                  ['Friday', 'Fri'],
                ] as const
              ).map(([val, shortLabel]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setWeekdayFilter(val)}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    weekdayFilter === val
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {shortLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Confluence Tag Segmented Buttons */}
          <div>
            <span className="block text-[11px] text-slate-400 mb-1">
              Confluence Tag Filter
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setTagFilter('ALL')}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                  tagFilter === 'ALL'
                    ? 'bg-sky-600 text-white border-sky-400'
                    : 'bg-[#0B1120] text-slate-400 border-[#334155] hover:text-slate-200'
                }`}
              >
                All Tags
              </button>
              {ALL_CONFLUENCE_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setTagFilter(tag)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                    tagFilter === tag
                      ? 'bg-sky-600 text-white border-sky-400'
                      : 'bg-[#0B1120] text-slate-400 border-[#334155] hover:text-slate-200'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
          <span>
            Showing <strong className="text-slate-200">{filteredTrades.length}</strong>{' '}
            of {evaluatedTrades.length} trades
          </span>
          {(searchQuery ||
            dirFilter !== 'ALL' ||
            orderFilter !== 'ALL' ||
            weekdayFilter !== 'ALL' ||
            modeFilter !== 'ALL' ||
            tagFilter !== 'ALL' ||
            sampleOnly) && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-sky-400 hover:text-sky-300 font-semibold cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Trade Cards List */}
      {filteredTrades.length === 0 ? (
        <div className="bg-[#111827] border border-[#334155] rounded-2xl p-8 text-center space-y-3">
          <Filter className="w-8 h-8 text-slate-500 mx-auto" />
          <div className="text-sm font-semibold text-slate-200">
            No matching trades found
          </div>
          <p className="text-xs text-slate-400">
            Try clearing your active search filters or log a new NAS100 session.
          </p>
          <button
            type="button"
            onClick={onSwitchToLog}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Log New Trade</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTrades.map((trade) => {
            const isExpanded = Boolean(expandedIds[trade.id]);
            return (
              <div
                key={trade.id}
                className="bg-[#111827] border border-[#334155] rounded-2xl p-4 space-y-3 transition-colors"
              >
                {/* Card Header: Date, Weekday, Metadata & Expand Toggle */}
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center flex-wrap gap-2">
                      <span className="text-sm font-mono tabular-nums font-bold text-slate-100">
                        {trade.date}
                      </span>
                      <span className="text-xs font-semibold text-sky-400">
                        {trade.weekday}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-xs text-slate-400">
                        {trade.mode}
                      </span>
                      {trade.isSample && (
                        <>
                          <span className="text-slate-600" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-xs font-medium text-amber-400">
                            Sample
                          </span>
                        </>
                      )}
                    </div>

                    {/* Unboxed Clean Metadata Line */}
                    <div className="flex items-center flex-wrap gap-2 text-xs">
                      <span
                        className={`font-bold ${
                          trade.direction === 'LONG'
                            ? 'text-emerald-400'
                            : trade.direction === 'SHORT'
                            ? 'text-rose-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {trade.direction}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-slate-200 font-medium">
                        {trade.orderType} Order
                      </span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-slate-300">
                        {trade.setupType.replace('_', ' ')}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-slate-400">
                        Discipline {trade.complianceScore}%
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleExpand(trade.id)}
                    aria-label={`Toggle details for trade on ${trade.date}`}
                    aria-expanded={isExpanded}
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-[#0B1120] border border-[#334155] hover:border-slate-500 flex items-center justify-center text-slate-300 cursor-pointer shrink-0"
                  >
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>
                </div>

                {/* 09:55 Mid / Upper / Lower Summary */}
                <div className="grid grid-cols-3 gap-2 bg-[#0B1120] border border-[#334155]/80 rounded-xl p-2.5 text-xs font-mono tabular-nums">
                  <div>
                    <span className="text-slate-400 block text-[10px]">
                      Upper (Long)
                    </span>
                    <span className="text-emerald-300 font-semibold">
                      {trade.levels.upper.toFixed(2)}
                    </span>
                  </div>
                  <div className="text-center">
                    <span className="text-slate-400 block text-[10px]">
                      09:55 Mid
                    </span>
                    <span className="text-sky-200 font-semibold">
                      {trade.levels.mid.toFixed(2)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-400 block text-[10px]">
                      Lower (Short)
                    </span>
                    <span className="text-rose-300 font-semibold">
                      {trade.levels.lower.toFixed(2)}
                    </span>
                  </div>
                </div>

                {/* Row of 5 Compact Color-Coded R Badges */}
                <div className="grid grid-cols-5 gap-1.5">
                  {VARIANT_IDS.map((vid) => {
                    const def = VARIANT_DEFINITIONS[vid];
                    const r = trade.grades[vid];
                    return (
                      <div
                        key={vid}
                        className={`rounded-lg border p-1.5 text-center ${getRBadgeStyle(
                          r
                        )}`}
                      >
                        <div className="text-[10px] font-medium truncate opacity-85">
                          {def.shortName}
                        </div>
                        <div className="text-xs font-mono tabular-nums font-bold">
                          {formatR(r)}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Notes & Tags Preview */}
                {(trade.notes || (trade.tags && trade.tags.length > 0)) && (
                  <div className="text-xs text-slate-300 space-y-1 pt-0.5">
                    {trade.notes && (
                      <p className="text-slate-200 leading-relaxed">
                        {trade.notes}
                      </p>
                    )}
                    {trade.tags && trade.tags.length > 0 && (
                      <div className="text-[11px] text-sky-400 font-medium">
                        Tags: {trade.tags.join(' · ')}
                      </div>
                    )}
                  </div>
                )}

                {/* Expanded Details Section */}
                {isExpanded && (
                  <div className="border-t border-[#334155] pt-3 space-y-3 text-xs">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono tabular-nums bg-[#0B1120] p-3 rounded-xl border border-[#334155]/70">
                      <div>
                        <span className="text-slate-400 block text-[10px]">
                          09:55 High / Low
                        </span>
                        <span className="text-slate-200">
                          {trade.refHigh.toFixed(2)} / {trade.refLow.toFixed(2)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">
                          09:55 Range
                        </span>
                        <span className="text-slate-200">
                          {trade.levels.candleRange.toFixed(2)} pts
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">
                          Path Flags (45/BE/60/90/SL)
                        </span>
                        <span className="text-sky-300 font-bold">
                          {trade.hit45} · {trade.beStopped} · {trade.hit60} ·{' '}
                          {trade.hit90} · {trade.hitSL}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">
                          16:00 EOD Points
                        </span>
                        <span className="text-slate-200">
                          {trade.eodPts !== null && trade.eodPts !== undefined
                            ? `${trade.eodPts} pts`
                            : 'N/A (TP/SL)'}
                        </span>
                      </div>
                    </div>

                    {/* Screenshot Viewer Trigger */}
                    {trade.screenshotUrl && (
                      <div>
                        {trade.screenshotUrl.startsWith('data:image') ? (
                          <button
                            type="button"
                            onClick={() => setModalImage(trade.screenshotUrl!)}
                            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-sky-500/15 border border-sky-500/40 text-sky-300 font-semibold flex items-center gap-2 cursor-pointer"
                          >
                            <ImageIcon className="w-4 h-4" />
                            <span>View Uploaded Chart Screenshot</span>
                          </button>
                        ) : (
                          <a
                            href={trade.screenshotUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-sky-500/15 border border-sky-500/40 text-sky-300 font-semibold inline-flex items-center gap-2"
                          >
                            <ExternalLink className="w-4 h-4" />
                            <span>Open TradingView Chart Snapshot</span>
                          </a>
                        )}
                      </div>
                    )}

                    {/* Edit & Delete Action Buttons */}
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onEditTrade(trade)}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1E293B] hover:bg-slate-700 border border-[#334155] text-xs font-semibold text-sky-300 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit in Calculator</span>
                      </button>

                      {confirmDeleteId === trade.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteTrade(trade.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white cursor-pointer"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-800 text-xs font-semibold text-slate-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(trade.id)}
                          aria-label={`Delete trade on ${trade.date}`}
                          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs font-semibold text-rose-300 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Screenshot Fullscreen Modal Zoom */}
      {modalImage && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setModalImage(null)}
        >
          <div
            className="relative max-w-4xl w-full bg-[#111827] border border-[#334155] rounded-2xl overflow-hidden p-3 space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200">
                TradingView Chart Screenshot
              </span>
              <button
                type="button"
                onClick={() => setModalImage(null)}
                aria-label="Close screenshot viewer"
                className="min-h-[40px] min-w-[40px] rounded-lg bg-slate-800 text-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={modalImage}
              alt="TradingView Chart Fullscreen"
              className="w-full max-h-[75vh] object-contain rounded-xl bg-[#0B1120]"
            />
          </div>
        </div>
      )}
    </div>
  );
};
