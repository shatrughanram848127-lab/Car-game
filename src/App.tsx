import { useEffect, useRef, useState } from 'react';
import { SpeedRushEngine } from './speedRush/engine';
import { SpeedRushUI } from './speedRush/SpeedRushUI';
import { CAR_SKINS, HudState } from './speedRush/types';

const INITIAL_HUD: HudState = {
  appState: 'title',
  score: 0,
  highScore: 0,
  distanceKm: 0,
  speedKmh: 0,
  level: 1,
  coins: 0,
  health: 100,
  fuel: 100,
  combo: 0,
  maxCombo: 0,
  nearMisses: 0,
  dimensionCharge: 100,
  dimensionActive: false,
  boostActive: false,
  shieldActive: false,
  timeOfDay: 'DAY',
  muted: false,
  toastText: null,
  toastKey: 0,
  skinId: CAR_SKINS[0].id,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SpeedRushEngine | null>(null);
  const [hud, setHud] = useState<HudState>(INITIAL_HUD);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const engine = new SpeedRushEngine(mount, (snap) => setHud(snap));
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startGame(false);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#091326]">
      {/* Isolated full-viewport Three.js WebGL container */}
      <div ref={mountRef} className="fixed inset-0" />

      <SpeedRushUI
        hud={hud}
        onStart={() => engineRef.current?.startGame(true)}
        onLobby={() => engineRef.current?.returnToLobby()}
        onTogglePause={() => engineRef.current?.togglePause()}
        onToggleMute={() => engineRef.current?.toggleMute()}
        onSelectSkin={(id) => engineRef.current?.selectSkin(id)}
        onSteer={(dir) => engineRef.current?.shiftLane(dir)}
        onBoostChange={(active) => engineRef.current?.setBoost(active)}
        onJump={() => engineRef.current?.jump()}
        onHorn={() => engineRef.current?.honkHorn()}
        onDimensionShift={() => engineRef.current?.toggleDimensionShift()}
      />
    </main>
  );
}
