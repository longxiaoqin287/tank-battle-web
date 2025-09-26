// Core bootstrap: canvas, loop, input, simple state

const canvas = document.getElementById('game');
if (!canvas) {
  console.error('未找到 canvas#game 元素');
}
const ctx = canvas ? canvas.getContext('2d') : null;
if (!ctx) {
  console.error('无法获取 2D 渲染上下文');
}

const btnStart = document.getElementById('btnStart');
const btnRestart = document.getElementById('btnRestart');
const btnPause = document.getElementById('btnPause');
const elScore = document.getElementById('score');
const elLives = document.getElementById('lives');
const elFps = document.getElementById('fps');

const TILE_SIZE = 32;
const WORLD_TILES = 26; // 26x26 like classic Battle City
const WIDTH = TILE_SIZE * WORLD_TILES;
const HEIGHT = TILE_SIZE * WORLD_TILES;

// Resize canvas (attribute size drives resolution)
if (canvas) {
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
}

// Simple input
const keysDown = new Set();
window.addEventListener('keydown', (e) => {
  keysDown.add(e.key.toLowerCase());
});
window.addEventListener('keyup', (e) => {
  keysDown.delete(e.key.toLowerCase());
});

// Game state
let running = false;
let paused = false;
let lastTs = 0;
let fps = 0;
let score = 0;
let lives = 3;

// Demo player stub
const player = {
  x: WIDTH / 2 - 16,
  y: HEIGHT - 64,
  w: 28,
  h: 28,
  speed: 140,
  dir: 'up',
  color: '#e4f34a'
};

// Bullets and enemies
const bullets = [];
const enemies = [];
let lastEnemySpawn = 0;
const ENEMY_SPAWN_INTERVAL = 2.5; // seconds

function shoot(from, speed = 360) {
  const size = 6;
  let vx = 0, vy = 0;
  switch (from.dir) {
    case 'up': vy = -speed; break;
    case 'down': vy = speed; break;
    case 'left': vx = -speed; break;
    case 'right': vx = speed; break;
  }
  const cx = from.x + from.w / 2 - size/2;
  const cy = from.y + from.h / 2 - size/2;
  bullets.push({ x: cx, y: cy, w: size, h: size, vx, vy, owner: from });
}

function spawnEnemy() {
  const spawnPoints = [
    { x: TILE_SIZE * 1, y: TILE_SIZE * 1 },
    { x: WIDTH - TILE_SIZE * 3, y: TILE_SIZE * 1 },
    { x: WIDTH/2 - TILE_SIZE, y: TILE_SIZE * 1 }
  ];
  const p = spawnPoints[Math.floor(Math.random() * spawnPoints.length)];
  enemies.push({
    x: p.x,
    y: p.y,
    w: 28,
    h: 28,
    speed: 90,
    dir: ['down','left','right'][Math.floor(Math.random()*3)] || 'down',
    color: '#69d2e7',
    shootCooldown: 0.8 + Math.random()*1.2,
    turnCooldown: 1 + Math.random()*2
  });
}

function update(dt) {
  // Move player
  const moveX = (keysDown.has('arrowright') || keysDown.has('d')) - (keysDown.has('arrowleft') || keysDown.has('a'));
  const moveY = (keysDown.has('arrowdown') || keysDown.has('s')) - (keysDown.has('arrowup') || keysDown.has('w'));

  if (moveX !== 0 || moveY !== 0) {
    if (Math.abs(moveX) > Math.abs(moveY)) {
      player.dir = moveX > 0 ? 'right' : 'left';
    } else {
      player.dir = moveY > 0 ? 'down' : 'up';
    }
  }

  player.x += moveX * player.speed * dt;
  player.y += moveY * player.speed * dt;

  // Clamp to world
  player.x = Math.max(2, Math.min(WIDTH - player.w - 2, player.x));
  player.y = Math.max(2, Math.min(HEIGHT - player.h - 2, player.y));

  // Player shoot (Space/J)
  if (keysDown.has(' ') || keysDown.has('j')) {
    if (!update.playerFireLock) {
      shoot(player);
      update.playerFireLock = true;
      setTimeout(() => { update.playerFireLock = false; }, 160);
    }
  }

  // Enemies spawn
  lastEnemySpawn += dt;
  if (lastEnemySpawn >= ENEMY_SPAWN_INTERVAL && enemies.length < 6) {
    lastEnemySpawn = 0;
    spawnEnemy();
  }

  // Enemies update (simple AI)
  for (const e of enemies) {
    // move
    if (e.dir === 'left') e.x -= e.speed * dt;
    else if (e.dir === 'right') e.x += e.speed * dt;
    else if (e.dir === 'up') e.y -= e.speed * dt;
    else if (e.dir === 'down') e.y += e.speed * dt;

    // bounce on edges
    if (e.x <= 2) { e.x = 2; e.dir = 'right'; }
    if (e.x >= WIDTH - e.w - 2) { e.x = WIDTH - e.w - 2; e.dir = 'left'; }
    if (e.y <= 2) { e.y = 2; e.dir = 'down'; }
    if (e.y >= HEIGHT - e.h - 2) { e.y = HEIGHT - e.h - 2; e.dir = 'up'; }

    // random turns
    e.turnCooldown -= dt;
    if (e.turnCooldown <= 0) {
      e.turnCooldown = 1 + Math.random()*2.5;
      const dirs = ['up','down','left','right'];
      e.dir = dirs[Math.floor(Math.random()*dirs.length)];
    }

    // shooting
    e.shootCooldown -= dt;
    if (e.shootCooldown <= 0) {
      e.shootCooldown = 0.9 + Math.random()*1.6;
      shoot(e, 300);
    }
  }

  // Bullets update
  for (const b of bullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
  }
  // Remove out of bounds
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    if (b.x < -8 || b.x > WIDTH + 8 || b.y < -8 || b.y > HEIGHT + 8) {
      bullets.splice(i, 1);
    }
  }

  // Collisions: bullets vs enemies (only player's bullets can hit enemies)
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    if (b.owner !== player) continue;
    for (let j = enemies.length - 1; j >= 0; j--) {
      const e = enemies[j];
      if (aabb(b, e)) {
        bullets.splice(i, 1);
        enemies.splice(j, 1);
        score += 100;
        elScore.textContent = `分数: ${score}`;
        break;
      }
    }
  }

  // Collisions: bullets vs player
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    if (b.owner !== player && aabb(b, player)) {
      bullets.splice(i, 1);
      lives -= 1;
      elLives.textContent = `生命: ${lives}`;
      if (lives <= 0) {
        gameOver();
        return;
      }
    }
  }
}

function aabb(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function renderGrid() {
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let x = TILE_SIZE; x < WIDTH; x += TILE_SIZE) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, HEIGHT);
    ctx.stroke();
  }
  for (let y = TILE_SIZE; y < HEIGHT; y += TILE_SIZE) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(WIDTH, y + 0.5);
    ctx.stroke();
  }
}

function render() {
  // Clear
  ctx.fillStyle = '#0b1118';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Grid
  renderGrid();

  // Player tank (simple square with cannon)
  ctx.fillStyle = player.color;
  ctx.fillRect(player.x, player.y, player.w, player.h);

  // Cannon
  ctx.fillStyle = '#ffd166';
  const cx = player.x + player.w / 2;
  const cy = player.y + player.h / 2;
  const barrel = 14;
  const thickness = 6;
  ctx.save();
  ctx.translate(cx, cy);
  switch (player.dir) {
    case 'up': ctx.rotate(-Math.PI / 2); break;
    case 'down': ctx.rotate(Math.PI / 2); break;
    case 'left': ctx.rotate(Math.PI); break;
    case 'right': default: break;
  }
  ctx.fillRect(0, -thickness/2, barrel, thickness);
  ctx.restore();

  // Player direction marker (arrow triangle)
  ctx.save();
  ctx.translate(cx, cy);
  switch (player.dir) {
    case 'up': ctx.rotate(-Math.PI / 2); break;
    case 'down': ctx.rotate(Math.PI / 2); break;
    case 'left': ctx.rotate(Math.PI); break;
    case 'right': default: break;
  }
  ctx.fillStyle = '#00ff88';
  ctx.beginPath();
  ctx.moveTo(barrel + 6, 0);
  ctx.lineTo(barrel - 2, -8);
  ctx.lineTo(barrel - 2, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Enemies
  for (const e of enemies) {
    ctx.fillStyle = e.color;
    ctx.fillRect(e.x, e.y, e.w, e.h);
    // cannon
    ctx.fillStyle = '#8ecae6';
    const ecx = e.x + e.w / 2;
    const ecy = e.y + e.h / 2;
    ctx.save();
    ctx.translate(ecx, ecy);
    switch (e.dir) {
      case 'up': ctx.rotate(-Math.PI / 2); break;
      case 'down': ctx.rotate(Math.PI / 2); break;
      case 'left': ctx.rotate(Math.PI); break;
      case 'right': default: break;
    }
    ctx.fillRect(0, -thickness/2, barrel, thickness);
    ctx.restore();
  }

  // Bullets
  for (const b of bullets) {
    ctx.fillStyle = b.owner === player ? '#ffd166' : '#ff5c5c';
    ctx.fillRect(b.x, b.y, b.w, b.h);
  }
}

function loop(ts) {
  if (!running) return;
  if (paused) { requestAnimationFrame(loop); return; }
  const dt = Math.min(0.033, (ts - lastTs) / 1000 || 0);
  lastTs = ts;
  fps = Math.round(1 / dt);
  update(dt);
  render();
  elFps.textContent = `FPS: ${fps}`;
  requestAnimationFrame(loop);
}

function startGame() {
  console.log('开始游戏被点击');
  if (running) return;
  running = true;
  paused = false;
  score = 0; lives = 3;
  elScore.textContent = `分数: ${score}`;
  elLives.textContent = `生命: ${lives}`;
  btnStart.hidden = true;
  btnRestart.hidden = false;
  if (btnPause) { btnPause.hidden = false; btnPause.textContent = '暂停'; }
  const titleEl = document.getElementById('title');
  if (titleEl) titleEl.textContent = '游戏中';
  lastTs = performance.now();
  requestAnimationFrame(loop);
}

function restartGame() {
  // Reset player position and dir
  player.x = WIDTH / 2 - 16;
  player.y = HEIGHT - 64;
  player.dir = 'up';
  score = 0;
  lives = 3;
  elScore.textContent = `分数: ${score}`;
  elLives.textContent = `生命: ${lives}`;
}

btnStart.addEventListener('click', startGame);
btnRestart.addEventListener('click', () => {
  if (!running) startGame();
  restartGame();
});

if (btnPause) {
  btnPause.addEventListener('click', () => {
    if (!running) return;
    paused = !paused;
    btnPause.textContent = paused ? '继续' : '暂停';
  });
}

// Allow Enter to start
window.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && !running) startGame();
  // Fire on Space handled in update lock
});

// Auto focus canvas for key events in some browsers
if (canvas) {
  canvas.tabIndex = 0;
  canvas.addEventListener('click', () => canvas.focus());
}


