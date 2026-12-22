export interface HUD {
  score: number;
  best: number;
  time: number;
  timeLeft: number; // -1 = no limit, show elapsed
  round: number;
  level: number;
  lives: number; // -1 = infinite / hidden
  message: string;
}

type SetHud = (p: Partial<HUD>) => void;
interface Point { x: number; y: number; }

const BLOCKED = ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' ','Space','PageUp','PageDown','Home','End'];

export function startGame(cv: HTMLCanvasElement, mode: string, setHud: SetHud) {
  const ctx = cv.getContext('2d')!;
  const hud: HUD = { score: 0, best: 0, time: 0, timeLeft: -1, round: 1, level: 1, lives: -1, message: '' };

  window.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (BLOCKED.indexOf(e.key) >= 0 || BLOCKED.indexOf(e.code) >= 0) e.preventDefault();
  }, { passive: false });

  const toCanvas = (e: MouseEvent | TouchEvent): Point => {
    const r = cv.getBoundingClientRect();
    let cx = 0, cy = 0;
    if ('touches' in e && e.touches.length) { cx = e.touches[0].clientX; cy = e.touches[0].clientY; }
    else if ('changedTouches' in e && e.changedTouches.length) { cx = e.changedTouches[0].clientX; cy = e.changedTouches[0].clientY; }
    else if ('clientX' in e) { cx = (e as MouseEvent).clientX; cy = (e as MouseEvent).clientY; }
    return { x: (cx - r.left) * (480 / r.width), y: (cy - r.top) * (360 / r.height) };
  };

  const keys: Record<string, boolean> = {};
  window.addEventListener('keydown', (e) => { keys[e.key] = true; keys[e.code] = true; });
  window.addEventListener('keyup', (e) => { keys[e.key] = false; keys[e.code] = false; });

  const api: any = {
    cv, ctx, hud, setHud, keys,
    onKey: (key: string, cb: (e: KeyboardEvent) => void) => {
      window.addEventListener('keydown', (e) => { if (e.key === key || e.code === key) cb(e); });
    },
    onClick: (cb: (p: Point, e: MouseEvent) => void) => {
      cv.addEventListener('click', (e) => cb(toCanvas(e), e));
    },
    onMove: (cb: (p: Point) => void) => {
      cv.addEventListener('mousemove', (e) => cb(toCanvas(e)));
    },
    onDown: (cb: (p: Point) => void) => {
      cv.addEventListener('pointerdown', (e) => cb(toCanvas(e)));
    },
    onRight: (cb: (p: Point) => void) => {
      cv.addEventListener('contextmenu', (e) => { e.preventDefault(); cb(toCanvas(e)); });
    },
    frame: (cb: (dt: number) => void) => {
      let last = performance.now();
      const raf = (now: number) => {
        const dt = Math.min(50, now - last) / 1000;
        last = now;
        cb(dt);
        requestAnimationFrame(raf);
      };
      requestAnimationFrame(raf);
    },
  };

  // 3-2-1 countdown
  let n = 3;
  const paintCd = () => {
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, 480, 360);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 96px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(n > 0 ? String(n) : 'GO!', 240, 170);
    ctx.font = 'bold 16px system-ui';
    ctx.fillStyle = '#a1a1aa';
    ctx.fillText('Get ready', 240, 240);
  };
  paintCd();
  const iv = setInterval(() => {
    n--;
    if (n < 0) { clearInterval(iv); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; dispatch(api, mode); return; }
    paintCd();
  }, 700);
}

function dispatch(api: any, mode: string) {
  const map: Record<string, (a: any) => void> = {
    snake, bricks, bird, pong,
    catch: (a) => catcher(a, false),
    dodge: (a) => catcher(a, true),
    whack: (a) => whack(a, false),
    aim: (a) => whack(a, true),
    reflex, ttt, color, memory, simon, mines,
    merge: merge2048,
    fps: fpsGame,
    shooter,
    asteroids,
  };
  (map[mode] || color)(api);
}

function overlay(ctx: CanvasRenderingContext2D, text: string, sub = '') {
  ctx.fillStyle = 'rgba(9,9,11,.78)';
  ctx.fillRect(0, 0, 480, 360);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 26px system-ui';
  ctx.fillText(text, 240, 168);
  if (sub) {
    ctx.font = 'bold 14px system-ui';
    ctx.fillStyle = '#a1a1aa';
    ctx.fillText(sub, 240, 210);
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

// ---------------- SNAKE ----------------
function snake(api: any) {
  const { ctx, hud, setHud } = api;
  const W = 24, H = 18, CELL = 20;
  let cells: Point[] = [];
  let dir = { x: 1, y: 0 }, nextDir = dir;
  let food = { x: 16, y: 9 };
  let interval = 200, acc = 0, elapsed = 0, dead = false;

  const placeFood = () => {
    for (let t = 0; t < 50; t++) {
      const f = { x: Math.floor(Math.random() * W), y: Math.floor(Math.random() * H) };
      if (!cells.some(c => c.x === f.x && c.y === f.y)) { food = f; return; }
    }
  };
  const drawGrid = () => {
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, 480, 360);
    ctx.strokeStyle = 'rgba(255,255,255,.04)';
    for (let x = 0; x <= W; x++) { ctx.beginPath(); ctx.moveTo(x * CELL, 0); ctx.lineTo(x * CELL, 360); ctx.stroke(); }
    for (let y = 0; y <= H; y++) { ctx.beginPath(); ctx.moveTo(0, y * CELL); ctx.lineTo(480, y * CELL); ctx.stroke(); }
  };
  const drawFood = () => {
    const fx = food.x * CELL + CELL / 2, fy = food.y * CELL + CELL / 2;
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.arc(fx, fy, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(fx - 1, fy - 11, 2, 5);
    ctx.beginPath(); ctx.ellipse(fx + 3, fy - 9, 4, 2, -0.5, 0, Math.PI * 2); ctx.fill();
  };
  const drawSnake = () => {
    cells.forEach((c, i) => {
      const x = c.x * CELL, y = c.y * CELL;
      if (i === 0) {
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
        ctx.fillStyle = '#09090b';
        if (dir.x === 1) { ctx.fillRect(x + 12, y + 5, 3, 3); ctx.fillRect(x + 12, y + 12, 3, 3); }
        else if (dir.x === -1) { ctx.fillRect(x + 5, y + 5, 3, 3); ctx.fillRect(x + 5, y + 12, 3, 3); }
        else if (dir.y === 1) { ctx.fillRect(x + 5, y + 12, 3, 3); ctx.fillRect(x + 12, y + 12, 3, 3); }
        else { ctx.fillRect(x + 5, y + 5, 3, 3); ctx.fillRect(x + 12, y + 5, 3, 3); }
      } else {
        ctx.fillStyle = i % 2 === 0 ? '#16a34a' : '#15803d';
        ctx.fillRect(x + 2, y + 2, CELL - 4, CELL - 4);
      }
    });
  };
  const reset = () => {
    cells = [{ x: 10, y: 9 }, { x: 9, y: 9 }, { x: 8, y: 9 }];
    dir = { x: 1, y: 0 }; nextDir = dir;
    placeFood();
    interval = 200; acc = 0; elapsed = 0; dead = false;
    setHud({ score: 0, round: 1, level: 1, time: 0, timeLeft: -1, lives: -1, message: '' });
  };

  api.onKey('ArrowUp', () => { if (dir.y !== 1) nextDir = { x: 0, y: -1 }; });
  api.onKey('ArrowDown', () => { if (dir.y !== -1) nextDir = { x: 0, y: 1 }; });
  api.onKey('ArrowLeft', () => { if (dir.x !== 1) nextDir = { x: -1, y: 0 }; });
  api.onKey('ArrowRight', () => { if (dir.x !== -1) nextDir = { x: 1, y: 0 }; });
  api.onClick(() => { if (dead) reset(); });

  api.frame((dt: number) => {
    if (dead) { drawGrid(); drawFood(); drawSnake(); overlay(ctx, 'Game over', 'Click to retry'); return; }
    elapsed += dt;
    const level = 1 + Math.floor(elapsed / 15);
    interval = Math.max(70, 200 / (1 + (level - 1) * 0.18));
    acc += dt * 1000;
    if (acc >= interval) {
      acc = 0;
      dir = nextDir;
      const h = { x: (cells[0].x + dir.x + W) % W, y: (cells[0].y + dir.y + H) % H };
      if (cells.some(c => c.x === h.x && c.y === h.y)) { dead = true; setHud({ time: elapsed, message: 'Game over' }); return; }
      cells.unshift(h);
      if (h.x === food.x && h.y === food.y) {
        const s = hud.score + 1;
        placeFood();
        setHud({ score: s, level, round: 1 + Math.floor(s / 10), time: elapsed });
      } else cells.pop();
    }
    drawGrid(); drawFood(); drawSnake();
  });

  reset();
}

// ---------------- BRICKS ----------------
function bricks(api: any) {
  const { ctx, hud, setHud } = api;
  let px = 200;
  let ball = { x: 240, y: 220, vx: 3.2, vy: -3.2 };
  let bricks: { x: number; y: number; ok: boolean; c: string }[] = [];
  let lives = 3, score = 0, elapsed = 0, dead = false, level = 1;

  const rowCols = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6'];
  const layout = () => {
    bricks = [];
    for (let r = 0; r < 5; r++) for (let c = 0; c < 8; c++)
      bricks.push({ x: c * 56 + 18, y: r * 22 + 24, ok: true, c: rowCols[r] });
  };
  const resetBall = () => {
    const sp = 3.2 * (1 + (level - 1) * 0.15);
    const a = -Math.PI / 2 - 0.4 + Math.random() * 0.8;
    ball.x = 240; ball.y = 220;
    ball.vx = Math.cos(a) * sp; ball.vy = Math.sin(a) * sp;
  };
  const reset = () => {
    px = 200; lives = 3; score = 0; elapsed = 0; level = 1; dead = false;
    layout(); resetBall();
    setHud({ score: 0, round: 1, level: 1, time: 0, timeLeft: -1, lives: 3, message: '' });
  };

  api.onMove((p: Point) => { px = Math.max(0, Math.min(400, p.x - 40)); });
  api.onKey('ArrowLeft', () => { px = Math.max(0, px - 30); });
  api.onKey('ArrowRight', () => { px = Math.min(400, px + 30); });
  api.onClick(() => { if (dead) reset(); });

  api.frame((dt: number) => {
    const f = dt * 60;
    if (!dead) {
      elapsed += dt;
      level = 1 + Math.floor(elapsed / 15);
      ball.x += ball.vx * f;
      ball.y += ball.vy * f;
      if (ball.x < 8 || ball.x > 472) ball.vx *= -1;
      if (ball.y < 8) ball.vy *= -1;
      if (ball.y > 332 && ball.y < 348 && ball.x > px && ball.x < px + 80 && ball.vy > 0) {
        ball.vy = -Math.abs(ball.vy);
        const rel = (ball.x - (px + 40)) / 40;
        ball.vx += rel * 1.5;
        const sp = Math.hypot(ball.vx, ball.vy);
        const cap = 3.2 * (1 + (level - 1) * 0.15) + 3;
        if (sp > cap) { ball.vx *= cap / sp; ball.vy *= cap / sp; }
      }
      if (ball.y > 360) {
        lives--;
        if (lives <= 0) { dead = true; setHud({ message: 'Game over' }); }
        else { resetBall(); setHud({ lives }); }
      }
      bricks.forEach(b => {
        if (!b.ok) return;
        if (ball.x > b.x && ball.x < b.x + 50 && ball.y > b.y && ball.y < b.y + 16) {
          b.ok = false; ball.vy *= -1;
          score += 10; setHud({ score, level });
        }
      });
      if (bricks.every(b => !b.ok)) {
        layout();
        score += 50;
        setHud({ score, round: Math.floor(score / 100) + 1 });
      }
    }
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, 480, 360);
    bricks.forEach(b => {
      if (!b.ok) return;
      ctx.fillStyle = b.c;
      ctx.fillRect(b.x, b.y, 50, 16);
      ctx.fillStyle = 'rgba(255,255,255,.3)';
      ctx.fillRect(b.x, b.y, 50, 3);
    });
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(px, 340, 80, 10);
    ctx.fillStyle = '#fde047';
    ctx.beginPath(); ctx.arc(ball.x, ball.y, 7, 0, Math.PI * 2); ctx.fill();
    if (dead) overlay(ctx, 'Game over', 'Click to retry');
  });

  reset();
}

// ---------------- BIRD ----------------
function bird(api: any) {
  const { ctx, hud, setHud } = api;
  let y = 180, vy = 0, ox = 480, gap = 120;
  let score = 0, elapsed = 0, dead = false, level = 1;
  const reset = () => {
    y = 180; vy = 0; ox = 480; gap = 120;
    score = 0; elapsed = 0; level = 1; dead = false;
    setHud({ score: 0, round: 1, level: 1, time: 0, timeLeft: -1, lives: -1, message: '' });
  };
  const flap = () => { if (!dead) vy = -6.2; };
  api.onDown(flap);
  api.onKey('Space', flap);
  api.onKey('ArrowUp', flap);
  api.onClick(() => { if (dead) reset(); });
  api.frame((dt: number) => {
    const f = dt * 60;
    if (!dead) {
      elapsed += dt;
      level = 1 + Math.floor(elapsed / 15);
      const speed = 3 * (1 + (level - 1) * 0.15);
      vy += 0.35 * f; y += vy * f;
      ox -= speed * f;
      if (ox < -44) { ox = 480; gap = 65 + Math.random() * 145; score++; setHud({ score, round: score, level }); }
      if (y < 0 || y > 360 || (ox < 122 && ox + 44 > 98 && (y - 10 < gap || y + 10 > gap + 118))) {
        dead = true;
        setHud({ message: 'Game over' });
      }
    }
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, 480, 360);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(ox, 0, 44, gap);
    ctx.fillRect(ox, gap + 118, 44, 360);
    ctx.fillRect(ox - 3, gap - 6, 50, 6);
    ctx.fillRect(ox - 3, gap + 118, 50, 6);
    ctx.fillStyle = '#fde047';
    ctx.beginPath(); ctx.arc(110, y, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f97316';
    ctx.beginPath(); ctx.moveTo(120, y); ctx.lineTo(132, y + 4); ctx.lineTo(120, y + 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#09090b';
    ctx.beginPath(); ctx.arc(114, y - 3, 2.5, 0, Math.PI * 2); ctx.fill();
    if (dead) overlay(ctx, 'Game over', 'Click to retry — ' + score + ' pipes');
  });
  reset();
}

// ---------------- PONG ----------------
function pong(api: any) {
  const { ctx, hud, setHud } = api;
  let py = 140, ay = 140, bx = 240, by = 180, vx = 3.6, vy = 2.6;
  let score = 0, elapsed = 0, dead = false, level = 1;
  const reset = () => {
    py = 140; ay = 140; bx = 240; by = 180; vx = 3.6; vy = 2.6;
    score = 0; elapsed = 0; level = 1; dead = false;
    setHud({ score: 0, round: 1, level: 1, time: 0, timeLeft: -1, lives: -1, message: '' });
  };
  api.onMove((p: Point) => { py = Math.max(0, Math.min(280, p.y - 40)); });
  api.onKey('ArrowUp', () => { py = Math.max(0, py - 20); });
  api.onKey('ArrowDown', () => { py = Math.min(280, py + 20); });
  api.onClick(() => { if (dead) reset(); });
  api.frame((dt: number) => {
    const f = dt * 60;
    if (!dead) {
      elapsed += dt;
      level = 1 + Math.floor(elapsed / 15);
      bx += vx * f; by += vy * f;
      ay += (by - (ay + 40)) * 0.08 * f;
      if (by < 8 || by > 352) vy *= -1;
      if (bx < 28 && by > py && by < py + 80) {
        vx = Math.abs(vx) * (1 + (level - 1) * 0.05);
        score++; setHud({ score, level });
      }
      if (bx > 452 && by > ay && by < ay + 80) vx = -Math.abs(vx);
      if (bx < 0 || bx > 480) {
        const missed = bx < 0;
        bx = 240; by = 180;
        vx = (missed ? 1 : -1) * 3.6 * (1 + (level - 1) * 0.12);
        vy = (Math.random() - 0.5) * 4;
        if (missed) { dead = true; setHud({ message: 'Game over' }); }
      }
    }
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, 480, 360);
    ctx.strokeStyle = 'rgba(255,255,255,.3)';
    ctx.lineWidth = 3; ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(240, 0); ctx.lineTo(240, 360); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#818cf8'; ctx.fillRect(16, py, 10, 80);
    ctx.fillStyle = '#fb7185'; ctx.fillRect(454, ay, 10, 80);
    ctx.fillStyle = '#fde047';
    ctx.beginPath(); ctx.arc(bx, by, 8, 0, Math.PI * 2); ctx.fill();
    if (dead) overlay(ctx, 'Game over', 'Rally of ' + score + ' — click to retry');
  });
  reset();
}

// ---------------- CATCHER (catch / dodge) ----------------
function catcher(api: any, dodge: boolean) {
  const { ctx, hud, setHud } = api;
  let px = 240, score = 0, elapsed = 0, dead = false, level = 1;
  let spawnAcc = 0;
  const items: { x: number; y: number; sp: number; rot: number }[] = [];
  const reset = () => {
    px = 240; score = 0; elapsed = 0; level = 1; dead = false; spawnAcc = 0;
    items.length = 0;
    setHud({ score: 0, round: 1, level: 1, time: 0, timeLeft: -1, lives: -1, message: '' });
  };
  api.onMove((p: Point) => { px = Math.max(20, Math.min(460, p.x)); });
  api.onKey('ArrowLeft', () => { px = Math.max(20, px - 26); });
  api.onKey('ArrowRight', () => { px = Math.min(460, px + 26); });
  api.onClick(() => { if (dead) reset(); });
  api.frame((dt: number) => {
    const f = dt * 60;
    if (!dead) {
      elapsed += dt;
      level = 1 + Math.floor(elapsed / 15);
      spawnAcc += dt * 1000;
      const spawnMs = Math.max(260, 700 / (1 + (level - 1) * 0.25));
      while (spawnAcc > spawnMs) {
        spawnAcc -= spawnMs;
        items.push({ x: 20 + Math.random() * 440, y: -12, sp: 2.2 + Math.random() * 2.2 + (level - 1) * 0.4, rot: Math.random() * Math.PI * 2 });
      }
    }
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      it.y += it.sp * f;
      const hit = Math.abs(it.x - px) < 28 && Math.abs(it.y - 324) < 22;
      if (hit) {
        if (dodge) { dead = true; setHud({ message: 'Hit!' }); return; }
        score++; setHud({ score, level });
        items.splice(i, 1); continue;
      }
      if (it.y > 372) {
        if (dodge) { score++; setHud({ score, level }); }
        items.splice(i, 1); continue;
      }
    }
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, 480, 360);
    for (let i = 0; i < 40; i++) {
      const sx = (i * 97) % 480, sy = (i * 53) % 360;
      ctx.fillStyle = 'rgba(255,255,255,.12)';
      ctx.fillRect(sx, sy, 1, 1);
    }
    items.forEach(it => {
      ctx.save();
      ctx.translate(it.x, it.y);
      ctx.rotate(it.rot);
      if (dodge) {
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.moveTo(0, -12); ctx.lineTo(10, 8); ctx.lineTo(-10, 8); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fca5a5';
        ctx.beginPath(); ctx.arc(-3, -2, 3, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = '#fde047';
        const spikes = 5;
        ctx.beginPath();
        for (let k = 0; k < spikes * 2; k++) {
          const r = k % 2 === 0 ? 11 : 5;
          const a = (k / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
          const x = Math.cos(a) * r, y = Math.sin(a) * r;
          if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    });
    // ship / catcher
    ctx.fillStyle = dodge ? '#38bdf8' : '#a855f7';
    ctx.beginPath();
    ctx.moveTo(px, 308);
    ctx.lineTo(px - 26, 340);
    ctx.lineTo(px + 26, 340);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = dodge ? '#fff' : '#fde047';
    ctx.beginPath(); ctx.arc(px, 324, 5, 0, Math.PI * 2); ctx.fill();
    if (dead) overlay(ctx, 'Game over', 'Click to retry — ' + score);
  });
  reset();
}

// ---------------- WHACK / AIM ----------------
function whack(api: any, aim: boolean) {
  const { ctx, hud, setHud } = api;
  let tx = 240, ty = 180, score = 0, elapsed = 0, timeLeft = 30, dead = false;
  let spawnAcc = 0, level = 1;
  const r = aim ? 22 : 28;
  const move = () => { tx = 48 + Math.random() * 384; ty = 48 + Math.random() * 264; };
  const reset = () => {
    score = 0; elapsed = 0; timeLeft = 30; dead = false; level = 1; spawnAcc = 0;
    move();
    setHud({ score: 0, round: 1, level: 1, time: 0, timeLeft: 30, lives: -1, message: '' });
  };
  api.onClick((p: Point) => {
    if (dead) { reset(); return; }
    if (Math.hypot(p.x - tx, p.y - ty) <= r + 6) {
      score++; setHud({ score, level });
      move();
      spawnAcc = 0;
    }
  });
  api.frame((dt: number) => {
    if (!dead) {
      elapsed += dt;
      timeLeft -= dt;
      level = 1 + Math.floor(elapsed / 10);
      if (!aim) {
        spawnAcc += dt * 1000;
        const spawnMs = Math.max(450, 1300 / (1 + (level - 1) * 0.25));
        if (spawnAcc > spawnMs) { spawnAcc = 0; move(); }
      }
      if (timeLeft <= 0) { dead = true; setHud({ timeLeft: 0, message: 'Time up' }); }
      else setHud({ timeLeft, level });
    }
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, 480, 360);
    ctx.strokeStyle = 'rgba(255,255,255,.08)';
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(0, i * 60); ctx.lineTo(480, i * 60); ctx.stroke(); }
    if (aim) {
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(tx, ty, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(tx, ty, r - 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(tx, ty, r - 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(tx, ty, 5, 0, Math.PI * 2); ctx.fill();
    } else {
      // robot
      ctx.fillStyle = '#a3e635';
      ctx.beginPath(); ctx.arc(tx, ty, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#09090b';
      ctx.fillRect(tx - 12, ty - 8, 6, 6);
      ctx.fillRect(tx + 6, ty - 8, 6, 6);
      ctx.fillStyle = '#16a34a';
      ctx.fillRect(tx - 8, ty + 4, 16, 4);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(tx - 2, ty - r - 10, 4, 10);
      ctx.beginPath(); ctx.arc(tx, ty - r - 12, 4, 0, Math.PI * 2); ctx.fill();
    }
    if (dead) overlay(ctx, 'Time up', 'Score ' + score + ' — click to retry');
  });
  reset();
}

// ---------------- REFLEX ----------------
function reflex(api: any) {
  const { ctx, hud, setHud } = api;
  let state: 'wait' | 'go' | 'done' = 'wait';
  let t0 = 0, best = Infinity, round = 1;
  let timeout: any = null;
  const paint = (bg: string, msg: string, sub = '') => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 480, 360);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 26px system-ui';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(msg, 240, 168);
    if (sub) { ctx.font = 'bold 14px system-ui'; ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillText(sub, 240, 210); }
  };
  const arm = () => {
    state = 'wait';
    paint('#7f1d1d', 'Wait for green...', 'Round ' + round + (best < Infinity ? ' · Best ' + Math.round(best) + ' ms' : ''));
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      if (state === 'wait') { state = 'go'; t0 = performance.now(); paint('#15803d', 'CLICK NOW!'); }
    }, 1200 + Math.random() * 2000);
  };
  api.onClick(() => {
    if (state === 'go') {
      const ms = Math.round(performance.now() - t0);
      best = Math.min(best, ms);
      round++;
      state = 'done';
      setHud({ score: ms, best: Math.round(best), round, time: 0 });
      paint('#1e293b', ms + ' ms', 'Best ' + Math.round(best) + ' ms — click to retry');
    } else if (state === 'done') {
      arm();
    } else if (state === 'wait') {
      state = 'done';
      paint('#1e293b', 'Too soon!', 'Click to retry');
    }
  });
  setHud({ score: 0, round: 1, level: 1, time: 0, timeLeft: -1, lives: -1, message: '' });
  arm();
}

// ---------------- TIC TAC TOE ----------------
function ttt(api: any) {
  const { ctx, setHud } = api;
  let b: string[] = Array(9).fill('');
  let turn = 'X';
  let wins = { X: 0, O: 0 };
  let games = 1;
  const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  const draw = () => {
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, 480, 360);
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 4;
    [160, 320].forEach(x => { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 360); ctx.stroke(); });
    [120, 240].forEach(y => { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(480, y); ctx.stroke(); });
    ctx.font = 'bold 88px system-ui';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    b.forEach((v, i) => {
      if (!v) return;
      const x = (i % 3) * 160 + 80;
      const y = Math.floor(i / 3) * 120 + 60;
      if (v === 'X') {
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 10;
        ctx.beginPath(); ctx.moveTo(x - 30, y - 30); ctx.lineTo(x + 30, y + 30); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + 30, y - 30); ctx.lineTo(x - 30, y + 30); ctx.stroke();
      } else {
        ctx.strokeStyle = '#f472b6'; ctx.lineWidth = 10;
        ctx.beginPath(); ctx.arc(x, y, 32, 0, Math.PI * 2); ctx.stroke();
      }
    });
    ctx.fillStyle = '#fff'; ctx.font = 'bold 14px system-ui'; ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillText('X ' + wins.X + '  O ' + wins.O, 12, 348);
  };
  const reset = (keepScore = true) => {
    b = Array(9).fill('');
    turn = 'X';
    if (!keepScore) { wins = { X: 0, O: 0 }; games = 1; }
    setHud({ score: wins.X + wins.O, round: games, level: 1, time: 0, timeLeft: -1, lives: -1, message: '' });
    draw();
  };
  api.onClick((p: Point) => {
    const idx = Math.floor(p.y / 120) * 3 + Math.floor(p.x / 160);
    if (idx < 0 || idx > 8 || b[idx]) {
      if (b.every(Boolean)) reset();
      return;
    }
    b[idx] = turn;
    const win = lines.some(w => b[w[0]] && b[w[0]] === b[w[1]] && b[w[0]] === b[w[2]]);
    if (win) {
      if (turn === 'X') wins.X++; else wins.O++;
      games++;
      draw();
      setTimeout(() => reset(), 700);
      return;
    }
    if (b.every(Boolean)) { games++; draw(); setTimeout(() => reset(), 700); return; }
    turn = turn === 'X' ? 'O' : 'X';
    draw();
  });
  reset(false);
}

// ---------------- CHROMA ----------------
function color(api: any) {
  const { ctx, setHud } = api;
  const cols = ['#ef4444', '#22c55e', '#3b82f6', '#eab308'];
  const names = ['Red', 'Green', 'Blue', 'Yellow'];
  let target = 0, score = 0, timeLeft = 30, elapsed = 0, dead = false;
  const round = () => {
    target = Math.floor(Math.random() * 4);
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, 480, 360);
    cols.forEach((c, i) => {
      const x = (i % 2) * 240 + 18, y = Math.floor(i / 2) * 180 + 18;
      ctx.fillStyle = c;
      ctx.fillRect(x, y, 204, 144);
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.fillRect(x, y + 144 - 30, 204, 30);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 16px system-ui';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(names[i], x + 102, y + 144 - 15);
    });
    ctx.fillStyle = '#fff'; ctx.font = 'bold 22px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText('Tap ' + names[target], 240, 6);
  };
  const reset = () => {
    score = 0; timeLeft = 30; elapsed = 0; dead = false;
    setHud({ score: 0, round: 1, level: 1, time: 0, timeLeft: 30, lives: -1, message: '' });
    round();
  };
  api.onClick((p: Point) => {
    if (dead) { reset(); return; }
    const pick = Math.floor(p.y / 180) * 2 + Math.floor(p.x / 240);
    if (pick === target) { score++; setHud({ score }); }
    else { score = Math.max(0, score - 1); setHud({ score }); }
    round();
  });
  api.frame((dt: number) => {
    if (!dead) {
      elapsed += dt; timeLeft -= dt;
      const level = 1 + Math.floor(elapsed / 10);
      setHud({ timeLeft, level });
      if (timeLeft <= 0) { dead = true; overlay(ctx, 'Time up', 'Score ' + score + ' — click to retry'); }
    } else {
      overlay(ctx, 'Time up', 'Score ' + score + ' — click to retry');
    }
  });
  reset();
}

// ---------------- MEMORY ----------------
function memory(api: any) {
  const { ctx, setHud } = api;
  const emojis = ['🍎','🍌','🍇','🍓','🍒','🍑','🥝','🍍'];
  type Card = { e: string; flipped: boolean; matched: boolean };
  let cards: Card[] = [];
  let first = -1, lock = false, moves = 0, won = false, elapsed = 0;
  const cw = 120, ch = 90;
  const shuffle = () => {
    const pool = [...emojis, ...emojis];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    cards = pool.map(e => ({ e, flipped: false, matched: false }));
  };
  const draw = () => {
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, 480, 360);
    cards.forEach((c, i) => {
      const x = (i % 4) * cw, y = Math.floor(i / 4) * ch;
      if (c.matched) {
        ctx.fillStyle = 'rgba(255,255,255,.08)';
        ctx.fillRect(x + 6, y + 6, cw - 12, ch - 12);
        ctx.font = '40px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.globalAlpha = 0.35;
        ctx.fillText(c.e, x + cw / 2, y + ch / 2 + 2);
        ctx.globalAlpha = 1;
      } else if (c.flipped) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(x + 6, y + 6, cw - 12, ch - 12);
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2;
        ctx.strokeRect(x + 6, y + 6, cw - 12, ch - 12);
        ctx.font = '44px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(c.e, x + cw / 2, y + ch / 2 + 2);
      } else {
        ctx.fillStyle = '#1e3a8a';
        ctx.fillRect(x + 6, y + 6, cw - 12, ch - 12);
        ctx.strokeStyle = '#60a5fa'; ctx.lineWidth = 3;
        ctx.strokeRect(x + 6, y + 6, cw - 12, ch - 12);
        ctx.fillStyle = '#1e40af';
        ctx.beginPath(); ctx.arc(x + cw / 2, y + ch / 2, 14, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#60a5fa';
        ctx.font = 'bold 20px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('?', x + cw / 2, y + ch / 2 + 1);
      }
    });
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  };
  const reset = () => {
    shuffle();
    first = -1; lock = false; moves = 0; won = false; elapsed = 0;
    setHud({ score: 0, round: 1, level: 1, time: 0, timeLeft: -1, lives: -1, message: '' });
    draw();
  };
  api.onClick((p: Point) => {
    if (won) { reset(); return; }
    if (lock) return;
    const i = Math.floor(p.y / ch) * 4 + Math.floor(p.x / cw);
    if (i < 0 || i >= 16) return;
    if (cards[i].flipped || cards[i].matched) return;
    cards[i].flipped = true;
    draw();
    if (first === -1) { first = i; return; }
    if (cards[first].e === cards[i].e) {
      cards[first].matched = true; cards[i].matched = true;
      first = -1; moves++;
      setHud({ score: moves, round: 1 });
      if (cards.every(c => c.matched)) {
        won = true;
        setHud({ message: 'Cleared', time: elapsed });
        draw();
        overlay(ctx, 'Cleared in ' + moves, 'Time ' + Math.floor(elapsed) + 's — click to replay');
      } else draw();
    } else {
      lock = true;
      const a = first, b = i;
      setTimeout(() => {
        cards[a].flipped = false; cards[b].flipped = false;
        first = -1; lock = false; draw();
      }, 700);
    }
  });
  api.frame((dt: number) => { if (!won) { elapsed += dt; setHud({ time: elapsed }); } });
  reset();
}

// ---------------- SIMON ----------------
function simon(api: any) {
  const { ctx, setHud } = api;
  const cols = ['#22c55e', '#facc15', '#3b82f6', '#ef4444'];
  const icons = ['●', '▲', '■', '★'];
  const quads = [[0,0],[240,0],[0,180],[240,180]];
  let seq: number[] = [];
  let state: 'showing' | 'input' | 'idle' = 'idle';
  let showIdx = 0, showT = 0, flashT = 0, flashIdx = -1;
  let inputIdx = 0, round = 1, elapsed = 0;
  const draw = () => {
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, 480, 360);
    quads.forEach(([x, y], i) => {
      const active = flashIdx === i && flashT > 0;
      ctx.globalAlpha = active ? 1 : 0.45;
      ctx.fillStyle = cols[i];
      ctx.fillRect(x + 8, y + 8, 224, 164);
      ctx.globalAlpha = active ? 1 : 0.85;
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 46px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(icons[i], x + 120, y + 92);
    });
    ctx.globalAlpha = 1;
    if (state === 'showing') {
      ctx.fillStyle = 'rgba(0,0,0,.65)';
      ctx.fillRect(0, 320, 480, 40);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 16px system-ui';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('Watch carefully...', 240, 340);
    } else if (state === 'input') {
      ctx.fillStyle = 'rgba(0,0,0,.65)';
      ctx.fillRect(0, 320, 480, 40);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 16px system-ui';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('Your turn — ' + (seq.length - inputIdx) + ' left', 240, 340);
    }
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  };
  const flash = (i: number, dur: number) => { flashIdx = i; flashT = dur; };
  const reset = () => {
    round = 0; seq = []; inputIdx = 0; state = 'idle'; elapsed = 0;
    setHud({ score: 0, round: 0, level: 1, time: 0, timeLeft: -1, lives: -1, message: '' });
    nextRound();
  };
  const nextRound = () => {
    round++;
    seq.push(Math.floor(Math.random() * 4));
    showIdx = 0; showT = 0.3; flashIdx = -1; flashT = 0;
    state = 'showing';
    setHud({ score: round, round, level: round });
  };
  api.onClick((p: Point) => {
    if (state !== 'input') return;
    const i = Math.floor(p.y / 180) * 2 + Math.floor(p.x / 240);
    flash(i, 0.18);
    if (i === seq[inputIdx]) {
      inputIdx++;
      if (inputIdx >= seq.length) {
        state = 'idle';
        setTimeout(() => { if (state === 'idle') nextRound(); }, 500);
      }
    } else {
      setHud({ message: 'Wrong!' });
      state = 'idle';
      overlay(ctx, 'Wrong!', 'Back to round 1');
      setTimeout(() => {
        round = 0; seq = []; inputIdx = 0; nextRound();
      }, 900);
    }
  });
  api.frame((dt: number) => {
    elapsed += dt;
    if (flashT > 0) { flashT -= dt; if (flashT <= 0) flashIdx = -1; }
    if (state === 'showing') {
      showT -= dt;
      const flashDur = Math.max(0.18, 0.42 - round * 0.015);
      if (showT <= 0) {
        if (showIdx < seq.length) {
          flash(seq[showIdx], flashDur);
          showT = flashDur + 0.14;
          showIdx++;
        } else {
          state = 'input';
          inputIdx = 0;
          flashIdx = -1;
        }
      }
    }
    draw();
  });
  reset();
}

// ---------------- MINES ----------------
function mines(api: any) {
  const { ctx, setHud } = api;
  const S = 9, cell = 38, total = S * S, mineCount = 10;
  const ox = (480 - S * cell) / 2, oy = (360 - S * cell) / 2;
  type Cell = { mine: boolean; revealed: boolean; flagged: boolean; count: number };
  let board: Cell[] = [];
  let over = false, cleared = false, elapsed = 0;
  let flags = 0;
  const init = () => {
    board = [];
    const set = new Set<number>();
    while (set.size < mineCount) set.add(Math.floor(Math.random() * total));
    for (let i = 0; i < total; i++) board.push({ mine: set.has(i), revealed: false, flagged: false, count: 0 });
    for (let i = 0; i < total; i++) {
      const x = i % S, y = Math.floor(i / S);
      let c = 0;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && nx < S && ny >= 0 && ny < S && board[ny * S + nx].mine) c++;
      }
      board[i].count = c;
    }
    over = false; cleared = false; elapsed = 0; flags = 0;
    setHud({ score: 0, round: 1, level: 1, time: 0, timeLeft: -1, lives: -1, message: '' });
  };
  const reveal = (i: number) => {
    if (board[i].revealed || board[i].flagged) return;
    board[i].revealed = true;
    if (board[i].mine) { over = true; board.forEach(b => b.revealed = true); return; }
    if (board[i].count === 0) {
      const x = i % S, y = Math.floor(i / S);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && nx < S && ny >= 0 && ny < S) reveal(ny * S + nx);
      }
    }
  };
  const draw = () => {
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, 480, 360);
    ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 1;
    for (let i = 0; i < total; i++) {
      const x = ox + (i % S) * cell, y = oy + Math.floor(i / S) * cell;
      const b = board[i];
      if (b.revealed) {
        ctx.fillStyle = b.mine ? '#ef4444' : '#1e293b';
        ctx.fillRect(x, y, cell - 2, cell - 2);
        if (b.mine) {
          ctx.fillStyle = '#09090b';
          ctx.beginPath(); ctx.arc(x + cell / 2, y + cell / 2, 10, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#09090b'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(x + cell / 2, y + 4); ctx.lineTo(x + cell / 2, y + cell - 4); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(x + 4, y + cell / 2); ctx.lineTo(x + cell - 4, y + cell / 2); ctx.stroke();
          ctx.fillStyle = '#fca5a5';
          ctx.beginPath(); ctx.arc(x + cell / 2 - 3, y + cell / 2 - 3, 3, 0, Math.PI * 2); ctx.fill();
        } else if (b.count > 0) {
          const colors = ['', '#38bdf8', '#4ade80', '#facc15', '#fb923c', '#f43f5e', '#a855f7', '#e2e8f0', '#e2e8f0'];
          ctx.fillStyle = colors[b.count];
          ctx.font = 'bold 20px system-ui';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(String(b.count), x + cell / 2, y + cell / 2 + 1);
        }
      } else {
        ctx.fillStyle = '#334155';
        ctx.fillRect(x, y, cell - 2, cell - 2);
        ctx.fillStyle = 'rgba(255,255,255,.15)';
        ctx.fillRect(x, y, cell - 2, 3);
        if (b.flagged) {
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.moveTo(x + cell / 2, y + 8);
          ctx.lineTo(x + cell / 2 - 8, y + 16);
          ctx.lineTo(x + cell / 2 + 8, y + 16);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#fff';
          ctx.fillRect(x + cell / 2 - 1, y + 16, 2, 12);
        }
      }
    }
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    if (over) {
      overlay(ctx, cleared ? 'Cleared!' : 'BOOM!', 'Time ' + Math.floor(elapsed) + 's — click to restart');
    }
  };
  api.onClick((p: Point) => {
    if (over) { init(); draw(); return; }
    const i = Math.floor((p.y - oy) / cell) * S + Math.floor((p.x - ox) / cell);
    if (i < 0 || i >= total) return;
    reveal(i);
    if (board.every(b => b.revealed || b.flagged)) { cleared = true; over = true; }
    setHud({ score: board.filter(b => b.revealed && !b.mine).length, time: elapsed });
    draw();
  });
  api.onRight((p: Point) => {
    if (over) return;
    const i = Math.floor((p.y - oy) / cell) * S + Math.floor((p.x - ox) / cell);
    if (i < 0 || i >= total) return;
    if (!board[i].revealed) {
      if (board[i].flagged) { board[i].flagged = false; flags--; }
      else if (flags < mineCount) { board[i].flagged = true; flags++; }
    }
    setHud({ score: board.filter(b => b.revealed && !b.mine).length, lives: mineCount - flags });
    draw();
  });
  api.frame((dt: number) => {
    if (!over) { elapsed += dt; setHud({ time: elapsed }); }
  });
  init();
  setHud({ lives: mineCount });
  draw();
}

// ---------------- 2048 ----------------
function merge2048(api: any) {
  const { ctx, setHud } = api;
  let grid: number[] = Array(16).fill(0);
  let score = 0, elapsed = 0, won = false;
  const colors: Record<number, string> = {
    0: '#1e293b', 2: '#eee4da', 4: '#ede0c8', 8: '#f2b179', 16: '#f59563',
    32: '#f67c5f', 64: '#f65e3b', 128: '#edcf72', 256: '#edcc61',
    512: '#edc850', 1024: '#edc53f', 2048: '#edc22e',
  };
  const addTile = () => {
    const empties: number[] = [];
    grid.forEach((v, i) => { if (v === 0) empties.push(i); });
    if (!empties.length) return;
    grid[empties[Math.floor(Math.random() * empties.length)]] = Math.random() < 0.9 ? 2 : 4;
  };
  const draw = () => {
    ctx.fillStyle = '#1e1b4b'; ctx.fillRect(0, 0, 480, 360);
    const cell = 78, ox = 84, oy = 20;
    for (let i = 0; i < 16; i++) {
      const x = ox + (i % 4) * cell, y = oy + Math.floor(i / 4) * cell;
      const v = grid[i];
      ctx.fillStyle = colors[v] || '#edc22e';
      ctx.fillRect(x + 4, y + 4, cell - 8, cell - 8);
      if (v) {
        ctx.fillStyle = v <= 4 ? '#776e65' : '#f9f6f2';
        ctx.font = 'bold ' + (v >= 1000 ? 20 : v >= 100 ? 26 : 30) + 'px system-ui';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(v), x + cell / 2, y + cell / 2 + 2);
      }
    }
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  };
  const slideLine = (line: number[]) => {
    const f = line.filter(v => v !== 0);
    const out: number[] = [];
    let i = 0, merged = 0;
    while (i < f.length) {
      if (i + 1 < f.length && f[i] === f[i + 1]) {
        const v = f[i] * 2;
        out.push(v);
        merged += v;
        i += 2;
      } else {
        out.push(f[i]);
        i++;
      }
    }
    while (out.length < line.length) out.push(0);
    return { out, merged, moved: out.some((v, idx) => v !== line[idx]) };
  };
  const move = (dir: 'left' | 'right' | 'up' | 'down') => {
    if (won) return;
    let anyMoved = false, gained = 0;
    if (dir === 'left' || dir === 'right') {
      for (let y = 0; y < 4; y++) {
        const line = [grid[y * 4], grid[y * 4 + 1], grid[y * 4 + 2], grid[y * 4 + 3]];
        const proc = dir === 'left' ? line : [...line].reverse();
        const { out, merged, moved } = slideLine(proc);
        if (moved) anyMoved = true;
        gained += merged;
        const fin = dir === 'left' ? out : [...out].reverse();
        for (let x = 0; x < 4; x++) grid[y * 4 + x] = fin[x];
      }
    } else {
      for (let x = 0; x < 4; x++) {
        const line = [grid[x], grid[4 + x], grid[8 + x], grid[12 + x]];
        const proc = dir === 'up' ? line : [...line].reverse();
        const { out, merged, moved } = slideLine(proc);
        if (moved) anyMoved = true;
        gained += merged;
        const fin = dir === 'up' ? out : [...out].reverse();
        for (let y = 0; y < 4; y++) grid[y * 4 + x] = fin[y];
      }
    }
    if (anyMoved) {
      score += gained;
      addTile();
      setHud({ score, round: Math.max(1, Math.floor(score / 500) + 1) });
      draw();
      if (grid.includes(2048) && !won) {
        won = true;
        setHud({ message: 'You hit 2048!' });
      }
      if (!grid.includes(0) && !canMove()) {
        overlay(ctx, 'Game over', 'Score ' + score + ' — click to retry');
      }
    }
  };
  const canMove = () => {
    for (let i = 0; i < 16; i++) {
      if (grid[i] === 0) return true;
      const x = i % 4, y = Math.floor(i / 4);
      if (x < 3 && grid[i] === grid[i + 1]) return true;
      if (y < 3 && grid[i] === grid[i + 4]) return true;
    }
    return false;
  };
  const reset = () => {
    grid = Array(16).fill(0);
    score = 0; elapsed = 0; won = false;
    addTile(); addTile();
    setHud({ score: 0, round: 1, level: 1, time: 0, timeLeft: -1, lives: -1, message: '' });
    draw();
  };
  api.onKey('ArrowLeft', () => move('left'));
  api.onKey('ArrowRight', () => move('right'));
  api.onKey('ArrowUp', () => move('up'));
  api.onKey('ArrowDown', () => move('down'));
  api.onClick(() => { if (!canMove() || won) reset(); });
  api.frame((dt: number) => { elapsed += dt; setHud({ time: elapsed }); });
  reset();
}

// ---------------- FPS ----------------
function fpsGame(api: any) {
  const { ctx, setHud } = api;
  let mouse = { x: 240, y: 180 };
  let hp = 5, score = 0, elapsed = 0, timeLeft = 60, dead = false, level = 1;
  let spawnAcc = 0, flash = 0;
  const enemies: { x: number; y: number; sp: number; wobble: number; hp: number }[] = [];
  const shots: { sx: number; sy: number; ex: number; ey: number; t: number }[] = [];
  const reset = () => {
    hp = 5; score = 0; elapsed = 0; timeLeft = 60; dead = false; level = 1;
    spawnAcc = 0; enemies.length = 0; shots.length = 0; flash = 0;
    setHud({ score: 0, round: 1, level: 1, time: 0, timeLeft: 60, lives: 5, message: '' });
  };
  api.onMove((p: Point) => { mouse = p; });
  api.onDown((p: Point) => {
    if (dead) { reset(); return; }
    mouse = p;
    shots.push({ sx: 240, sy: 360, ex: p.x, ey: p.y, t: 0 });
    flash = 10;
    for (let i = enemies.length - 1; i >= 0; i--) {
      const en = enemies[i];
      const r = 8 + (en.y - 170) * 0.25;
      if (Math.hypot(p.x - en.x, p.y - en.y) < r) {
        enemies.splice(i, 1);
        score += Math.round(10 + (en.y - 170) * 0.5);
        setHud({ score });
        break;
      }
    }
  });
  api.onClick(() => { if (dead) reset(); });
  api.frame((dt: number) => {
    const f = dt * 60;
    if (!dead) {
      elapsed += dt;
      timeLeft -= dt;
      level = 1 + Math.floor(elapsed / 15);
      if (timeLeft <= 0) { dead = true; setHud({ timeLeft: 0, message: 'Time up' }); }
      else setHud({ timeLeft, level, lives: hp });

      spawnAcc += dt * 1000;
      const spawnMs = Math.max(180, 700 / (1 + (level - 1) * 0.3));
      while (spawnAcc > spawnMs) {
        spawnAcc -= spawnMs;
        enemies.push({
          x: 50 + Math.random() * 380, y: 170,
          sp: 0.4 + Math.random() * 0.4 + (level - 1) * 0.15,
          wobble: Math.random() * Math.PI * 2,
          hp: 1,
        });
      }
      enemies.forEach(en => {
        en.y += en.sp * f;
        en.x += Math.sin(en.wobble + en.y * 0.05) * 0.6 * f;
      });
      for (let i = enemies.length - 1; i >= 0; i--) {
        if (enemies[i].y > 350) {
          enemies.splice(i, 1);
          hp--;
          setHud({ lives: hp });
          if (hp <= 0) { dead = true; setHud({ message: 'GAME OVER' }); }
        }
      }
    }
    // background
    const grad = ctx.createLinearGradient(0, 0, 0, 360);
    grad.addColorStop(0, '#1e1b4b');
    grad.addColorStop(0.5, '#4c1d95');
    grad.addColorStop(1, '#09090b');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 480, 360);
    ctx.strokeStyle = 'rgba(255,255,255,.15)';
    ctx.beginPath(); ctx.moveTo(0, 170); ctx.lineTo(480, 170); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.05)';
    for (let i = 0; i < 8; i++) ctx.fillRect(i * 60, 170, 1, 190);
    enemies.sort((a, b) => a.y - b.y).forEach(en => {
      const r = 8 + (en.y - 170) * 0.25;
      const g2 = ctx.createRadialGradient(en.x - r * 0.3, en.y - r * 0.3, 1, en.x, en.y, r);
      g2.addColorStop(0, '#fca5a5'); g2.addColorStop(0.5, '#ef4444'); g2.addColorStop(1, '#7f1d1d');
      ctx.fillStyle = g2;
      ctx.beginPath(); ctx.arc(en.x, en.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fef08a';
      const er = Math.max(2, r * 0.16);
      ctx.beginPath(); ctx.arc(en.x - r * 0.3, en.y - r * 0.1, er, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(en.x + r * 0.3, en.y - r * 0.1, er, 0, Math.PI * 2); ctx.fill();
    });
    // crosshair
    ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mouse.x - 14, mouse.y); ctx.lineTo(mouse.x - 5, mouse.y);
    ctx.moveTo(mouse.x + 5, mouse.y); ctx.lineTo(mouse.x + 14, mouse.y);
    ctx.moveTo(mouse.x, mouse.y - 14); ctx.lineTo(mouse.x, mouse.y - 5);
    ctx.moveTo(mouse.x, mouse.y + 5); ctx.lineTo(mouse.x, mouse.y + 14);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(mouse.x, mouse.y, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#22c55e'; ctx.fill();
    // shots
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i]; s.t++;
      if (s.t < 6) {
        ctx.strokeStyle = 'rgba(250, 204, 21, ' + (1 - s.t / 6) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(s.sx, s.sy); ctx.lineTo(s.ex, s.ey); ctx.stroke();
      } else shots.splice(i, 1);
    }
    if (flash > 0) {
      ctx.fillStyle = 'rgba(250, 204, 21, ' + (flash / 10) + ')';
      ctx.beginPath(); ctx.arc(240, 360, 30, 0, Math.PI * 2); ctx.fill();
      flash--;
    }
    // HP pills
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i < hp ? '#ef4444' : '#52525b';
      ctx.fillRect(12 + i * 14, 12, 10, 16);
    }
    if (dead) overlay(ctx, timeLeft <= 0 ? 'Time up' : 'GAME OVER', 'Score ' + score + ' — click to retry');
  });
  reset();
}

// ---------------- SHOOTER ----------------
function shooter(api: any) {
  const { ctx, setHud } = api;
  let px = 240, score = 0, elapsed = 0, dead = false, level = 1, spawnAcc = 0, wave = 1;
  let lives = 3;
  const bullets: { x: number; y: number }[] = [];
  const enemies: { x: number; y: number; sp: number }[] = [];
  const reset = () => {
    px = 240; score = 0; elapsed = 0; dead = false; level = 1; wave = 1; lives = 3;
    bullets.length = 0; enemies.length = 0; spawnAcc = 0;
    setHud({ score: 0, round: 1, level: 1, time: 0, timeLeft: -1, lives: 3, message: '' });
  };
  const fire = () => { if (!dead) bullets.push({ x: px, y: 320 }); };
  api.onMove((p: Point) => { px = Math.max(20, Math.min(460, p.x)); });
  api.onClick((p: Point) => { if (dead) reset(); else { px = Math.max(20, Math.min(460, p.x)); fire(); } });
  api.onKey('Space', fire);
  api.onKey('ArrowLeft', () => { px = Math.max(20, px - 20); });
  api.onKey('ArrowRight', () => { px = Math.min(460, px + 20); });
  api.frame((dt: number) => {
    const f = dt * 60;
    if (!dead) {
      elapsed += dt;
      level = 1 + Math.floor(elapsed / 15);
      wave = 1 + Math.floor(score / 15);
      spawnAcc += dt * 1000;
      const spawnMs = Math.max(200, 700 / (1 + (level - 1) * 0.3));
      while (spawnAcc > spawnMs) {
        spawnAcc -= spawnMs;
        enemies.push({ x: 20 + Math.random() * 440, y: -20, sp: 1.2 + Math.random() * 0.8 + (level - 1) * 0.35 });
      }
      bullets.forEach(b => b.y -= 8 * f);
      for (let i = bullets.length - 1; i >= 0; i--) {
        if (bullets[i].y < -10) { bullets.splice(i, 1); continue; }
        for (let j = enemies.length - 1; j >= 0; j--) {
          if (Math.hypot(bullets[i].x - enemies[j].x, bullets[i].y - enemies[j].y) < 22) {
            enemies.splice(j, 1);
            bullets.splice(i, 1);
            score++;
            setHud({ score, round: wave, level });
            break;
          }
        }
      }
      for (let i = enemies.length - 1; i >= 0; i--) {
        enemies[i].y += enemies[i].sp * f;
        if (enemies[i].y > 360) {
          enemies.splice(i, 1);
          lives--;
          setHud({ lives });
          if (lives <= 0) { dead = true; setHud({ message: 'Game over' }); }
        }
      }
    }
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, 480, 360);
    for (let i = 0; i < 50; i++) {
      const sx = (i * 97) % 480;
      const sy = (i * 53 + performance.now() * 0.05) % 360;
      ctx.fillStyle = 'rgba(255,255,255,.3)';
      ctx.fillRect(sx, sy, 2, 2);
    }
    // ship
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(px, 316);
    ctx.lineTo(px - 16, 344);
    ctx.lineTo(px - 6, 344);
    ctx.lineTo(px - 6, 352);
    ctx.lineTo(px + 6, 352);
    ctx.lineTo(px + 6, 344);
    ctx.lineTo(px + 16, 344);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath(); ctx.arc(px, 330, 4, 0, Math.PI * 2); ctx.fill();
    // bullets
    ctx.fillStyle = '#fde047';
    bullets.forEach(b => ctx.fillRect(b.x - 2, b.y - 8, 4, 12));
    // enemies
    enemies.forEach(e => {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(e.x, e.y + 16);
      ctx.lineTo(e.x - 16, e.y - 10);
      ctx.lineTo(e.x + 16, e.y - 10);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fecaca';
      ctx.beginPath(); ctx.arc(e.x, e.y, 4, 0, Math.PI * 2); ctx.fill();
    });
    // lives
    ctx.font = '20px system-ui';
    for (let i = 0; i < lives; i++) ctx.fillText('♥', 10 + i * 20, 30);
    if (dead) overlay(ctx, 'Game over', 'Score ' + score + ' — click to retry');
  });
  reset();
}

// ---------------- ASTEROIDS ----------------
function asteroids(api: any) {
  const { ctx, hud, setHud, keys } = api;
  const ship = { x: 240, y: 180, ang: -Math.PI / 2, vx: 0, vy: 0 };
  type Rock = { x: number; y: number; vx: number; vy: number; r: number; ang: number; spin: number; pts: number[] };
  const rocks: Rock[] = [];
  type Bullet = { x: number; y: number; vx: number; vy: number; life: number };
  const bullets: Bullet[] = [];
  let score = 0, lives = 3, elapsed = 0, dead = false, level = 1, wave = 1, invuln = 0;
  const spawnRock = (x?: number, y?: number, size?: number) => {
    let rx: number, ry: number;
    if (x === undefined) { rx = Math.random() * 480; ry = Math.random() * 360; }
    else { rx = x; ry = y!; }
    const r = size ?? 15 + Math.random() * 20;
    const pts: number[] = [];
    const sides = 7;
    for (let k = 0; k < sides; k++) pts.push(r * (0.75 + ((k * 37) % 100) / 400));
    rocks.push({
      x: rx, y: ry,
      vx: (Math.random() - 0.5) * (1.5 + level * 0.2),
      vy: (Math.random() - 0.5) * (1.5 + level * 0.2),
      r, ang: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.08, pts,
    });
  };
  const waveStart = () => {
    rocks.length = 0;
    const n = 3 + wave;
    for (let i = 0; i < n; i++) {
      spawnRock(240 + (Math.random() - 0.5) * 40, -30);
    }
  };
  const fire = () => {
    if (dead || invuln > 0) { /* still allow */ }
    bullets.push({
      x: ship.x + Math.cos(ship.ang) * 12,
      y: ship.y + Math.sin(ship.ang) * 12,
      vx: Math.cos(ship.ang) * 6,
      vy: Math.sin(ship.ang) * 6,
      life: 60,
    });
  };
  const reset = () => {
    ship.x = 240; ship.y = 180; ship.ang = -Math.PI / 2; ship.vx = 0; ship.vy = 0;
    score = 0; lives = 3; elapsed = 0; dead = false; level = 1; wave = 1;
    bullets.length = 0; rocks.length = 0;
    setHud({ score: 0, round: 1, level: 1, time: 0, timeLeft: -1, lives: 3, message: '' });
    waveStart();
  };
  api.onKey('Space', fire);
  api.onClick(() => { if (dead) reset(); });
  api.frame((dt: number) => {
    const f = dt * 60;
    if (!dead) {
      elapsed += dt;
      level = 1 + Math.floor(elapsed / 15);
      if (keys['ArrowLeft'] || keys['a']) ship.ang -= 0.06 * f;
      if (keys['ArrowRight'] || keys['d']) ship.ang += 0.06 * f;
      if (keys['ArrowUp'] || keys['w']) {
        ship.vx += Math.cos(ship.ang) * 0.15 * f;
        ship.vy += Math.sin(ship.ang) * 0.15 * f;
      }
      ship.vx *= 0.99; ship.vy *= 0.99;
      ship.x = (ship.x + ship.vx * f + 480) % 480;
      ship.y = (ship.y + ship.vy * f + 360) % 360;
      if (invuln > 0) invuln -= dt;
      for (let i = bullets.length - 1; i >= 0; i--) {
        bullets[i].x = (bullets[i].x + bullets[i].vx * f + 480) % 480;
        bullets[i].y = (bullets[i].y + bullets[i].vy * f + 360) % 360;
        bullets[i].life -= f;
        if (bullets[i].life <= 0) bullets.splice(i, 1);
      }
      rocks.forEach(r => {
        r.x = (r.x + r.vx * f + 480) % 480;
        r.y = (r.y + r.vy * f + 360) % 360;
        r.ang += r.spin * f;
      });
      for (let i = rocks.length - 1; i >= 0; i--) {
        let hit = false;
        for (let j = bullets.length - 1; j >= 0; j--) {
          if (Math.hypot(rocks[i].x - bullets[j].x, rocks[i].y - bullets[j].y) < rocks[i].r) {
            bullets.splice(j, 1);
            score += Math.round(rocks[i].r);
            setHud({ score, level });
            if (rocks[i].r > 12) {
              const rx = rocks[i].x, ry = rocks[i].y, r = rocks[i].r;
              spawnRock(rx, ry, r / 2);
              spawnRock(rx, ry, r / 2);
            }
            rocks.splice(i, 1);
            hit = true;
            break;
          }
        }
        if (hit) continue;
        if (invuln <= 0 && Math.hypot(rocks[i].x - ship.x, rocks[i].y - ship.y) < rocks[i].r + 10) {
          lives--;
          setHud({ lives });
          if (lives <= 0) { dead = true; setHud({ message: 'Game over' }); }
          else {
            ship.x = 240; ship.y = 180; ship.vx = 0; ship.vy = 0;
            invuln = 2;
          }
        }
      }
      if (rocks.length === 0) {
        wave++;
        score += 50;
        setHud({ score, round: wave });
        waveStart();
      }
    }
    ctx.fillStyle = '#09090b'; ctx.fillRect(0, 0, 480, 360);
    for (let i = 0; i < 60; i++) {
      const sx = (i * 83) % 480, sy = (i * 47) % 360;
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.fillRect(sx, sy, 1.5, 1.5);
    }
    if (!dead && (invuln <= 0 || Math.floor(invuln * 10) % 2 === 0)) {
      ctx.save();
      ctx.translate(ship.x, ship.y);
      ctx.rotate(ship.ang + Math.PI / 2);
      ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -12); ctx.lineTo(-9, 9); ctx.lineTo(0, 5); ctx.lineTo(9, 9); ctx.closePath();
      ctx.stroke();
      if (keys['ArrowUp'] || keys['w']) {
        ctx.fillStyle = '#f97316';
        ctx.beginPath(); ctx.moveTo(-4, 9); ctx.lineTo(0, 18); ctx.lineTo(4, 9); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    ctx.fillStyle = '#fde047';
    bullets.forEach(b => ctx.fillRect(b.x - 1.5, b.y - 1.5, 3, 3));
    rocks.forEach(r => {
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.rotate(r.ang);
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2;
      ctx.beginPath();
      r.pts.forEach((rad, k) => {
        const a = (k / r.pts.length) * Math.PI * 2;
        const x = Math.cos(a) * rad, y = Math.sin(a) * rad;
        if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath(); ctx.stroke();
      ctx.restore();
    });
    ctx.fillStyle = '#ef4444';
    ctx.font = '18px system-ui';
    for (let i = 0; i < lives; i++) ctx.fillText('♥', 10 + i * 18, 26);
    if (dead) overlay(ctx, 'Game over', 'Score ' + score + ' — click to retry');
  });
  reset();
}