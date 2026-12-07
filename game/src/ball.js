// The ball: free physics, posts, goals and the bounce off the touchlines.
// The ball never leaves the pitch sideways: it bounces off the top and bottom
// lines (a small-sided game has no throw-ins), and crossing a goal line inside
// the mouth is a goal; outside the mouth it bounces off the back of the goal.
import { BALL, GOAL, PITCH } from './config.js';

export const BALL_FREE = 0;
export const BALL_OWNED = 1;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function createBall() {
  return { x: 640, y: 360, vx: 0, vy: 0, owner: null, spin: 0, lastTouch: null };
}

/** Put the ball at a player's feet, moving with them. */
export function attachBall(ball, player) {
  ball.owner = player;
  ball.x = player.x + Math.cos(player.facing) * 20;
  ball.y = player.y + Math.sin(player.facing) * 20;
  ball.vx = player.vx;
  ball.vy = player.vy;
}

/** Kick the ball free with a velocity. */
export function kickBall(ball, vx, vy, kicker) {
  ball.owner = null;
  const speed = Math.hypot(vx, vy);
  const capped = Math.min(speed, BALL.maxSpeed);
  const scale = speed > 0 ? capped / speed : 0;
  ball.vx = vx * scale;
  ball.vy = vy * scale;
  ball.lastTouch = kicker;
  ball.spin = vy * 0.002;
}

/**
 * Step a free ball. Returns 'goal-left' / 'goal-right' when it crosses a goal
 * line inside the mouth, 'post' when it clangs a post, or null.
 */
export function stepBall(ball, dt) {
  if (ball.owner !== null) return null;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.02;
  const damp = Math.exp(-BALL.friction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (Math.hypot(ball.vx, ball.vy) < BALL.stopSpeed) {
    ball.vx = 0;
    ball.vy = 0;
  }

  const top = PITCH.y + BALL.radius;
  const bottom = PITCH.y + PITCH.height - BALL.radius;
  if (ball.y < top) {
    ball.y = top;
    ball.vy = Math.abs(ball.vy) * 0.6;
  } else if (ball.y > bottom) {
    ball.y = bottom;
    ball.vy = -Math.abs(ball.vy) * 0.6;
  }

  const goalTop = PITCH.y + PITCH.height / 2 - GOAL.mouth / 2;
  const goalBottom = PITCH.y + PITCH.height / 2 + GOAL.mouth / 2;
  const leftLine = PITCH.x;
  const rightLine = PITCH.x + PITCH.width;
  const inMouth = ball.y > goalTop + BALL.radius && ball.y < goalBottom - BALL.radius;

  if (ball.x < leftLine - BALL.radius) {
    if (inMouth) return 'goal-left';
    // Behind the goal: bounce off the net's back wall.
    if (ball.x < leftLine - GOAL.depth) {
      ball.x = leftLine - GOAL.depth;
      ball.vx = Math.abs(ball.vx) * 0.5;
    }
  }
  if (ball.x > rightLine + BALL.radius) {
    if (inMouth) return 'goal-right';
    if (ball.x > rightLine + GOAL.depth) {
      ball.x = rightLine + GOAL.depth;
      ball.vx = -Math.abs(ball.vx) * 0.5;
    }
  }

  // The posts: small circles the ball bounces off.
  for (const post of [
    { x: leftLine, y: goalTop },
    { x: leftLine, y: goalBottom },
    { x: rightLine, y: goalTop },
    { x: rightLine, y: goalBottom },
  ]) {
    const dx = ball.x - post.x;
    const dy = ball.y - post.y;
    const dist = Math.hypot(dx, dy);
    const min = BALL.radius + GOAL.post;
    if (dist > 0 && dist < min) {
      const nx = dx / dist;
      const ny = dy / dist;
      ball.x = post.x + nx * min;
      ball.y = post.y + ny * min;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx -= 2 * dot * nx;
        ball.vy -= 2 * dot * ny;
        ball.vx *= 0.75;
        ball.vy *= 0.75;
        return 'post';
      }
    }
  }
  return null;
}

/** Is the ball loose and slow enough for a player to trap it? */
export function ballIsTrappable(ball) {
  return ball.owner === null && Math.hypot(ball.vx, ball.vy) < 420;
}

export { clamp };
