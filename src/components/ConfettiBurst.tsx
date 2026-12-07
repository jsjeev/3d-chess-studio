import React, { useEffect, useRef } from 'react';

interface ConfettiBurstProps {
  triggerKey: number;
  bannerText?: string | null;
  onDone?: () => void;
}

const COLORS = ['#81b64c', '#fbbf24', '#38bdf8', '#fb7185', '#a78bfa', '#34d399', '#f97316'];

export const ConfettiBurst: React.FC<ConfettiBurstProps> = ({ triggerKey, bannerText, onDone }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!triggerKey) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const pieces = Array.from({ length: 130 }, () => ({
      x: canvas.width * (0.2 + Math.random() * 0.6),
      y: canvas.height * (0.25 + Math.random() * 0.15),
      vx: (Math.random() - 0.5) * 14,
      vy: -6 - Math.random() * 11,
      size: 6 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.25,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      life: 1,
    }));

    let anim = 0;
    const start = performance.now();
    const step = (now: number) => {
      const elapsed = now - start;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = false;
      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.34;
        p.vx *= 0.99;
        p.rot += p.vRot;
        if (elapsed > 2100) {
          p.life = Math.max(0, 1 - (elapsed - 2100) / 900);
        }
        if (p.life > 0 && p.y < canvas.height + 40) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = p.life;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
          ctx.restore();
        }
      }
      if (alive && elapsed < 3200) {
        anim = requestAnimationFrame(step);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        onDone?.();
      }
    };

    anim = requestAnimationFrame(step);
    return () => cancelAnimationFrame(anim);
  }, [triggerKey, onDone]);

  if (!triggerKey) return null;

  return (
    <div className="confetti-overlay" aria-live="polite">
      <canvas ref={canvasRef} className="confetti-canvas" />
      {bannerText && <div className="confetti-banner">{bannerText}</div>}
    </div>
  );
};
