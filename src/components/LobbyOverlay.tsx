import { Volume2, VolumeX } from 'lucide-react';
import { GameMode, WeaponId } from '../game/types';

interface LobbyOverlayProps {
  mode: GameMode;
  previewWeapon: WeaponId;
  muted: boolean;
  onSelectMode: (mode: GameMode) => void;
  onSelectWeapon: (weapon: WeaponId) => void;
  onToggleMute: () => void;
  onStart: () => void;
}

const PREVIEW_WEAPONS: { id: WeaponId; label: string; tag: string }[] = [
  { id: 'ak47', label: 'AK-47', tag: 'Heavy AR' },
  { id: 'm4a1', label: 'M4A1', tag: 'Balanced' },
  { id: 'm1887', label: 'M1887', tag: 'Shotgun' },
];

export function LobbyOverlay({
  mode,
  previewWeapon,
  muted,
  onSelectMode,
  onSelectWeapon,
  onToggleMute,
  onStart,
}: LobbyOverlayProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-7">
      {/* Top Row: Player Badge + Audio Toggle */}
      <div className="flex items-start justify-between gap-4">
        <div className="pointer-events-auto hud-panel flex items-center gap-3 rounded-lg px-3 py-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-amber-500 font-display text-lg font-extrabold text-slate-950">
            DH
          </div>
          <div className="leading-tight">
            <div className="font-display text-lg font-extrabold tracking-wide text-white">
              DESI_HERO
            </div>
            <div className="text-[11px] font-semibold text-amber-300">
              Lv. 65 · Solo Survivor
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="pointer-events-auto hud-btn flex h-11 w-11 items-center justify-center rounded-lg text-white hover:bg-slate-800/90"
        >
          {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
        </button>
      </div>

      {/* Main Left-Aligned Title Lockup & Controls (keeps right-center hero character 100% clear) */}
      <div className="flex flex-1 flex-col justify-end sm:justify-center sm:max-w-md pb-4 sm:pb-0">
        {/* Bespoke inline SVG Title Lockup */}
        <div className="mb-4">
          <svg
            viewBox="0 0 420 124"
            className="w-[min(340px,82vw)] sm:w-[410px]"
            role="img"
            aria-label="DESI FIRE: Battlegrounds"
          >
            {/* Flame chevron emblem */}
            <path
              d="M14 26 L36 12 L52 34 L38 56 L12 46 Z"
              fill="#f97316"
              stroke="#090e18"
              strokeWidth="4"
            />
            <path
              d="M24 30 L34 22 L42 35 L34 46 L22 40 Z"
              fill="#facc15"
            />
            <text
              x="60"
              y="62"
              fontFamily="Barlow Condensed, sans-serif"
              fontWeight="800"
              fontStyle="italic"
              fontSize="74"
              fill="#facc15"
              stroke="#090e18"
              strokeWidth="10"
              paintOrder="stroke fill"
              letterSpacing="2"
            >
              DESI FIRE
            </text>
            <rect
              x="60"
              y="74"
              width="252"
              height="30"
              rx="4"
              fill="#dc2626"
              stroke="#090e18"
              strokeWidth="4"
            />
            <text
              x="186"
              y="96"
              textAnchor="middle"
              fontFamily="Barlow Condensed, sans-serif"
              fontWeight="800"
              fontSize="21"
              fill="#ffffff"
              letterSpacing="4"
            >
              BATTLEGROUNDS
            </text>
          </svg>
        </div>

        {/* Mode Selector (Classic Match / Training Mode) */}
        <div className="pointer-events-auto mb-3 inline-flex w-fit items-center gap-1 rounded-lg bg-slate-950/75 p-1 border border-white/15">
          <button
            type="button"
            onClick={() => onSelectMode('classic')}
            className={`whitespace-nowrap rounded-md px-3.5 py-2 text-xs font-extrabold uppercase tracking-wider transition-colors ${
              mode === 'classic'
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            Classic Match
          </button>
          <button
            type="button"
            onClick={() => onSelectMode('training')}
            className={`whitespace-nowrap rounded-md px-3.5 py-2 text-xs font-extrabold uppercase tracking-wider transition-colors ${
              mode === 'training'
                ? 'bg-sky-400 text-slate-950'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            Training Mode
          </button>
        </div>

        {/* Weapon Preview Bar */}
        <div className="pointer-events-auto mb-4 flex flex-wrap items-center gap-2">
          {PREVIEW_WEAPONS.map((w) => {
            const active = previewWeapon === w.id;
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => onSelectWeapon(w.id)}
                className={`rounded-md px-3 py-1.5 text-left transition-all border ${
                  active
                    ? 'bg-slate-900/95 border-amber-400 text-amber-300 shadow-[0_0_0_1px_rgba(250,204,21,0.4)]'
                    : 'bg-slate-950/65 border-white/20 text-white hover:bg-slate-900/80'
                }`}
              >
                <div className="font-display text-sm font-extrabold tracking-wide leading-none">
                  {w.label}
                </div>
                <div className="text-[10px] font-medium text-slate-300 leading-tight">
                  {w.tag}
                </div>
              </button>
            );
          })}
        </div>

        {/* Primary Play CTA */}
        <div className="pointer-events-auto flex items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="flex min-w-[190px] items-center justify-center rounded-lg border-2 border-slate-950 bg-amber-400 px-8 py-3.5 font-display text-3xl font-extrabold uppercase tracking-wider text-slate-950 shadow-[0_5px_0_#b45309,0_10px_24px_rgba(0,0,0,0.4)] active:translate-y-[2px] active:shadow-[0_3px_0_#b45309] transition-transform cursor-pointer"
          >
            {mode === 'training' ? 'TRAIN NOW' : 'PLAY MATCH'}
          </button>
        </div>
      </div>

      {/* Bottom single-line control hint */}
      <div className="text-center text-xs font-semibold tracking-wide text-white/90 text-stroke-sm">
        WASD / Joystick Move · Fire / Click Shoot · G Gloo Wall · H Medkit · R Reload · Esc Pause
      </div>
    </div>
  );
}
