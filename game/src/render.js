// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin filled
// with the backdrop colour. Flat colours and canvas text; the crowd is seeded
// dots that bounce when the excitement rises.
import { CROWD, FIELD, FONT, GOAL, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';
import { PHASE_FULL, PHASE_GOAL, PHASE_HALF } from './world.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 120, line: 36, bottom: 64 };

export function createRenderer(canvas, crowdSeed = 20261207) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const crowdRandom = createRandom(crowdSeed);
  const crowd = [];
  const crowdColors = ['#f87171', '#fbbf24', '#34d399', '#60a5fa', '#f472b6', '#e2e8f0', '#a78bfa'];
  for (let row = 0; row < CROWD.rows; row += 1) {
    for (let col = 0; col < CROWD.cols; col += 1) {
      crowd.push({
        x: 40 + col * ((FIELD.width - 80) / CROWD.cols) + crowdRandom() * 8,
        yTop: 28 + row * 16,
        yBottom: FIELD.height - 62 + row * 16,
        color: crowdColors[Math.floor(crowdRandom() * crowdColors.length)],
        phase: crowdRandom() * Math.PI * 2,
        jump: 0.4 + crowdRandom() * 0.9,
      });
    }
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  const fonts = new Map();
  function text(value, x, y, size, color, align = 'left', bold = false) {
    const key = `${size}:${bold ? 1 : 0}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? '700 ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function drawStands(state, time) {
    context.fillStyle = PALETTE.stand;
    context.fillRect(0, 0, FIELD.width, PITCH.y - 14);
    context.fillRect(0, PITCH.y + PITCH.height + 14, FIELD.width, FIELD.height - (PITCH.y + PITCH.height + 14));
    context.fillStyle = '#0e1626';
    context.fillRect(0, PITCH.y - 14, FIELD.width, 6);
    context.fillRect(0, PITCH.y + PITCH.height + 8, FIELD.width, 6);
    const bounce = state.excitement;
    for (const fan of crowd) {
      const lift = bounce > 0.5 ? Math.abs(Math.sin(time * 6 + fan.phase)) * 7 * fan.jump * bounce : 0;
      context.fillStyle = fan.color;
      context.beginPath();
      context.arc(fan.x, fan.yTop - lift, 4.5, 0, Math.PI * 2);
      context.arc(fan.x, fan.yBottom - lift, 4.5, 0, Math.PI * 2);
      context.fill();
    }
    text('KANCIL CUP  •  SUNDAY LEAGUE  •  STADION HIJAU', FIELD.width / 2, FIELD.height - 8, 15, PALETTE.muted, 'center', true);
  }

  function drawPitch() {
    // Mowing stripes.
    for (let i = 0; i < 9; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      context.fillRect(PITCH.x + (i * PITCH.width) / 9, PITCH.y, PITCH.width / 9 + 1, PITCH.height);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    context.beginPath();
    context.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    context.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    context.stroke();
    context.beginPath();
    context.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 62, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      context.strokeRect(Math.min(x0, x0 + dir * 150), PITCH.y + 90, 150, PITCH.height - 180);
      context.strokeRect(Math.min(x0, x0 + dir * 62), PITCH.y + 165, 62, PITCH.height - 330);
      context.beginPath();
      context.arc(x0 + dir * 105, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
      context.fill();
      // Corner arcs.
      context.beginPath();
      context.arc(x0, PITCH.y, 22, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI);
      context.stroke();
      context.beginPath();
      context.arc(x0, PITCH.y + PITCH.height, 22, side === 0 ? -Math.PI / 2 : Math.PI, side === 0 ? 0 : Math.PI * 1.5);
      context.stroke();
    }
  }

  function drawGoals() {
    const cy = PITCH.y + PITCH.height / 2;
    for (const side of [0, 1]) {
      const lineX = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? -1 : 1;
      // Net.
      context.fillStyle = 'rgba(248, 250, 252, 0.14)';
      context.fillRect(Math.min(lineX, lineX + dir * GOAL.depth), cy - GOAL.mouth / 2, GOAL.depth, GOAL.mouth);
      context.strokeStyle = 'rgba(248, 250, 252, 0.55)';
      context.lineWidth = 1;
      for (let i = 1; i < 4; i += 1) {
        context.beginPath();
        context.moveTo(lineX + dir * ((GOAL.depth * i) / 4), cy - GOAL.mouth / 2);
        context.lineTo(lineX + dir * ((GOAL.depth * i) / 4), cy + GOAL.mouth / 2);
        context.stroke();
      }
      // Posts and crossbar.
      context.strokeStyle = '#f8fafc';
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(lineX, cy - GOAL.mouth / 2);
      context.lineTo(lineX + dir * GOAL.depth, cy - GOAL.mouth / 2);
      context.lineTo(lineX + dir * GOAL.depth, cy + GOAL.mouth / 2);
      context.lineTo(lineX, cy + GOAL.mouth / 2);
      context.stroke();
      context.fillStyle = '#facc15';
      for (const py of [cy - GOAL.mouth / 2, cy + GOAL.mouth / 2]) {
        context.beginPath();
        context.arc(lineX, py, GOAL.post, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function drawBall(ball) {
    const shadowY = 4;
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(ball.x, ball.y + 10 + shadowY, 10, 4, 0, 0, Math.PI * 2);
    context.fill();
    context.save();
    context.translate(ball.x, ball.y);
    context.rotate(ball.spin);
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(0, 0, 10, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(15,23,42,0.65)';
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(0, 0, 10, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = '#0f172a';
    context.beginPath();
    context.arc(0, 0, 3.4, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(-6, -4, 1.8, 0, Math.PI * 2);
    context.arc(6, -4, 1.8, 0, Math.PI * 2);
    context.arc(0, 7, 1.8, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawPlayer(player, isControlled, time) {
    const team = TEAMS[player.team];
    const jump = player.celebrate > 0 ? Math.abs(Math.sin(time * 9 + player.index)) * 8 : 0;
    const x = player.x;
    const y = player.y - jump;
    // Shadow.
    context.fillStyle = 'rgba(0,0,0,0.28)';
    context.beginPath();
    context.ellipse(player.x, player.y + 11, 12, 4.5, 0, 0, Math.PI * 2);
    context.fill();
    // Controlled-player ring.
    if (isControlled) {
      context.strokeStyle = '#facc15';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(x, y, PLAYER.radius + 6, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = '#facc15';
      context.beginPath();
      context.moveTo(x, y - PLAYER.radius - 14);
      context.lineTo(x - 6, y - PLAYER.radius - 24);
      context.lineTo(x + 6, y - PLAYER.radius - 24);
      context.closePath();
      context.fill();
    }
    // Body: shirt circle, shorts arc, head.
    context.fillStyle = player.celebrate > 0 ? team.shirt : team.shirt;
    context.beginPath();
    context.arc(x, y, PLAYER.radius, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = team.shorts;
    context.beginPath();
    context.arc(x, y + 5, PLAYER.radius - 5, 0, Math.PI);
    context.fill();
    context.fillStyle = player.role === 'GK' ? '#facc15' : '#f8fafc';
    context.beginPath();
    context.arc(x + Math.cos(player.facing) * 3, y - 3 + Math.sin(player.facing) * 3, 4.5, 0, Math.PI * 2);
    context.fill();
    // Shirt number.
    text(String(player.number), x, y + 5, 13, '#ffffff', 'center', true);
    // Name tag under the controlled player and the carrier.
    if (isControlled) {
      text(player.name.toUpperCase(), x, y + PLAYER.radius + 16, 11, '#facc15', 'center', true);
    }
    // Stamina bar under the controlled player.
    if (isControlled) {
      const w = 44;
      context.fillStyle = 'rgba(15,23,42,0.75)';
      context.fillRect(x - w / 2, y + PLAYER.radius + 20, w, 6);
      context.fillStyle = player.stamina < 25 ? '#ef4444' : player.stamina < 55 ? '#facc15' : '#22c55e';
      context.fillRect(x - w / 2, y + PLAYER.radius + 20, (w * player.stamina) / 100, 6);
    }
    // Tired marker.
    if (player.tired && !isControlled) {
      text('…', x, y - PLAYER.radius - 8, 12, '#fca5a5', 'center', true);
    }
  }

  function drawParticles(particles) {
    for (const p of particles) {
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.color;
      context.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    context.globalAlpha = 1;
  }

  function drawScoreboard(state, clock, halfText) {
    const w = 460;
    const h = 84;
    const x = (FIELD.width - w) / 2;
    const y = 20;
    context.fillStyle = 'rgba(16,24,39,0.92)';
    roundRect(x, y, w, h, 10);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(x, y, w, h, 10);
    context.stroke();
    text('KAN', x + 22, y + 38, 24, TEAMS[0].shirt, 'left', true);
    text(String(state.score[0]), x + 108, y + 39, 26, PALETTE.text, 'center', true);
    text('—', x + w / 2, y + 38, 22, PALETTE.muted, 'center', true);
    text(String(state.score[1]), x + w - 108, y + 39, 26, PALETTE.text, 'center', true);
    text('HAR', x + w - 22, y + 38, 24, TEAMS[1].shirt, 'right', true);
    text(clock, x + w / 2 - 34, y + 70, 20, PALETTE.text, 'center', true);
    text(halfText, x + w / 2 + 34, y + 70, 15, PALETTE.gold, 'left', true);
  }

  function drawGoalBanner(state) {
    if (state.phase !== PHASE_GOAL) return;
    const team = TEAMS[state.goalTeam];
    context.save();
    context.globalAlpha = Math.min(1, state.goalFlash);
    context.fillStyle = PALETTE.banner;
    roundRect(FIELD.width / 2 - 300, 250, 600, 92, 16);
    context.fill();
    context.strokeStyle = '#f8fafc';
    context.lineWidth = 3;
    roundRect(FIELD.width / 2 - 300, 250, 600, 92, 16);
    context.stroke();
    text(`GOOOL!  ${team.name.toUpperCase()}`, FIELD.width / 2, 305, 44, '#ffffff', 'center', true);
    const last = state.scorers[state.scorers.length - 1];
    if (last) text(`${last.name}  •  ${last.minute}'`, FIELD.width / 2, 330, 18, '#fee2e2', 'center');
    context.restore();
  }

  function drawPanel(title, lines, prompt, promptColor = PALETTE.gold) {
    const height = PANEL.top + PANEL.line * lines.length + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(10, 15, 26, 0.82)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, PANEL.width, height, 16);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(x, y, PANEL.width, height, 16);
    context.stroke();
    text(title, FIELD.width / 2, y + 64, 40, PALETTE.text, 'center', true);
    lines.forEach((line, i) => {
      text(line.text, FIELD.width / 2, y + 118 + i * PANEL.line, line.size || 20, line.color || PALETTE.text, 'center', line.bold || false);
    });
    if (prompt) text(prompt, FIELD.width / 2, y + height - 26, 19, promptColor, 'center', true);
  }

  function draw(state, screen, clock, halfText, best, time) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    // Screen shake: a visual offset only, never the simulation.
    const shake = state.shake > 0 ? state.shake * state.shake * 9 : 0;
    const shX = shake > 0 ? Math.sin(time * 47) * shake : 0;
    const shY = shake > 0 ? Math.cos(time * 39) * shake : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shX * view.scale, view.y + shY * view.scale);

    drawStands(state, time);
    drawPitch();
    drawGoals();
    const ordered = [...state.home, ...state.away].sort((a, b) => a.y - b.y);
    for (const player of ordered) {
      drawPlayer(player, screen === SCREEN_PLAY && state.controlled === player, time);
    }
    drawBall(state.ball);
    drawParticles(state.particles);
    drawScoreboard(state, clock, halfText);

    if (state.phase === PHASE_GOAL) drawGoalBanner(state);
    if (state.phase === PHASE_HALF && screen === SCREEN_PLAY) {
      drawPanel('HALF-TIME', [
        { text: `Kancil Rovers  ${state.score[0]}  —  ${state.score[1]}  Harimau City`, size: 24, bold: true },
        { text: 'Teams swap ends for the second half.', color: PALETTE.muted },
      ], '');
    }
    if (screen === SCREEN_TITLE) {
      drawPanel('KANCIL CUP', [
        { text: 'Kancil Rovers  vs  Harimau City  •  5-a-side  •  2 x 45 minutes', size: 20, bold: true },
        { text: 'Move: WASD / arrows  •  Sprint: Shift (watch stamina)', color: PALETTE.muted },
        { text: 'Pass: Space  •  Shoot: X  •  Pause: P  •  Mute: M', color: PALETTE.muted },
        { text: 'You play KAN (green). Take the ball, pass it around, shoot on sight.', color: PALETTE.muted },
        { text: `Best result: ${best === 0 ? 'no match yet' : best}`, color: PALETTE.gold },
      ], 'Press SPACE or click to kick off');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', [
        { text: `Kancil Rovers  ${state.score[0]}  —  ${state.score[1]}  Harimau City`, size: 24, bold: true },
        { text: `${clock}  •  ${halfText}`, color: PALETTE.muted },
      ], 'Press P or click to resume');
    } else if (screen === SCREEN_OVER || state.phase === PHASE_FULL) {      const homeWon = state.score[0] > state.score[1];
      const drawn = state.score[0] === state.score[1];
      const result = drawn ? 'DRAW' : homeWon ? 'KANCIL ROVERS WIN!' : 'HARIMAU CITY WIN';
      const lines = [
        { text: result, size: 26, bold: true, color: homeWon ? '#4ade80' : drawn ? PALETTE.gold : '#fb923c' },
        { text: `Kancil Rovers  ${state.score[0]}  —  ${state.score[1]}  Harimau City`, size: 24, bold: true },
      ];
      const shownScorers = state.scorers.slice(-6);
      if (state.scorers.length > shownScorers.length) {
        lines.push({ text: `…and ${state.scorers.length - shownScorers.length} earlier goal(s)`, color: PALETTE.muted });
      }
      for (const scorer of shownScorers) {
        lines.push({ text: `${scorer.minute}'  ${scorer.name}  (${TEAMS[scorer.team].short})`, color: PALETTE.muted });
      }
      if (state.scorers.length === 0) lines.push({ text: 'No goals — a goalless draw.', color: PALETTE.muted });
      lines.push({ text: `Full-time  •  90:00  •  Best: ${best}`, color: PALETTE.gold });
      drawPanel('FULL-TIME', lines, 'Press SPACE or click to play again');
    }
  }

  return { draw, resize };
}
