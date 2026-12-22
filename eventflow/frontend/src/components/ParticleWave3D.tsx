import { useEffect, useRef } from 'react';

interface ParticleWave3DProps {
  className?: string;
  density?: number;
  interactive?: boolean;
}

/**
 * 3D radial dash-sphere particle field on a crisp white canvas
 * that follows, rotates, and ripples with the cursor.
 */
export function ParticleWave3D({
  className = '',
  density = 220,
  interactive = true,
}: ParticleWave3DProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = (canvas.width = canvas.offsetWidth || window.innerWidth);
    let height = (canvas.height = canvas.offsetHeight || window.innerHeight);

    let smoothCenterX = width / 2;
    let smoothCenterY = height / 2;

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = canvas.offsetWidth || window.innerWidth;
      height = canvas.height = canvas.offsetHeight || window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    const mouse = {
      nx: 0,
      ny: 0,
      px: width / 2,
      py: height / 2,
      active: false,
    };
    let smoothYaw = 0;
    let smoothPitch = 0;

    const handleMouseMove = (e: MouseEvent) => {
      if (!interactive) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      mouse.px = x;
      mouse.py = y;
      mouse.nx = (x / rect.width) * 2 - 1;
      mouse.ny = (y / rect.height) * 2 - 1;
      mouse.active = true;
    };

    const handleMouseLeave = () => {
      mouse.active = false;
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseleave', handleMouseLeave);

    // Build 3D Fibonacci sphere + outer orbital shells of colorful dashes
    const count = Math.max(120, density);
    const particles: Array<{
      x: number;
      y: number;
      z: number;
      r: number;
      phase: number;
      color: string;
    }> = [];

    const palette = [
      '#2563EB', // blue
      '#4F46E5', // indigo
      '#7C3AED', // violet
      '#DB2777', // magenta/pink
      '#DC2626', // coral red
      '#EA580C', // orange
      '#D97706', // amber
    ];

    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      const yNorm = 1 - (i / (count - 1)) * 2;
      const radiusAtY = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
      const theta = goldenAngle * i;
      const shellRadius = 240 + (i % 5) * 46;

      const x = Math.cos(theta) * radiusAtY * shellRadius;
      const y = yNorm * shellRadius;
      const z = Math.sin(theta) * radiusAtY * shellRadius;

      const angleNorm = (Math.atan2(y, x) + Math.PI) / (Math.PI * 2);
      const colorIdx = Math.min(
        palette.length - 1,
        Math.floor(((x / shellRadius + 1) * 0.5 * 0.75 + angleNorm * 0.25) * palette.length)
      );

      particles.push({
        x,
        y,
        z,
        r: shellRadius,
        phase: i * 0.17,
        color: palette[Math.max(0, colorIdx)],
      });
    }

    let baseYaw = 0;
    let t = 0;

    const render = () => {
      t += 0.015;
      baseYaw += 0.0018;
      ctx.clearRect(0, 0, width, height);

      // Smoothly move the 3D sphere center toward the cursor (or back to center when idle)
      const targetCenterX = mouse.active ? mouse.px : width / 2;
      const targetCenterY = mouse.active ? mouse.py : height / 2;
      smoothCenterX += (targetCenterX - smoothCenterX) * 0.08;
      smoothCenterY += (targetCenterY - smoothCenterY) * 0.08;

      // Also tilt & rotate 3D perspective with cursor
      const targetYaw = mouse.active ? mouse.nx * 0.75 : 0;
      const targetPitch = mouse.active ? mouse.ny * 0.5 : 0;
      smoothYaw += (targetYaw - smoothYaw) * 0.06;
      smoothPitch += (targetPitch - smoothPitch) * 0.06;

      const yaw = baseYaw + smoothYaw;
      const pitch = smoothPitch;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);
      const fov = 560;

      const projected: Array<{
        sx: number;
        sy: number;
        dx: number;
        dy: number;
        fz: number;
        scale: number;
        color: string;
        alpha: number;
      }> = [];

      for (const p of particles) {
        const pulse = 1 + Math.sin(t * 1.4 + p.phase) * 0.035;
        const px = p.x * pulse;
        const py = p.y * pulse;
        const pz = p.z * pulse;

        // Rotate around Y
        const rx = px * cosY - pz * sinY;
        const rz = px * sinY + pz * cosY;
        // Rotate around X
        const ry = py * cosP - rz * sinP;
        const fz = py * sinP + rz * cosP + 520;

        if (fz < 60) continue;
        const scale = fov / fz;
        let sx = smoothCenterX + rx * scale;
        let sy = smoothCenterY + ry * scale;

        // Cursor magnetic repulsion in 3D screen space
        if (mouse.active) {
          const mdx = sx - mouse.px;
          const mdy = sy - mouse.py;
          const dist = Math.hypot(mdx, mdy);
          const repulseRadius = 165;
          if (dist < repulseRadius && dist > 0.1) {
            const force = (1 - dist / repulseRadius) * 26;
            sx += (mdx / dist) * force;
            sy += (mdy / dist) * force;
          }
        }

        // Dash direction radiates outward from the moving 3D sphere center
        const vx = sx - smoothCenterX;
        const vy = sy - smoothCenterY;
        const vLen = Math.hypot(vx, vy) || 1;
        const dashLen = Math.max(1.8, 3.8 * scale);

        projected.push({
          sx,
          sy,
          dx: (vx / vLen) * dashLen,
          dy: (vy / vLen) * dashLen,
          fz,
          scale,
          color: p.color,
          alpha: Math.min(0.9, Math.max(0.18, scale * 0.72)),
        });
      }

      projected.sort((a, b) => b.fz - a.fz);

      ctx.lineCap = 'round';
      for (const item of projected) {
        ctx.strokeStyle = item.color;
        ctx.globalAlpha = item.alpha;
        ctx.lineWidth = Math.max(0.9, 1.45 * item.scale);
        ctx.beginPath();
        ctx.moveTo(item.sx - item.dx * 0.5, item.sy - item.dy * 0.5);
        ctx.lineTo(item.sx + item.dx * 0.5, item.sy + item.dy * 0.5);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, [density, interactive]);

  return <canvas ref={canvasRef} className={`w-full h-full pointer-events-none ${className}`} />;
}
