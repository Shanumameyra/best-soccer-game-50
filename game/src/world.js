// The match: the clock, the score, kick-offs, goals, passing, shooting,
// tackling and possession. No drawing here — render.js paints this state.
// step() advances one fixed step and returns what happened as bit flags, so
// the caller can play sounds and banners without the world knowing about them.
import { BALL, CLOCK_RATE, GOAL, HALF_SECONDS, PITCH, PLAYER, STEP, TEAMS } from './config.js';
import { attachBall, ballIsTrappable, kickBall, stepBall } from './ball.js';
import { attackGoal, createTeam, drivePlayer, integratePlayer, nearestOutfieldTo, nearestTo, resetPositions, steerTeam } from './players.js';

export const EVENT_GOAL = 1;
export const EVENT_KICK = 2;
export const EVENT_PASS = 4;
export const EVENT_TACKLE = 8;
export const EVENT_POST = 16;
export const EVENT_HALF = 32;
export const EVENT_FULL = 64;
export const EVENT_SAVE = 128;

export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_HALF = 'half';
export const PHASE_FULL = 'full';

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Pick the best pass target: ahead of the carrier, in the aim direction, and open. */
export function choosePassTarget(carrier, team, aim) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of team) {
    if (mate === carrier || mate.role === 'GK') continue;
    const dx = mate.x - carrier.x;
    const dy = mate.y - carrier.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 30 || dist > 620) continue;
    const dirX = dist > 0 ? dx / dist : 0;
    const dirY = dist > 0 ? dy / dist : 0;
    const align = dirX * aim.x + dirY * aim.y;
    const forward = mate.x - carrier.x;
    const score = align * 2.2 + (forward * (TEAMS[carrier.team].attackRight ? 1 : -1)) / 420 + (620 - dist) / 620;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

export function createWorld(random) {
  const home = createTeam(0, random);
  const away = createTeam(1, random);
  const ball = { x: 640, y: 360, vx: 0, vy: 0, owner: null, spin: 0, lastTouch: null };
  const state = {
    home,
    away,
    ball,
    score: [0, 0],
    scorers: [],
    elapsed: 0,
    half: 1,
    phase: PHASE_PLAY,
    phaseTimer: 0,
    controlled: home.find((p) => p.role === 'FW'),
    goalFlash: 0,
    goalTeam: -1,
    excitement: 0.25,
    particles: [],
    shake: 0,
    kickoffTeam: 0,
    best: 0,
  };

  function kickoff(team) {
    state.kickoffTeam = team;
    resetPositions(home, away, team, ball);
    const kickers = team === 0 ? home : away;
    const striker = kickers.find((p) => p.role === 'FW');
    ball.owner = striker;
    attachBall(ball, striker);
    state.controlled = team === 0 ? striker : home.find((p) => p.role === 'FW');
    state.phase = PHASE_PLAY;
    state.phaseTimer = 0;
  }

  function reset() {
    TEAMS[0].attackRight = true;
    TEAMS[1].attackRight = false;
    // Rebuild the teams in place so every reference to `home` / `away` stays valid.
    home.length = 0;
    home.push(...createTeam(0, random));
    away.length = 0;
    away.push(...createTeam(1, random));
    state.score = [0, 0];
    state.scorers = [];
    state.elapsed = 0;
    state.half = 1;
    state.goalFlash = 0;
    state.goalTeam = -1;
    state.excitement = 0.25;
    state.particles = [];
    state.shake = 0;
    kickoff(0);
  }

  function spawnConfetti(x, y, teamId) {
    const colors = teamId === 0 ? ['#16a34a', '#f8fafc', '#facc15'] : ['#ea580c', '#f8fafc', '#facc15'];
    for (let i = 0; i < 90; i += 1) {
      const angle = random() * Math.PI * 2;
      const speed = 120 + random() * 380;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 120,
        life: 1.1 + random() * 0.9,
        maxLife: 2,
        color: colors[i % colors.length],
        size: 3 + random() * 4,
      });
    }
  }

  function onGoal(scoringTeam) {
    state.score[scoringTeam] += 1;
    const toucher = ball.lastTouch;
    // An own goal: the last touch came from the conceding side.
    const ownGoal = toucher !== null && toucher.team !== scoringTeam;
    state.scorers.push({
      team: scoringTeam,
      name: toucher !== null ? toucher.name + (ownGoal ? ' (OG)' : '') : '—',
      minute: matchMinute(),
    });
    state.goalTeam = scoringTeam;
    state.goalFlash = 2.6;
    state.excitement = 1;
    state.shake = 0.85;
    state.phase = PHASE_GOAL;
    state.phaseTimer = 2.6;
    const goal = attackGoal(scoringTeam);
    spawnConfetti(goal.x, goal.y, scoringTeam);
    for (const player of scoringTeam === 0 ? home : away) player.celebrate = 2.4;
    return EVENT_GOAL;
  }

  function matchMinute() {
    return Math.min(90, Math.floor(state.elapsed * CLOCK_RATE) + 1);
  }

  function clockText() {
    const total = state.elapsed * CLOCK_RATE;
    const minutes = Math.floor(total);
    const seconds = Math.floor((total - minutes) * 60);
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  /** The human's pass: to the best team-mate in the aim direction. */
  function doPass() {
    const carrier = ball.owner;
    if (carrier === null || carrier.team !== 0 || state.phase !== PHASE_PLAY) return 0;
    const aim = { x: Math.cos(carrier.facing), y: Math.sin(carrier.facing) };
    const target = choosePassTarget(carrier, home, aim);
    if (target === null) return 0;
    const dx = target.x - ball.x;
    const dy = target.y - ball.y;
    const dist = Math.hypot(dx, dy);
    const lead = 0.25;
    const tx = target.x + target.vx * lead;
    const ty = target.y + target.vy * lead;
    const ddx = tx - ball.x;
    const ddy = ty - ball.y;
    const d = Math.hypot(ddx, ddy) || 1;
    kickBall(ball, (ddx / d) * PLAYER.passSpeed, (ddy / d) * PLAYER.passSpeed, carrier);
    state.passTarget = target;
    void dist;
    return EVENT_PASS;
  }

  /** The human's shot: at the goal the team attacks, with a little aim from movement. */
  function doShoot(aimBias) {
    const carrier = ball.owner;
    if (carrier === null || carrier.team !== 0 || state.phase !== PHASE_PLAY) return 0;
    const goal = attackGoal(0);
    const spread = clamp((Math.abs(goal.x - ball.x) / 700 - 0.35) * 60, -44, 44);
    const targetY = goal.y + spread * (aimBias !== 0 ? aimBias : 1) * (random() > 0.5 ? 1 : -1) * 0.6;
    const dx = goal.x - ball.x;
    const dy = targetY - ball.y;
    const d = Math.hypot(dx, dy) || 1;
    kickBall(ball, (dx / d) * PLAYER.shootSpeed, (dy / d) * PLAYER.shootSpeed, carrier);
    return EVENT_KICK;
  }

  /** The keeper's save: a fast ball close to the keeper is parried away. */
  function keeperSave() {
    if (ball.owner !== null) return 0;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed < 320) return 0;
    for (const keeper of [home[0], away[0]]) {
      const team = TEAMS[keeper.team];
      const goalX = team.attackRight ? PITCH.x : PITCH.x + PITCH.width;
      const headingAtGoal = team.attackRight ? ball.vx < 0 : ball.vx > 0;
      if (!headingAtGoal) continue;
      if (Math.abs(ball.x - goalX) > 110) continue;
      if (distance(keeper, ball) < 32) {
        const awayDir = team.attackRight ? 1 : -1;
        const up = ball.y < 360 ? -1 : 1;
        kickBall(ball, awayDir * (300 + random() * 160), up * (140 + random() * 160), keeper);
        return EVENT_SAVE;
      }
    }
    return 0;
  }

  function trapAndTackle() {
    let events = 0;
    // Trapping: the nearest player of either team takes a slow loose ball.
    if (ball.owner === null && ballIsTrappable(ball)) {
      const candidates = [...home, ...away];
      let best = null;
      let bestDist = Infinity;
      for (const player of candidates) {
        const d = distance(player, ball);
        if (d < bestDist) {
          bestDist = d;
          best = player;
        }
      }
      if (best !== null && bestDist < PLAYER.controlRadius) {
        ball.owner = best;
        ball.lastTouch = best;
        attachBall(ball, best);
        if (best.team === 0 && best.role !== 'GK') state.controlled = best;
      }
    }
    // Tackling: a defender close to the carrier, off cooldown, knocks it loose.
    const carrier = ball.owner;
    if (carrier !== null) {
      const defenders = carrier.team === 0 ? away : home;
      for (const defender of defenders) {
        if (defender.tackleTimer > 0) continue;
        if (distance(defender, carrier) < PLAYER.tackleRange) {
          defender.tackleTimer = PLAYER.tackleCooldown;
          const angle = Math.atan2(carrier.y - defender.y, carrier.x - defender.x) + (random() - 0.5) * 0.9;
          kickBall(ball, Math.cos(angle) * 300, Math.sin(angle) * 300, defender);
          events |= EVENT_TACKLE;
          break;
        }
      }
    }
    return events;
  }

  function aiDecisions() {
    // The computer carrier passes when pressed, shoots when close.
    const carrier = ball.owner;
    if (carrier !== null && carrier.team === 1 && state.phase === PHASE_PLAY) {
      const goal = attackGoal(1);
      const distGoal = Math.hypot(goal.x - ball.x, goal.y - ball.y);
      const presser = nearestTo(home, carrier.x, carrier.y);
      if (distGoal < 230 && (presser === null || distance(presser, carrier) > 42)) {
        const targetY = goal.y + (random() - 0.5) * 70;
        const dx = goal.x - ball.x;
        const dy = targetY - ball.y;
        const d = Math.hypot(dx, dy) || 1;
        kickBall(ball, (dx / d) * PLAYER.shootSpeed, (dy / d) * PLAYER.shootSpeed, carrier);
        return EVENT_KICK;
      }
      if (presser !== null && distance(presser, carrier) < 55 && random() < 0.06) {
        const team = away;
        const aim = { x: Math.cos(carrier.facing), y: Math.sin(carrier.facing) };
        const target = choosePassTarget(carrier, team, aim);
        if (target !== null) {
          const dx = target.x - ball.x;
          const dy = target.y - ball.y;
          const d = Math.hypot(dx, dy) || 1;
          kickBall(ball, (dx / d) * PLAYER.passSpeed, (dy / d) * PLAYER.passSpeed, carrier);
          return EVENT_PASS;
        }
      }
    }
    return 0;
  }

  function step(dt, move, sprint, actions) {
    let events = 0;
    if (state.phase === PHASE_FULL) {
      // The match is over: only the crowd settles.
      state.excitement = Math.max(0.25, state.excitement - 0.1 * dt);
      updateParticles(dt);
      return 0;
    }
    if (state.phase === PHASE_GOAL) {
      state.phaseTimer -= dt;
      state.goalFlash = Math.max(0, state.goalFlash - dt);
      for (const player of [...state.home, ...state.away]) integratePlayer(player, dt);
      updateParticles(dt);
      if (state.phaseTimer <= 0) {
        kickoff(state.goalTeam === 0 ? 1 : 0);
      }
      state.elapsed += dt * 0.2;
      return events;
    }
    if (state.phase === PHASE_HALF) {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.half = 2;
        // Second half: teams swap ends.
        TEAMS[0].attackRight = false;
        TEAMS[1].attackRight = true;
        for (const team of [home, away]) {
          for (const player of team) {
            player.homeX = PITCH.x + (PITCH.x + PITCH.width - player.homeX);
            player.facing = Math.PI - player.facing;
          }
        }
        kickoff(1);
      }
      return events;
    }

    state.elapsed += dt;
    state.excitement = Math.max(0.25, state.excitement - 0.12 * dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 1.4);

    // The clock ends a half, then the match.
    if (state.half === 1 && state.elapsed >= HALF_SECONDS) {
      state.phase = PHASE_HALF;
      state.phaseTimer = 4;
      return EVENT_HALF;
    }
    if (state.half === 2 && state.elapsed >= HALF_SECONDS * 2) {
      state.phase = PHASE_FULL;
      state.phaseTimer = 0;
      return EVENT_FULL;
    }

    // Human control: the controlled player, or the carrier when we have the ball.
    if (ball.owner !== null && ball.owner.team === 0 && ball.owner.role !== 'GK') {
      state.controlled = ball.owner;
    }
    const controlled = state.controlled;
    if (controlled !== null) {
      const hasBall = ball.owner === controlled;
      drivePlayer(controlled, move, sprint, hasBall, dt);
      if (actions.pass) events |= doPass();
      if (actions.shoot) events |= doShoot(move.y !== 0 ? Math.sign(move.y) : 0);
    }

    // The computer team always plays; the human's team-mates support, but the
    // AI never steers the player the human controls.
    steerTeam(away, { ball, opponents: home, ballOwner: ball.owner, random }, dt);
    steerTeam(home, { ball, opponents: away, ballOwner: ball.owner, random, skip: controlled }, dt);

    events |= aiDecisions();

    for (const player of [...home, ...away]) integratePlayer(player, dt);

    // The ball follows its owner, or flies free.
    if (ball.owner !== null) attachBall(ball, ball.owner);
    else {
      const result = stepBall(ball, dt);
      // Which goal was breached depends on who attacks which end this half:
      // the left goal is KAN's own goal while KAN attacks right, HAR's after
      // the teams swap ends at half-time.
      const leftScores = TEAMS[0].attackRight ? 1 : 0;
      if (result === 'goal-left') events |= onGoal(leftScores);
      else if (result === 'goal-right') events |= onGoal(1 - leftScores);
      else if (result === 'post') events |= EVENT_POST;
      else events |= keeperSave();
    }

    events |= trapAndTackle();

    // A save: the keeper touched a fast ball inside the box.
    if (ball.owner !== null && ball.owner.role === 'GK' && Math.hypot(ball.vx, ball.vy) > 300) {
      events |= EVENT_SAVE;
    }

    // Switch control to the nearest outfield player when the ball is loose.
    if (ball.owner === null) {
      const next = nearestOutfieldTo(home, ball.x, ball.y);
      if (next !== null) state.controlled = next;
    }

    updateParticles(dt);
    return events;
  }

  function updateParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 300 * dt;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
  }

  reset();
  return {
    state,
    reset,
    step,
    kickoff,
    clockText,
    matchMinute,
    halfText() {
      return state.half === 1 ? '1ST HALF' : '2ND HALF';
    },
  };
}
