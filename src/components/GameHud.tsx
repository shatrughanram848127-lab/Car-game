import React, { useEffect, useRef } from 'react';
import {
  Crosshair,
  Pause,
  RotateCcw,
  Shield,
  Skull,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatTime } from '../game/rules';
import { HudSnapshot, WEAPONS } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  onAttachMinimap: (canvas: HTMLCanvasElement | null) => void;
  onJoystick: (dx: number, dy: number, active: boolean) => void;
  onFireChange: (firing: boolean) => void;
  onEject: () => void;
  onJump: () => void;
  onCrouch: () => void;
  onScope: () => void;
  onReload: () => void;
  onGloo: () => void;
  onMedkit: () => void;
  onPickup: () => void;
  onSwitchWeapon: (slot: 0 | 1 | 2) => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
}

export function GameHud({
  hud,
  onAttachMinimap,
  onJoystick,
  onFireChange,
  onEject,
  onJump,
  onCrouch,
  onScope,
  onReload,
  onGloo,
  onMedkit,
  onPickup,
  onSwitchWeapon,
  onToggleMute,
  onTogglePause,
  onRestart,
}: GameHudProps) {
  const miniRef = useRef<HTMLCanvasElement | null>(null);
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyKnobRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);

  useEffect(() => {
    onAttachMinimap(miniRef.current);
    return () => onAttachMinimap(null);
  }, [onAttachMinimap]);

  const updateKnob = (clientX: number, clientY: number) => {
    const base = joyBaseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const d = Math.hypot(dx, dy);
    if (d > maxR && d > 0) {
      dx = (dx / d) * maxR;
      dy = (dy / d) * maxR;
    }
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    }
    onJoystick(dx / maxR, dy / maxR, true);
  };

  const resetKnob = () => {
    joyPointerId.current = null;
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = 'translate3d(0px, 0px, 0)';
    }
    onJoystick(0, 0, false);
  };

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    joyPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateKnob(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.preventDefault();
    updateKnob(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.preventDefault();
    resetKnob();
  };

  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const ghostPct = Math.max(0, Math.min(100, (hud.ghostHp / hud.maxHp) * 100));
  const epPct = Math.max(0, Math.min(100, (hud.ep / hud.maxEp) * 100));

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4">
      {/* TOP ROW: Minimap (left) & Alive/Kills/Utilities + Kill Feed (right) */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left: Minimap + Safe Zone timer */}
        <div className="flex flex-col gap-1">
          <div className="hud-panel relative overflow-hidden rounded-lg p-0.5">
            <canvas
              ref={miniRef}
              width={116}
              height={116}
              className="block h-[88px] w-[88px] sm:h-[112px] sm:w-[112px] rounded-md"
              aria-label="Island mini-map showing safe zone and gunfire"
            />
          </div>
          {hud.mode === 'classic' ? (
            <div
              className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-center border ${
                hud.inZoneDanger
                  ? 'bg-red-600/90 border-red-300 text-white'
                  : hud.zoneShrinking
                    ? 'bg-amber-500/90 border-amber-200 text-slate-950'
                    : 'bg-slate-950/75 border-white/20 text-sky-300'
              }`}
            >
              {hud.inZoneDanger
                ? 'OUTSIDE ZONE!'
                : hud.zoneShrinking
                  ? `SHRINK ${formatTime(hud.zoneTimer)}`
                  : `ZONE ${hud.zoneStage} · ${formatTime(hud.zoneTimer)}`}
            </div>
          ) : (
            <div className="rounded-md bg-sky-600/85 border border-sky-200/40 px-2 py-0.5 text-[11px] font-extrabold text-center text-white">
              TRAINING
            </div>
          )}
        </div>

        {/* Top-Right: Alive, Kills, Timer + Utility buttons + Kill Feed */}
        <div className="flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-1.5">
            <div className="hud-panel flex items-center gap-3 rounded-lg px-2.5 py-1.5 text-white tabular-nums">
              <div className="flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-amber-300" />
                <span className="font-display text-lg font-extrabold leading-none">{hud.alive}</span>
                <span className="hidden sm:inline text-[10px] font-bold text-slate-300">ALIVE</span>
              </div>
              <div className="h-4 w-px bg-white/20" />
              <div className="flex items-center gap-1">
                <Skull className="h-3.5 w-3.5 text-red-400" />
                <span className="font-display text-lg font-extrabold leading-none">{hud.kills}</span>
                <span className="hidden sm:inline text-[10px] font-bold text-slate-300">KILLS</span>
              </div>
              <div className="hidden sm:flex h-4 w-px bg-white/20" />
              <span className="hidden sm:inline font-display text-base font-bold text-slate-200 leading-none">
                {formatTime(hud.survivalTime)}
              </span>
            </div>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              className="pointer-events-auto hud-btn flex h-9 w-9 items-center justify-center rounded-lg text-white"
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
              aria-label="Pause match"
              className="pointer-events-auto hud-btn flex h-9 w-9 items-center justify-center rounded-lg text-white"
            >
              <Pause className="h-4 w-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              aria-label="Restart match"
              className="pointer-events-auto hidden sm:flex hud-btn h-9 w-9 items-center justify-center rounded-lg text-white"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>

          {/* Kill Feed Notifications */}
          <div className="flex flex-col items-end gap-1 max-w-[230px] sm:max-w-[280px]">
            {hud.killFeed.map((entry) => (
              <div
                key={entry.id}
                className={`animate-feed-in rounded px-2 py-0.5 text-[11px] font-bold leading-snug whitespace-nowrap border ${
                  entry.isPlayerInvolved
                    ? 'bg-red-700/90 border-amber-300/70 text-white'
                    : 'bg-slate-950/70 border-white/15 text-slate-200'
                }`}
              >
                <span className="text-amber-300">{entry.killer}</span>{' '}
                <span className="text-[10px] opacity-80">
                  [{entry.isHeadshot ? 'HS·' : ''}{entry.weapon}]
                </span>{' '}
                <span>{entry.victim}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* CENTER TRANSIENT CUES: Airplane Eject / Parachute Altitude / Hit Marker / Casting Bar */}
      <div className="pointer-events-none flex flex-1 flex-col items-center justify-center relative">
        {hud.phase === 'plane' && (
          <div className="pointer-events-auto flex flex-col items-center gap-2 mt-28">
            <div className="text-xs font-extrabold uppercase tracking-widest text-white text-stroke-sm">
              Choose Drop Zone
            </div>
            <button
              type="button"
              onClick={onEject}
              className="rounded-lg border-2 border-slate-950 bg-amber-400 px-8 py-3 font-display text-3xl font-extrabold uppercase tracking-wider text-slate-950 shadow-[0_5px_0_#b45309] active:translate-y-[2px]"
            >
              EJECT [SPACE]
            </button>
          </div>
        )}

        {hud.phase === 'parachute' && (
          <div className="mt-32 flex flex-col items-center gap-1">
            <div className="hud-panel rounded-md px-3 py-1 text-xs font-extrabold text-amber-300 tabular-nums">
              ALTITUDE {hud.altitude}m · GLIDING
            </div>
          </div>
        )}

        {/* Dynamic Hit Marker X when landing hits */}
        {hud.hitMarker > 0.05 && (
          <div
            className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
            style={{ opacity: Math.min(1, hud.hitMarker) }}
          >
            <svg width="36" height="36" viewBox="0 0 36 36">
              <path
                d="M8 8 L14 14 M28 8 L22 14 M8 28 L14 22 M28 28 L22 22"
                stroke={hud.hitMarkerHeadshot ? '#ff3b30' : '#ffffff'}
                strokeWidth={hud.hitMarkerHeadshot ? 3.5 : 2.5}
                strokeLinecap="round"
              />
            </svg>
          </div>
        )}

        {/* Medkit / Reload active progress bar */}
        {(hud.healing || hud.reloading) && (
          <div className="fixed bottom-[126px] left-1/2 -translate-x-1/2 hud-panel rounded-md px-3 py-1.5 w-40">
            <div className="mb-1 flex justify-between text-[10px] font-extrabold uppercase tracking-wider text-white">
              <span>{hud.healing ? 'Healing...' : 'Reloading...'}</span>
              <span className="tabular-nums">
                {Math.round((hud.healing ? hud.healProgress : hud.reloadProgress) * 100)}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full transition-none ${hud.healing ? 'bg-emerald-400' : 'bg-amber-400'}`}
                style={{ width: `${(hud.healing ? hud.healProgress : hud.reloadProgress) * 100}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM ROW: Virtual Joystick (left), HP/EP/Weapons (center), Action Buttons (right) */}
      <div className="flex items-end justify-between gap-2 pb-1">
        {/* Bottom-Left: Virtual Joystick */}
        {hud.phase !== 'plane' ? (
          <div
            ref={joyBaseRef}
            onPointerDown={handleJoyDown}
            onPointerMove={handleJoyMove}
            onPointerUp={handleJoyUp}
            onPointerCancel={handleJoyUp}
            aria-label="Movement joystick"
            className="pointer-events-auto relative flex h-[108px] w-[108px] sm:h-[120px] sm:w-[120px] shrink-0 items-center justify-center rounded-full border-2 border-white/25 bg-slate-950/45 touch-none"
          >
            <div className="h-16 w-16 rounded-full border border-white/15" />
            <div
              ref={joyKnobRef}
              className="absolute h-12 w-12 rounded-full border-2 border-amber-300 bg-white/80 shadow-md pointer-events-none"
            />
          </div>
        ) : (
          <div className="w-[108px] sm:w-[120px] shrink-0" />
        )}

        {/* Bottom-Center: Weapon Switch Bar + EP Bar + 200 HP Bar */}
        <div className="flex flex-1 max-w-[360px] flex-col items-center gap-1.5 px-1">
          {/* Weapon slots */}
          {hud.phase === 'ground' && (
            <div className="pointer-events-auto flex w-full items-stretch justify-center gap-1">
              {([0, 1, 2] as const).map((idx) => {
                const slot = hud.slots[idx];
                const def = WEAPONS[slot.id];
                const active = hud.activeSlot === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSwitchWeapon(idx);
                    }}
                    className={`flex flex-1 flex-col items-center justify-center rounded-md border px-1.5 py-1 transition-colors ${
                      active
                        ? 'bg-amber-400/95 border-slate-950 text-slate-950'
                        : 'bg-slate-950/75 border-white/20 text-white hover:bg-slate-900'
                    }`}
                  >
                    <span className="font-display text-xs sm:text-sm font-extrabold leading-none truncate max-w-full">
                      {def.shortName}
                    </span>
                    <span className="text-[10px] font-bold tabular-nums opacity-85 leading-tight">
                      {def.isMelee ? 'MELEE' : `${slot.mag}/${hud.mode === 'training' ? '∞' : slot.reserve}`}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* EP + HP + Armor Bar */}
          <div className="hud-panel w-full rounded-md p-1.5">
            {/* EP bar + Vest/Helmet compact tags */}
            <div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-extrabold tabular-nums">
              <div className="flex items-center gap-1.5 flex-1">
                <span className="text-amber-300">EP</span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-slate-800">
                  <div className="h-full bg-amber-400" style={{ width: `${epPct}%` }} />
                </div>
                <span className="text-amber-200">{hud.ep}</span>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] text-slate-200">
                <span className={hud.vestLevel > 0 ? 'text-amber-300' : 'text-slate-500'}>
                  V{hud.vestLevel}
                </span>
                <span className={hud.helmetLevel > 0 ? 'text-sky-300' : 'text-slate-500'}>
                  H{hud.helmetLevel}
                </span>
              </div>
            </div>

            {/* 200 HP Bar with delayed trailing ghost damage bar */}
            <div className="relative h-4 w-full overflow-hidden rounded-sm bg-slate-900 border border-white/15">
              <div
                className="absolute inset-y-0 left-0 bg-red-500/80"
                style={{ width: `${ghostPct}%` }}
              />
              <div
                className={`absolute inset-y-0 left-0 ${
                  hpPct < 30 ? 'bg-red-500' : 'bg-slate-100'
                }`}
                style={{ width: `${hpPct}%` }}
              />
              <div className="relative z-10 flex h-full items-center justify-between px-2 font-display text-xs font-extrabold tabular-nums text-slate-950">
                <span>HP</span>
                <span>
                  {hud.hp}/{hud.maxHp}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom-Right: Mobile-Friendly Action Cluster */}
        {hud.phase === 'ground' && (
          <div className="pointer-events-auto relative flex flex-col items-end gap-1.5 shrink-0">
            {/* Contextual Pickup button */}
            {hud.nearbyLoot && (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onPickup();
                }}
                className="rounded-md border border-amber-300 bg-slate-950/90 px-2.5 py-1 text-[11px] font-extrabold text-amber-300"
              >
                PICKUP {hud.nearbyLoot.label} [E]
              </button>
            )}

            {/* Utility row: Medkit, Scope, Crouch, Jump */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onMedkit();
                }}
                aria-label={`Use medkit (${hud.medkitCount} left)`}
                className="hud-btn relative flex h-11 w-11 flex-col items-center justify-center rounded-full text-emerald-300"
              >
                <span className="text-base font-black leading-none">+</span>
                <span className="text-[9px] font-extrabold tabular-nums text-white leading-none">
                  {hud.medkitCount}
                </span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onReload();
                }}
                aria-label="Reload weapon"
                className="hud-btn flex h-11 w-11 items-center justify-center rounded-full text-amber-300 font-display text-xs font-extrabold"
              >
                RLD
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onScope();
                }}
                aria-label="Toggle aim scope"
                className={`hud-btn flex h-11 w-11 items-center justify-center rounded-full ${
                  hud.scoping ? 'bg-amber-400 text-slate-950 border-slate-950' : 'text-white'
                }`}
              >
                <Crosshair className="h-5 w-5" />
              </button>
            </div>

            {/* Primary row: Gloo Wall + Crouch/Jump + Big Fire Button */}
            <div className="flex items-end gap-2">
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onJump();
                  }}
                  aria-label="Jump"
                  className="hud-btn flex h-10 w-10 items-center justify-center rounded-full text-[10px] font-extrabold text-white"
                >
                  JMP
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onCrouch();
                  }}
                  aria-label="Toggle crouch"
                  className={`hud-btn flex h-10 w-10 items-center justify-center rounded-full text-[10px] font-extrabold ${
                    hud.crouching ? 'bg-amber-400 text-slate-950 border-slate-950' : 'text-white'
                  }`}
                >
                  CRC
                </button>
              </div>

              {/* Iconic Gloo Wall Button */}
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onGloo();
                }}
                aria-label={`Deploy Gloo Wall (${hud.glooCount} left)`}
                className={`hud-btn flex h-[60px] w-[60px] flex-col items-center justify-center rounded-full border-2 ${
                  hud.glooCount > 0
                    ? 'border-sky-300 bg-sky-600/85 text-white'
                    : 'border-white/20 bg-slate-900/60 text-slate-400'
                }`}
              >
                <Shield className="h-5 w-5" />
                <span className="font-display text-xs font-extrabold tabular-nums leading-none">
                  {hud.glooCount}
                </span>
              </button>

              {/* Big Fire Button */}
              <button
                type="button"
                tabIndex={-1}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onFireChange(true);
                }}
                onPointerUp={(e) => {
                  e.preventDefault();
                  onFireChange(false);
                }}
                onPointerCancel={() => onFireChange(false)}
                aria-label="Fire weapon"
                className="flex h-[74px] w-[74px] sm:h-[82px] sm:w-[82px] items-center justify-center rounded-full border-[3px] border-amber-200 bg-red-600/90 font-display text-lg font-extrabold tracking-wider text-white shadow-[0_6px_18px_rgba(0,0,0,0.45)] active:scale-95 active:bg-red-500 touch-none"
              >
                FIRE
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
