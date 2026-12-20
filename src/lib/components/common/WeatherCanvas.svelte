<script lang="ts">
  import { theme } from '../../stores/theme.svelte';
  interface SnowFlake {
    bx: number;
    y: number;
    r: number;
    depth: number;
    speedY: number;
    swayAmp: number;
    swayFreq: number;
    phase: number;
    opacity: number;
  }
  interface RainDrop {
    x: number;
    y: number;
    len: number;
    speedY: number;
    opacity: number;
    width: number;
    far: boolean;
  }
  interface Petal {
    bx: number;
    y: number;
    size: number;
    speedY: number;
    swayAmp: number;
    swayFreq: number;
    phase: number;
    rot: number;
    rotSpeed: number;
    flipFreq: number;
    opacity: number;
    tone: number;
  }
  interface Ember {
    x: number;
    y: number;
    r: number;
    speedY: number;
    swayAmp: number;
    swayFreq: number;
    phase: number;
    age: number;
    maxLife: number;
    baseAlpha: number;
    flickFreq: number;
    color: string;
    glow: string;
  }
  interface Firefly {
    bx: number;
    by: number;
    driftX: number;
    driftY: number;
    ampX: number;
    ampY: number;
    freqX: number;
    freqY: number;
    phase: number;
    phase2: number;
    r: number;
    baseAlpha: number;
    pulseFreq: number;
    color: string;
  }
  interface Mote {
    bx: number;
    y: number;
    r: number;
    speedY: number;
    swayAmp: number;
    swayFreq: number;
    phase: number;
    opacity: number;
  }
  let canvasEl: HTMLCanvasElement | null = $state(null);
  let raf = 0;
  const activeBg = $derived(theme.currentWindowTheme.surface.bg);
  const active = $derived(
    activeBg === 'snow' || activeBg === 'rain' || activeBg === 'petals' ||
    activeBg === 'embers' || activeBg === 'fireflies' || activeBg === 'marine'
  );
  const rand = (a: number, b: number): number => a + Math.random() * (b - a);
  const pick = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
  $effect(() => {
    if (!canvasEl) return;
    const canvas = canvasEl;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (!active) {
      cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    const mode = activeBg as 'snow' | 'rain' | 'petals' | 'embers' | 'fireflies' | 'marine';
    const reduceMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let w = Math.max(1, window.innerWidth);
    let h = Math.max(1, window.innerHeight);
    const area = () => w * h;
    const snowCount = () => Math.max(70, Math.min(190, Math.floor(area() / 11000)));
    const rainCount = () => Math.max(45, Math.min(105, Math.floor(area() / 20000)));
    const petalCount = () => Math.max(28, Math.min(72, Math.floor(area() / 28000)));
    const emberCount = () => Math.max(26, Math.min(62, Math.floor(area() / 32000)));
    const fireflyCount = () => Math.max(22, Math.min(44, Math.floor(area() / 45000)));
    const moteCount = () => Math.max(80, Math.min(150, Math.floor(area() / 14000)));
    let snow: SnowFlake[] = [];
    let rain: RainDrop[] = [];
    let petals: Petal[] = [];
    let embers: Ember[] = [];
    let flies: Firefly[] = [];
    let motes: Mote[] = [];
    let nextFlash = performance.now() + rand(14000, 28000);
    let flashAlpha = 0;
    const EMBER_COLORS = [
      { c: '255, 140, 50', g: 'rgba(255, 140, 50, 0.55)' },
      { c: '255, 110, 40', g: 'rgba(255, 110, 40, 0.55)' },
      { c: '255, 180, 90', g: 'rgba(255, 180, 90, 0.5)' },
      { c: '255, 72, 32', g: 'rgba(255, 72, 32, 0.5)' },
    ];
    const FLY_COLORS = ['200, 255, 150', '220, 255, 175', '175, 250, 135'];
    const newSnow = (initial: boolean): SnowFlake => {
      const depth = rand(0.35, 1);
      return {
        bx: Math.random() * w,
        y: initial ? Math.random() * h : rand(-20, -5),
        r: 0.8 + depth * rand(1.0, 2.6),
        depth,
        speedY: (18 + Math.random() * 48) * (0.5 + depth * 0.7),
        swayAmp: rand(8, 42) * depth,
        swayFreq: rand(0.25, 0.9),
        phase: Math.random() * Math.PI * 2,
        opacity: rand(0.35, 0.92),
      };
    };
    const newRain = (initial: boolean): RainDrop => {
      const far = Math.random() < 0.6;
      return {
        x: Math.random() * (w + 100) - 50,
        y: initial ? Math.random() * h : rand(-60, -10),
        len: far ? rand(8, 13) : rand(13, 22),
        speedY: far ? rand(380, 560) : rand(560, 820),
        opacity: far ? rand(0.07, 0.15) : rand(0.16, 0.3),
        width: far ? 1 : rand(1.0, 1.3),
        far,
      };
    };
    const newPetal = (initial: boolean): Petal => ({
      bx: Math.random() * w,
      y: initial ? Math.random() * h : rand(-30, -8),
      size: rand(4, 9.5),
      speedY: rand(24, 68),
      swayAmp: rand(18, 58),
      swayFreq: rand(0.3, 0.95),
      phase: Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: rand(-1.1, 1.1),
      flipFreq: rand(0.7, 1.9),
      opacity: rand(0.5, 0.93),
      tone: Math.random(),
    });
    const newEmber = (initial: boolean): Ember => {
      const pal = pick(EMBER_COLORS);
      const maxLife = rand(4, 9);
      return {
        x: Math.random() * w,
        y: initial ? rand(h * 0.25, h + 10) : rand(h * 0.75, h + 12),
        r: rand(1.0, 3.1),
        speedY: rand(26, 72),
        swayAmp: rand(8, 30),
        swayFreq: rand(0.6, 1.5),
        phase: Math.random() * Math.PI * 2,
        age: initial ? rand(0, maxLife * 0.8) : 0,
        maxLife,
        baseAlpha: rand(0.45, 0.95),
        flickFreq: rand(2.5, 7),
        color: pal.c,
        glow: pal.g,
      };
    };
    const newFirefly = (initial: boolean): Firefly => ({
      bx: Math.random() * w,
      by: rand(h * 0.15, h * 0.95),
      driftX: rand(-5, 5),
      driftY: rand(-4, 3),
      ampX: rand(18, 60),
      ampY: rand(12, 44),
      freqX: rand(0.08, 0.22),
      freqY: rand(0.06, 0.18),
      phase: Math.random() * Math.PI * 2,
      phase2: Math.random() * Math.PI * 2,
      r: rand(1.2, 2.6),
      baseAlpha: rand(0.5, 1),
      pulseFreq: rand(0.35, 0.9),
      color: pick(FLY_COLORS),
    });
    const newMote = (initial: boolean): Mote => ({
      bx: Math.random() * w,
      y: initial ? Math.random() * h : rand(-8, h + 8),
      r: rand(0.6, 2.0),
      speedY: rand(-5, 7),
      swayAmp: rand(10, 30),
      swayFreq: rand(0.12, 0.38),
      phase: Math.random() * Math.PI * 2,
      opacity: rand(0.08, 0.34),
    });
    const seed = () => {
      snow = mode === 'snow' ? Array.from({ length: snowCount() }, () => newSnow(true)) : [];
      rain = mode === 'rain' ? Array.from({ length: rainCount() }, () => newRain(true)) : [];
      petals = mode === 'petals' ? Array.from({ length: petalCount() }, () => newPetal(true)) : [];
      embers = mode === 'embers' ? Array.from({ length: emberCount() }, () => newEmber(true)) : [];
      flies = mode === 'fireflies' ? Array.from({ length: fireflyCount() }, () => newFirefly(true)) : [];
      motes = mode === 'marine' ? Array.from({ length: moteCount() }, () => newMote(true)) : [];
    };
    seed();
    const resize = () => {
      const nw = Math.max(1, window.innerWidth);
      const nh = Math.max(1, window.innerHeight);
      const nextDpr = Math.min(window.devicePixelRatio || 1, 1.5);
      if (nw === w && nh === h && dpr === nextDpr) return;
      dpr = nextDpr;
      const sx = nw / w;
      w = nw;
      h = nh;
      for (const s of snow) s.bx *= sx;
      for (const p of petals) p.bx *= sx;
      for (const e of embers) e.x *= sx;
      for (const f of flies) f.bx *= sx;
      for (const m of motes) m.bx *= sx;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      seed();
      if (reduceMotion) draw(1200, 0, performance.now());
    };
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    window.addEventListener('resize', resize);
    const drawSnow = (t: number, dt: number) => {
      const gust = Math.sin(t * 0.00018) * 14 + Math.sin(t * 0.00053 + 1.7) * 6;
      for (const s of snow) {
        s.y += s.speedY * dt * (1 + gust * 0.004);
        s.bx += (4 + gust * 0.35) * s.depth * dt;
        if (s.y > h + 12) {
          Object.assign(s, newSnow(false));
          continue;
        }
        if (s.bx > w + 50) s.bx -= w + 100;
        if (s.bx < -50) s.bx += w + 100;
        const x = s.bx + Math.sin(t * 0.001 * s.swayFreq + s.phase) * s.swayAmp;
        ctx.fillStyle = `rgba(235, 242, 252, ${s.opacity.toFixed(3)})`;
        ctx.shadowBlur = s.r > 2 ? 5 : 0;
        ctx.shadowColor = 'rgba(200, 220, 255, 0.55)';
        ctx.beginPath();
        ctx.arc(x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
    };

    const drawRain = (t: number, dt: number, now: number) => {
      const gust = Math.sin(t * 0.00042) * 0.03 + Math.sin(t * 0.00121 + 0.8) * 0.012;
      const angle = 0.19 + gust;
      const tanA = Math.tan(angle);
      ctx.lineCap = 'round';
      for (const d of rain) {
        d.y += d.speedY * dt;
        d.x += d.speedY * tanA * dt;
        if (d.y > h + 50 || d.x > w + 60) {
          Object.assign(d, newRain(false));
          continue;
        }
        const x2 = d.x - tanA * d.len;
        const y2 = d.y - d.len;
        ctx.strokeStyle = d.far
          ? `rgba(150, 175, 205, ${(d.opacity * 0.9).toFixed(3)})`
          : `rgba(182, 205, 232, ${d.opacity.toFixed(3)})`;
        ctx.lineWidth = d.width;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      if (now >= nextFlash) {
        flashAlpha = 0.035;
        nextFlash = now + rand(16000, 32000);
      }
      if (flashAlpha > 0.001) {
        ctx.fillStyle = `rgba(190, 210, 245, ${flashAlpha.toFixed(4)})`;
        ctx.fillRect(0, 0, w, h);
        flashAlpha *= Math.pow(0.02, dt);
      }
    };

    const drawPetalShape = (size: number, tone: number, alpha: number) => {
      const base = tone < 0.5 ? '249, 168, 212' : '244, 114, 182';
      ctx.fillStyle = `rgba(${base}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, size * 0.58, size * 0.82, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255, 235, 244, ${(alpha * 0.5).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(-size * 0.1, -size * 0.15, size * 0.28, size * 0.42, -0.3, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawPetals = (t: number, dt: number) => {
      const gust = Math.sin(t * 0.00021) * 12 + Math.sin(t * 0.00061 + 2.1) * 5;
      for (const p of petals) {
        p.y += p.speedY * dt;
        p.bx += gust * 0.3 * dt;
        p.rot += p.rotSpeed * dt;
        if (p.y > h + 24) {
          Object.assign(p, newPetal(false));
          continue;
        }
        if (p.bx > w + 70) p.bx -= w + 140;
        if (p.bx < -70) p.bx += w + 140;
        const x = p.bx + Math.sin(t * 0.001 * p.swayFreq + p.phase) * p.swayAmp;
        const flip = 0.22 + 0.78 * Math.abs(Math.cos(t * 0.001 * p.flipFreq + p.phase));
        ctx.save();
        ctx.translate(x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(flip, 1);
        if (p.size > 7) {
          ctx.shadowBlur = 7;
          ctx.shadowColor = 'rgba(249, 168, 212, 0.4)';
        } else {
          ctx.shadowBlur = 0;
        }
        drawPetalShape(p.size, p.tone, p.opacity);
        ctx.restore();
      }
      ctx.shadowBlur = 0;
    };

    const drawEmbers = (t: number, dt: number) => {

      const gust = Math.sin(t * 0.00033) * 10 + Math.sin(t * 0.00091 + 1.2) * 4;
      for (const e of embers) {
        e.age += dt;
        if (e.age >= e.maxLife || e.y < -18) {
          Object.assign(e, newEmber(false));
          continue;
        }
        e.y -= e.speedY * dt;
        e.x += Math.sin(t * 0.001 * e.swayFreq + e.phase) * e.swayAmp * dt * 0.9 + gust * 0.12 * dt;
        if (e.x > w + 20) e.x -= w + 40;
        if (e.x < -20) e.x += w + 40;
        const lifeT = e.age / e.maxLife;
        const envelope = lifeT < 0.14 ? lifeT / 0.14 : 1 - (lifeT - 0.14) / 0.86;
        const flick = 0.72 + 0.28 * Math.sin(t * 0.001 * e.flickFreq + e.phase * 3);
        const a = Math.max(0, e.baseAlpha * envelope * flick);
        if (a < 0.01) continue;
        ctx.fillStyle = `rgba(${e.color}, ${a.toFixed(3)})`;
        ctx.shadowBlur = e.r > 1.8 ? 9 : 5;
        ctx.shadowColor = e.glow;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx.fill();

        if (e.r > 2.1 && a > 0.3) {
          ctx.shadowBlur = 0;
          ctx.fillStyle = `rgba(255, 235, 200, ${(a * 0.85).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r * 0.38, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.shadowBlur = 0;
    };

    const drawFireflies = (t: number, dt: number) => {
      for (const f of flies) {
        f.bx += f.driftX * dt;
        f.by += f.driftY * dt;
        if (f.bx < -60) f.bx = w + 50;
        if (f.bx > w + 60) f.bx = -50;
        if (f.by < h * 0.05) f.by = h * 0.9;
        if (f.by > h + 20) f.by = h * 0.2;
        const x = f.bx + Math.sin(t * 0.001 * f.freqX + f.phase) * f.ampX;
        const y = f.by + Math.cos(t * 0.001 * f.freqY + f.phase2) * f.ampY;

        const wave = 0.5 + 0.5 * Math.sin(t * 0.001 * f.pulseFreq + f.phase);
        const a = f.baseAlpha * (0.12 + 0.88 * wave * wave);
        if (a < 0.02) continue;

        ctx.fillStyle = `rgba(${f.color}, ${(a * 0.16).toFixed(3)})`;
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.arc(x, y, f.r * 3.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(${f.color}, ${a.toFixed(3)})`;
        ctx.shadowBlur = 11;
        ctx.shadowColor = `rgba(${f.color}, 0.8)`;
        ctx.beginPath();
        ctx.arc(x, y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
    };

    const drawMarine = (t: number, dt: number) => {

      const sway = Math.sin(t * 0.00012) * 0.06;
      ctx.save();
      ctx.globalAlpha = 0.05;
      ctx.translate(w * 0.5, -h * 0.1);
      ctx.rotate(0.32 + sway);
      const grad = ctx.createLinearGradient(0, 0, 0, h * 1.2);
      grad.addColorStop(0, 'rgba(120, 200, 220, 0.55)');
      grad.addColorStop(1, 'rgba(120, 200, 220, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(-w * 0.22, 0, w * 0.12, h * 1.2);
      ctx.fillRect(w * 0.02, 0, w * 0.07, h * 1.2);
      ctx.restore();
      ctx.save();
      for (const m of motes) {
        m.y += m.speedY * dt;
        if (m.y < -10) m.y = h + 8;
        if (m.y > h + 10) m.y = -8;
        const x = m.bx + Math.sin(t * 0.001 * m.swayFreq + m.phase) * m.swayAmp;
        ctx.fillStyle = `rgba(178, 218, 230, ${m.opacity.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const draw = (t: number, dt: number, now: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (mode === 'snow') drawSnow(t, dt);
      else if (mode === 'rain') drawRain(t, dt, now);
      else if (mode === 'petals') drawPetals(t, dt);
      else if (mode === 'embers') drawEmbers(t, dt);
      else if (mode === 'fireflies') drawFireflies(t, dt);
      else drawMarine(t, dt);
    };

    if (reduceMotion) {
      draw(1200, 0.016, performance.now());
    } else {
      let last = performance.now();
      const loop = (now: number): void => {
        const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
        last = now;
        draw(now, dt, now);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  });
</script>

<canvas
  bind:this={canvasEl}
  class="absolute inset-0 w-full h-full -z-10 pointer-events-none"
  aria-hidden="true"
></canvas>
