import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import type { Side } from '../types/game';

export interface EffectsCanvasHandle {
  burstFirework: (side: Side, intensity?: number) => void;
}

interface SparkParticle {
  kind: 'spark' | 'heart' | 'label';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  decay: number;
  color: string;
  text?: string;
}

interface PetalParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vr: number;
  swayPhase: number;
  color: string;
  alpha: number;
}

interface EffectsCanvasProps {
  petalsActive: boolean;
}

const FIREWORK_COLORS = ['#FF7A18', '#FFA94D', '#FFFFFF', '#FFD43B', '#FF5C8A'];
const PETAL_COLORS = ['#FF7A18', '#FFB36B', '#FFFFFF', '#FFE0B2', '#FF922B'];

export const EffectsCanvas = forwardRef<EffectsCanvasHandle, EffectsCanvasProps>(
  function EffectsCanvas({ petalsActive }, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const sparksRef = useRef<SparkParticle[]>([]);
    const petalsRef = useRef<PetalParticle[]>([]);
    const petalsActiveRef = useRef(petalsActive);

    useEffect(() => {
      petalsActiveRef.current = petalsActive;
      if (!petalsActive) {
        // Let existing petals gently fade/fall out rather than snapping off
      }
    }, [petalsActive]);

    useImperativeHandle(ref, () => ({
      burstFirework(side: Side, intensity = 1) {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const w = canvas.width;
        const h = canvas.height;

        const baseX =
          side === 'left'
            ? w * (0.14 + Math.random() * 0.24)
            : w * (0.62 + Math.random() * 0.24);
        const baseY = h * (0.48 + Math.random() * 0.26);

        const count = Math.round(16 * intensity);
        for (let i = 0; i < count; i++) {
          const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.35;
          const speed = 2.4 + Math.random() * 5.2;
          const isHeart = i % 4 === 0;
          sparksRef.current.push({
            kind: isHeart ? 'heart' : 'spark',
            x: baseX,
            y: baseY,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 1.5,
            size: isHeart ? 11 + Math.random() * 7 : 3.5 + Math.random() * 4,
            alpha: 1,
            decay: 0.015 + Math.random() * 0.012,
            color: FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)],
          });
        }

        // Occasional rising "LOVE POWER" callout spark
        if (Math.random() < 0.42) {
          sparksRef.current.push({
            kind: 'label',
            x: baseX,
            y: baseY - 12,
            vx: (Math.random() - 0.5) * 0.6,
            vy: -2.2,
            size: 26,
            alpha: 1,
            decay: 0.016,
            color: '#FFFFFF',
            text: 'LOVE POWER!',
          });
        }
      },
    }));

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const resize = () => {
        const parent = canvas.parentElement;
        if (!parent) return;
        canvas.width = parent.clientWidth;
        canvas.height = parent.clientHeight;
      };

      resize();
      window.addEventListener('resize', resize);

      let rafId = 0;

      const drawHeart = (
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        size: number,
        color: string,
        alpha: number
      ) => {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        ctx.translate(x, y);
        ctx.beginPath();
        const s = size * 0.5;
        ctx.moveTo(0, s * 0.35);
        ctx.bezierCurveTo(-s, -s * 0.45, -s * 1.1, s * 0.65, 0, s * 1.25);
        ctx.bezierCurveTo(s * 1.1, s * 0.65, s, -s * 0.45, 0, s * 0.35);
        ctx.fill();
        ctx.restore();
      };

      const render = () => {
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Spawn falling/swirling flower petals when active
        if (petalsActiveRef.current && petalsRef.current.length < 75) {
          for (let i = 0; i < 3; i++) {
            petalsRef.current.push({
              x: Math.random() * canvas.width,
              y: -24 - Math.random() * 60,
              vx: (Math.random() - 0.5) * 1.6,
              vy: 1.8 + Math.random() * 2.4,
              size: 10 + Math.random() * 10,
              rotation: Math.random() * Math.PI * 2,
              vr: (Math.random() - 0.5) * 0.07,
              swayPhase: Math.random() * Math.PI * 2,
              color: PETAL_COLORS[Math.floor(Math.random() * PETAL_COLORS.length)],
              alpha: 0.92,
            });
          }
        }

        // Update & draw petals
        const nextPetals: PetalParticle[] = [];
        for (const p of petalsRef.current) {
          p.swayPhase += 0.04;
          p.x += p.vx + Math.sin(p.swayPhase) * 1.1;
          p.y += p.vy;
          p.rotation += p.vr;
          if (!petalsActiveRef.current) {
            p.alpha -= 0.02;
          }

          if (p.y < canvas.height + 40 && p.alpha > 0.03) {
            ctx.save();
            ctx.globalAlpha = p.alpha;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rotation);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.ellipse(0, 0, p.size * 0.72, p.size * 0.38, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            nextPetals.push(p);
          }
        }
        petalsRef.current = nextPetals;

        // Update & draw LOVE POWER firework sparks
        const nextSparks: SparkParticle[] = [];
        for (const s of sparksRef.current) {
          s.x += s.vx;
          s.y += s.vy;
          if (s.kind !== 'label') {
            s.vy += 0.07; // soft upward launch arc
            s.vx *= 0.985;
          }
          s.alpha -= s.decay;

          if (s.alpha > 0.02) {
            if (s.kind === 'heart') {
              drawHeart(ctx, s.x, s.y, s.size, s.color, s.alpha);
            } else if (s.kind === 'label' && s.text) {
              ctx.save();
              ctx.globalAlpha = s.alpha;
              ctx.font = '800 26px "Be Vietnam Pro", sans-serif';
              ctx.textAlign = 'center';
              ctx.lineWidth = 5;
              ctx.strokeStyle = 'rgba(255, 107, 0, 0.95)';
              ctx.strokeText(s.text, s.x, s.y);
              ctx.fillStyle = '#FFFFFF';
              ctx.fillText(s.text, s.x, s.y);
              ctx.restore();
            } else {
              ctx.save();
              ctx.globalAlpha = s.alpha;
              ctx.fillStyle = s.color;
              ctx.beginPath();
              ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
            nextSparks.push(s);
          }
        }
        sparksRef.current = nextSparks;

        rafId = requestAnimationFrame(render);
      };

      rafId = requestAnimationFrame(render);

      return () => {
        cancelAnimationFrame(rafId);
        window.removeEventListener('resize', resize);
      };
    }, []);

    return (
      <canvas
        ref={canvasRef}
        className="pointer-events-none fixed inset-0 z-30 h-full w-full"
        aria-hidden="true"
      />
    );
  }
);
