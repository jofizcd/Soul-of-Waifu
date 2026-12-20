<script lang="ts">
  import { theme } from '../../stores/theme.svelte';
  interface SkyStar {
    x: number;
    y: number;
    r: number;
    base: number;
    amp: number;
    speed: number;
    phase: number;
    hue: number;
    visible: boolean;
  }
  interface Meteor {
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
    maxLife: number;
    width: number;
  }
  const STAR_COUNT = 170;
  const RESPAWN_ALPHA = 0.06;
  let canvasEl: HTMLCanvasElement | null = $state(null);
  let raf = 0;
  const active = $derived(theme.currentWindowTheme.surface.bg === 'starfield');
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
    const reduceMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let w = Math.max(1, window.innerWidth);
    let h = Math.max(1, window.innerHeight);
    const rand = (a: number, b: number): number => a + Math.random() * (b - a);
    const hues = [210, 210, 220, 230, 270, 275, 200, 45];
    const newStar = (): SkyStar => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: rand(0.5, 2.1),
      base: rand(0.25, 0.75),
      amp: rand(0.15, 0.45),
      speed: rand(0.4, 1.4),
      phase: Math.random() * Math.PI * 2,
      hue: hues[Math.floor(Math.random() * hues.length)],
      visible: true,
    });
    const moveStar = (s: SkyStar): void => {
      s.x = Math.random() * w;
      s.y = Math.random() * h;
      s.base = rand(0.25, 0.75);
      s.amp = rand(0.15, 0.45);
      s.phase = Math.random() * Math.PI * 2;
    };
    const stars: SkyStar[] = Array.from({ length: STAR_COUNT }, newStar);
    let meteors: Meteor[] = [];
    let nextMeteor = performance.now() + rand(2500, 7000);
    const spawnMeteor = (): Meteor => ({
      x: rand(w * 0.3, w + 60),
      y: rand(-20, h * 0.35),
      vx: rand(-520, -280),
      vy: rand(140, 260),
      life: 0,
      maxLife: rand(0.9, 1.4),
      width: rand(1.4, 2.1),
    });
    const resize = () => {
      const nw = Math.max(1, window.innerWidth);
      const nh = Math.max(1, window.innerHeight);
      const scale = Math.min(window.devicePixelRatio || 1, 1.5);
      if (nw === w && nh === h && canvas.width === Math.floor(nw * scale) && canvas.height === Math.floor(nh * scale) && scale === dpr) return;
      dpr = scale;
      for (const s of stars) {
        s.x *= nw / w;
        s.y *= nh / h;
      }
      w = nw;
      h = nh;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
    };

    const drawStars = (t: number): void => {
      for (const s of stars) {
        const a = Math.min(1, Math.max(0, s.base + s.amp * Math.sin(t * 0.001 * s.speed + s.phase)));
        if (a < RESPAWN_ALPHA) {
          if (s.visible) {
            s.visible = false;
            moveStar(s);
          }
          continue;
        }
        s.visible = true;
        ctx.fillStyle = `hsla(${s.hue}, 85%, 82%, ${a.toFixed(3)})`;
        if (s.r > 1.5) {
          ctx.shadowBlur = 6;
          ctx.shadowColor = `hsla(${s.hue}, 90%, 75%, 0.7)`;
        } else {
          ctx.shadowBlur = 0;
        }
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
    };
    const drawMeteors = (dt: number, now: number): void => {
      if (now >= nextMeteor && meteors.length < 2) {
        meteors.push(spawnMeteor());
        nextMeteor = now + rand(7000, 16000);
      }
      ctx.lineCap = 'round';
      meteors = meteors.filter((m) => {
        m.life += dt;
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        const t = m.life / m.maxLife;
        if (t >= 1 || m.x < -220 || m.y > h + 80) return false;
        const envelope = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
        const speed = Math.hypot(m.vx, m.vy);
        const tailLen = 130 + speed * 0.08;
        const nx = m.vx / speed;
        const ny = m.vy / speed;
        const tx = m.x - nx * tailLen;
        const ty = m.y - ny * tailLen;
        const grad = ctx.createLinearGradient(m.x, m.y, tx, ty);
        grad.addColorStop(0, `rgba(235, 240, 255, ${(0.9 * envelope).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(196, 181, 253, 0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = m.width;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.9 * envelope).toFixed(3)})`;
        ctx.shadowBlur = 8;
        ctx.shadowColor = 'rgba(196, 181, 253, 0.8)';
        ctx.beginPath();
        ctx.arc(m.x, m.y, 1.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        return true;
      });
    };
    const draw = (t: number, dt: number, now: number): void => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      drawStars(t);
      if (!reduceMotion) drawMeteors(dt, now);
    };
    const refresh = () => {
      resize();
      draw(1200, 0.016, performance.now());
    };
    refresh();
    const observer = new ResizeObserver(refresh);
    observer.observe(canvas);
    window.addEventListener('resize', refresh);
    window.addEventListener('pageshow', refresh);
    document.addEventListener('visibilitychange', refresh);
    canvas.addEventListener('contextrestored', refresh);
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
      observer.disconnect();
      window.removeEventListener('resize', refresh);
      window.removeEventListener('pageshow', refresh);
      document.removeEventListener('visibilitychange', refresh);
      canvas.removeEventListener('contextrestored', refresh);
    };
  });
</script>
<canvas
  bind:this={canvasEl}
  class="absolute inset-0 w-full h-full -z-10 pointer-events-none"
  aria-hidden="true"
></canvas>
