import React, { useEffect, useRef, useImperativeHandle, forwardRef, useState } from 'react';

/**
 * Interactive 2D Hydrological Wave-Equation + Caustic Water Canvas
 * - Continuous directional ambient water flow & subtle rainfall droplets
 * - Pointer move pushes/repels surface water outward along cursor trajectory
 * - Multi-touch & click spawns concentric expanding water ripples
 * - Scroll / wheel modulates wave drift & parallax caustics
 * - Respects prefers-reduced-motion and pauses when tab is hidden
 */
const InteractiveWaterBackground = forwardRef(function InteractiveWaterBackground(
  { children },
  ref
) {
  const canvasRef = useRef(null);
  const ripplesRef = useRef([]);
  const simRef = useRef(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  const injectRipple = (clientX, clientY, strength = 1.0, radiusPx = 140) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = (clientX - rect.left) / Math.max(1, rect.width);
    const ny = (clientY - rect.top) / Math.max(1, rect.height);
    if (nx < -0.1 || nx > 1.1 || ny < -0.1 || ny > 1.1) return;

    ripplesRef.current.push({
      x: clientX - rect.left,
      y: clientY - rect.top,
      r: 8,
      maxR: radiusPx * (0.85 + Math.random() * 0.35),
      alpha: Math.min(0.65, 0.42 * strength),
      speed: 2.3 + strength * 0.9,
      lineWidth: 1.5 + strength * 0.8,
    });
    if (ripplesRef.current.length > 32) {
      ripplesRef.current.shift();
    }

    const sim = simRef.current;
    if (sim) {
      const gx = Math.floor(nx * (sim.cols - 2)) + 1;
      const gy = Math.floor(ny * (sim.rows - 2)) + 1;
      const rad = Math.max(2, Math.round(3 * strength));
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          const ix = gx + dx;
          const iy = gy + dy;
          if (ix > 1 && ix < sim.cols - 1 && iy > 1 && iy < sim.rows - 1) {
            const dist = Math.hypot(dx, dy);
            if (dist <= rad) {
              const falloff = 1 - dist / (rad + 0.01);
              sim.prev[iy * sim.cols + ix] -= 180 * strength * falloff;
            }
          }
        }
      }
    }
  };

  useImperativeHandle(ref, () => ({
    spawnRippleAt: (clientX, clientY, strength = 1.2) => {
      injectRipple(clientX, clientY, strength, 190);
    },
  }));

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const cols = 128;
    const rows = 80;
    const size = cols * rows;
    const curr = new Float32Array(size);
    const prev = new Float32Array(size);
    const sim = { cols, rows, curr, prev };
    simRef.current = sim;

    // Offscreen low-res heightfield buffer for silky caustic surface shading
    const offscreen = document.createElement('canvas');
    offscreen.width = cols;
    offscreen.height = rows;
    const offCtx = offscreen.getContext('2d');
    const imgData = offCtx ? offCtx.createImageData(cols, rows) : null;

    // Subtle atmospheric rain drops & underwater suspended particles
    const rainDrops = Array.from({ length: 46 }, () => ({
      x: Math.random(),
      y: Math.random(),
      len: 14 + Math.random() * 22,
      speed: 0.008 + Math.random() * 0.009,
      alpha: 0.07 + Math.random() * 0.14,
    }));

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.75);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };
    resize();

    let scrollBoost = 0;
    let lastPointer = null;
    let pointerActive = { x: -1, y: -1, lastMove: 0 };

    const pushWaterRepel = (clientX, clientY) => {
      const rect = canvas.getBoundingClientRect();
      const nx = (clientX - rect.left) / Math.max(1, rect.width);
      const ny = (clientY - rect.top) / Math.max(1, rect.height);
      if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return;

      pointerActive = { x: nx, y: ny, lastMove: performance.now() };
      const vx = lastPointer ? nx - lastPointer.x : 0;
      const vy = lastPointer ? ny - lastPointer.y : 0;
      const speed = Math.min(0.08, Math.hypot(vx, vy));
      lastPointer = { x: nx, y: ny };

      const gx = Math.floor(nx * (cols - 4)) + 2;
      const gy = Math.floor(ny * (rows - 4)) + 2;
      const impulse = 42 + speed * 2600;

      // Repel outward: depress center and lift surrounding ring along movement direction
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          const ix = gx + dx;
          const iy = gy + dy;
          if (ix > 1 && ix < cols - 1 && iy > 1 && iy < rows - 1) {
            const dist = Math.hypot(dx, dy);
            if (dist <= 3) {
              const dirDot = dist > 0 ? (dx * vx + dy * vy) / (dist * (speed || 1)) : 0;
              if (dist < 1.3) {
                prev[iy * cols + ix] -= impulse * 0.55;
              } else {
                prev[iy * cols + ix] += impulse * (0.28 + 0.35 * Math.max(0, dirDot));
              }
            }
          }
        }
      }
    };

    const onPointerMove = (e) => {
      if (reducedMotion) return;
      pushWaterRepel(e.clientX, e.clientY);
    };

    const onPointerDown = (e) => {
      if (reducedMotion) return;
      injectRipple(e.clientX, e.clientY, 1.15, 165);
    };

    const onTouchStart = (e) => {
      if (reducedMotion) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        injectRipple(t.clientX, t.clientY, 1.2, 160);
      }
    };

    const onTouchMove = (e) => {
      if (reducedMotion) return;
      if (e.touches[0]) {
        pushWaterRepel(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    const onWheel = (e) => {
      if (reducedMotion) return;
      scrollBoost = Math.min(2.6, scrollBoost + Math.min(0.65, Math.abs(e.deltaY) * 0.0025));
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });

    let rafId = 0;
    let t = 0;
    let paused = typeof document !== 'undefined' && document.visibilityState === 'hidden';

    const drawStaticFrame = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, '#040b18');
      grad.addColorStop(0.5, '#071b33');
      grad.addColorStop(1, '#041224');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      const glow = ctx.createRadialGradient(
        width * 0.35,
        height * 0.35,
        20,
        width * 0.35,
        height * 0.35,
        width * 0.65
      );
      glow.addColorStop(0, 'rgba(6, 182, 212, 0.16)');
      glow.addColorStop(1, 'rgba(6, 182, 212, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
    };

    const tick = () => {
      if (paused) return;
      if (reducedMotion) {
        drawStaticFrame();
        return;
      }

      t += 0.018 + scrollBoost * 0.015;
      scrollBoost *= 0.94;

      // Inject gentle natural ocean/urban-flood current oscillations & occasional raindrops
      if (Math.random() < 0.09) {
        const rx = 3 + Math.floor(Math.random() * (cols - 6));
        const ry = 3 + Math.floor(Math.random() * (rows - 6));
        prev[ry * cols + rx] -= 42 + Math.random() * 45;
      }

      // Continuous pointer repel aura while cursor is stationary inside viewport
      if (performance.now() - pointerActive.lastMove < 1200 && pointerActive.x >= 0) {
        const gx = Math.floor(pointerActive.x * (cols - 4)) + 2;
        const gy = Math.floor(pointerActive.y * (rows - 4)) + 2;
        if (gx > 1 && gx < cols - 1 && gy > 1 && gy < rows - 1) {
          prev[gy * cols + gx] -= 10;
        }
      }

      // 2D wave equation update
      const damping = 0.968;
      for (let y = 1; y < rows - 1; y++) {
        const rowOff = y * cols;
        for (let x = 1; x < cols - 1; x++) {
          const i = rowOff + x;
          const nextH =
            (prev[i - 1] + prev[i + 1] + prev[i - cols] + prev[i + cols]) * 0.5 - curr[i];
          curr[i] = Math.max(-220, Math.min(220, nextH * damping));
        }
      }

      // Swap wave buffers
      for (let i = 0; i < size; i++) {
        const tmp = prev[i];
        prev[i] = curr[i];
        curr[i] = tmp;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Deep Navy -> Midnight Aqua base backdrop
      const baseGrad = ctx.createLinearGradient(0, 0, width * 0.7, height);
      baseGrad.addColorStop(0, '#030916');
      baseGrad.addColorStop(0.45, '#07172d');
      baseGrad.addColorStop(0.85, '#08203c');
      baseGrad.addColorStop(1, '#040e1f');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, width, height);

      // Render wave heightfield normals as luminous underwater caustics
      if (offCtx && imgData) {
        const data = imgData.data;
        for (let y = 1; y < rows - 1; y++) {
          const rowOff = y * cols;
          for (let x = 1; x < cols - 1; x++) {
            const i = rowOff + x;
            const dx = prev[i + 1] - prev[i - 1];
            const dy = prev[i + cols] - prev[i - cols];
            const ambientWave =
              Math.sin(x * 0.16 - t * 1.35 + y * 0.08) * 0.5 +
              Math.cos(y * 0.21 + t * 0.9 - x * 0.06) * 0.5;
            const caustic = Math.max(0, Math.min(1, (dx * 0.015 + dy * 0.015) + ambientWave * 0.22));
            const idx = i * 4;
            data[idx] = Math.round(6 + caustic * 36); // R
            data[idx + 1] = Math.round(28 + caustic * 155); // G
            data[idx + 2] = Math.round(62 + caustic * 190); // B
            data[idx + 3] = Math.round(45 + caustic * 115); // A
          }
        }
        offCtx.putImageData(imgData, 0, 0);
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.globalCompositeOperation = 'screen';
        ctx.drawImage(offscreen, 0, 0, width, height);
        ctx.restore();
      }

      // Layered flowing Gerstner-inspired wave ribbons across lower & mid bands
      ctx.save();
      const bands = [
        { yBase: 0.62, amp: 18, freq: 0.006, speed: 0.9, color: 'rgba(14, 165, 233, 0.09)' },
        { yBase: 0.72, amp: 22, freq: 0.008, speed: 1.25, color: 'rgba(34, 211, 238, 0.11)' },
        { yBase: 0.83, amp: 16, freq: 0.01, speed: 1.55, color: 'rgba(6, 182, 212, 0.13)' },
      ];
      for (const band of bands) {
        ctx.beginPath();
        const baseY = height * band.yBase;
        ctx.moveTo(0, height);
        for (let x = 0; x <= width + 24; x += 24) {
          let pointerPushY = 0;
          if (pointerActive.x >= 0) {
            const px = pointerActive.x * width;
            const py = pointerActive.y * height;
            const d = Math.hypot(x - px, baseY - py);
            if (d < 210) {
              pointerPushY = ((210 - d) / 210) * 26 * Math.sign(baseY - py || 1);
            }
          }
          const y =
            baseY +
            Math.sin(x * band.freq + t * band.speed) * band.amp +
            Math.cos(x * band.freq * 1.7 - t * 0.7) * (band.amp * 0.45) +
            pointerPushY;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fillStyle = band.color;
        ctx.fill();
      }
      ctx.restore();

      // Atmospheric subtle rainfall streaks
      ctx.save();
      ctx.lineWidth = 1;
      for (const drop of rainDrops) {
        drop.y += drop.speed * (1 + scrollBoost * 0.4);
        drop.x -= drop.speed * 0.16;
        if (drop.y > 1.05) {
          drop.y = -0.05;
          drop.x = Math.random();
        }
        if (drop.x < -0.05) drop.x = 1.02;
        const sx = drop.x * width;
        const sy = drop.y * height;
        ctx.strokeStyle = `rgba(125, 211, 252, ${drop.alpha})`;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - 3, sy + drop.len);
        ctx.stroke();
      }
      ctx.restore();

      // Concentric touch/click shock ripples
      ctx.save();
      for (let i = ripplesRef.current.length - 1; i >= 0; i--) {
        const rp = ripplesRef.current[i];
        rp.r += rp.speed;
        rp.alpha *= 0.962;
        if (rp.r >= rp.maxR || rp.alpha < 0.015) {
          ripplesRef.current.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = `rgba(103, 232, 249, ${rp.alpha.toFixed(3)})`;
        ctx.lineWidth = rp.lineWidth;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();

        if (rp.r > 18) {
          ctx.strokeStyle = `rgba(56, 189, 248, ${(rp.alpha * 0.55).toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, rp.r * 0.62, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();

      rafId = window.requestAnimationFrame(tick);
    };

    const onVisibilityChange = () => {
      paused = document.visibilityState === 'hidden';
      if (!paused && !reducedMotion) {
        cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(tick);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (reducedMotion) {
      drawStaticFrame();
    } else {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('wheel', onWheel);
      simRef.current = null;
    };
  }, [reducedMotion]);

  return (
    <div
      className="auth-water-viewport"
      style={{
        position: 'relative',
        minHeight: '100vh',
        width: '100%',
        overflowX: 'hidden',
        background: 'linear-gradient(160deg, #030916 0%, #07192f 52%, #041021 100%)',
      }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          zIndex: 0,
        }}
      />
      <div style={{ position: 'relative', zIndex: 1, minHeight: '100vh' }}>{children}</div>
    </div>
  );
});

export default InteractiveWaterBackground;
