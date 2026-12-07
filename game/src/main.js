// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and full-time.
//
// ?seed=N fixes the match. ?shot=cover|goal|play|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
//
// Automation hooks: window.render_game_to_text() returns the match as JSON,
// and window.advanceTime(ms) steps the simulation deterministically.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { createWorld, EVENT_FULL, EVENT_GOAL, EVENT_HALF, EVENT_KICK, EVENT_PASS, EVENT_POST, EVENT_TACKLE, PHASE_FULL } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { autopilotMove, stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

/** The match as JSON, for automation and screen readers. */
function renderGameToText() {
  const s = world.state;
  return JSON.stringify({
    screen: currentScreen,
    clock: world.clockText(),
    half: world.halfText(),
    score: { KAN: s.score[0], HAR: s.score[1] },
    phase: s.phase,
    ball: { x: Math.round(s.ball.x), y: Math.round(s.ball.y), owner: s.ball.owner === null ? null : `${s.ball.owner.name} (${s.ball.owner.team === 0 ? 'KAN' : 'HAR'})` },
    controlled: s.controlled === null ? null : { name: s.controlled.name, x: Math.round(s.controlled.x), y: Math.round(s.controlled.y), stamina: Math.round(s.controlled.stamina) },
    scorers: s.scorers,
  });
}
window.render_game_to_text = renderGameToText;

let currentScreen = SCREEN_TITLE;

function runShot(name) {
  const scene = stageShot(name, world);
  currentScreen = scene.screen;
  let painted = 0;
  function paint() {
    renderer.draw(world.state, currentScreen, world.clockText(), world.halfText(), scene.best, performance.now() / 1000);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    currentScreen = SCREEN_PLAY;
    announce('Kick-off! Kancil Rovers against Harimau City.');
  }

  function endGame() {
    currentScreen = SCREEN_OVER;
    const result = `Kancil Rovers ${world.state.score[0]}, Harimau City ${world.state.score[1]}`;
    if (world.state.score[0] > best) {
      best = world.state.score[0];
      saveBest(best);
    }
    announce(`Full-time. ${result}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_GOAL) {
      audio.cheer(3);
      audio.horn();
      const scorer = world.state.scorers[world.state.scorers.length - 1];
      announce(`Goal! ${scorer ? scorer.name : ''} scores. ${world.state.score[0]} - ${world.state.score[1]}.`);
    }
    if (events & EVENT_HALF) {
      audio.whistle(1);
      announce('Half-time.');
    }
    if (events & EVENT_FULL) {
      audio.whistle(3);
      endGame();
    }
    if (events & EVENT_KICK) audio.kick(1);
    if (events & EVENT_PASS) audio.pass();
    if (events & EVENT_TACKLE) audio.kick(0.6);
    if (events & EVENT_POST) {
      audio.kick(0.8);
      announce('Off the post!');
    }
  }

  /** Screen transitions from one frame's raw action bits; returns them for the step. */
  function handleActions(raw) {
    if (raw & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (currentScreen === SCREEN_TITLE || currentScreen === SCREEN_OVER) {
      if (raw & (ACTION_CONFIRM | ACTION_PASS | ACTION_SHOOT)) startGame();
      return;
    }
    if (raw & ACTION_PAUSE) {
      if (currentScreen === SCREEN_PLAY) {
        currentScreen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (currentScreen === SCREEN_PAUSED) {
        currentScreen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    if (currentScreen === SCREEN_PAUSED && raw & ACTION_CONFIRM) {
      currentScreen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function stepOnce(raw) {
    const move = input.move();
    const sprint = input.sprinting();
    // Space is the pass button during play; the confirm handling above already
    // ran this frame, so a Space press here means "pass".
    const actions = {
      pass: Boolean(raw & (ACTION_PASS | ACTION_CONFIRM)),
      shoot: Boolean(raw & ACTION_SHOOT),
    };
    const events = world.step(STEP, move, sprint, actions);
    handleEvents(events);
  }

  // Deterministic hook for automation: step the match `ms` ahead.
  window.advanceTime = (ms) => {
    const steps = Math.max(1, Math.round(ms / (1000 / 60)));
    for (let i = 0; i < steps; i += 1) {
      if (currentScreen === SCREEN_TITLE || currentScreen === SCREEN_PLAY) stepOnce(input.takeActions());
    }
    renderer.draw(world.state, currentScreen, world.clockText(), world.halfText(), best, performance.now() / 1000);
  };

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const raw = input.takeActions();
    handleActions(raw);
    if (currentScreen === SCREEN_TITLE) {
      // The title screen idles over a live demo match: the autopilot plays
      // both sides behind the panel.
      while (accumulator >= STEP) {
        const demo = autopilotMove(world, world.state);
        world.step(STEP, demo.move, demo.sprint, { pass: demo.pass, shoot: demo.shoot });
        accumulator -= STEP;
        if (world.state.phase === PHASE_FULL) world.reset();
      }
    } else if (currentScreen === SCREEN_PLAY) {
      // A one-shot press fires on the first sub-step only, never twice.
      let first = true;
      while (accumulator >= STEP && currentScreen === SCREEN_PLAY) {
        stepOnce(first ? raw : 0);
        first = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, currentScreen, world.clockText(), world.halfText(), best, now / 1000);
  }

  // Leaving the tab pauses a running game rather than letting the match run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && currentScreen === SCREEN_PLAY) {
      currentScreen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Kancil Cup. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
