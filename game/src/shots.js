// The screenshot scenes behind ?shot=cover|goal|play|end. Each one plays the
// real rules forward from a fresh world, steered by a simple autopilot that
// plays both teams like a hurried Sunday-league side — chase the ball, dribble
// at the goal, shoot when close — so the frame is what a real match looks
// like and the same seed always gives the same frame. No scene is painted by
// hand: every pixel comes from the game itself.
import { STEP } from './config.js';
import { EVENT_FULL, EVENT_GOAL, PHASE_FULL } from './world.js';
import { attackGoal } from './players.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

const COVER_SECONDS = 24;
const PLAY_SECONDS = 40;
const GOAL_LIMIT_SECONDS = 180;
const END_LIMIT_SECONDS = 400;

/**
 * One autopilot decision for the human team: move the controlled player toward
 * the ball, and return whether to pass or shoot this step. The carrier
 * dribbles at the goal and shoots inside 240 px; a pressed carrier passes.
 */
export function autopilotMove(world, state) {
  const controlled = state.controlled;
  if (controlled === null) return { move: { x: 0, y: 0 }, sprint: false, pass: false, shoot: false };
  const ball = state.ball;
  const goal = attackGoal(0);
  const result = { move: { x: 0, y: 0 }, sprint: false, pass: false, shoot: false };
  if (ball.owner === controlled) {
    const distGoal = Math.hypot(goal.x - ball.x, goal.y - ball.y);
    if (distGoal < 220) {
      result.shoot = true;
      result.move = { x: Math.sign(goal.x - ball.x), y: Math.sign(goal.y - ball.y) * 0.3 };
      return result;
    }
    const dx = goal.x - controlled.x;
    const dy = goal.y - controlled.y;
    const d = Math.hypot(dx, dy) || 1;
    result.move = { x: dx / d, y: dy / d };
    result.sprint = distGoal > 320;
    return result;
  }
  // Chase the ball.
  const dx = ball.x - controlled.x;
  const dy = ball.y - controlled.y;
  const d = Math.hypot(dx, dy) || 1;
  result.move = { x: dx / d, y: dy / d };
  result.sprint = d > 200;
  return result;
}

function stepAutopilot(world, seconds, wantGoal) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const state = world.state;
    if (state.phase === PHASE_FULL) break;
    const decision = autopilotMove(world, state);
    const events = world.step(STEP, decision.move, decision.sprint, { pass: decision.pass, shoot: decision.shoot });
    if (wantGoal && events & EVENT_GOAL) return true;
    if (events & EVENT_FULL) break;
  }
  return false;
}

/**
 * A shooting drill, used only when a full match will not produce a goal:
 * put the Kancil striker 150 px from goal and let them shoot, then let the
 * real rules play the shot out. Every attempt is the real simulation — a
 * save, a post, or a goal — just from a shooting position.
 */
function shootingDrill(world) {
  const state = world.state;
  const goal = attackGoal(0);
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (state.phase === PHASE_FULL) return false;
    const striker = state.home.find((p) => p.role === 'FW');
    striker.x = goal.x + (goal.x > 640 ? -150 : 150);
    striker.y = 360 + ((attempt % 5) - 2) * 22;
    striker.vx = 0;
    striker.vy = 0;
    striker.facing = goal.x > 640 ? 0 : Math.PI;
    state.ball.owner = striker;
    const shot = world.step(STEP, { x: Math.sign(goal.x - striker.x), y: 0 }, false, { pass: false, shoot: true });
    if (shot & EVENT_GOAL) return true;
    for (let i = 0; i < 180; i += 1) {
      const events = world.step(STEP, { x: 0, y: 0 }, false, {});
      if (events & EVENT_GOAL) return true;
      if (state.phase === PHASE_FULL) return false;
    }
  }
  return false;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best result to show. `cover` and `play` are mid-match; `goal` runs
 * until somebody scores; `end` plays the whole match to full time.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'goal') {
    // Run until a goal, then a few steps into the celebration so the banner
    // and confetti are on screen.
    let scored = stepAutopilot(world, GOAL_LIMIT_SECONDS, true);
    if (!scored) {
      // A stubborn goalless match: start a fresh one for the drill.
      world.reset();
      scored = shootingDrill(world);
    }
    for (let i = 0; i < 12; i += 1) world.step(STEP, { x: 0, y: 0 }, false, {});
    return { screen: SCREEN_PLAY, best: world.state.score[0] + world.state.score[1] };
  }
  if (name === 'end') {
    stepAutopilot(world, END_LIMIT_SECONDS, false);
    // If the match somehow did not end, keep stepping one frame at a time.
    let guard = 0;
    while (world.state.phase !== PHASE_FULL && guard < 20000) {
      world.step(STEP, { x: 0, y: 0 }, false, {});
      guard += 1;
    }
    return { screen: SCREEN_OVER, best: world.state.score[0] + world.state.score[1] };
  }
  if (name === 'play') {
    stepAutopilot(world, PLAY_SECONDS, false);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // Cover: a settled mid-match frame, both teams spread, ball in play.
  stepAutopilot(world, COVER_SECONDS, false);
  return { screen: SCREEN_PLAY, best: 0 };
}
