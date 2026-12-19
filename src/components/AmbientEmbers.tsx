import React, { useEffect, useRef } from 'react';

interface AmbientEmbersProps {
  paused?: boolean;
}

interface Ember {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  hue: 'red' | 'orange';
}

export const AmbientEmbers: React.FC<AmbientEmbersProps> = ({ paused = false }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let w = window.innerWidth;
    let h = window.innerHeight;

    const resize = () => {
      w = Math.max(1, window.innerWidth);
      h = Math.max(1, window.innerHeight);
      canvas.width = w;
      canvas.height = h;
    };
    resize();
    window.addEventListener('resize', resize);

    // Pre-render tiny ember glow sprites once for near-zero CPU/GC cost
    const makeGlowSprite = (core: string, mid: string, edge: string) => {
      const sprite = document.createElement('canvas');
      sprite.width = 24;
      sprite.height = 24;
      const sctx = sprite.getContext('2d');
      if (sctx) {
        const g = sctx.createRadialGradient(12, 12, 0, 12, 12, 12);
        g.addColorStop(0, core);
        g.addColorStop(0.35, mid);
        g.addColorStop(1, edge);
        sctx.fillStyle = g;
        sctx.fillRect(0, 0, 24, 24);
      }
      return sprite;
    };

    const orangeSprite = makeGlowSprite('rgba(255,210,140,1)', 'rgba(255,106,0,0.6)', 'rgba(255,106,0,0)');
    const redSprite = makeGlowSprite('rgba(255,160,150,1)', 'rgba(255,30,45,0.6)', 'rgba(255,30,45,0)');

    const embers: Ember[] = Array.from({ length: 24 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.28,
      vy: -(0.24 + Math.random() * 0.48),
      r: 1.4 + Math.random() * 2.2,
      alpha: 0.2 + Math.random() * 0.42,
      hue: Math.random() > 0.42 ? 'orange' : 'red',
    }));

    const draw = () => {
      rafId = window.requestAnimationFrame(draw);
      if (pausedRef.current) return;

      ctx.clearRect(0, 0, w, h);
      for (const e of embers) {
        e.x += e.vx + Math.sin(e.y * 0.011) * 0.14;
        e.y += e.vy;

        if (e.y < -16) {
          e.y = h + 16;
          e.x = Math.random() * w;
        }
        if (e.x < -16) e.x = w + 16;
        if (e.x > w + 16) e.x = -16;

        const size = e.r * 7.5;
        ctx.globalAlpha = e.alpha;
        ctx.drawImage(e.hue === 'orange' ? orangeSprite : redSprite, e.x - size / 2, e.y - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 opacity-75"
    />
  );
};
