import { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Flame,
  Pause,
  Share2,
  Shield,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { CAR_SKINS, HudState } from './types';

interface SpeedRushUIProps {
  hud: HudState;
  onStart: () => void;
  onLobby: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onSelectSkin: (skinId: string) => void;
  onSteer: (dir: -1 | 1) => void;
  onBoostChange: (active: boolean) => void;
  onJump: () => void;
  onHorn: () => void;
  onDimensionShift: () => void;
}

export function SpeedRushUI({
  hud,
  onStart,
  onLobby,
  onTogglePause,
  onToggleMute,
  onSelectSkin,
  onSteer,
  onBoostChange,
  onJump,
  onHorn,
  onDimensionShift,
}: SpeedRushUIProps) {
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    const text = `I scored ${hud.highScore.toLocaleString()} pts in DESI SPEED RUSH! (${hud.distanceKm} km, Max Combo x${Math.max(1, hud.maxCombo)}) Can you beat my speed?`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'DESI SPEED RUSH', text });
        return;
      }
    } catch {
      // fall through to clipboard
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  if (hud.appState === 'title') {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-8">
        {/* Top Row: High Score + Audio Toggle */}
        <div className="flex items-start justify-between gap-4">
          <div className="hud-panel rounded-lg px-3.5 py-2 text-white">
            <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
              High Score
            </div>
            <div className="font-display text-2xl font-extrabold leading-none tabular-nums">
              {hud.highScore.toLocaleString()}
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            className="pointer-events-auto hud-btn flex h-11 w-11 items-center justify-center rounded-lg text-white"
          >
            {hud.muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
          </button>
        </div>

        {/* Center-Top Title Lockup + Lower Car Finish Picker & PLAY NOW */}
        <div className="flex flex-1 flex-col items-center justify-between py-2 sm:py-4">
          <svg
            viewBox="0 0 460 128"
            className="w-[min(360px,88vw)] sm:w-[460px]"
            role="img"
            aria-label="DESI SPEED RUSH"
          >
            <text
              x="230"
              y="62"
              textAnchor="middle"
              fontFamily="Barlow Condensed, sans-serif"
              fontWeight="800"
              fontStyle="italic"
              fontSize="74"
              fill="#facc15"
              stroke="#090e18"
              strokeWidth="12"
              paintOrder="stroke fill"
              letterSpacing="2"
            >
              DESI SPEED
            </text>
            <rect
              x="128"
              y="72"
              width="204"
              height="36"
              rx="6"
              fill="#ea580c"
              stroke="#090e18"
              strokeWidth="5"
            />
            <text
              x="230"
              y="98"
              textAnchor="middle"
              fontFamily="Barlow Condensed, sans-serif"
              fontWeight="800"
              fontStyle="italic"
              fontSize="26"
              fill="#ffffff"
              letterSpacing="6"
            >
              RUSH 3D
            </text>
          </svg>

          <div className="flex flex-col items-center gap-3.5">
            {/* Car Finish Swatches */}
            <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-slate-950/75 border border-white/20 px-3 py-1.5">
              {CAR_SKINS.map((skin) => {
                const active = hud.skinId === skin.id;
                return (
                  <button
                    key={skin.id}
                    type="button"
                    aria-label={`Select ${skin.name}`}
                    onClick={() => onSelectSkin(skin.id)}
                    className={`h-7 w-7 rounded-full border-2 transition-transform ${
                      active ? 'scale-115 border-white' : 'border-white/30 hover:scale-105'
                    }`}
                    style={{ backgroundColor: skin.swatch }}
                  />
                );
              })}
            </div>

            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="pointer-events-auto min-w-[210px] rounded-xl border-2 border-slate-950 bg-amber-400 px-10 py-3.5 font-display text-3xl font-extrabold uppercase tracking-wider text-slate-950 shadow-[0_5px_0_#b45309,0_12px_26px_rgba(0,0,0,0.45)] active:translate-y-[2px] active:shadow-[0_3px_0_#b45309] cursor-pointer"
            >
              PLAY NOW
            </button>

            <div className="text-center text-xs font-semibold tracking-wide text-white/95 text-stroke-sm">
              A/D or Swipe Steer · W/Hold Boost · Space Jump · Shift 4D Slow-Mo · H Horn
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
      {/* Subtle electric border tint when 4D Bullet-Time is active */}
      {hud.dimensionActive && (
        <div className="pointer-events-none fixed inset-0 border-[6px] border-sky-400/75 shadow-[inset_0_0_80px_rgba(56,189,248,0.4)]" />
      )}

      {/* TOP HUD: Score/Level/Phase (left) & Speed/Utilities (right) */}
      <div className="flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="hud-panel rounded-lg px-3 py-1.5 text-white tabular-nums">
            <div className="font-display text-3xl font-extrabold leading-none text-amber-300">
              {hud.score.toLocaleString()}
            </div>
            <div className="mt-0.5 flex items-center gap-2 text-[11px] font-bold text-slate-200">
              <span>LVL {hud.level}</span>
              <span aria-hidden="true">·</span>
              <span>{hud.timeOfDay}</span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-300">🪙 {hud.coins}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="hud-panel rounded-lg px-3 py-1.5 text-right text-white tabular-nums">
              <div className="font-display text-2xl sm:text-3xl font-extrabold leading-none">
                {hud.speedKmh}
              </div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                KM/H {hud.combo > 1 ? `· x${hud.combo}` : ''}
              </div>
            </div>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              className="pointer-events-auto hud-btn flex h-10 w-10 items-center justify-center rounded-lg text-white"
            >
              {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              aria-label="Pause game"
              className="pointer-events-auto hud-btn flex h-10 w-10 items-center justify-center rounded-lg text-white"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Compact HP & Fuel bars */}
        <div className="flex items-center gap-2 max-w-[290px]">
          <div className="flex-1 rounded bg-slate-950/75 p-1 border border-white/15">
            <div className="flex justify-between text-[9px] font-extrabold text-white px-0.5 tabular-nums">
              <span>HP</span>
              <span>{hud.health}%</span>
            </div>
            <div className="h-1.5 w-full rounded-sm bg-slate-800 overflow-hidden">
              <div
                className={`h-full ${hud.health < 35 ? 'bg-red-500' : 'bg-emerald-400'}`}
                style={{ width: `${hud.health}%` }}
              />
            </div>
          </div>
          <div className="flex-1 rounded bg-slate-950/75 p-1 border border-white/15">
            <div className="flex justify-between text-[9px] font-extrabold text-amber-200 px-0.5 tabular-nums">
              <span>NITRO</span>
              <span>{hud.fuel}%</span>
            </div>
            <div className="h-1.5 w-full rounded-sm bg-slate-800 overflow-hidden">
              <div className="h-full bg-amber-400" style={{ width: `${hud.fuel}%` }} />
            </div>
          </div>
          {hud.shieldActive && (
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-sky-500/85 border border-sky-200 text-white">
              <Shield className="h-4 w-4" />
            </div>
          )}
        </div>
      </div>

      {/* Transient Event Toast */}
      <div className="pointer-events-none flex flex-1 items-start justify-center pt-6">
        {hud.toastText && (
          <div
            key={hud.toastKey}
            className="animate-booyah-pop font-display text-3xl sm:text-4xl font-extrabold italic uppercase tracking-wider text-amber-300 text-stroke-lg"
          >
            {hud.toastText}
          </div>
        )}
      </div>

      {/* BOTTOM MOBILE-FIRST TOUCH CONTROLS */}
      {hud.appState === 'playing' && (
        <div className="flex items-end justify-between gap-2 pb-1">
          {/* Left: Steering buttons */}
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              tabIndex={-1}
              onPointerDown={(e) => {
                e.preventDefault();
                onSteer(-1);
              }}
              aria-label="Steer left"
              className="hud-btn flex h-16 w-16 sm:h-[72px] sm:w-[72px] items-center justify-center rounded-2xl text-white"
            >
              <ChevronLeft className="h-9 w-9" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onPointerDown={(e) => {
                e.preventDefault();
                onSteer(1);
              }}
              aria-label="Steer right"
              className="hud-btn flex h-16 w-16 sm:h-[72px] sm:w-[72px] items-center justify-center rounded-2xl text-white"
            >
              <ChevronRight className="h-9 w-9" />
            </button>
          </div>

          {/* Right: Horn, Jump, 4D Bullet-Time, Nitro Boost */}
          <div className="pointer-events-auto flex flex-col items-end gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                tabIndex={-1}
                onPointerDown={(e) => {
                  e.preventDefault();
                  onHorn();
                }}
                aria-label="Honk horn"
                className="hud-btn flex h-11 px-3 items-center justify-center rounded-xl font-display text-xs font-extrabold tracking-wider text-amber-300"
              >
                HORN
              </button>
              <button
                type="button"
                tabIndex={-1}
                onPointerDown={(e) => {
                  e.preventDefault();
                  onJump();
                }}
                aria-label="Jump car"
                className="hud-btn flex h-11 px-3 items-center justify-center rounded-xl font-display text-xs font-extrabold tracking-wider text-white"
              >
                JUMP
              </button>
            </div>

            <div className="flex items-end gap-2">
              {/* 4D Bullet-Time / Dimension Shift Trigger */}
              <button
                type="button"
                tabIndex={-1}
                onPointerDown={(e) => {
                  e.preventDefault();
                  onDimensionShift();
                }}
                aria-label={`Toggle 4D Bullet-Time (${hud.dimensionCharge}% charged)`}
                className={`flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 shadow-[0_4px_12px_rgba(0,0,0,0.38)] transition-transform active:scale-95 ${
                  hud.dimensionActive
                    ? 'border-white bg-sky-400 text-slate-950'
                    : hud.dimensionCharge >= 22
                      ? 'border-indigo-300 bg-indigo-700/90 text-white'
                      : 'border-white/20 bg-slate-900/70 text-slate-400'
                }`}
              >
                <Zap className="h-5 w-5" />
                <span className="font-display text-[10px] font-extrabold leading-none tabular-nums">
                  4D {hud.dimensionCharge}%
                </span>
              </button>

              {/* Big Nitro Boost Button */}
              <button
                type="button"
                tabIndex={-1}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onBoostChange(true);
                }}
                onPointerUp={(e) => {
                  e.preventDefault();
                  onBoostChange(false);
                }}
                onPointerCancel={() => onBoostChange(false)}
                aria-label="Nitro boost"
                className={`flex h-[74px] w-[74px] sm:h-[82px] sm:w-[82px] flex-col items-center justify-center rounded-full border-[3px] font-display text-sm font-extrabold tracking-wider shadow-[0_6px_18px_rgba(0,0,0,0.45)] active:scale-95 touch-none ${
                  hud.boostActive
                    ? 'border-yellow-100 bg-orange-500 text-slate-950'
                    : 'border-amber-200 bg-amber-500/90 text-slate-950'
                }`}
              >
                <Flame className="h-6 w-6" />
                BOOST
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {hud.appState === 'paused' && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-slate-950/65 p-4">
          <div className="w-full max-w-xs rounded-xl border border-white/20 bg-slate-900 p-6 text-center shadow-2xl">
            <h2 className="font-display text-4xl font-extrabold uppercase tracking-wider text-amber-400">
              PAUSED
            </h2>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onTogglePause}
                className="rounded-lg bg-amber-400 py-2.5 font-display text-xl font-extrabold uppercase tracking-wider text-slate-950"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={onStart}
                className="rounded-lg border border-white/20 bg-slate-800 py-2.5 font-display text-lg font-bold uppercase tracking-wider text-white"
              >
                Restart
              </button>
              <button
                type="button"
                onClick={onLobby}
                className="rounded-lg border border-white/15 py-2 text-sm font-bold text-slate-300"
              >
                Lobby
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER MODAL */}
      {hud.appState === 'gameover' && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="animate-booyah-pop w-full max-w-sm rounded-2xl border-2 border-amber-400 bg-slate-900 p-6 text-center shadow-2xl">
            <h2 className="font-display text-5xl font-extrabold italic uppercase tracking-wide text-amber-400">
              {hud.score >= hud.highScore && hud.score > 0 ? 'NEW RECORD!' : 'RACE OVER'}
            </h2>
            <div className="mt-1 font-display text-4xl font-extrabold text-white tabular-nums">
              {hud.score.toLocaleString()}
            </div>
            <div className="text-xs font-bold uppercase tracking-widest text-slate-400 tabular-nums">
              Best {hud.highScore.toLocaleString()}
            </div>

            <div className="mt-5 grid grid-cols-3 gap-2 tabular-nums">
              <div className="rounded-lg bg-slate-800 p-2.5 border border-white/10">
                <div className="text-[10px] font-bold text-slate-400">DIST</div>
                <div className="font-display text-2xl font-extrabold text-sky-300">{hud.distanceKm}km</div>
              </div>
              <div className="rounded-lg bg-slate-800 p-2.5 border border-white/10">
                <div className="text-[10px] font-bold text-slate-400">COINS</div>
                <div className="font-display text-2xl font-extrabold text-amber-300">{hud.coins}</div>
              </div>
              <div className="rounded-lg bg-slate-800 p-2.5 border border-white/10">
                <div className="text-[10px] font-bold text-slate-400">MISSES</div>
                <div className="font-display text-2xl font-extrabold text-white">{hud.nearMisses}</div>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={onStart}
                className="w-full rounded-lg border-2 border-slate-950 bg-amber-400 py-3 font-display text-2xl font-extrabold uppercase tracking-wider text-slate-950 shadow-[0_4px_0_#b45309]"
              >
                Play Again
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleShare}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-600/80 py-2.5 font-display text-lg font-bold uppercase tracking-wider text-white"
                >
                  <Share2 className="h-4 w-4" />
                  {copied ? 'Copied!' : 'Share Score'}
                </button>
                <button
                  type="button"
                  onClick={onLobby}
                  className="rounded-lg border border-white/20 bg-slate-800 px-5 py-2.5 font-display text-lg font-bold uppercase tracking-wider text-white"
                >
                  Lobby
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
