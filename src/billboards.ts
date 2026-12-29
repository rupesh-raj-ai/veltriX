import * as THREE from 'three';
import type { BiomeKind } from './types';

export type BillboardTopperKind = 'bolt' | 'star' | 'flag' | 'crown';

export interface PosterSpec {
  id: string;
  frameColor: number;
  accentColor: number;
  topper: BillboardTopperKind;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
}

const FONT_DISPLAY = '"Lilita One", Impact, "Arial Black", sans-serif';
const FONT_SUB = '"Varela Round", "Arial Black", sans-serif';

function drawSunburst(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rays: number,
  colA: string,
  colB: string,
): void {
  const step = (Math.PI * 2) / rays;
  for (let i = 0; i < rays; i++) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, i * step, (i + 1) * step);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? colA : colB;
    ctx.fill();
  }
}

function drawHalftoneDots(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  spacing: number,
  radius: number,
  color: string,
  alpha = 0.25,
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  for (let y = spacing * 0.5; y < h; y += spacing) {
    const offset = Math.floor(y / spacing) % 2 === 0 ? 0 : spacing * 0.5;
    for (let x = offset; x < w + spacing; x += spacing) {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawCheckeredStrip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cell: number,
  colA = '#111827',
  colB = '#ffffff',
): void {
  const cols = Math.ceil(w / cell);
  const rows = Math.ceil(h / cell);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? colA : colB;
      ctx.fillRect(x + c * cell, y + r * cell, cell, cell);
    }
  }
  ctx.restore();
}

function drawStarburstBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points: number,
  fill: string,
  stroke: string,
  lineWidth = 6,
): void {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = stroke;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawLightningBolt(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  angle: number,
  fill: string,
  stroke = '#111827',
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(10, -56);
  ctx.lineTo(-26, 4);
  ctx.lineTo(-2, 4);
  ctx.lineTo(-18, 58);
  ctx.lineTo(30, -10);
  ctx.lineTo(4, -10);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = stroke;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawChunkyText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  fill: string,
  stroke = '#0f172a',
  shadow = '#000000',
  tilt = 0,
  maxWidth = 436,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.font = `900 ${size}px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  // Hard pop-art 3D drop shadow
  ctx.fillStyle = shadow;
  ctx.fillText(text, 7, 8, maxWidth);
  // Thick outline
  ctx.lineWidth = Math.max(8, size * 0.16);
  ctx.strokeStyle = stroke;
  ctx.strokeText(text, 0, 0, maxWidth);
  // Bright fill
  ctx.fillStyle = fill;
  ctx.fillText(text, 0, 0, maxWidth);
  ctx.restore();
}

function drawPillTag(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  bg: string,
  fg: string,
  border = '#0f172a',
  tilt = 0,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  ctx.font = `900 26px ${FONT_SUB}`;
  const metrics = ctx.measureText(text);
  const pw = metrics.width + 44;
  const ph = 42;
  const r = 14;
  ctx.beginPath();
  ctx.roundRect(-pw / 2, -ph / 2, pw, ph, r);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-pw / 2 - 4, -ph / 2 - 4, pw, ph, r);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = border;
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, -4, -3);
  ctx.restore();
}

function drawComicBorder(ctx: CanvasRenderingContext2D, w: number, h: number, color: string): void {
  ctx.save();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, w - 18, h - 18);
  ctx.strokeStyle = color;
  ctx.lineWidth = 7;
  ctx.strokeRect(14, 14, w - 28, h - 28);
  ctx.restore();
}

const POSTER_SPECS: PosterSpec[] = [
  {
    id: 'turbo',
    frameColor: 0xff2e93,
    accentColor: 0xffe600,
    topper: 'bolt',
    draw: (ctx, w, h) => {
      drawSunburst(ctx, w * 0.5, h * 0.52, w * 0.72, 20, '#ff1f7a', '#ff8c00');
      drawHalftoneDots(ctx, w, h, 24, 5, '#ffffff', 0.22);
      drawStarburstBadge(ctx, w * 0.5, h * 0.46, 178, 128, 14, '#ffe600', '#0f172a', 8);
      drawLightningBolt(ctx, 84, 108, 1.05, -0.35, '#00f5ff');
      drawLightningBolt(ctx, w - 84, 114, 1.05, 0.35, '#00f5ff');
      drawCheckeredStrip(ctx, 18, h - 42, w - 36, 24, 16);
      drawChunkyText(ctx, 'TURBO!', w * 0.5, h * 0.44, 108, '#ffffff', '#0f172a', '#ff1f7a', -0.06);
      drawPillTag(ctx, 'MAX PEDAL POWER!', w * 0.5, h * 0.77, '#00f5ff', '#0f172a', '#0f172a', 0.03);
      drawComicBorder(ctx, w, h, '#ffe600');
    },
  },
  {
    id: 'tuki-tuki',
    frameColor: 0x00e5ff,
    accentColor: 0xff4b91,
    topper: 'star',
    draw: (ctx, w, h) => {
      // Wild tropical pop-art diagonal stripes
      ctx.fillStyle = '#06b6d4';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#a3e635';
      for (let i = -h; i < w + h; i += 52) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 24, 0);
        ctx.lineTo(i - 80, h);
        ctx.lineTo(i - 104, h);
        ctx.closePath();
        ctx.fill();
      }
      // Crazy cartoon sunglasses-wearing pineapple mascot on the left
      ctx.save();
      ctx.translate(106, 178);
      ctx.rotate(-0.14);
      // Leafy crown
      ctx.fillStyle = '#16a34a';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 5;
      for (const a of [-0.55, -0.2, 0.2, 0.55]) {
        ctx.save();
        ctx.rotate(a);
        ctx.beginPath();
        ctx.ellipse(0, -68, 12, 34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      // Body
      ctx.beginPath();
      ctx.ellipse(0, 0, 52, 62, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#facc15';
      ctx.fill();
      ctx.stroke();
      // Funky star shades
      ctx.fillStyle = '#ff1f7a';
      ctx.fillRect(-44, -22, 38, 24);
      ctx.fillRect(6, -22, 38, 24);
      ctx.strokeRect(-44, -22, 38, 24);
      ctx.strokeRect(6, -22, 38, 24);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-6, -15, 12, 7);
      // Huge grin
      ctx.beginPath();
      ctx.arc(0, 12, 24, 0.1, Math.PI - 0.1);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      drawChunkyText(ctx, 'TUKI TUKI', w * 0.63, 108, 70, '#ff2e93', '#0f172a', '#ffffff', -0.05, 310);
      drawChunkyText(ctx, 'RUSH!!', w * 0.63, 186, 84, '#ffe600', '#0f172a', '#ff2e93', 0.04, 310);
      drawPillTag(ctx, 'FULL SEND ISLAND!', w * 0.60, 260, '#ff2e93', '#ffffff', '#0f172a', -0.02);
      drawComicBorder(ctx, w, h, '#ff2e93');
    },
  },
  {
    id: 'no-brakes',
    frameColor: 0xa3e635,
    accentColor: 0xff3b30,
    topper: 'flag',
    draw: (ctx, w, h) => {
      // Acid-lime & pitch-black hazard vibe
      ctx.fillStyle = '#111827';
      ctx.fillRect(0, 0, w, h);
      // Top & bottom hazard stripes
      ctx.fillStyle = '#a3e635';
      for (let x = -40; x < w + 40; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 24, 0);
        ctx.lineTo(x + 4, 42);
        ctx.lineTo(x - 20, 42);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(x, h - 42);
        ctx.lineTo(x + 24, h - 42);
        ctx.lineTo(x + 4, h);
        ctx.lineTo(x - 20, h);
        ctx.closePath();
        ctx.fill();
      }
      // Flaming spinning wheel on right
      ctx.save();
      ctx.translate(w - 92, h * 0.52);
      // Flames
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#ff3b30' : '#facc15';
        ctx.beginPath();
        ctx.moveTo(-18, -32 + i * 13);
        ctx.lineTo(-92 - (i % 2) * 26, -24 + i * 13);
        ctx.lineTo(-18, -14 + i * 13);
        ctx.closePath();
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 48, 0, Math.PI * 2);
      ctx.strokeStyle = '#a3e635';
      ctx.lineWidth = 14;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * 42, Math.sin(a) * 42);
        ctx.stroke();
      }
      ctx.restore();

      drawChunkyText(ctx, 'NO BRAKES!', w * 0.42, 128, 72, '#ff3b30', '#ffffff', '#a3e635', -0.05, 340);
      drawPillTag(ctx, 'PEDAL OR FLY!', w * 0.42, 224, '#a3e635', '#0f172a', '#ffffff', 0.03);
      drawComicBorder(ctx, w, h, '#a3e635');
    },
  },
  {
    id: 'go-wild',
    frameColor: 0xa855f7,
    accentColor: 0x22d3ee,
    topper: 'bolt',
    draw: (ctx, w, h) => {
      // Psych-pop concentric rings
      const ringCols = ['#7c3aed', '#ff2e93', '#ff8c00', '#ffe600', '#22d3ee'];
      for (let r = 340; r > 0; r -= 34) {
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.5, r, 0, Math.PI * 2);
        ctx.fillStyle = ringCols[Math.floor(r / 34) % ringCols.length];
        ctx.fill();
      }
      // Googly-eyed lightning mascot on left
      drawLightningBolt(ctx, 88, 165, 1.35, -0.18, '#ffe600', '#0f172a');
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(76, 146, 14, 0, Math.PI * 2);
      ctx.arc(102, 142, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(80, 148, 6, 0, Math.PI * 2);
      ctx.arc(106, 140, 6, 0, Math.PI * 2);
      ctx.fill();

      drawChunkyText(ctx, 'GO WILD!', w * 0.59, 128, 88, '#ffffff', '#0f172a', '#22d3ee', 0.04, 330);
      drawPillTag(ctx, '100% PURE CHAOS', w * 0.58, 228, '#ffe600', '#0f172a', '#0f172a', -0.04);
      drawComicBorder(ctx, w, h, '#22d3ee');
    },
  },
  {
    id: 'hyper-spoke',
    frameColor: 0x38bdf8,
    accentColor: 0xf43f5e,
    topper: 'flag',
    draw: (ctx, w, h) => {
      // Retro arcade vapor-grid background
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#1e1b4b');
      grad.addColorStop(0.55, '#701a75');
      grad.addColorStop(1, '#0f172a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Perspective neon grid on bottom half
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 3;
      for (let y = h * 0.56; y <= h; y += 22) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      for (let x = -180; x <= w + 180; x += 64) {
        ctx.beginPath();
        ctx.moveTo(w * 0.5 + (x - w * 0.5) * 0.25, h * 0.56);
        ctx.lineTo(x, h);
        ctx.stroke();
      }

      // Neon sunset circle
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.45, 92, 0, Math.PI * 2);
      const sunG = ctx.createLinearGradient(0, h * 0.15, 0, h * 0.65);
      sunG.addColorStop(0, '#fde047');
      sunG.addColorStop(1, '#f43f5e');
      ctx.fillStyle = sunG;
      ctx.fill();

      drawCheckeredStrip(ctx, 18, 18, w - 36, 22, 16, '#0f172a', '#22d3ee');
      drawChunkyText(ctx, 'HYPER SPOKE', w * 0.5, 132, 68, '#22d3ee', '#0f172a', '#f43f5e', -0.03, 424);
      drawPillTag(ctx, 'MEGA AIR ZONE!', w * 0.5, 240, '#f43f5e', '#ffffff', '#fde047', 0.02);
      drawComicBorder(ctx, w, h, '#f43f5e');
    },
  },
  {
    id: 'zap-zoom',
    frameColor: 0xfacc15,
    accentColor: 0xef4444,
    topper: 'bolt',
    draw: (ctx, w, h) => {
      // Comic-book pop-art explosion!
      ctx.fillStyle = '#fde047';
      ctx.fillRect(0, 0, w, h);
      drawHalftoneDots(ctx, w, h, 20, 6, '#ef4444', 0.36);
      drawStarburstBadge(ctx, w * 0.5, h * 0.5, 210, 145, 16, '#ffffff', '#0f172a', 9);
      drawStarburstBadge(ctx, w * 0.5, h * 0.5, 182, 126, 16, '#ef4444', '#0f172a', 6);
      drawLightningBolt(ctx, 64, 86, 0.85, -0.4, '#38bdf8');
      drawLightningBolt(ctx, w - 64, h - 82, 0.85, 0.45, '#a3e635');
      drawChunkyText(ctx, 'ZAP! ZOOM!', w * 0.5, 138, 78, '#fde047', '#0f172a', '#0f172a', -0.07, 420);
      drawPillTag(ctx, 'ZERO CHILL RACING', w * 0.5, 232, '#38bdf8', '#0f172a', '#0f172a', 0.04);
      drawComicBorder(ctx, w, h, '#ef4444');
    },
  },
  {
    id: 'crank-it-up',
    frameColor: 0xff6b35,
    accentColor: 0x00f5d4,
    topper: 'star',
    draw: (ctx, w, h) => {
      // Electric blue & coral chevron bands
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ff6b35';
      for (let x = -40; x < w + 60; x += 80) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 42, 0);
        ctx.lineTo(x + 82, h * 0.5);
        ctx.lineTo(x + 42, h);
        ctx.lineTo(x, h);
        ctx.lineTo(x + 40, h * 0.5);
        ctx.closePath();
        ctx.fill();
      }
      // Booming megaphone silhouette on left
      ctx.save();
      ctx.translate(92, 170);
      ctx.rotate(-0.2);
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-36, -16);
      ctx.lineTo(38, -46);
      ctx.lineTo(38, 46);
      ctx.lineTo(-36, 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff2e93';
      ctx.fillRect(-44, -14, 18, 28);
      ctx.strokeRect(-44, -14, 18, 28);
      ctx.restore();

      drawChunkyText(ctx, 'CRANK IT', w * 0.61, 108, 72, '#ffffff', '#0f172a', '#00f5d4', -0.04, 320);
      drawChunkyText(ctx, 'UP!!', w * 0.62, 182, 84, '#fde047', '#0f172a', '#ff2e93', 0.05, 320);
      drawPillTag(ctx, 'NON-STOP RUSH!', w * 0.58, 256, '#00f5d4', '#0f172a', '#0f172a', -0.02);
      drawComicBorder(ctx, w, h, '#00f5d4');
    },
  },
  {
    id: 'mango-nitro',
    frameColor: 0xff9f1c,
    accentColor: 0x2ec4b6,
    topper: 'crown',
    draw: (ctx, w, h) => {
      // Crazy tropical fizzy energy drink ad!
      drawSunburst(ctx, w * 0.28, h * 0.5, w * 0.78, 16, '#ff9f1c', '#ffbf69');
      // Neon fizzy bubbles
      const bubbleCols = ['#ffffff', '#2ec4b6', '#ff2e93', '#a3e635'];
      for (let i = 0; i < 18; i++) {
        ctx.beginPath();
        ctx.arc(40 + ((i * 89) % (w - 80)), 36 + ((i * 57) % (h - 72)), 10 + (i % 4) * 7, 0, Math.PI * 2);
        ctx.fillStyle = bubbleCols[i % bubbleCols.length];
        ctx.globalAlpha = 0.55;
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Stylized fizzy drink can with wings
      ctx.save();
      ctx.translate(104, 164);
      ctx.rotate(-0.14);
      ctx.fillStyle = '#00f5d4';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(-38, -68, 76, 136, 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff2e93';
      ctx.fillRect(-35, -20, 70, 44);
      drawLightningBolt(ctx, 0, 2, 0.55, 0.1, '#fde047');
      ctx.restore();

      drawChunkyText(ctx, 'MANGO', w * 0.62, 102, 74, '#ff2e93', '#ffffff', '#0f172a', -0.04, 310);
      drawChunkyText(ctx, 'NITRO!', w * 0.62, 178, 80, '#00f5d4', '#0f172a', '#ff2e93', 0.04, 310);
      drawPillTag(ctx, '100% FIZZY FUEL!', w * 0.60, 254, '#0f172a', '#fde047', '#ffffff', -0.02);
      drawComicBorder(ctx, w, h, '#2ec4b6');
    },
  },
  {
    id: 'airtime-king',
    frameColor: 0x06d6a0,
    accentColor: 0xffd166,
    topper: 'crown',
    draw: (ctx, w, h) => {
      // Bright sky + rainbow stunt arc
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0ea5e9');
      g.addColorStop(1, '#6366f1');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Rainbow arc
      const rCols = ['#ff2e93', '#ff8c00', '#fde047', '#4ade80', '#22d3ee'];
      rCols.forEach((c, idx) => {
        ctx.beginPath();
        ctx.arc(w * 0.5, h + 30, 260 - idx * 18, Math.PI, 0);
        ctx.strokeStyle = c;
        ctx.lineWidth = 18;
        ctx.stroke();
      });

      drawCheckeredStrip(ctx, 18, h - 42, w - 36, 24, 16);
      drawChunkyText(ctx, 'AIRTIME', w * 0.5, 98, 82, '#fde047', '#0f172a', '#ff2e93', -0.05);
      drawChunkyText(ctx, 'KING!', w * 0.5, 176, 86, '#ffffff', '#0f172a', '#06d6a0', 0.04);
      drawPillTag(ctx, 'SEND IT HIGH!', w * 0.5, 244, '#ff2e93', '#ffffff', '#0f172a', -0.02);
      drawComicBorder(ctx, w, h, '#fde047');
    },
  },
  {
    id: 'mega-drift',
    frameColor: 0xe879f9,
    accentColor: 0xfef08a,
    topper: 'star',
    draw: (ctx, w, h) => {
      // Purple & acid-yellow zigzag optical illusion stripes
      ctx.fillStyle = '#4c1d95';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 14;
      for (let y = 26; y < h; y += 54) {
        ctx.beginPath();
        for (let x = -20; x <= w + 40; x += 48) {
          const yy = y + ((x / 48) % 2 === 0 ? -14 : 14);
          if (x === -20) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }

      drawStarburstBadge(ctx, w * 0.5, h * 0.46, 172, 134, 12, '#ec4899', '#0f172a', 8);
      drawChunkyText(ctx, 'MEGA', w * 0.5, 108, 78, '#fef08a', '#0f172a', '#0f172a', -0.05);
      drawChunkyText(ctx, 'DRIFT!', w * 0.5, 180, 84, '#ffffff', '#0f172a', '#22d3ee', 0.05);
      drawPillTag(ctx, 'HOLD ON TIGHT!', w * 0.5, 252, '#22d3ee', '#0f172a', '#0f172a', -0.03);
      drawComicBorder(ctx, w, h, '#e879f9');
    },
  },
  {
    id: 'developed-by-rupesh-raj',
    frameColor: 0x00f5ff,
    accentColor: 0xffe600,
    topper: 'crown',
    draw: (ctx, w, h) => {
      // Vibrant neon pop-art sunburst backdrop
      drawSunburst(ctx, w * 0.5, h * 0.52, w * 0.78, 22, '#3b0764', '#be185d');
      drawHalftoneDots(ctx, w, h, 22, 4.5, '#00f5ff', 0.22);

      // Bold dark comic starburst backing so the neon title pops at race speed
      drawStarburstBadge(ctx, w * 0.5, h * 0.54, 212, 158, 16, '#0f172a', '#00f5ff', 7);

      // Side neon lightning bolts
      drawLightningBolt(ctx, 56, 158, 0.85, -0.25, '#ffe600');
      drawLightningBolt(ctx, w - 56, 158, 0.85, 0.25, '#a3e635');

      // Racing checkered strip along the bottom edge
      drawCheckeredStrip(ctx, 18, h - 40, w - 36, 22, 16, '#0f172a', '#ffe600');

      // Prominent developer credit copy
      drawPillTag(ctx, 'DEVELOPED BY', w * 0.5, 62, '#ff2e93', '#ffffff', '#0f172a', -0.025);
      drawChunkyText(ctx, 'RUPESH', w * 0.5, 144, 84, '#ffe600', '#0f172a', '#ff2e93', -0.03, 410);
      drawChunkyText(ctx, 'RAJ', w * 0.5, 224, 88, '#00f5ff', '#0f172a', '#ff2e93', 0.025, 410);

      drawComicBorder(ctx, w, h, '#00f5ff');
    },
  },
];

// Biome-curated ordering so every biome leads with the developer billboard (10) and repeats it regularly alongside all wild posters
const BIOME_POSTER_ORDER: Record<BiomeKind, number[]> = {
  forest: [10, 0, 3, 2, 10, 7, 5, 1, 10, 8, 6, 9, 4],
  city: [10, 4, 0, 5, 10, 6, 9, 2, 10, 3, 8, 1, 7],
  overbridge: [10, 8, 4, 0, 10, 2, 9, 5, 10, 6, 3, 7, 1],
  mountain: [10, 2, 9, 3, 10, 0, 8, 5, 10, 6, 4, 7, 1],
  coastal: [10, 1, 7, 0, 10, 3, 8, 5, 10, 6, 9, 2, 4],
};

export interface GeneratedPosterAsset {
  id: string;
  texture: THREE.CanvasTexture;
  frameColor: number;
  accentColor: number;
  topper: BillboardTopperKind;
}

/**
 * Generates crisp 512x320 procedural canvas textures for all crazy roadside billboards,
 * ordered for the given biome. Caller owns and disposes the returned textures.
 */
export function createBillboardPosterSet(biomeKind: BiomeKind): GeneratedPosterAsset[] {
  const order = BIOME_POSTER_ORDER[biomeKind] ?? BIOME_POSTER_ORDER.forest;
  const assets: GeneratedPosterAsset[] = [];
  const textureCache = new Map<string, THREE.CanvasTexture>();

  for (const idx of order) {
    const spec = POSTER_SPECS[idx % POSTER_SPECS.length];
    let tex = textureCache.get(spec.id);
    if (!tex) {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 320;
      const ctx = canvas.getContext('2d')!;
      spec.draw(ctx, canvas.width, canvas.height);

      tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      textureCache.set(spec.id, tex);
    }

    assets.push({
      id: spec.id,
      texture: tex,
      frameColor: spec.frameColor,
      accentColor: spec.accentColor,
      topper: spec.topper,
    });
  }

  return assets;
}
