/**
 * 演示截图 — 把 layout.ts 的元素按与 DemoScreen.vue 相同的规则画到 canvas，
 * 导出 PNG（data URL），供「保存截图」下载。
 */
import type { DemoDevice } from './devices';
import type { DemoElement, PageState } from './layout';
import { buildElements, screenBackground } from './layout';

const COLOR_RE = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/gi;
const FONT_FAMILY = '-apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';

type Box = { x: number; y: number; w: number; h: number };

function fillOf(ctx: CanvasRenderingContext2D, bg: string, b: Box): string | CanvasGradient {
  if (!bg.includes('gradient')) return bg;
  const stops = bg.match(COLOR_RE) || [];
  if (stops.length < 2) return stops[0] || 'transparent';
  const g = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}

function radiusOf(radius: string | undefined, b: Box, ratio: number): number {
  if (!radius) return 0;
  const half = Math.min(b.w, b.h) / 2;
  if (radius.endsWith('%')) return half;
  return Math.min(half, parseFloat(radius) * ratio || 0);
}

function roundRect(ctx: CanvasRenderingContext2D, b: Box, r: number) {
  ctx.beginPath();
  ctx.moveTo(b.x + r, b.y);
  ctx.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + b.h, r);
  ctx.arcTo(b.x + b.w, b.y + b.h, b.x, b.y + b.h, r);
  ctx.arcTo(b.x, b.y + b.h, b.x, b.y, r);
  ctx.arcTo(b.x, b.y, b.x + b.w, b.y, r);
  ctx.closePath();
}

function text(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  size: number,
  color: string,
  align: CanvasTextAlign = 'center',
) {
  ctx.font = `${size}px ${FONT_FAMILY}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

function drawElement(ctx: CanvasRenderingContext2D, el: DemoElement, k: number, ratio: number) {
  const [x1, y1, x2, y2] = el.bounds;
  const b: Box = { x: x1 * k, y: y1 * k, w: (x2 - x1) * k, h: (y2 - y1) * k };
  const font = Math.max(6 * ratio, (el.font || 14) * k);
  const color = el.color || '#111827';

  ctx.save();
  ctx.globalAlpha = el.enabled === false ? 0.55 : 1;
  const r = radiusOf(el.radius, b, ratio);
  roundRect(ctx, b, r);
  ctx.clip();
  if (el.bg) {
    ctx.fillStyle = fillOf(ctx, el.bg, b);
    ctx.fillRect(b.x, b.y, b.w, b.h);
  }
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = el.enabled === false ? 0.55 : 1;
  const border = el.border?.match(/^(\d+(?:\.\d+)?)px\s+solid\s+(.+)$/);
  if (border) {
    ctx.lineWidth = parseFloat(border[1]) * ratio;
    ctx.strokeStyle = border[2];
    roundRect(ctx, b, r);
    ctx.stroke();
  }
  if (el.kind === 'tabbar' && el.checked) {
    ctx.fillStyle = color;
    ctx.fillRect(b.x, b.y + b.h - 2 * ratio, b.w, 2 * ratio);
  }

  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  if (el.kind === 'statusbar') {
    const pad = b.w * 0.032;
    text(ctx, '09:41', b.x + pad, cy, font, color, 'left');
    text(ctx, `5G  ${el.payload ?? ''}%`, b.x + b.w - pad, cy, font * 0.82, color, 'right');
  } else if (el.kind === 'tabbar') {
    const glyph = el.icon || el.text || '';
    if (el.text) {
      text(ctx, glyph, cx, cy - font * 0.55, font * 1.6, color);
      text(ctx, el.text, cx, cy + font * 0.95, font, color);
    } else {
      text(ctx, glyph, cx, cy, font * 1.6, color);
    }
  } else if (el.text) {
    roundRect(ctx, b, r);
    ctx.clip();
    text(ctx, el.text, cx, cy, font, color);
  }
  ctx.restore();
}

/** 按显示比例 scale 渲染当前页面，返回 PNG data URL；ratio 为额外的像素密度（默认 2 倍图） */
export function renderSnapshot(
  state: PageState,
  dev: DemoDevice,
  scale: number,
  ratio = 2,
): string {
  const k = scale * ratio;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(dev.width * k);
  canvas.height = Math.round(dev.height * k);
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = screenBackground(state);
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (const el of buildElements(state, dev)) drawElement(ctx, el, k, ratio);
  return canvas.toDataURL('image/png');
}
