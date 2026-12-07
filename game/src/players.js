// The players: who they are, how they move, how tired they get, and how the
// computer plays them. No drawing and no match clock here — that is world.js.
// A player is a plain object; the module below builds a team and steers it.
import { FORMATION, GOAL, PITCH, PLAYER, TEAMS } from './config.js';

const NAMES = {
  KAN: ['Raka', 'Bimo', 'Dimas', 'Fajar', 'Ilham'],
  HAR: ['Arka', 'Bagas', 'Cakra', 'Dewa', 'Eko'],
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Build one team of five, placed on its half of the pitch. */
export function createTeam(teamId, random) {
  const team = TEAMS[teamId];
  const names = NAMES[team.short];
  const players = [];
  for (let i = 0; i < FORMATION.length; i += 1) {
    const slot = FORMATION[i];
    // Team 0 starts on the left and attacks right; team 1 mirrors it.
    const fx = team.attackRight ? slot.x : 1 - slot.x;
    const x = PITCH.x + fx * PITCH.width;
    const y = PITCH.y + slot.y * PITCH.height;
    players.push({
      team: teamId,
      index: i,
      role: slot.role,
      number: i + 1,
      name: names[i],
      x,
      y,
      homeX: x,
      homeY: y,
      vx: 0,
      vy: 0,
      facing: team.attackRight ? 0 : Math.PI,
      stamina: 100,
      sprinting: false,
      tackleTimer: 0,
      celebrate: 0,
      tired: false,
    });
  }
  return players;
}

/** Put both teams back on their marks for a kick-off. `kickingTeam` takes the ball. */
export function resetPositions(home, away, kickingTeam, ball) {
  for (const player of [...home, ...away]) {
    player.x = player.homeX;
    player.y = player.homeY;
    player.vx = 0;
    player.vy = 0;
    player.celebrate = 0;
    player.tackleTimer = 0;
  }
  const kickers = kickingTeam === 0 ? home : away;
  const striker = kickers.find((p) => p.role === 'FW');
  const mid = kickers.find((p) => p.role === 'MF');
  striker.x = 640;
  striker.y = 360;
  mid.x = 640;
  mid.y = 392;
  ball.x = 640;
  ball.y = 360;
  ball.vx = 0;
  ball.vy = 0;
}

/** Move one player toward a target point at up to `speed`, with acceleration. */
export function steerToward(player, tx, ty, speed, dt) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) {
    player.vx *= 0.8;
    player.vy *= 0.8;
    return;
  }
  const wantX = (dx / dist) * speed;
  const wantY = (dy / dist) * speed;
  player.vx += clamp(wantX - player.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
  player.vy += clamp(wantY - player.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
  player.facing = Math.atan2(player.vy, player.vx);
}

/** Drive one player from a raw move vector (the human's keys), with stamina. */
export function drivePlayer(player, move, sprint, hasBall, dt) {
  const tired = player.stamina < 15;
  const wantSprint = sprint && !tired && (move.x !== 0 || move.y !== 0);
  player.sprinting = wantSprint;
  if (wantSprint) player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
  else player.stamina = Math.min(100, player.stamina + PLAYER.staminaRegen * dt);
  player.tired = tired;
  const base = hasBall ? PLAYER.dribbleSpeed : PLAYER.walkSpeed;
  const speed = wantSprint ? PLAYER.sprintSpeed : base;
  const staminaFactor = 0.78 + 0.22 * (player.stamina / 100);
  const wantX = move.x * speed * staminaFactor;
  const wantY = move.y * speed * staminaFactor;
  player.vx += clamp(wantX - player.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
  player.vy += clamp(wantY - player.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
  if (move.x !== 0 || move.y !== 0) player.facing = Math.atan2(move.y, move.x);
}

/** Integrate a player's velocity, keeping them inside the pitch (keepers stay near goal). */
export function integratePlayer(player, dt) {
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  const margin = PLAYER.radius + 2;
  if (player.role === 'GK') {
    const team = TEAMS[player.team];
    const goalX = team.attackRight ? PITCH.x + margin : PITCH.x + PITCH.width - margin;
    player.x = clamp(player.x, Math.min(goalX, PITCH.x + 150), Math.max(goalX, PITCH.x + PITCH.width - 150));
    player.x = clamp(player.x, PITCH.x + margin, PITCH.x + PITCH.width - margin);
  } else {
    player.x = clamp(player.x, PITCH.x + margin, PITCH.x + PITCH.width - margin);
  }
  player.y = clamp(player.y, PITCH.y + margin, PITCH.y + PITCH.height - margin);
  if (player.tackleTimer > 0) player.tackleTimer -= dt;
  if (player.celebrate > 0) player.celebrate -= dt;
}

/** The nearest player of `team` to a point. */
export function nearestTo(team, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const player of team) {
    const d = distance(player, { x, y });
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  return best;
}

/** The nearest outfield (non-keeper) player of `team` to a point. */
export function nearestOutfieldTo(team, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const player of team) {
    if (player.role === 'GK') continue;
    const d = distance(player, { x, y });
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  return best;
}

/**
 * Steer one computer-controlled team for a step. `context` carries the ball,
 * the other team, who owns the ball and the goal each side attacks. The AI has
 * three jobs: press the carrier when defending, support the carrier when
 * attacking, and keep the keeper between the ball and the goal.
 */
export function steerTeam(team, context, dt) {
  const { ball, opponents, ballOwner, skip } = context;
  const myTeam = TEAMS[team[0].team];
  const attackX = myTeam.attackRight ? PITCH.x + PITCH.width : PITCH.x;
  const ownGoalX = myTeam.attackRight ? PITCH.x : PITCH.x + PITCH.width;
  const weHaveBall = ballOwner !== null && ballOwner.team === team[0].team;

  // Rank defenders by closeness to the ball for pressing.
  const byBall = [...team].sort((a, b) => distance(a, ball) - distance(b, ball));

  for (const player of team) {
    if (player === skip) continue;
    if (player.celebrate > 0) {
      player.vx *= 0.85;
      player.vy *= 0.85;
      continue;
    }
    if (player.role === 'GK') {
      // Stand on the goal line, tracking the ball — and dive for a fast ball
      // heading at the goal.
      const ballSpeed = Math.hypot(ball.vx, ball.vy);
      const headingAtGoal = myTeam.attackRight ? ball.vx < 0 : ball.vx > 0;
      const ballNear = ballOwner === null && ballSpeed > 260 && headingAtGoal && Math.abs(ball.x - ownGoalX) < 330 && Math.abs(ball.y - 360) < 200;
      if (ballOwner === null && ball.x > ownGoalX - 260 && ball.x < ownGoalX + 260 && Math.abs(ball.y - 360) < 190 && !ballNear) {
        steerToward(player, ball.x, ball.y, PLAYER.keeperSpeed, dt);
      } else if (ballNear) {
        steerToward(player, ball.x, ball.y, PLAYER.keeperSpeed * 1.25, dt);
      } else steerToward(player, ownGoalX + (myTeam.attackRight ? 26 : -26), 360 + (ball.y - 360) * 0.32, PLAYER.keeperSpeed, dt);
      continue;
    }
    if (weHaveBall) {
      if (ballOwner === player) {
        // The carrier dribbles at the goal, veering away from the nearest opponent.
        const presser = nearestTo(opponents, player.x, player.y);
        let tx = attackX;
        let ty = 360;
        if (presser !== null && distance(presser, player) < 90) {
          ty = player.y + (player.y < 360 ? -70 : 70);
          if (Math.abs(player.y - 360) > 130) ty = 360;
        }
        const speed = PLAYER.dribbleSpeed * (0.78 + 0.22 * (player.stamina / 100));
        steerToward(player, tx, ty, speed, dt);
      } else {
        // Support: drift into space ahead of the ball, holding the team's shape.
        const ahead = ballOwner.x + (myTeam.attackRight ? 130 : -130);
        const tx = clamp(player.homeX * 0.45 + ahead * 0.55, PITCH.x + 30, PITCH.x + PITCH.width - 30);
        const ty = clamp(player.homeY + (ball.y - player.homeY) * 0.3, PITCH.y + 30, PITCH.y + PITCH.height - 30);
        steerToward(player, tx, ty, PLAYER.walkSpeed * 0.75, dt);
      }
    } else {
      // Defending: the two nearest press the carrier; the rest fall back goal-side.
      const pressRank = byBall.indexOf(player);
      if (ballOwner !== null && pressRank < 2) {
        const target = ballOwner;
        steerToward(player, target.x, target.y, PLAYER.walkSpeed * 1.04, dt);
      } else if (ballOwner === null) {
        // Loose ball: the nearest chases it, the rest hold shape.
        if (pressRank === 0) steerToward(player, ball.x, ball.y, PLAYER.walkSpeed * 1.05, dt);
        else steerToward(player, player.homeX, player.homeY, PLAYER.walkSpeed * 0.7, dt);
      } else {
        const goalSideX = ball.x + (ownGoalX - ball.x) * 0.35;
        steerToward(player, clamp(goalSideX, PITCH.x + 30, PITCH.x + PITCH.width - 30), player.homeY, PLAYER.walkSpeed * 0.8, dt);
      }
    }
    // Stamina still ticks for the computer: sprinting when chasing drains, resting restores.
    const chasing = Math.hypot(player.vx, player.vy) > PLAYER.walkSpeed * 0.95;
    if (chasing) player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * 0.5 * dt);
    else player.stamina = Math.min(100, player.stamina + PLAYER.staminaRegen * dt);
  }
}

/** Where the goal is that `teamId` attacks: x of the goal line and its centre y. */
export function attackGoal(teamId) {
  const team = TEAMS[teamId];
  return { x: team.attackRight ? PITCH.x + PITCH.width : PITCH.x, y: PITCH.y + PITCH.height / 2 };
}

export { GOAL };
