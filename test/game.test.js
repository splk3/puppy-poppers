const test = require('node:test');
const assert = require('node:assert/strict');
const { Game, WIDTH, HEIGHT, PADDLE_Y, mount } = require('../game.js');

test('paddle is bounded, follows input before launch, and rebounds balls upwards', () => {
  const game = new Game();
  game.movePaddle(-100);
  assert.equal(game.paddle.x, game.paddle.width / 2 + 8);
  assert.equal(game.balls[0].x, game.paddle.x);
  game.movePaddle(WIDTH + 100);
  assert.equal(game.paddle.x, WIDTH - game.paddle.width / 2 - 8);
  game.toggle();
  const ball = game.balls[0];
  Object.assign(ball, { x: game.paddle.x + 20, y: PADDLE_Y - 9, vx: 0, vy: 300 });
  game.step(.02);
  assert.ok(ball.vy < 0);
  assert.ok(ball.vx > 0);
});

test('brick collisions rebound in the opposite direction from either side', () => {
  for (const direction of [-1, 1]) {
    const game = new Game();
    game.toggle();
    const brick = game.bricks[0];
    game.bricks = [brick, game.bricks[7]];
    const ball = game.balls[0];
    Object.assign(ball, { x: brick.x + 30, y: direction < 0 ? brick.y + brick.height + 9 : brick.y - 9, vx: 0, vy: direction * 300 });
    game.step(.015);
    assert.equal(brick.alive, false);
    assert.equal(Math.sign(ball.vy), -direction);
    assert.equal(game.score, 10);
  }
});

test('multiball survives a lost ball and only costs a life when all balls are lost', () => {
  const game = new Game();
  game.toggle();
  const ball = game.balls[0];
  game.pop(game.bricks.find(brick => brick.bonus === 'multi'), ball);
  assert.equal(game.balls.length, 2);
  Object.assign(ball, { y: HEIGHT + 20, vy: 100 });
  game.step(.01);
  assert.equal(game.balls.length, 1);
  assert.equal(game.lives, 3);
  Object.assign(game.balls[0], { y: HEIGHT + 20, vy: 100 });
  game.step(.01);
  assert.equal(game.lives, 2);
  assert.equal(game.phase, 'ready');
});

test('explosive bonus clears nearby bricks on the next hit only', () => {
  const game = new Game();
  const ball = game.balls[0];
  game.pop(game.bricks.find(brick => brick.bonus === 'boom'), ball);
  assert.equal(ball.explosive, true);
  const target = game.bricks[0];
  game.hitBrick(target, ball, target.x + 20, target.y - 9);
  assert.equal(ball.explosive, false);
  assert.equal(target.alive, false);
  assert.equal(game.bricks[1].alive, false);
  assert.equal(game.bricks[7].alive, true);
});

test('reverse bonus temporarily flips paddle rebound direction without reversing controls', () => {
  const game = new Game();
  game.toggle();
  const ball = game.balls[0];
  game.pop(game.bricks.find(brick => brick.bonus === 'reverse'), ball);
  assert.equal(game.reverseRemaining, 10);
  game.movePaddle(500);
  assert.equal(game.paddle.x, 500);
  Object.assign(ball, { x: 520, y: PADDLE_Y - 9, vx: 0, vy: 300 });
  game.step(.02);
  assert.ok(ball.vx < 0);
  assert.ok(ball.vy < 0);
  game.reverseRemaining = .01;
  game.step(.02);
  assert.equal(game.reverseRemaining, 0);
  Object.assign(ball, { x: 520, y: PADDLE_Y - 9, vx: 0, vy: 300 });
  game.step(.02);
  assert.ok(ball.vx > 0);
});

test('clearing boards advances levels, wins the game, and restart resets category and score', () => {
  const game = new Game();
  for (let level = 1; level <= 3; level++) {
    game.toggle();
    for (const brick of game.bricks) brick.alive = false;
    game.step(.01);
    assert.equal(game.phase, level === 3 ? 'won' : 'ready');
  }
  game.score = 123;
  game.reset('cosmic');
  assert.equal(game.category, 'cosmic');
  assert.equal(game.level, 1);
  assert.equal(game.score, 0);
  assert.equal(game.lives, 3);
  assert.equal(game.phase, 'ready');
});

test('pause freezes play and losing the last life ends the game', () => {
  const game = new Game();
  game.toggle();
  game.toggle();
  const y = game.balls[0].y;
  game.step(.05);
  assert.equal(game.balls[0].y, y);
  game.toggle();
  game.lives = 1;
  Object.assign(game.balls[0], { y: HEIGHT + 20, vy: 100 });
  game.step(.01);
  assert.equal(game.phase, 'lost');
  assert.equal(game.lives, 0);
  game.toggle();
  assert.equal(game.phase, 'playing');
  assert.equal(game.lives, 3);
});

test('mounted controls move a ready serve and pause or resume with the button', () => {
  const listeners = new Map();
  const element = id => ({
    id,
    addEventListener(type, handler) { listeners.set(id + ':' + type, handler); },
    setAttribute() {},
    focus() {},
    classList: { toggle() {} }
  });
  const elements = Object.fromEntries([
    'game', 'score', 'lives', 'level-label', 'overlay', 'overlay-kicker',
    'overlay-title', 'overlay-copy', 'play', 'pause', 'game-status', 'restart', 'sound'
  ].map(id => [id, element(id)]));
  const positions = {};
  let canvasFocuses = 0;
  const ctx = new Proxy({}, {
    get(target, key) {
      if (key === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (key === 'roundRect') return (x, y) => { if (y === PADDLE_Y) positions.paddle = x; };
      if (key === 'arc') return (x, y, radius) => { if (radius === 8) positions.ball = { x, y }; };
      return target[key] || (() => {});
    }
  });
  elements.game.getContext = () => ctx;
  elements.game.focus = () => { canvasFocuses++; };
  const doc = {
    body: {},
    getElementById: id => elements[id],
    querySelectorAll: () => [],
    addEventListener: (type, handler) => listeners.set('document:' + type, handler)
  };
  let frame;
  const win = {
    navigator: {},
    addEventListener() {},
    requestAnimationFrame: callback => { frame = callback; }
  };
  mount(doc, win);
  assert.equal(elements.pause.disabled, true);
  frame(100);
  const initialPaddle = positions.paddle;
  const initialY = positions.ball.y;
  listeners.get('document:keydown')({ key: 'ArrowRight', target: doc.body, preventDefault() {} });
  frame(150);
  assert.ok(positions.paddle > initialPaddle);
  assert.equal(positions.ball.x, positions.paddle + 58);
  assert.equal(positions.ball.y, initialY);
  listeners.get('document:keyup')({ key: 'ArrowRight' });
  listeners.get('play:click')();
  assert.equal(elements.pause.disabled, false);
  assert.equal(elements.pause.textContent, 'Pause');
  listeners.get('pause:click')();
  assert.equal(elements.pause.textContent, 'Resume');
  assert.equal(elements.overlay.hidden, false);
  const pausedBall = { ...positions.ball };
  frame(200);
  assert.deepEqual(positions.ball, pausedBall);
  listeners.get('pause:click')();
  assert.equal(elements.pause.textContent, 'Pause');
  assert.equal(elements.overlay.hidden, true);
  assert.equal(canvasFocuses, 2);
  frame(250);
  assert.notEqual(positions.ball.y, pausedBall.y);
  const beforeButtonMove = positions.paddle;
  const buttonTarget = { closest: selector => selector === 'button' ? elements.sound : null };
  let prevented = false;
  listeners.get('document:keydown')({ key: 'd', target: buttonTarget, preventDefault() { prevented = true; } });
  frame(300);
  assert.ok(prevented);
  assert.ok(positions.paddle > beforeButtonMove);
  listeners.get('document:keyup')({ key: 'd' });
  prevented = false;
  listeners.get('document:keydown')({ key: ' ', target: buttonTarget, preventDefault() { prevented = true; } });
  assert.equal(prevented, false);
  assert.equal(elements.overlay.hidden, true);
  listeners.get('document:keydown')({ key: 'a', target: buttonTarget, ctrlKey: true, preventDefault() { prevented = true; } });
  assert.equal(prevented, false);
  const inputTarget = { closest: () => null };
  listeners.get('document:keydown')({ key: 'a', target: inputTarget, preventDefault() { prevented = true; } });
  assert.equal(prevented, false);
  listeners.get('restart:click')();
  assert.equal(elements.pause.disabled, true);
});
