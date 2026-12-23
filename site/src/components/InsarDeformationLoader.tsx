import { useEffect, useRef } from 'react';

const WIDTH = 280;
const HEIGHT = 160;
const CYCLE = 8;
const CELLS = 36;

export default function InsarDeformationLoader({ onComplete }: { onComplete?: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onCompleteRef = useRef(onComplete);
  useEffect(() => { onCompleteRef.current = onComplete; });

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = WIDTH * ratio;
    canvas.height = HEIGHT * ratio;
    context.scale(ratio, ratio);
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let start: number | null = null;
    let completed = 0;

    const displacement = (u: number, v: number, strength: number) =>
      strength * Math.exp(-((u * u) / 0.24 + (v * v) / 0.24));
    const project = (u: number, v: number, strength: number): [number, number] => [
      WIDTH / 2 + (u - v) * 62,
      65 + (u + v) * 24 + displacement(u, v, strength) * 24,
    ];
    const polygon = (points: [number, number][]) => {
      context.beginPath();
      points.forEach(([x, y], index) => {
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      context.closePath();
    };

    const draw = (timestamp: number) => {
      start ??= timestamp;
      const elapsed = (timestamp - start) / 1000;
      const strength = motion.matches ? 0.85 : (1 - Math.cos(elapsed / CYCLE * Math.PI * 2)) / 2;
      context.clearRect(0, 0, WIDTH, HEIGHT);

      const left = project(-1, 1, strength);
      const front = project(1, 1, strength);
      const right = project(1, -1, strength);
      context.fillStyle = '#273b43';
      polygon([left, front, [front[0], front[1] + 13], [left[0], left[1] + 13]]);
      context.fill();
      context.fillStyle = '#182a34';
      polygon([front, right, [right[0], right[1] + 13], [front[0], front[1] + 13]]);
      context.fill();

      for (let row = 0; row < CELLS; row++) {
        for (let column = 0; column < CELLS; column++) {
          const u = -1 + column * 2 / CELLS;
          const v = -1 + row * 2 / CELLS;
          const step = 2 / CELLS;
          const movement = displacement(u + step / 2, v + step / 2, strength);
          const hue = (250 - movement * 1080 + 1080) % 360;
          const colour = Math.min(1, movement * 7);
          context.fillStyle = `hsl(${hue} ${Math.round(colour * 75)}% ${Math.round(30 + colour * 18)}%)`;
          polygon([project(u, v, strength), project(u + step, v, strength),
            project(u + step, v + step, strength), project(u, v + step, strength)]);
          context.fill();
        }
      }

      context.strokeStyle = 'rgba(230, 245, 245, 0.4)';
      context.lineWidth = 0.65;
      for (let line = 0; line <= 12; line++) {
        const fixed = -1 + line / 6;
        for (const axis of [0, 1]) {
          context.beginPath();
          for (let point = 0; point <= CELLS; point++) {
            const variable = -1 + point * 2 / CELLS;
            const [x, y] = axis === 0 ? project(fixed, variable, strength) : project(variable, fixed, strength);
            if (point === 0) context.moveTo(x, y);
            else context.lineTo(x, y);
          }
          context.stroke();
        }
      }

      if (motion.matches) return;
      if (Math.floor(elapsed / CYCLE) > completed) {
        completed = Math.floor(elapsed / CYCLE);
        onCompleteRef.current?.();
      }
      frame = window.requestAnimationFrame(draw);
    };

    const restart = () => {
      window.cancelAnimationFrame(frame);
      start = null;
      completed = 0;
      frame = window.requestAnimationFrame(draw);
    };
    restart();
    motion.addEventListener('change', restart);
    return () => {
      window.cancelAnimationFrame(frame);
      motion.removeEventListener('change', restart);
    };
  }, []);

  return <canvas ref={canvasRef} width={WIDTH} height={HEIGHT} aria-hidden="true"
    style={{ display: 'block', width: WIDTH, height: HEIGHT, maxWidth: 'calc(100vw - 32px)' }} />;
}
