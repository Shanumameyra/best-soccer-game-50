// Kancil Cup — every tuning number, colour and name in one place.
// The pitch is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };
export const PITCH = { x: 100, y: 110, width: 1080, height: 500 };
export const GOAL = { mouth: 132, depth: 30, post: 7 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A real second of play is this many match-minutes on the clock (150 s of play = 90:00). */
export const CLOCK_RATE = 0.6;
/** Real seconds per half; two halves make the full match. */
export const HALF_SECONDS = 75;

export const TEAMS = [
  {
    id: 0,
    name: 'Kancil Rovers',
    short: 'KAN',
    shirt: '#16a34a',
    shirtDark: '#0f7a37',
    shorts: '#f8fafc',
    socks: '#16a34a',
    skin: ['#f1c27d', '#c68642', '#8d5524', '#ffdbac'],
    attackRight: true,
  },
  {
    id: 1,
    name: 'Harimau City',
    short: 'HAR',
    shirt: '#ea580c',
    shirtDark: '#b93d02',
    shorts: '#1f2937',
    socks: '#ea580c',
    skin: ['#f1c27d', '#c68642', '#8d5524', '#ffdbac'],
    attackRight: false,
  },
];

/** The five roles of a 5-a-side team: keeper, two defenders, a midfielder, a striker. */
export const FORMATION = [
  { role: 'GK', x: 0.06, y: 0.5 },
  { role: 'DF', x: 0.28, y: 0.28 },
  { role: 'DF', x: 0.28, y: 0.72 },
  { role: 'MF', x: 0.5, y: 0.5 },
  { role: 'FW', x: 0.68, y: 0.5 },
];

export const PLAYER = {
  radius: 13,
  walkSpeed: 235,
  sprintSpeed: 318,
  accel: 2600,
  dribbleSpeed: 205,
  sprintDrain: 20,
  staminaRegen: 12,
  tackleRange: 26,
  tackleCooldown: 0.9,
  controlRadius: 24,
  passSpeed: 560,
  shootSpeed: 780,
  keeperSpeed: 265,
};

export const BALL = {
  radius: 9,
  friction: 0.55,
  stopSpeed: 12,
  maxSpeed: 950,
};

export const CROWD = { rows: 3, cols: 46, excitementDecay: 0.25 };

export const PALETTE = {
  backdrop: '#0b1220',
  stand: '#16213a',
  grassA: '#2f9e44',
  grassB: '#2b8f3e',
  line: '#f8fafc',
  ball: '#f8fafc',
  panel: '#101827',
  panelEdge: '#334155',
  text: '#f1f5f9',
  muted: '#94a3b8',
  gold: '#facc15',
  banner: '#dc2626',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'kancil-cup.best';
