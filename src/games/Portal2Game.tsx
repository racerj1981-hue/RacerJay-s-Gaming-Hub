import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight, Globe, Play, RotateCcw, Terminal } from 'lucide-react';
import { ConsoleLogEntry, HttportalPanel } from '../components/HttportalPanel';
import { GameLevelProgress } from '../types';
import {
  buildHttpFromCubes,
  BuiltHttpResult,
  HttpCubeMeta,
  parseHttportalCommand,
} from '../utils/httportal';
import {
  CHAMBER_HEIGHT,
  CHAMBER_WIDTH,
  createChamberState,
  createHttportalChamberState,
  firePortalShot,
  PORTAL_CHAMBERS,
  Portal2Input,
  Portal2State,
  PortalColor,
  PortalInstance,
  raycastPortalSurface,
  spawnHttpCube,
  stepPortal2,
  toggleCarryCube,
} from '../utils/portal2Engine';
import { soundFx } from '../utils/sound';

interface Portal2GameProps {
  autostart?: boolean;
  isFullscreen?: boolean;
  savedProgress?: GameLevelProgress;
  onScoreUpdate?: (score: number) => void;
  onGameOver: (finalScore: number, completed: boolean) => void;
  onLevelProgress?: (patch: Partial<GameLevelProgress> & { completedLevel?: number }) => void;
}

export const Portal2Game: React.FC<Portal2GameProps> = ({
  autostart = false,
  isFullscreen = false,
  savedProgress,
  onScoreUpdate,
  onGameOver,
  onLevelProgress,
}) => {
  const initialUnlocked = Math.max(
    1,
    Math.min(PORTAL_CHAMBERS.length, savedProgress?.unlockedLevel ?? 1)
  );
  const initialChamberIdx = Math.max(
    0,
    Math.min(
      PORTAL_CHAMBERS.length - 1,
      (savedProgress?.currentLevel ?? initialUnlocked) - 1
    )
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<Portal2State>(createChamberState(initialChamberIdx));
  const inputRef = useRef<Portal2Input>({ left: false, right: false, jump: false });
  const pointerRef = useRef<{ x: number; y: number }>({ x: 480, y: 260 });
  const clearedSetRef = useRef<Set<number>>(new Set(savedProgress?.completedLevels ?? []));
  const sessionScoreRef = useRef<number>((savedProgress?.completedLevels?.length ?? 0) * 150);

  const [started, setStarted] = useState(autostart);
  const [chamberIndex, setChamberIndex] = useState(initialChamberIdx);
  const [unlockedChamber, setUnlockedChamber] = useState(initialUnlocked);
  const [httportalMode, setHttportalMode] = useState(false);
  const [httpBuilt, setHttpBuilt] = useState<BuiltHttpResult>(() => buildHttpFromCubes([]));
  const [httpLogs, setHttpLogs] = useState<ConsoleLogEntry[]>([
    {
      id: 1,
      kind: 'info',
      text: 'HTTPortal (p2r3/HTTPortal) ready on localhost:3000. Stack cubes or run script newElement(H1) / GET.',
    },
  ]);
  const httpLogIdRef = useRef(2);
  const lastHttpSigRef = useRef('');
  const [clearedBanner, setClearedBanner] = useState<{
    chamberNumber: number;
    hasNext: boolean;
    elapsed: number;
  } | null>(null);

  const onScoreUpdateRef = useRef(onScoreUpdate);
  onScoreUpdateRef.current = onScoreUpdate;
  const onGameOverRef = useRef(onGameOver);
  onGameOverRef.current = onGameOver;
  const onLevelProgressRef = useRef(onLevelProgress);
  onLevelProgressRef.current = onLevelProgress;

  const appendHttpLog = useCallback((kind: ConsoleLogEntry['kind'], text: string) => {
    httpLogIdRef.current += 1;
    const id = httpLogIdRef.current;
    setHttpLogs((prev) => [...prev.slice(-36), { id, kind, text }]);
  }, []);

  const syncHttpDocument = useCallback((force = false) => {
    const st = stateRef.current;
    if (!st.chamber.isHttportalChamber) return null;
    const built = buildHttpFromCubes(st.cubes);
    const sig = `${built.html}|${built.elementCount}|${built.modifierCount}|${built.attachments.length}`;
    if (force || sig !== lastHttpSigRef.current) {
      lastHttpSigRef.current = sig;
      setHttpBuilt(built);
    }
    return built;
  }, []);

  const loadChamber = useCallback((idx: number) => {
    const safe = Math.max(0, Math.min(PORTAL_CHAMBERS.length - 1, idx));
    stateRef.current = createChamberState(safe);
    setHttportalMode(false);
    setChamberIndex(safe);
    setClearedBanner(null);
    onLevelProgressRef.current?.({
      currentLevel: safe + 1,
      label: 'Chamber',
    });
  }, []);

  const enterHttportalMode = useCallback(
    (preset: 'starter' | 'card' | 'empty' = 'starter') => {
      stateRef.current = createHttportalChamberState(preset);
      setHttportalMode(true);
      setStarted(true);
      setClearedBanner(null);
      lastHttpSigRef.current = '';
      syncHttpDocument(true);
    },
    [syncHttpDocument]
  );

  const handleQuickSpawnHttpCube = useCallback(
    (meta: HttpCubeMeta) => {
      if (!stateRef.current.chamber.isHttportalChamber) {
        enterHttportalMode('starter');
      }
      spawnHttpCube(stateRef.current, meta);
      soundFx.tone(520, 0.08, 'triangle', 0.11);
      syncHttpDocument(true);
      appendHttpLog('info', `Spawned cube ${meta.label} (press F to drop/stack)`);
    },
    [appendHttpLog, enterHttportalMode, syncHttpDocument]
  );

  const handleTriggerHttpGet = useCallback(() => {
    const built = syncHttpDocument(true);
    if (!built) return;
    soundFx.tone(660, 0.09, 'sine', 0.12);
    stateRef.current.statusMessage = `GET / HTTP/1.1 · 200 OK (${built.contentLength} B)`;
    stateRef.current.statusTimer = 2.2;
    appendHttpLog('cmd', 'GET / HTTP/1.1');
    appendHttpLog('http', built.httpResponse);
  }, [appendHttpLog, syncHttpDocument]);

  const handleRunHttpCommand = useCallback(
    (raw: string) => {
      appendHttpLog('cmd', raw);
      const parsed = parseHttportalCommand(raw);
      if (parsed.type === 'spawn') {
        spawnHttpCube(stateRef.current, parsed.meta);
        soundFx.tone(520, 0.08, 'triangle', 0.11);
        syncHttpDocument(true);
        appendHttpLog('info', `Spawned ${parsed.meta.label} — press F to place or stack.`);
      } else if (parsed.type === 'get') {
        const built = syncHttpDocument(true);
        if (built) {
          soundFx.tone(660, 0.09, 'sine', 0.12);
          stateRef.current.statusMessage = `GET / HTTP/1.1 · 200 OK (${built.contentLength} B)`;
          stateRef.current.statusTimer = 2.2;
          appendHttpLog('http', built.httpResponse);
        }
      } else if (parsed.type === 'clear') {
        stateRef.current.cubes = [];
        stateRef.current.player.holdingCubeId = null;
        soundFx.uiClick();
        syncHttpDocument(true);
        appendHttpLog('info', 'Cleared all HTTPortal cubes from chamber.');
      } else if (parsed.type === 'preset') {
        enterHttportalMode(parsed.name);
        soundFx.uiLaunch();
        appendHttpLog('info', `Loaded HTTPortal "${parsed.name}" cube layout.`);
      } else if (parsed.type === 'help') {
        appendHttpLog(
          'info',
          [
            'Commands (p2r3/HTTPortal):',
            '  script newElement(H1)       -> opening tag cube',
            '  script newElement(-H1)      -> closing tag cube',
            '  script newElement("Hello!") -> plaintext cube',
            '  script newModifier("style", "color: #22d3ee")',
            '  GET                         -> serve chamber HTML',
            '  preset starter | preset card | clear',
          ].join('\n')
        );
      } else {
        soundFx.tone(180, 0.09, 'sawtooth', 0.08);
        appendHttpLog('err', parsed.message);
      }
    },
    [appendHttpLog, enterHttportalMode, syncHttpDocument]
  );

  const handleRestartChamber = useCallback(() => {
    soundFx.uiClick();
    if (stateRef.current.chamber.isHttportalChamber) {
      enterHttportalMode('starter');
      appendHttpLog('info', 'Reset HTTPortal chamber to starter layout.');
      return;
    }
    loadChamber(stateRef.current.chamberIndex);
  }, [appendHttpLog, enterHttportalMode, loadChamber]);

  const handleNextChamber = useCallback(() => {
    soundFx.uiLaunch();
    const nextIdx = stateRef.current.chamberIndex + 1;
    if (nextIdx < PORTAL_CHAMBERS.length) {
      loadChamber(nextIdx);
    } else {
      loadChamber(0);
    }
  }, [loadChamber]);

  const fireAtPointer = useCallback((color: PortalColor) => {
    const st = stateRef.current;
    if (st.chamberCleared) return;
    const { x, y } = pointerRef.current;
    const res = firePortalShot(st, color, x, y);
    if (res.placed) {
      soundFx.tone(color === 'blue' ? 540 : 410, 0.11, 'sine', 0.14);
      soundFx.tone(color === 'blue' ? 820 : 620, 0.08, 'triangle', 0.09);
    } else {
      soundFx.tone(175, 0.09, 'sawtooth', 0.08);
    }
  }, []);

  // Keyboard bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Never hijack typing inside the HTTPortal developer console input
      const target = e.target;
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]')) {
        return;
      }

      if (!started) {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          setStarted(true);
        }
        return;
      }

      const key = e.key.toLowerCase();
      if (stateRef.current.chamberCleared) {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          handleNextChamber();
        }
        return;
      }

      if (key === 'a' || e.key === 'ArrowLeft') {
        inputRef.current.left = true;
      } else if (key === 'd' || e.key === 'ArrowRight') {
        inputRef.current.right = true;
      } else if (key === 'w' || e.key === 'ArrowUp' || e.code === 'Space') {
        e.preventDefault();
        inputRef.current.jump = true;
      } else if (key === 'f') {
        e.preventDefault();
        const act = toggleCarryCube(stateRef.current);
        if (act === 'picked') soundFx.tone(460, 0.08, 'triangle', 0.11);
        else if (act === 'dropped') soundFx.tone(280, 0.07, 'sine', 0.09);
      } else if (key === 'q' || key === '1') {
        e.preventDefault();
        fireAtPointer('blue');
      } else if (key === 'e' || key === '2') {
        e.preventDefault();
        fireAtPointer('orange');
      } else if (key === 'r') {
        e.preventDefault();
        handleRestartChamber();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === 'a' || e.key === 'ArrowLeft') inputRef.current.left = false;
      else if (key === 'd' || e.key === 'ArrowRight') inputRef.current.right = false;
      else if (key === 'w' || e.key === 'ArrowUp' || e.code === 'Space') inputRef.current.jump = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [started, fireAtPointer, handleNextChamber, handleRestartChamber]);

  // Periodically sync live HTTPortal webpage preview when cubes are moved/stacked/portaled
  useEffect(() => {
    if (!httportalMode) return;
    syncHttpDocument(true);
    const id = window.setInterval(() => {
      syncHttpDocument(false);
    }, 220);
    return () => window.clearInterval(id);
  }, [httportalMode, syncHttpDocument]);

  // Main physics + canvas render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();

    const drawPortal = (p: PortalInstance, timeSec: number) => {
      const primary = p.color === 'blue' ? '#22d3ee' : '#fb923c';
      const glow = p.color === 'blue' ? 'rgba(34,211,238,0.55)' : 'rgba(251,146,60,0.55)';
      const scale = 0.2 + 0.8 * Math.min(1, p.openAnim);
      const halfSpan = (p.span / 2) * scale;
      const thickness = 9 * scale;
      const pulse = 1 + Math.sin(timeSec * 8 + (p.color === 'blue' ? 0 : 2)) * 0.06;

      ctx.save();
      ctx.translate(p.x, p.y);
      const isVertical = p.normal === 'left' || p.normal === 'right';
      const rx = isVertical ? thickness : halfSpan * pulse;
      const ry = isVertical ? halfSpan * pulse : thickness;

      // Outer aperture halo
      ctx.beginPath();
      ctx.ellipse(0, 0, rx + 5, ry + 5, 0, 0, Math.PI * 2);
      ctx.fillStyle = glow;
      ctx.fill();

      // Dark vortex interior
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = p.color === 'blue' ? '#042f46' : '#431407';
      ctx.fill();

      // Bright swirling rim
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = primary;
      ctx.stroke();

      // Inner white energy shimmer
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.62, ry * 0.62, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    };

    const renderFrame = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      const timeSec = ts / 1000;

      const st = stateRef.current;
      if (started && !st.chamberCleared) {
        const events = stepPortal2(st, inputRef.current, dt);
        if (events.teleported) {
          soundFx.tone(680, 0.09, 'sine', 0.13);
          soundFx.tone(360, 0.12, 'triangle', 0.1);
        }
        if (events.died) {
          soundFx.tone(150, 0.18, 'sawtooth', 0.12);
        }
        if (events.fizzled) {
          soundFx.tone(310, 0.14, 'sine', 0.1);
        }
        if (events.doorToggled) {
          soundFx.tone(st.doorOpen ? 640 : 260, 0.12, 'triangle', 0.12);
        }
        if (events.chamberCleared) {
          soundFx.tone(523, 0.12, 'triangle', 0.15);
          soundFx.tone(659, 0.12, 'triangle', 0.15);
          soundFx.tone(784, 0.22, 'triangle', 0.16);

          const clearedNum = st.chamber.number;
          clearedSetRef.current.add(clearedNum);
          const nextUnlock = Math.min(
            PORTAL_CHAMBERS.length,
            Math.max(unlockedChamber, clearedNum + 1)
          );
          setUnlockedChamber(nextUnlock);

          const speedBonus = Math.max(20, Math.round(80 - st.elapsedSec * 2));
          const nextScore = Math.max(
            sessionScoreRef.current + 150,
            clearedSetRef.current.size * 150 + speedBonus
          );
          sessionScoreRef.current = nextScore;
          onScoreUpdateRef.current?.(nextScore);
          onLevelProgressRef.current?.({
            unlockedLevel: nextUnlock,
            highestLevel: nextUnlock,
            currentLevel: nextUnlock,
            completedLevel: clearedNum,
            label: 'Chamber',
          });

          const allDone = clearedNum >= PORTAL_CHAMBERS.length;
          if (allDone) {
            onGameOverRef.current(nextScore, true);
          }

          setClearedBanner({
            chamberNumber: clearedNum,
            hasNext: clearedNum < PORTAL_CHAMBERS.length,
            elapsed: Math.round(st.elapsedSec * 10) / 10,
          });
        }
      }

      // Sync canvas backing size with crisp DPR
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = Math.round(CHAMBER_WIDTH * dpr);
      const targetH = Math.round(CHAMBER_HEIGHT * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 1. Clean Aperture Laboratory Background with Overhead Test-Chamber Illumination
      const bgGrad = ctx.createLinearGradient(0, 0, 0, CHAMBER_HEIGHT);
      bgGrad.addColorStop(0, '#161d29');
      bgGrad.addColorStop(0.55, '#111620');
      bgGrad.addColorStop(1, '#0a0e15');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, CHAMBER_WIDTH, CHAMBER_HEIGHT);

      // Overhead Aperture fluorescent light cones
      for (const lx of [240, 480, 720]) {
        const lightGrad = ctx.createRadialGradient(lx, 32, 8, lx, 150, 210);
        lightGrad.addColorStop(0, 'rgba(186, 230, 253, 0.085)');
        lightGrad.addColorStop(1, 'rgba(186, 230, 253, 0)');
        ctx.fillStyle = lightGrad;
        ctx.fillRect(lx - 210, 32, 420, 320);
      }

      // Subtle architectural test-chamber wall grid
      ctx.strokeStyle = 'rgba(255,255,255,0.038)';
      ctx.lineWidth = 1;
      for (let gx = 32; gx < CHAMBER_WIDTH; gx += 48) {
        ctx.beginPath();
        ctx.moveTo(gx, 32);
        ctx.lineTo(gx, CHAMBER_HEIGHT);
        ctx.stroke();
      }
      for (let gy = 32; gy < CHAMBER_HEIGHT; gy += 48) {
        ctx.beginPath();
        ctx.moveTo(32, gy);
        ctx.lineTo(CHAMBER_WIDTH - 32, gy);
        ctx.stroke();
      }

      // Subtle chamber number watermark on back wall
      ctx.save();
      ctx.font = st.chamber.isHttportalChamber
        ? '900 92px system-ui, -apple-system, sans-serif'
        : '900 124px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.036)';
      ctx.textAlign = 'center';
      ctx.fillText(
        st.chamber.isHttportalChamber ? 'HTTP/1.1' : `0${st.chamber.number}`,
        CHAMBER_WIDTH / 2,
        232
      );
      ctx.restore();

      // 2. Indicator wiring from Floor Buttons -> Exit Door
      const door = st.chamber.door;
      for (const btn of st.chamber.buttons) {
        const active = st.pressedButtonIds.includes(btn.id);
        ctx.save();
        ctx.strokeStyle = active ? '#22d3ee' : 'rgba(251,146,60,0.45)';
        ctx.lineWidth = active ? 3 : 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(btn.x + btn.w / 2, btn.y - 6);
        ctx.lineTo(btn.x + btn.w / 2, btn.y + 12);
        ctx.lineTo(door.x + door.w / 2, btn.y + 12);
        ctx.lineTo(door.x + door.w / 2, door.y + door.h);
        ctx.stroke();
        ctx.restore();
      }

      // 3. Chamber Blocks (portalable white, dark metal, acid, glass, fizzler)
      for (const b of st.chamber.blocks) {
        if (b.type === 'portalable') {
          const panelGrad = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
          panelGrad.addColorStop(0, '#f1f5f9');
          panelGrad.addColorStop(1, '#cbd5e1');
          ctx.fillStyle = panelGrad;
          ctx.fillRect(b.x, b.y, b.w, b.h);

          // Crisp tile seam highlights so player instantly recognizes portalable panels
          ctx.strokeStyle = 'rgba(15,23,42,0.22)';
          ctx.lineWidth = 1;
          ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
          ctx.strokeStyle = 'rgba(255,255,255,0.75)';
          ctx.beginPath();
          ctx.moveTo(b.x + 1, b.y + 1);
          ctx.lineTo(b.x + b.w - 1, b.y + 1);
          ctx.stroke();
        } else if (b.type === 'metal') {
          ctx.fillStyle = '#242b38';
          ctx.fillRect(b.x, b.y, b.w, b.h);
          ctx.strokeStyle = 'rgba(255,255,255,0.08)';
          ctx.lineWidth = 1;
          ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
        } else if (b.type === 'acid') {
          const acidGrad = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
          acidGrad.addColorStop(0, '#84cc16');
          acidGrad.addColorStop(0.35, '#4d7c0f');
          acidGrad.addColorStop(1, '#1a2e05');
          ctx.fillStyle = acidGrad;
          ctx.fillRect(b.x, b.y, b.w, b.h);
          // Bubbling surface shimmer
          ctx.fillStyle = 'rgba(190,242,100,0.65)';
          const waveOffset = Math.sin(timeSec * 4) * 3;
          ctx.fillRect(b.x, b.y + 1, b.w, 3 + Math.max(0, waveOffset * 0.4));
        } else if (b.type === 'glass') {
          ctx.fillStyle = 'rgba(56,189,248,0.14)';
          ctx.fillRect(b.x, b.y, b.w, b.h);
          ctx.strokeStyle = 'rgba(125,211,252,0.55)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(b.x + 0.75, b.y + 0.75, b.w - 1.5, b.h - 1.5);
          // Diagonal glass sheen
          ctx.strokeStyle = 'rgba(255,255,255,0.18)';
          ctx.beginPath();
          for (let gy = b.y + 20; gy < b.y + b.h; gy += 34) {
            ctx.moveTo(b.x + 3, gy);
            ctx.lineTo(b.x + b.w - 3, gy - 12);
          }
          ctx.stroke();
        } else if (b.type === 'fizzler') {
          const fizzGrad = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y);
          fizzGrad.addColorStop(0, 'rgba(34,211,238,0.12)');
          fizzGrad.addColorStop(0.5, 'rgba(56,189,248,0.48)');
          fizzGrad.addColorStop(1, 'rgba(34,211,238,0.12)');
          ctx.fillStyle = fizzGrad;
          ctx.fillRect(b.x, b.y, b.w, b.h);
          // Animated horizontal energy bands
          ctx.fillStyle = 'rgba(186,230,253,0.75)';
          for (let i = 0; i < 6; i += 1) {
            const bandY = b.y + (((timeSec * 65 + i * 28) % b.h) + b.h) % b.h;
            ctx.fillRect(b.x + 2, bandY, b.w - 4, 2);
          }
        }
      }

      // 4. Exit Chamberlock Door (omitted in open HTTPortal sandbox)
      if (door.w > 0 && door.h > 0) {
        ctx.save();
        ctx.fillStyle = '#090d14';
        ctx.fillRect(door.x, door.y, door.w, door.h);
        // Warm exit elevator glow when open
        if (st.doorOpenProgress > 0.05) {
          const doorGlow = ctx.createRadialGradient(
            door.x + door.w / 2,
            door.y + door.h / 2,
            4,
            door.x + door.w / 2,
            door.y + door.h / 2,
            door.h * 0.7
          );
          doorGlow.addColorStop(0, `rgba(34,211,238,${0.48 * st.doorOpenProgress})`);
          doorGlow.addColorStop(1, 'rgba(34,211,238,0)');
          ctx.fillStyle = doorGlow;
          ctx.fillRect(door.x, door.y, door.w, door.h);
        }
        // Sliding door shutters
        const shutterW = (door.w / 2) * (1 - st.doorOpenProgress * 0.88);
        ctx.fillStyle = '#334155';
        ctx.fillRect(door.x, door.y, shutterW, door.h);
        ctx.fillRect(door.x + door.w - shutterW, door.y, shutterW, door.h);
        // Door frame + status light
        ctx.strokeStyle = st.doorOpen ? '#22d3ee' : '#fb923c';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(door.x, door.y, door.w, door.h);
        ctx.fillStyle = st.doorOpen ? '#22d3ee' : '#fb923c';
        ctx.fillRect(door.x + door.w / 2 - 12, door.y - 8, 24, 5);
        ctx.restore();
      }

      // 5. Heavy-Duty Floor Buttons
      for (const btn of st.chamber.buttons) {
        const active = st.pressedButtonIds.includes(btn.id);
        ctx.fillStyle = '#475569';
        ctx.fillRect(btn.x, btn.y - 6, btn.w, 6);
        const padH = active ? 4 : 9;
        ctx.fillStyle = active ? '#22d3ee' : '#ef4444';
        ctx.fillRect(btn.x + 8, btn.y - 6 - padH, btn.w - 16, padH);
      }

      // 6. Active Portals
      if (st.portals.blue) drawPortal(st.portals.blue, timeSec);
      if (st.portals.orange) drawPortal(st.portals.orange, timeSec);

      // 7. Live Laser Aim Sightline (shows portalable surface targeting!)
      const p = st.player;
      const aimX = pointerRef.current.x;
      const aimY = pointerRef.current.y;
      const aimHit = raycastPortalSurface(st.chamber.blocks, p.x, p.y - 6, aimX, aimY);
      if (started && aimHit && !st.chamberCleared) {
        const canPlace = aimHit.block.type === 'portalable';
        ctx.save();
        ctx.strokeStyle = canPlace ? 'rgba(34,211,238,0.32)' : 'rgba(148,163,184,0.18)';
        ctx.lineWidth = 1.25;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - 6);
        ctx.lineTo(aimHit.x, aimHit.y);
        ctx.stroke();

        // Impact surface marker
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(aimHit.x, aimHit.y, canPlace ? 5.5 : 3.5, 0, Math.PI * 2);
        ctx.strokeStyle = canPlace ? '#22d3ee' : '#94a3b8';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // Signature dual-arc Aperture Portal Gun crosshair at cursor
        ctx.translate(aimX, aimY);
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, 11, Math.PI * 0.65, Math.PI * 1.35);
        ctx.strokeStyle = st.portals.blue ? '#22d3ee' : 'rgba(34,211,238,0.45)';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, 11, -Math.PI * 0.35, Math.PI * 0.35);
        ctx.strokeStyle = st.portals.orange ? '#fb923c' : 'rgba(251,146,60,0.45)';
        ctx.stroke();
        ctx.fillStyle = canPlace ? '#f8fafc' : 'rgba(148,163,184,0.65)';
        ctx.beginPath();
        ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 8. Portal Shot Beams
      for (const beam of st.beams) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, beam.life / 0.22));
        ctx.strokeStyle = beam.color;
        ctx.lineWidth = beam.accepted ? 4 : 2;
        ctx.beginPath();
        ctx.moveTo(beam.x1, beam.y1);
        ctx.lineTo(beam.x2, beam.y2);
        ctx.stroke();
        ctx.restore();
      }

      // 9. Weighted Storage / Companion / HTTPortal DOM Cubes
      for (const cube of st.cubes) {
        const half = cube.size / 2;
        if (cube.held) {
          // Tractor beam tether
          ctx.save();
          ctx.strokeStyle = 'rgba(34,211,238,0.55)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(p.x + p.facing * 10, p.y - 6);
          ctx.lineTo(cube.x, cube.y);
          ctx.stroke();
          ctx.restore();
        }
        ctx.save();
        ctx.translate(cube.x, cube.y);
        if (cube.httpMeta) {
          // HTTPortal DOM / Text / Modifier Cube styled with authentic domtypes.nut RGB
          ctx.fillStyle = cube.httpMeta.color;
          ctx.fillRect(-half, -half, cube.size, cube.size);
          // Subtle inner sheen + Aperture chassis outline
          ctx.fillStyle = 'rgba(15,23,42,0.28)';
          ctx.fillRect(-half + 4, -half + 4, cube.size - 8, cube.size - 8);
          ctx.strokeStyle = cube.httpMeta.kind === 'modifier' ? '#fb923c' : '#e2e8f0';
          ctx.lineWidth = cube.held ? 2.8 : 2;
          ctx.strokeRect(-half, -half, cube.size, cube.size);
          // Corner bumpers
          ctx.fillStyle = 'rgba(15,23,42,0.75)';
          ctx.fillRect(-half, -half, 5, 5);
          ctx.fillRect(half - 5, -half, 5, 5);
          ctx.fillRect(-half, half - 5, 5, 5);
          ctx.fillRect(half - 5, half - 5, 5, 5);
          // Center glyph
          ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
          ctx.fillStyle = '#f8fafc';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const shortGlyph =
            cube.httpMeta.kind === 'modifier'
              ? 'MOD'
              : cube.httpMeta.kind === 'text'
              ? 'TXT'
              : `${cube.httpMeta.closing ? '/' : ''}${(cube.httpMeta.tag ?? '').slice(0, 3)}`;
          ctx.fillText(shortGlyph, 0, 0.5);

          // Floating ent_messages tag label (matching p2r3/HTTPortal ent_messages overlay)
          ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
          const lbl = cube.httpMeta.label;
          const lblW = Math.min(130, ctx.measureText(lbl).width + 10);
          ctx.fillStyle = 'rgba(8, 12, 20, 0.88)';
          ctx.fillRect(-lblW / 2, -half - 17, lblW, 14);
          ctx.strokeStyle =
            cube.httpMeta.kind === 'modifier'
              ? 'rgba(251,146,60,0.65)'
              : 'rgba(34,211,238,0.5)';
          ctx.lineWidth = 1;
          ctx.strokeRect(-lblW / 2, -half - 17, lblW, 14);
          ctx.fillStyle = cube.httpMeta.kind === 'modifier' ? '#fdba74' : '#f8fafc';
          ctx.fillText(lbl, 0, -half - 10, lblW - 6);
        } else {
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(-half, -half, cube.size, cube.size);
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(-half, -half, cube.size, cube.size);
          // Corner bumpers
          ctx.fillStyle = '#475569';
          ctx.fillRect(-half, -half, 6, 6);
          ctx.fillRect(half - 6, -half, 6, 6);
          ctx.fillRect(-half, half - 6, 6, 6);
          ctx.fillRect(half - 6, half - 6, 6, 6);
          // Pink Companion Cube core
          ctx.beginPath();
          ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
          ctx.fillStyle = '#f472b6';
          ctx.fill();
        }
        ctx.restore();
      }

      // 10. Test Subject Player & Aperture Portal Gun
      ctx.save();
      ctx.translate(p.x, p.y);
      // Legs
      ctx.fillStyle = '#f97316'; // Classic Aperture orange jumpsuit lower
      ctx.fillRect(-7, 4, 5, 16);
      ctx.fillRect(2, 4, 5, 16);
      // Torso
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-9, -11, 18, 17);
      // Head
      ctx.beginPath();
      ctx.arc(0, -17, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = '#fde68a';
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(p.facing > 0 ? 1 : -5, -19, 4, 2.5);
      // Portal Gun pointed at cursor
      const gunAngle = Math.atan2(aimY - (p.y - 6), aimX - p.x);
      ctx.save();
      ctx.translate(0, -5);
      ctx.rotate(gunAngle);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(2, -3.5, 16, 7);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(14, -2.5, 5, 5);
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(7, -1.5, 5, 3);
      ctx.restore();
      ctx.restore();

      // 11. Sparks
      for (const s of st.sparks) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 12. Subtle status banner inside chamber
      if (st.statusMessage && st.statusTimer > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, st.statusTimer);
        ctx.font = '700 13px system-ui, -apple-system, sans-serif';
        const textW = ctx.measureText(st.statusMessage).width;
        const boxW = textW + 28;
        ctx.fillStyle = 'rgba(10,14,22,0.82)';
        ctx.fillRect(CHAMBER_WIDTH / 2 - boxW / 2, 44, boxW, 28);
        ctx.strokeStyle = 'rgba(34,211,238,0.45)';
        ctx.lineWidth = 1;
        ctx.strokeRect(CHAMBER_WIDTH / 2 - boxW / 2, 44, boxW, 28);
        ctx.fillStyle = '#e2e8f0';
        ctx.textAlign = 'center';
        ctx.fillText(st.statusMessage, CHAMBER_WIDTH / 2, 62);
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [started, unlockedChamber]);

  const toCanvasCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    pointerRef.current = {
      x: ((clientX - rect.left) / rect.width) * CHAMBER_WIDTH,
      y: ((clientY - rect.top) / rect.height) * CHAMBER_HEIGHT,
    };
  };

  const currentChamber = httportalMode ? stateRef.current.chamber : PORTAL_CHAMBERS[chamberIndex];

  return (
    <div className="relative w-full h-full bg-[#090d14] flex flex-col items-center justify-center select-none overflow-hidden">
      {/* Compact Chamber Bar (Automatically hidden in Fullscreen!) */}
      {!isFullscreen && (
        <div className="w-full px-3.5 py-2 bg-[#0b1019]/95 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 z-10">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-display font-bold text-cyan-300 truncate">
              {currentChamber.title}
            </span>
            <span className="hidden md:inline text-zinc-400 truncate">
              — {currentChamber.subtitle}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="flex items-center gap-1">
              {PORTAL_CHAMBERS.map((ch, idx) => {
                const locked = ch.number > unlockedChamber;
                const active = !httportalMode && idx === chamberIndex;
                return (
                  <button
                    key={ch.number}
                    type="button"
                    disabled={locked}
                    onClick={() => {
                      soundFx.uiClick();
                      setStarted(true);
                      loadChamber(idx);
                    }}
                    title={locked ? `Unlock Chamber 0${ch.number}` : ch.title}
                    className={`w-6 h-6 rounded-md font-mono-num text-[11px] font-bold transition-all ${
                      active
                        ? 'bg-cyan-400 text-slate-950'
                        : locked
                        ? 'bg-white/[0.04] text-zinc-600 cursor-not-allowed'
                        : 'bg-white/[0.08] hover:bg-white/[0.16] text-zinc-200 cursor-pointer'
                    }`}
                  >
                    {ch.number}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => {
                soundFx.uiLaunch();
                enterHttportalMode('starter');
              }}
              aria-pressed={httportalMode}
              title="Open HTTPortal Lab (p2r3/HTTPortal — build & serve HTML webpages using Portal 2 cubes)"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-mono-num text-[11px] font-bold transition-all cursor-pointer ${
                httportalMode
                  ? 'bg-gradient-to-r from-cyan-400 to-orange-400 text-slate-950 shadow-sm'
                  : 'bg-cyan-400/12 hover:bg-cyan-400/22 border border-cyan-400/30 text-cyan-300'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>HTTPortal</span>
            </button>
            <button
              type="button"
              onClick={handleRestartChamber}
              title="Reset chamber (R)"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] text-zinc-200 font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Split Stage: 16:9 Aperture Test Chamber Canvas + Optional HTTPortal Server Drawer */}
      <div className="relative flex-1 w-full min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <div className="relative flex-1 min-w-0 min-h-0 flex items-center justify-center overflow-hidden">
          <canvas
            ref={canvasRef}
            onMouseMove={(e) => toCanvasCoords(e.clientX, e.clientY)}
            onMouseDown={(e) => {
              if (!started) {
                setStarted(true);
                return;
              }
              toCanvasCoords(e.clientX, e.clientY);
              if (e.button === 2 || e.shiftKey) {
                e.preventDefault();
                fireAtPointer('orange');
              } else if (e.button === 0) {
                fireAtPointer('blue');
              }
            }}
            onContextMenu={(e) => e.preventDefault()}
            className="w-full h-full object-contain cursor-crosshair block"
          />

          {/* Start Overlay */}
          {!started && (
            <div className="absolute inset-0 bg-[#070b12]/80 flex items-center justify-center p-6 z-20">
              <div className="max-w-md w-full rounded-2xl bg-[#0e1522]/95 border border-cyan-400/35 p-6 text-center space-y-4 shadow-2xl">
                <div className="inline-flex items-center gap-2 text-xs font-mono-num font-bold uppercase tracking-[0.18em] text-cyan-300">
                  <span>Aperture Enrichment Center</span>
                </div>
                <h2 className="font-display text-3xl font-black text-white tracking-tight">
                  Portal 2 · Test Chambers
                </h2>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  Fire <span className="text-cyan-300 font-bold">Blue (Left-Click / Q)</span> and{' '}
                  <span className="text-orange-400 font-bold">Orange (Right-Click / E)</span> portals
                  onto white panels. Jump into floor portals to fling across gaps, press{' '}
                  <span className="text-white font-bold">F</span> to carry Weighted Cubes, or launch{' '}
                  <span className="text-cyan-300 font-bold">HTTPortal</span> to serve HTML with cubes.
                </p>
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.uiLaunch();
                      setStarted(true);
                    }}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-400 to-orange-400 hover:brightness-110 text-slate-950 font-display font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Enter Chamber 0{currentChamber.number}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.uiLaunch();
                      enterHttportalMode('starter');
                    }}
                    className="w-full py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-cyan-400/35 text-cyan-200 font-mono-num font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Globe className="w-4 h-4 text-cyan-300" />
                    Launch HTTPortal Server Lab (p2r3/HTTPortal)
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Chamber Cleared Overlay */}
          {clearedBanner && (
            <div className="absolute inset-0 bg-[#070b12]/75 flex items-center justify-center p-6 z-20">
              <div className="max-w-sm w-full rounded-2xl bg-[#0e1522]/95 border border-cyan-400/45 p-6 text-center space-y-4 shadow-2xl">
                <div className="text-xs font-mono-num font-bold uppercase tracking-[0.18em] text-cyan-300">
                  Chamber 0{clearedBanner.chamberNumber} Cleared · {clearedBanner.elapsed}s
                </div>
                <h3 className="font-display text-2xl font-black text-white">
                  {clearedBanner.hasNext ? 'Test Complete!' : 'All 8 Chambers Mastered!'}
                </h3>
                <p className="text-xs text-zinc-300">
                  {clearedBanner.hasNext
                    ? 'Progress saved automatically. Ready for the next Aperture test chamber.'
                    : 'Outstanding work, Test Subject. All Aperture chambers are unlocked and saved.'}
                </p>
                <button
                  type="button"
                  onClick={handleNextChamber}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-orange-400 hover:brightness-110 text-slate-950 font-display font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>{clearedBanner.hasNext ? `Next: Chamber 0${clearedBanner.chamberNumber + 1}` : 'Replay from Chamber 01'}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* HTTPortal Live Server Preview & Developer Console Drawer (hidden in fullscreen) */}
        {httportalMode && !isFullscreen && (
          <HttportalPanel
            built={httpBuilt}
            logs={httpLogs}
            onRunCommand={handleRunHttpCommand}
            onQuickSpawn={handleQuickSpawnHttpCube}
            onTriggerGet={handleTriggerHttpGet}
            onLoadPreset={(preset) => {
              soundFx.uiClick();
              enterHttportalMode(preset);
              appendHttpLog('info', `Loaded HTTPortal "${preset}" cube layout.`);
            }}
            onClearCubes={() => {
              soundFx.uiClick();
              stateRef.current.cubes = [];
              stateRef.current.player.holdingCubeId = null;
              syncHttpDocument(true);
              appendHttpLog('info', 'Cleared all cubes from chamber.');
            }}
          />
        )}
      </div>
    </div>
  );
};
