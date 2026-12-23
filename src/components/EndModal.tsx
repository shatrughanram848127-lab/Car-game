import { formatTime } from '../game/rules';
import { HudSnapshot } from '../game/types';

interface EndModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onLobby: () => void;
}

export function EndModal({ hud, onResume, onRestart, onLobby }: EndModalProps) {
  if (hud.appState === 'paused') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/65 p-4">
        <div className="w-full max-w-xs rounded-xl border border-white/20 bg-slate-900 p-6 text-center shadow-2xl">
          <h2 className="font-display text-4xl font-extrabold uppercase tracking-wider text-amber-400">
            PAUSED
          </h2>
          <p className="mt-1 text-xs font-semibold text-slate-300">
            {hud.mode === 'training' ? 'Training Ground' : `Classic Match · ${hud.alive} Alive`}
          </p>
          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="rounded-lg bg-amber-400 py-2.5 font-display text-xl font-extrabold uppercase tracking-wider text-slate-950 hover:bg-amber-300"
            >
              Resume
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="rounded-lg border border-white/20 bg-slate-800 py-2.5 font-display text-lg font-bold uppercase tracking-wider text-white hover:bg-slate-700"
            >
              Restart
            </button>
            <button
              type="button"
              onClick={onLobby}
              className="rounded-lg border border-white/15 bg-transparent py-2 text-sm font-bold text-slate-300 hover:bg-white/10"
            >
              Return to Lobby
            </button>
          </div>
        </div>
      </div>
    );
  }

  const victory = hud.isVictory;
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4">
      <div
        className={`animate-booyah-pop w-full max-w-md rounded-2xl border-2 p-6 sm:p-7 text-center shadow-2xl ${
          victory
            ? 'border-amber-400 bg-slate-900'
            : 'border-red-500/70 bg-slate-900'
        }`}
      >
        <div
          className={`font-display text-6xl sm:text-7xl font-extrabold italic uppercase tracking-wide leading-none ${
            victory ? 'text-amber-400 text-stroke-lg' : 'text-red-500 text-stroke-lg'
          }`}
        >
          {victory ? 'BOOYAH!' : 'ELIMINATED'}
        </div>
        <div className="mt-2 font-display text-xl font-bold uppercase tracking-widest text-white">
          {victory ? 'Last Survivor Standing' : `Rank #${hud.rank} of ${hud.totalActors}`}
        </div>

        {/* Stat tiles */}
        <div className="mt-6 grid grid-cols-3 gap-2.5 tabular-nums">
          <div className="rounded-lg bg-slate-800/90 border border-white/10 p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Kills</div>
            <div className="font-display text-3xl font-extrabold text-amber-300 leading-tight">
              {hud.kills}
            </div>
          </div>
          <div className="rounded-lg bg-slate-800/90 border border-white/10 p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Damage</div>
            <div className="font-display text-3xl font-extrabold text-white leading-tight">
              {hud.damageDealt}
            </div>
          </div>
          <div className="rounded-lg bg-slate-800/90 border border-white/10 p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Survived</div>
            <div className="font-display text-2xl font-extrabold text-sky-300 leading-tight pt-1">
              {formatTime(hud.survivalTime)}
            </div>
          </div>
        </div>

        <div className="mt-2 text-xs font-semibold text-slate-300 tabular-nums">
          Headshots: <span className="text-red-400 font-bold">{hud.headshots}</span>
        </div>

        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onRestart}
            className="flex-1 rounded-lg border-2 border-slate-950 bg-amber-400 py-3 font-display text-2xl font-extrabold uppercase tracking-wider text-slate-950 shadow-[0_4px_0_#b45309] active:translate-y-[2px]"
          >
            Play Again
          </button>
          <button
            type="button"
            onClick={onLobby}
            className="rounded-lg border border-white/20 bg-slate-800 px-5 py-3 font-display text-xl font-bold uppercase tracking-wider text-white hover:bg-slate-700"
          >
            Lobby
          </button>
        </div>
      </div>
    </div>
  );
}
