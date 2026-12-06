import React, { useEffect, useRef, useImperativeHandle, forwardRef, useState } from 'react';

function parseAccentRgb() {
  if (typeof window === 'undefined' || !document.documentElement) {
    return [34, 211, 238];
  }
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb').trim();
  const parts = raw
    .split(',')
    .map((p) => Number(p.trim()))
    .filter((n) => Number.isFinite(n));
  if (parts.length === 3) {
    return [
      Math.max(0, Math.min(255, parts[0])),
      Math.max(0, Math.min(255, parts[1])),
      Math.max(0, Math.min(255, parts[2])),
    ];
  }
  return [34, 211, 238];
}

function isDocumentLightTheme() {
  if (typeof document === 'undefined' || !document.documentElement) return false;
  return document.documentElement.getAttribute('data-theme') === 'light';
}

/**
 * Interactive 2D Hydrological Wave-Equation + Caustic + Sparkle Water Canvas
 * Variants:
 * - "auth": rich midnight hydrological glass login portal backdrop
 * - "dashboard": readability-safe interactive water layer adapting to Dark/Light + custom accent theme
 * - "logout": flood-vanish receding water animation (water level drains cleanly downward & ripples dissipate)
 */
const InteractiveWaterBackground = forwardRef(function InteractiveWaterBackground(
  { children, variant = 'auth', className = '', onDrainComplete },
  ref
) {
  const canvasRef = useRef(null);
  const ripplesRef = useRef([]);
  const sparklesRef = useRef([]);
  const simRef = useRef(null);
  const themeStateRef = useRef({
    isLight: isDocumentLightTheme(),
    accentRgb: parseAccentRgb(),
  });
  const onDrainCompleteRef = useRef(onDrainComplete);
  onDrainCompleteRef.current = onDrainComplete;

  const [reducedMotion, setReducedMotion] = useState(false);

  const spawnSparkles = (x, y, count = 4) => {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * 24;
      sparklesRef.current.push({
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist,
        vx: (Math.random() - 0.5) * 0.45,
        vy: -0.2 - Math.random() * 0.4,
        radius: 1.1 + Math.random() * 1.9,
        alpha: 0.55 + Math.random() * 0.4,
        decay: 0.022 + Math.random() * 0.018,
      });
    }
    if (sparklesRef.current.length > 72) {
      sparklesRef.current.splice(0, sparklesRef.current.length - 72);
    }
  };

  const injectRipple = (clientX, clientY, strength = 1.0, radiusPx = 140) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;
    const nx = lx / Math.max(1, rect.width);
    const ny = ly / Math.max(1, rect.height);
    if (nx < -0.1 || nx > 1.1 || ny < -0.1 || ny > 1.1) return;

    const maxAlpha = variant === 'dashboard' ? 0.48 : 0.65;
    ripplesRef.current.push({
      x: lx,
      y: ly,
      r: 8,
      maxR: radiusPx * (0.85 + Math.random() * 0.35),
      alpha: Math.min(maxAlpha, (variant === 'dashboard' ? 0.34 : 0.42) * strength),
      speed: 2.3 + strength * 0.9,
      lineWidth: 1.4 + strength * 0.75,
    });
    if (ripplesRef.current.length > 28) {
      ripplesRef.current.shift();
    }

    if (variant !== 'logout') {
      spawnSparkles(lx, ly, variant === 'dashboard' ? 5 : 4);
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
      injectRipple(clientX, clientY, strength, 180);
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

  // Track dark/light & accent CSS theme updates reactively
  useEffect(() => {
    if (typeof document === 'undefined' || !document.documentElement) return;
    const syncTheme = () => {
      themeStateRef.current = {
        isLight: isDocumentLightTheme(),
        accentRgb: parseAccentRgb(),
      };
    };
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-theme-mode', 'style'],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const isDashboard = variant === 'dashboard';
    const isLogout = variant === 'logout';

    const cols = 128;
    const rows = 80;
    const size = cols * rows;
    const curr = new Float32Array(size);
    const prev = new Float32Array(size);
    const sim = { cols, rows, curr, prev };
    simRef.current = sim;

    if (isLogout) {
      // Seed gentle initial surface wave energy that drains away
      for (let k = 0; k < 6; k++) {
        const cx = Math.floor((0.15 + k * 0.14) * cols);
        const cy = Math.floor(0.4 * rows);
        prev[cy * cols + cx] = -140;
      }
      ripplesRef.current.push({
        x: window.innerWidth * 0.5,
        y: window.innerHeight * 0.45,
        r: 20,
        maxR: Math.max(window.innerWidth, window.innerHeight) * 0.6,
        alpha: 0.45,
        speed: 4.2,
        lineWidth: 1.8,
      });
    }

    const offscreen = document.createElement('canvas');
    offscreen.width = cols;
    offscreen.height = rows;
    const offCtx = offscreen.getContext('2d');
    const imgData = offCtx ? offCtx.createImageData(cols, rows) : null;

    const rainDrops = Array.from({ length: isDashboard ? 24 : 46 }, () => ({
      x: Math.random(),
      y: Math.random(),
      len: 12 + Math.random() * 18,
      speed: 0.007 + Math.random() * 0.008,
      alpha: isDashboard ? 0.04 + Math.random() * 0.08 : 0.07 + Math.random() * 0.14,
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
    let lastSparkleMs = 0;
    const logoutStartMs = performance.now();
    let drainNotified = false;

    const pushWaterRepel = (clientX, clientY) => {
      if (isLogout) return;
      const rect = canvas.getBoundingClientRect();
      const lx = clientX - rect.left;
      const ly = clientY - rect.top;
      const nx = lx / Math.max(1, rect.width);
      const ny = ly / Math.max(1, rect.height);
      if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return;

      const nowMs = performance.now();
      pointerActive = { x: nx, y: ny, lastMove: nowMs };
      const vx = lastPointer ? nx - lastPointer.x : 0;
      const vy = lastPointer ? ny - lastPointer.y : 0;
      const speed = Math.min(0.08, Math.hypot(vx, vy));
      lastPointer = { x: nx, y: ny };

      if (speed > 0.008 && nowMs - lastSparkleMs > 55) {
        lastSparkleMs = nowMs;
        spawnSparkles(lx, ly, isDashboard ? 2 : 1);
      }

      const gx = Math.floor(nx * (cols - 4)) + 2;
      const gy = Math.floor(ny * (rows - 4)) + 2;
      const impulse = (isDashboard ? 34 : 42) + speed * 2300;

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
      if (reducedMotion || isLogout) return;
      pushWaterRepel(e.clientX, e.clientY);
    };

    const onPointerDown = (e) => {
      if (reducedMotion || isLogout) return;
      injectRipple(e.clientX, e.clientY, isDashboard ? 0.95 : 1.15, isDashboard ? 145 : 165);
    };

    const onTouchStart = (e) => {
      if (reducedMotion || isLogout) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        injectRipple(touch.clientX, touch.clientY, isDashboard ? 1.0 : 1.2, 155);
      }
    };

    const onTouchMove = (e) => {
      if (reducedMotion || isLogout) return;
      if (e.touches[0]) {
        pushWaterRepel(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    const onWheel = (e) => {
      if (reducedMotion || isLogout) return;
      scrollBoost = Math.min(2.2, scrollBoost + Math.min(0.55, Math.abs(e.deltaY) * 0.0022));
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
      const { isLight, accentRgb } = themeStateRef.current;
      const [ar, ag, ab] = accentRgb;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const grad = ctx.createLinearGradient(0, 0, width, height);
      if (isDashboard && isLight) {
        grad.addColorStop(0, '#eaf3fb');
        grad.addColorStop(0.5, '#e2eef8');
        grad.addColorStop(1, '#edf4fa');
      } else {
        grad.addColorStop(0, '#040b18');
        grad.addColorStop(0.5, '#07172b');
        grad.addColorStop(1, '#050e1c');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      if (!isLogout) {
        const glow = ctx.createRadialGradient(
          width * 0.35,
          height * 0.25,
          20,
          width * 0.35,
          height * 0.25,
          width * 0.65
        );
        glow.addColorStop(0, `rgba(${ar}, ${ag}, ${ab}, ${isDashboard ? 0.1 : 0.16})`);
        glow.addColorStop(1, `rgba(${ar}, ${ag}, ${ab}, 0)`);
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, width, height);
      }
    };

    const tick = (nowMs) => {
      if (paused) return;
      if (reducedMotion) {
        drawStaticFrame();
        return;
      }

      const { isLight, accentRgb } = themeStateRef.current;
      const [ar, ag, ab] = accentRgb;

      // Logout receding drain progress (0 -> 1 over ~1250ms)
      let drainProgress = 0;
      if (isLogout) {
        drainProgress = Math.min(1, Math.max(0, (nowMs - logoutStartMs) / 1250));
        if (drainProgress >= 1 && !drainNotified) {
          drainNotified = true;
          onDrainCompleteRef.current?.();
        }
      }
      const waterVisibility = isLogout ? Math.max(0, 1 - drainProgress) : 1;

      t += (isLogout ? 0.028 : 0.016) + scrollBoost * 0.014;
      scrollBoost *= 0.94;

      if (!isLogout && Math.random() < (isDashboard ? 0.055 : 0.09)) {
        const rx = 3 + Math.floor(Math.random() * (cols - 6));
        const ry = 3 + Math.floor(Math.random() * (rows - 6));
        prev[ry * cols + rx] -= (isDashboard ? 28 : 42) + Math.random() * 38;
        if (isDashboard && Math.random() < 0.35) {
          spawnSparkles((rx / cols) * width, (ry / rows) * height, 1);
        }
      }

      if (!isLogout && nowMs - pointerActive.lastMove < 1200 && pointerActive.x >= 0) {
        const gx = Math.floor(pointerActive.x * (cols - 4)) + 2;
        const gy = Math.floor(pointerActive.y * (rows - 4)) + 2;
        if (gx > 1 && gx < cols - 1 && gy > 1 && gy < rows - 1) {
          prev[gy * cols + gx] -= isDashboard ? 7 : 10;
        }
      }

      const damping = isLogout ? 0.93 : 0.968;
      for (let y = 1; y < rows - 1; y++) {
        const rowOff = y * cols;
        for (let x = 1; x < cols - 1; x++) {
          const i = rowOff + x;
          const nextH =
            (prev[i - 1] + prev[i + 1] + prev[i - cols] + prev[i + cols]) * 0.5 - curr[i];
          curr[i] = Math.max(-220, Math.min(220, nextH * damping));
        }
      }

      for (let i = 0; i < size; i++) {
        const tmp = prev[i];
        prev[i] = curr[i];
        curr[i] = tmp;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Base background gradient adapting cleanly to Dark / Light / Logout calm backdrop
      const baseGrad = ctx.createLinearGradient(0, 0, width * 0.7, height);
      if (isDashboard && isLight) {
        baseGrad.addColorStop(0, '#eef4fa');
        baseGrad.addColorStop(0.5, '#e3eef7');
        baseGrad.addColorStop(1, '#eaf2f9');
      } else if (isLogout) {
        baseGrad.addColorStop(0, '#040914');
        baseGrad.addColorStop(0.6, '#071222');
        baseGrad.addColorStop(1, '#040a16');
      } else {
        baseGrad.addColorStop(0, '#040a16');
        baseGrad.addColorStop(0.45, '#07162a');
        baseGrad.addColorStop(0.85, '#091f39');
        baseGrad.addColorStop(1, '#050e1e');
      }
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, width, height);

      // If receding during logout, clip active water region to the draining waterline
      ctx.save();
      if (isLogout) {
        const waterlineY = height * (drainProgress * 1.12);
        ctx.beginPath();
        ctx.rect(0, waterlineY, width, Math.max(0, height - waterlineY));
        ctx.clip();
      }

      // Luminous underwater caustics modulated by wave normals + theme accent RGB
      if (offCtx && imgData && waterVisibility > 0.02) {
        const data = imgData.data;
        const causticOpacityScale = isDashboard
          ? isLight
            ? 0.42
            : 0.56
          : 0.92 * waterVisibility;

        for (let y = 1; y < rows - 1; y++) {
          const rowOff = y * cols;
          for (let x = 1; x < cols - 1; x++) {
            const i = rowOff + x;
            const dx = prev[i + 1] - prev[i - 1];
            const dy = prev[i + cols] - prev[i - cols];
            const ambientWave =
              Math.sin(x * 0.16 - t * 1.3 + y * 0.08) * 0.5 +
              Math.cos(y * 0.2 + t * 0.85 - x * 0.06) * 0.5;
            const caustic = Math.max(0, Math.min(1, dx * 0.015 + dy * 0.015 + ambientWave * 0.22));
            const idx = i * 4;
            if (isDashboard && isLight) {
              data[idx] = Math.round(115 + caustic * ar * 0.45);
              data[idx + 1] = Math.round(170 + caustic * ag * 0.32);
              data[idx + 2] = Math.round(215 + caustic * Math.max(110, ab) * 0.2);
              data[idx + 3] = Math.round((18 + caustic * 68) * causticOpacityScale);
            } else {
              data[idx] = Math.round(6 + caustic * Math.max(40, ar * 0.55));
              data[idx + 1] = Math.round(28 + caustic * Math.max(125, ag * 0.78));
              data[idx + 2] = Math.round(62 + caustic * Math.max(170, ab * 0.85));
              data[idx + 3] = Math.round((34 + caustic * 105) * causticOpacityScale);
            }
          }
        }
        offCtx.putImageData(imgData, 0, 0);
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.globalCompositeOperation = isDashboard && isLight ? 'multiply' : 'screen';
        ctx.drawImage(offscreen, 0, 0, width, height);
        ctx.restore();
      }

      // Layered flowing wave bands (subtle on dashboard for crisp text contrast)
      if (waterVisibility > 0.02) {
        ctx.save();
        const bandAlphaScale = (isDashboard ? (isLight ? 0.48 : 0.6) : 1) * waterVisibility;
        const bands = [
          {
            yBase: isLogout ? 0.18 + drainProgress * 0.85 : 0.62,
            amp: isLogout ? 26 * waterVisibility : 16,
            freq: 0.006,
            speed: 0.9,
            color: `rgba(${ar}, ${ag}, ${ab}, ${(0.08 * bandAlphaScale).toFixed(3)})`,
          },
          {
            yBase: isLogout ? 0.34 + drainProgress * 0.72 : 0.74,
            amp: isLogout ? 22 * waterVisibility : 20,
            freq: 0.008,
            speed: 1.25,
            color: `rgba(${Math.max(14, ar)}, ${Math.max(165, ag)}, ${Math.max(220, ab)}, ${(
              0.1 * bandAlphaScale
            ).toFixed(3)})`,
          },
          {
            yBase: isLogout ? 0.52 + drainProgress * 0.55 : 0.85,
            amp: isLogout ? 16 * waterVisibility : 14,
            freq: 0.01,
            speed: 1.55,
            color: `rgba(6, 182, 212, ${(0.11 * bandAlphaScale).toFixed(3)})`,
          },
        ];

        for (const band of bands) {
          ctx.beginPath();
          const baseY = height * band.yBase;
          ctx.moveTo(0, height);
          for (let x = 0; x <= width + 24; x += 24) {
            let pointerPushY = 0;
            if (!isLogout && pointerActive.x >= 0) {
              const px = pointerActive.x * width;
              const py = pointerActive.y * height;
              const d = Math.hypot(x - px, baseY - py);
              if (d < 200) {
                pointerPushY = ((200 - d) / 200) * 22 * Math.sign(baseY - py || 1);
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
      }

      // Subtle atmospheric rainfall streaks (hidden during calm logout vanish)
      if (!isLogout) {
        ctx.save();
        ctx.lineWidth = 1;
        for (const drop of rainDrops) {
          drop.y += drop.speed * (1 + scrollBoost * 0.35);
          drop.x -= drop.speed * 0.16;
          if (drop.y > 1.05) {
            drop.y = -0.05;
            drop.x = Math.random();
          }
          if (drop.x < -0.05) drop.x = 1.02;
          const sx = drop.x * width;
          const sy = drop.y * height;
          ctx.strokeStyle =
            isDashboard && isLight
              ? `rgba(14, 116, 144, ${drop.alpha * 0.85})`
              : `rgba(${Math.max(125, ar)}, ${Math.max(211, ag)}, 252, ${drop.alpha})`;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx - 3, sy + drop.len);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Concentric touch/click shock ripples
      ctx.save();
      for (let i = ripplesRef.current.length - 1; i >= 0; i--) {
        const rp = ripplesRef.current[i];
        rp.r += rp.speed;
        rp.alpha *= isLogout ? 0.93 : 0.96;
        if (rp.r >= rp.maxR || rp.alpha < 0.012) {
          ripplesRef.current.splice(i, 1);
          continue;
        }
        const effectiveAlpha = rp.alpha * waterVisibility;
        ctx.strokeStyle =
          isDashboard && isLight
            ? `rgba(2, 132, 199, ${effectiveAlpha.toFixed(3)})`
            : `rgba(${Math.max(103, ar)}, ${Math.max(215, ag)}, 249, ${effectiveAlpha.toFixed(3)})`;
        ctx.lineWidth = rp.lineWidth;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();

        if (rp.r > 18) {
          ctx.strokeStyle =
            isDashboard && isLight
              ? `rgba(14, 165, 233, ${(effectiveAlpha * 0.5).toFixed(3)})`
              : `rgba(56, 189, 248, ${(effectiveAlpha * 0.55).toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, rp.r * 0.62, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();

      // Brief sparkling aqua highlights on surface ripples & pointer motion
      if (!isLogout && sparklesRef.current.length > 0) {
        ctx.save();
        for (let i = sparklesRef.current.length - 1; i >= 0; i--) {
          const sp = sparklesRef.current[i];
          sp.x += sp.vx;
          sp.y += sp.vy;
          sp.alpha -= sp.decay;
          if (sp.alpha <= 0.02) {
            sparklesRef.current.splice(i, 1);
            continue;
          }
          const glintColor =
            isDashboard && isLight
              ? `rgba(14, 165, 233, ${sp.alpha.toFixed(3)})`
              : `rgba(224, 247, 255, ${sp.alpha.toFixed(3)})`;
          ctx.fillStyle = glintColor;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.radius, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.restore(); // end logout drain clip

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
      if (isLogout) {
        const timer = window.setTimeout(() => onDrainCompleteRef.current?.(), 320);
        return () => {
          window.clearTimeout(timer);
          document.removeEventListener('visibilitychange', onVisibilityChange);
          window.removeEventListener('resize', resize);
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('pointerdown', onPointerDown);
          window.removeEventListener('touchstart', onTouchStart);
          window.removeEventListener('touchmove', onTouchMove);
          window.removeEventListener('wheel', onWheel);
          simRef.current = null;
        };
      }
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
  }, [reducedMotion, variant]);

  return (
    <div
      className={`auth-water-viewport ${className}`}
      style={{
        position: 'relative',
        minHeight: '100vh',
        width: '100%',
        overflowX: 'hidden',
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
