/**
 * Draws what a projection screen shows: the real image blurred by the geometric blur circle,
 * or just a dim patch of spreading light when no real image exists.
 */
import type { ScreenInfo } from '../scenes/compute';
import type { BenchResult } from '../physics/models';

export const SCREEN_CM = 14;

export function drawScreen(
  g: CanvasRenderingContext2D,
  W: number,
  H: number,
  info: ScreenInfo,
  bench: BenchResult,
  objectType: string,
  aperture: number,
) {
  const pxPerCm = W / SCREEN_CM;
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.fillStyle = '#2f343c';
  g.fillRect(0, 0, W, H);
  // faint grid so sharpness is easy to judge
  g.strokeStyle = 'rgba(255,255,255,0.06)';
  g.lineWidth = 1;
  for (let i = 0; i <= SCREEN_CM; i += 5) {
    g.beginPath();
    g.moveTo(i * pxPerCm, 0);
    g.lineTo(i * pxPerCm, H);
    g.stroke();
    g.beginPath();
    g.moveTo(0, i * pxPerCm);
    g.lineTo(W, i * pxPerCm);
    g.stroke();
  }
  const cx = W / 2;
  const cy = H / 2;
  g.globalCompositeOperation = 'lighter';

  if (!info.canFormImage) {
    // diverging (or parallel) light: a broad, dim patch – no picture
    const s = bench.sol;
    const xs = info.x;
    let width = 2 * aperture;
    if (Number.isFinite(s.v) && Math.abs(s.v) > 1e-6) width = (2 * aperture * Math.abs(xs - s.v)) / Math.abs(s.v);
    const r = Math.min(W, (width / 2) * pxPerCm);
    const grd = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(4, r));
    const k = Math.min(0.55, 0.55 * (aperture * 2) / Math.max(aperture * 2, width));
    grd.addColorStop(0, `rgba(255,190,120,${k})`);
    grd.addColorStop(1, 'rgba(255,190,120,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(cx, cy, Math.max(4, r), 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = 'source-over';
    return;
  }

  // build the sharp image once on an offscreen canvas
  const hPx = info.imageHeightOnScreen * pxPerCm; // negative = below axis (inverted)
  const sc = document.createElement('canvas');
  sc.width = W;
  sc.height = H;
  const s = sc.getContext('2d')!;
  s.translate(cx, cy);
  const dir = hPx >= 0 ? -1 : 1; // canvas y grows downwards
  const L = Math.abs(hPx);
  if (objectType === 'candle') {
    const flame = Math.min(L * 0.35, 40);
    const body = L - flame;
    const w = Math.max(3, L * 0.2);
    s.fillStyle = '#f1dcc0';
    s.fillRect(-w / 2, dir < 0 ? -body : 0, w, body);
    s.fillStyle = '#ffb347';
    s.beginPath();
    s.ellipse(0, dir * (body + flame / 2), Math.max(2, w * 0.45), flame / 2, 0, 0, Math.PI * 2);
    s.fill();
    s.fillStyle = '#fff3c9';
    s.beginPath();
    s.ellipse(0, dir * (body + flame * 0.55), Math.max(1, w * 0.22), flame / 3.2, 0, 0, Math.PI * 2);
    s.fill();
  } else {
    const head = Math.min(L * 0.4, 16);
    const w = Math.max(2, Math.min(6, L * 0.08));
    s.fillStyle = '#ffd9a0';
    s.fillRect(-w / 2, dir < 0 ? -(L - head) : 0, w, L - head);
    s.beginPath();
    s.moveTo(-head * 0.6, dir * (L - head));
    s.lineTo(head * 0.6, dir * (L - head));
    s.lineTo(0, dir * L);
    s.closePath();
    s.fill();
  }

  const blurPx = Math.min(W * 1.5, info.blur * pxPerCm);
  const N = blurPx < 1 ? 1 : Math.min(90, 12 + Math.round(blurPx * 1.2));
  // dimmer when the light is spread over a bigger patch
  const brightness = Math.min(1, 1.6 / Math.max(1, Math.sqrt(blurPx / 6)));
  g.globalAlpha = Math.min(1, (1 / N) * 1.4) * brightness;
  for (let k = 0; k < N; k++) {
    const r = N === 1 ? 0 : Math.sqrt((k + 0.5) / N) * (blurPx / 2);
    const a = k * 2.399963;
    g.drawImage(sc, Math.cos(a) * r, Math.sin(a) * r);
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
}
