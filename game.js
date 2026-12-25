(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof document !== 'undefined') api.mount(document, root);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const WIDTH = 800, HEIGHT = 600, PADDLE_Y = 556, BALL_RADIUS = 8;
  const CATEGORIES = {
    sunny: { name: 'Sunny pups', sky: '#38275b', glow: '#e8a4b8', tiles: ['#f7d8b5', '#f4c9ce', '#ffe4a8', '#e9d4c6'] },
    cosmic: { name: 'Cosmic pups', sky: '#252653', glow: '#aaa6ed', tiles: ['#d3c7f5', '#b9dce9', '#f0cee8', '#ccd5f1'] },
    garden: { name: 'Garden pups', sky: '#294855', glow: '#b2d8be', tiles: ['#cde9c4', '#f6d5bd', '#f8e6ba', '#c4e7de'] }
  };
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

  class Game {
    constructor(category = 'sunny', emit = () => {}) {
      this.emit = emit;
      this.category = CATEGORIES[category] ? category : 'sunny';
      this.reset();
    }
    reset(category = this.category) {
      this.category = CATEGORIES[category] ? category : 'sunny';
      this.score = 0;
      this.lives = 3;
      this.level = 1;
      this.phase = 'ready';
      this.reverseRemaining = 0;
      this.paddle = { x: WIDTH / 2, width: 116 };
      this.particles = [];
      this.makeLevel();
      this.serve();
      this.emit('change');
    }
    makeLevel() {
      this.bricks = [];
      const rows = 3 + this.level;
      const cols = 8;
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const index = row * cols + col;
          this.bricks.push({
            x: 52 + col * 87, y: 92 + row * 57, width: 78, height: 48,
            variant: (index + this.level) % 4, alive: true,
            bonus: index === 9 ? 'multi' : index === 22 ? 'boom' : index === 27 ? 'reverse' : null
          });
        }
      }
    }
    serve() {
      this.balls = [{ x: this.paddle.x, y: PADDLE_Y - BALL_RADIUS - 1, vx: 160, vy: -285, radius: BALL_RADIUS, explosive: false }];
    }
    toggle() {
      if (this.phase === 'ready' || this.phase === 'paused') {
        this.phase = 'playing';
      } else if (this.phase === 'playing') {
        this.phase = 'paused';
      } else {
        this.reset();
        this.phase = 'playing';
      }
      this.emit('change');
    }
    movePaddle(x) {
      this.paddle.x = clamp(x, this.paddle.width / 2 + 8, WIDTH - this.paddle.width / 2 - 8);
      if (this.phase === 'ready') this.balls[0].x = this.paddle.x;
    }
    pop(brick, ball, allowBonus = true) {
      if (!brick.alive) return;
      brick.alive = false;
      this.score += 10 * this.level;
      this.particles.push({ x: brick.x + brick.width / 2, y: brick.y + brick.height / 2, age: 0, color: CATEGORIES[this.category].tiles[brick.variant] });
      this.emit('pop');
      if (allowBonus && brick.bonus === 'multi' && this.balls.length < 5) {
        const speed = Math.hypot(ball.vx, ball.vy);
        const direction = ball.vx >= 0 ? -1 : 1;
        this.balls.push({ x: ball.x, y: ball.y, vx: direction * speed * 0.72, vy: -speed * 0.694, radius: BALL_RADIUS, explosive: false });
        this.emit('multi');
      }
      if (allowBonus && brick.bonus === 'boom') {
        ball.explosive = true;
        this.emit('power');
      }
      if (allowBonus && brick.bonus === 'reverse') {
        this.reverseRemaining = 10;
        this.emit('reverse');
      }
    }
    hitBrick(brick, ball, oldX, oldY) {
      const wasExplosive = ball.explosive;
      if (wasExplosive) ball.explosive = false;
      this.pop(brick, ball);
      if (wasExplosive) {
        const cx = brick.x + brick.width / 2, cy = brick.y + brick.height / 2;
        for (const other of this.bricks) {
          if (other.alive && Math.hypot(other.x + other.width / 2 - cx, other.y + other.height / 2 - cy) < 120) {
            this.pop(other, ball, false);
          }
        }
        this.emit('boom');
      }
      // Resolve against the face the ball entered, not an arbitrary upward bounce.
      if (oldY + ball.radius <= brick.y || oldY - ball.radius >= brick.y + brick.height) ball.vy *= -1;
      else if (oldX + ball.radius <= brick.x || oldX - ball.radius >= brick.x + brick.width) ball.vx *= -1;
      else ball.vy *= -1;
    }
    step(dt) {
      if (this.phase !== 'playing') return;
      dt = clamp(dt, 0, 0.05);
      const hadReverse = this.reverseRemaining > 0;
      this.reverseRemaining = Math.max(0, this.reverseRemaining - dt);
      if (hadReverse && !this.reverseRemaining) this.emit('change');
      for (const p of this.particles) p.age += dt;
      this.particles = this.particles.filter(p => p.age < 0.55);
      // Small substeps prevent fast balls from passing through a tile or paddle.
      const steps = Math.max(1, Math.ceil(dt / 0.008));
      const slice = dt / steps;
      for (let i = 0; i < steps; i++) {
        for (const ball of [...this.balls]) {
          const oldX = ball.x, oldY = ball.y;
          ball.x += ball.vx * slice;
          ball.y += ball.vy * slice;
          if (ball.x - ball.radius < 0) { ball.x = ball.radius; ball.vx = Math.abs(ball.vx); this.emit('bounce'); }
          if (ball.x + ball.radius > WIDTH) { ball.x = WIDTH - ball.radius; ball.vx = -Math.abs(ball.vx); this.emit('bounce'); }
          if (ball.y - ball.radius < 0) { ball.y = ball.radius; ball.vy = Math.abs(ball.vy); this.emit('bounce'); }
          if (ball.vy > 0 && oldY + ball.radius <= PADDLE_Y && ball.y + ball.radius >= PADDLE_Y &&
              ball.x + ball.radius >= this.paddle.x - this.paddle.width / 2 && ball.x - ball.radius <= this.paddle.x + this.paddle.width / 2) {
            const offset = clamp((ball.x - this.paddle.x) / (this.paddle.width / 2), -1, 1);
            const speed = Math.min(480, Math.max(325, Math.hypot(ball.vx, ball.vy) * 1.015));
            ball.vx = speed * offset * 0.82 * (this.reverseRemaining > 0 ? -1 : 1);
            ball.vy = -Math.sqrt(speed * speed - ball.vx * ball.vx);
            ball.y = PADDLE_Y - ball.radius;
            this.emit('bounce');
          }
          for (const brick of this.bricks) {
            if (brick.alive && ball.x + ball.radius >= brick.x && ball.x - ball.radius <= brick.x + brick.width &&
                ball.y + ball.radius >= brick.y && ball.y - ball.radius <= brick.y + brick.height) {
              this.hitBrick(brick, ball, oldX, oldY);
              break;
            }
          }
          if (ball.y - ball.radius > HEIGHT) this.balls.splice(this.balls.indexOf(ball), 1);
        }
        if (!this.bricks.some(brick => brick.alive)) {
          if (this.level === 3) { this.phase = 'won'; this.emit('win'); }
          else { this.level++; this.makeLevel(); this.serve(); this.phase = 'ready'; this.emit('level'); }
          this.emit('change');
          return;
        }
        if (!this.balls.length) {
          this.lives--;
          if (this.lives <= 0) { this.phase = 'lost'; this.emit('lose'); }
          else { this.serve(); this.phase = 'ready'; this.emit('life'); }
          this.emit('change');
          return;
        }
      }
    }
  }

  function rounded(ctx, x, y, w, h, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }
  function puppy(ctx, x, y, variant, category) {
    const fur = ['#d59d75', '#f8e6cf', '#b68c7f', '#ddbd88'][variant];
    const ears = ['#a97359', '#c4a695', '#855e61', '#af8664'][variant];
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = ears;
    ctx.beginPath(); ctx.ellipse(-16, 0, 8, 14, -.25, 0, Math.PI * 2); ctx.ellipse(16, 0, 8, 14, .25, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = fur; ctx.beginPath(); ctx.ellipse(0, 0, 17, 15, 0, 0, Math.PI * 2); ctx.fill();
    if (variant === 2) { ctx.fillStyle = '#e2c6af'; ctx.beginPath(); ctx.ellipse(-7, -3, 6, 8, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#4d3940';
    ctx.beginPath(); ctx.arc(-6, -2, 1.8, 0, Math.PI * 2); ctx.arc(6, -2, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3e9'; ctx.beginPath(); ctx.ellipse(0, 6, 7, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#574046'; ctx.beginPath(); ctx.ellipse(0, 3.5, 2.5, 1.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#805b60'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, 5); ctx.lineTo(0, 7); ctx.stroke();
    if (category === 'cosmic') {
      ctx.strokeStyle = '#8270ba'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(0, -20); ctx.stroke();
      ctx.fillStyle = '#f2a4cf'; ctx.beginPath(); ctx.arc(0, -21, 3, 0, Math.PI * 2); ctx.fill();
    } else if (category === 'garden') {
      ctx.fillStyle = '#f38aaa';
      for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; ctx.beginPath(); ctx.arc(13 + Math.cos(a) * 3, -12 + Math.sin(a) * 3, 2.5, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#ffe699'; ctx.beginPath(); ctx.arc(13, -12, 2, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#e88e9f'; ctx.beginPath(); ctx.moveTo(-2, -13); ctx.lineTo(-8, -18); ctx.lineTo(-8, -10); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-2, -13); ctx.lineTo(4, -18); ctx.lineTo(4, -10); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff1aa'; ctx.beginPath(); ctx.arc(-2, -14, 2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  function draw(ctx, game, time) {
    const palette = CATEGORIES[game.category];
    const gradient = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    gradient.addColorStop(0, palette.sky); gradient.addColorStop(1, '#201b3f');
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, WIDTH, HEIGHT);
    // Fixed stars make the board feel lively without distracting motion.
    for (let i = 0; i < 38; i++) {
      const x = (i * 193 + 31) % WIDTH, y = (i * 127 + 21) % HEIGHT;
      ctx.fillStyle = i % 4 === 0 ? '#ffffff80' : '#ffffff35';
      ctx.fillRect(x, y, i % 5 === 0 ? 3 : 2, i % 5 === 0 ? 3 : 2);
    }
    ctx.fillStyle = '#ffffff10'; ctx.beginPath(); ctx.arc(96, 512, 96, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff0a'; ctx.beginPath(); ctx.arc(755, 54, 140, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff75'; ctx.font = 'bold 10px sans-serif'; ctx.letterSpacing = '3px';
    ctx.fillText('✦  ' + palette.name.toUpperCase() + '  ·  LEVEL ' + String(game.level).padStart(2, '0') + '  ✦', WIDTH / 2, 48);
    ctx.letterSpacing = '0px';
    for (const brick of game.bricks) {
      if (!brick.alive) continue;
      rounded(ctx, brick.x, brick.y + 4, brick.width, brick.height, 12, '#00000020');
      rounded(ctx, brick.x, brick.y, brick.width, brick.height, 12, palette.tiles[brick.variant]);
      ctx.fillStyle = '#ffffff55'; ctx.fillRect(brick.x + 12, brick.y + 5, 12, 2);
      puppy(ctx, brick.x + brick.width / 2, brick.y + 24, brick.variant, game.category);
      if (brick.bonus) { ctx.fillStyle = '#604575'; ctx.font = 'bold 12px sans-serif'; ctx.fillText({ multi: 'M', boom: '✷', reverse: '↶' }[brick.bonus], brick.x + 68, brick.y + 14); }
    }
    for (const p of game.particles) {
      const radius = 8 + p.age * 65;
      ctx.globalAlpha = Math.max(0, 1 - p.age / .55);
      for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3;
        ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x + Math.cos(angle) * radius, p.y + Math.sin(angle) * radius, 3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    rounded(ctx, game.paddle.x - game.paddle.width / 2, PADDLE_Y + 4, game.paddle.width, 16, 8, '#d77c9d55');
    rounded(ctx, game.paddle.x - game.paddle.width / 2, PADDLE_Y, game.paddle.width, 14, 7, game.reverseRemaining > 0 ? '#b7a3ff' : '#f2a0bc');
    rounded(ctx, game.paddle.x - game.paddle.width / 2 + 12, PADDLE_Y + 3, game.paddle.width - 24, 3, 2, '#ffd9e7');
    if (game.reverseRemaining > 0) {
      ctx.fillStyle = '#e9dfff'; ctx.font = 'bold 12px sans-serif'; ctx.fillText('↶ REVERSE REBOUNDS', WIDTH / 2, PADDLE_Y - 22);
    }
    for (const ball of game.balls) {
      ctx.save(); ctx.shadowBlur = ball.explosive ? 22 : 14; ctx.shadowColor = ball.explosive ? '#ffc482' : '#ffffff';
      ctx.fillStyle = ball.explosive ? '#ffc482' : '#fffafc'; ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
  }

  function mount(doc, win) {
    const $ = id => doc.getElementById(id);
    const canvas = $('game'), ctx = canvas.getContext('2d');
    let audio = null, soundOn = false, previous = 0, lastSound = 0;
    const keys = new Set();
    function sound(kind) {
      if (!soundOn || !audio) return;
      const now = audio.currentTime;
      if (kind === 'bounce' && now - lastSound < .06) return;
      lastSound = now;
      const frequencies = { bounce: 660, pop: 880, multi: 1100, power: 740, reverse: 520, boom: 260, win: 1050, lose: 320 };
      if (!frequencies[kind]) return;
      const oscillator = audio.createOscillator(), gain = audio.createGain();
      oscillator.type = 'sine'; oscillator.frequency.setValueAtTime(frequencies[kind], now);
      oscillator.frequency.exponentialRampToValueAtTime(frequencies[kind] * (kind === 'boom' ? .5 : 1.3), now + .13);
      gain.gain.setValueAtTime(.0001, now); gain.gain.exponentialRampToValueAtTime(.08, now + .01); gain.gain.exponentialRampToValueAtTime(.0001, now + .3);
      oscillator.connect(gain); gain.connect(audio.destination); oscillator.start(now); oscillator.stop(now + .31);
    }
    const game = new Game('sunny', kind => { sound(kind); });
    const messages = {
      ready: ['LET’S PLAY', 'Puppy party<br>incoming!', 'A whole sky of playful pups is waiting for you.', "Let's play"],
      paused: ['TAKE YOUR TIME', 'Paws for a<br>little break.', 'Your puppy pals will be right here.', 'Keep playing'],
      won: ['PAW-SOME!', 'You did it!', 'All three levels cleared. You are a pop star!', 'Play again'],
      lost: ['NICE TRY', 'That was<br>pup-tastic!', 'Give those playful pups another go.', 'Try again']
    };
    function sync() {
      $('score').textContent = String(game.score).padStart(5, '0');
      $('lives').textContent = '♥ '.repeat(game.lives).trim() || '—';
      $('lives').setAttribute('aria-label', game.lives + ' lives');
      $('level-label').textContent = 'LEVEL ' + String(game.level).padStart(2, '0') + ' · ' + CATEGORIES[game.category].name.toUpperCase();
      const overlay = $('overlay');
      overlay.hidden = game.phase === 'playing';
      $('pause').disabled = game.phase !== 'playing' && game.phase !== 'paused';
      $('pause').textContent = game.phase === 'paused' ? 'Resume' : 'Pause';
      if (!overlay.hidden) {
        const message = messages[game.phase];
        $('overlay-kicker').textContent = message[0]; $('overlay-title').innerHTML = message[1];
        $('overlay-copy').textContent = game.phase === 'ready' && game.level > 1 ? 'Level ' + game.level + ' is ready. Let’s keep popping!' : message[2];
        $('play').innerHTML = message[3] + ' <span>→</span>';
      }
      $('game-status').textContent = game.phase === 'playing' && game.reverseRemaining > 0 ? '↶ Reverse rebounds active!' : { ready: 'Ready when you are!', playing: 'You’ve got this!', paused: 'Game paused', won: 'All levels complete!', lost: 'Game over' }[game.phase];
      doc.querySelectorAll('[data-category]').forEach(button => {
        const active = button.dataset.category === game.category;
        button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active));
      });
    }
    game.emit = kind => { sound(kind); if (['change', 'pop', 'life', 'level', 'win', 'lose', 'multi', 'power', 'reverse', 'boom'].includes(kind)) sync(); };
    function start() { game.toggle(); sync(); if (game.phase === 'playing') canvas.focus({ preventScroll: true }); }
    $('play').addEventListener('click', start);
    $('pause').addEventListener('click', () => { if (game.phase === 'playing' || game.phase === 'paused') start(); });
    $('restart').addEventListener('click', () => { keys.clear(); game.reset(); sync(); });
    doc.querySelectorAll('[data-category]').forEach(button => button.addEventListener('click', () => { keys.clear(); game.reset(button.dataset.category); sync(); }));
    $('sound').addEventListener('click', () => {
      const AudioContext = win.AudioContext || win.webkitAudioContext;
      if (!AudioContext) { $('sound').setAttribute('aria-label', 'Sound unavailable in this browser'); $('sound').querySelector('span').textContent = 'Sound unavailable'; return; }
      soundOn = !soundOn;
      if (soundOn) { audio = audio || new AudioContext(); if (audio.state === 'suspended') audio.resume().catch(() => {}); }
      $('sound').setAttribute('aria-pressed', String(soundOn)); $('sound').setAttribute('aria-label', soundOn ? 'Turn sound off' : 'Turn sound on');
      $('sound').querySelector('span').textContent = soundOn ? 'Sound on' : 'Sound off';
      if (soundOn) sound('pop');
    });
    function pointer(event) {
      const rect = canvas.getBoundingClientRect();
      game.movePaddle((event.clientX - rect.left) * WIDTH / rect.width);
    }
    canvas.addEventListener('pointerdown', event => { pointer(event); canvas.setPointerCapture(event.pointerId); canvas.focus({ preventScroll: true }); });
    canvas.addEventListener('pointermove', event => { if (event.pointerType === 'mouse' || canvas.hasPointerCapture(event.pointerId)) pointer(event); });
    doc.addEventListener('keydown', event => {
      const isControl = ['ArrowLeft', 'ArrowRight', 'a', 'A', 'd', 'D', ' '].includes(event.key);
      const onGame = event.target === canvas || event.target === doc.body;
      const onButton = event.target.closest && event.target.closest('button');
      if (!isControl || (!onGame && (event.key === ' ' || !onButton || event.altKey || event.ctrlKey || event.metaKey))) return;
      event.preventDefault();
      if (event.key === ' ' && !event.repeat) start();
      else keys.add(event.key.toLowerCase());
    });
    doc.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
    win.addEventListener('blur', () => { keys.clear(); if (game.phase === 'playing') { game.phase = 'paused'; sync(); } });
    doc.addEventListener('visibilitychange', () => { if (doc.hidden && game.phase === 'playing') { game.phase = 'paused'; sync(); } });
    function frame(time) {
      const dt = previous ? Math.min((time - previous) / 1000, .05) : 0;
      previous = time;
      if (game.phase === 'playing' || game.phase === 'ready') {
        const direction = (keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0);
        if (direction) game.movePaddle(game.paddle.x + direction * 500 * dt);
        game.step(dt);
      }
      draw(ctx, game, time);
      win.requestAnimationFrame(frame);
    }
    sync();
    win.requestAnimationFrame(frame);
    if ('serviceWorker' in win.navigator) {
      win.addEventListener('load', () => { win.navigator.serviceWorker.register('./sw.js').catch(() => {}); });
    }
  }
  return { Game, CATEGORIES, WIDTH, HEIGHT, PADDLE_Y, draw, mount };
});
