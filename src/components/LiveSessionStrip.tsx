import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

interface SessionTimes {
  nyTime: string;
  ukTime: string;
  eatTime: string;
  phaseLabel: string;
  phaseTone: 'neutral' | 'amber' | 'sky' | 'emerald';
}

function computeSessionTimes(now: Date): SessionTimes {
  const formatZone = (timeZone: string) =>
    new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(now);

  const nyTime = formatZone('America/New_York');
  const ukTime = formatZone('Europe/London');
  const eatTime = formatZone('Africa/Addis_Ababa');

  const nyParts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const weekday = nyParts.find((p) => p.type === 'weekday')?.value || 'Mon';
  const hour = Number(nyParts.find((p) => p.type === 'hour')?.value ?? 0);
  const minute = Number(nyParts.find((p) => p.type === 'minute')?.value ?? 0);
  const totalMinutes = (hour === 24 ? 0 : hour) * 60 + minute;

  const isWeekend = weekday === 'Sat' || weekday === 'Sun';

  let phaseLabel = 'Closed';
  let phaseTone: SessionTimes['phaseTone'] = 'neutral';

  if (!isWeekend) {
    if (totalMinutes < 9 * 60 + 55) {
      phaseLabel = 'Pre-09:55';
      phaseTone = 'neutral';
    } else if (totalMinutes >= 9 * 60 + 55 && totalMinutes < 10 * 60) {
      phaseLabel = '09:55 Ref Candle';
      phaseTone = 'amber';
    } else if (totalMinutes >= 10 * 60 && totalMinutes < 10 * 60 + 15) {
      phaseLabel = '10:00–10:15 Wait Window';
      phaseTone = 'sky';
    } else if (totalMinutes >= 10 * 60 + 15 && totalMinutes < 16 * 60) {
      phaseLabel = '10:15–16:00 Active Window';
      phaseTone = 'emerald';
    } else {
      phaseLabel = 'Closed';
      phaseTone = 'neutral';
    }
  }

  return { nyTime, ukTime, eatTime, phaseLabel, phaseTone };
}

export const LiveSessionStrip: React.FC = () => {
  const [session, setSession] = useState<SessionTimes>(() =>
    computeSessionTimes(new Date())
  );

  useEffect(() => {
    const timer = setInterval(() => {
      setSession(computeSessionTimes(new Date()));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const toneClasses: Record<SessionTimes['phaseTone'], string> = {
    neutral: 'text-slate-300 border-slate-700 bg-slate-800/80',
    amber: 'text-amber-300 border-amber-500/40 bg-amber-500/10',
    sky: 'text-sky-300 border-sky-500/40 bg-sky-500/10',
    emerald: 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10',
  };

  return (
    <div className="bg-[#111827] border border-[#334155] rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
      <div className="flex items-center gap-3 sm:gap-5 flex-wrap">
        <div className="flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="text-slate-400 font-medium">NY</span>
          <span className="font-mono tabular-nums font-semibold text-slate-100">
            {session.nyTime}
          </span>
        </div>
        <span className="text-slate-600" aria-hidden="true">·</span>
        <div className="flex items-center gap-1.5">
          <span className="text-slate-400 font-medium">UK</span>
          <span className="font-mono tabular-nums text-slate-200">
            {session.ukTime}
          </span>
        </div>
        <span className="text-slate-600" aria-hidden="true">·</span>
        <div className="flex items-center gap-1.5">
          <span className="text-slate-400 font-medium">EAT</span>
          <span className="font-mono tabular-nums text-slate-200">
            {session.eatTime}
          </span>
        </div>
      </div>

      <div
        className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold tracking-tight whitespace-nowrap ${toneClasses[session.phaseTone]}`}
      >
        NY Phase: {session.phaseLabel}
      </div>
    </div>
  );
};
