import { PANELS, TEMPLATE_HEIGHT, TEMPLATE_WIDTH, carToTemplate, panelById, panelPixelSize } from './layout';

/**
 * The fallback livery: a simple two-colour design drawn from a team's colours,
 * so the grid is never blank. It is drawn in template layout and goes through
 * the same projection as a painted livery.
 *
 * Works with a browser CanvasRenderingContext2D or a compatible Node canvas.
 */
export function drawFallbackLivery(ctx: CanvasRenderingContext2D, primary: string, secondary: string) {
  ctx.clearRect(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
  for (const p of PANELS) {
    const { w, h } = panelPixelSize(p);
    ctx.fillStyle = primary;
    // Slight overdraw so filtering at panel edges never pulls in transparency.
    ctx.fillRect(p.x - 4, p.y - 4, w + 8, h + 8);
  }

  // Twin stripes, where the model's own Stripe faces are (x = ±0.075..0.25).
  const stripeX: [number, number][] = [
    [0.075, 0.25],
    [-0.25, -0.075],
  ];
  ctx.fillStyle = secondary;
  const top = panelById('top');
  for (const [x0, x1] of stripeX) {
    const a = carToTemplate(top, [x0, 0, -2.15]);
    const b = carToTemplate(top, [x1, 0, 2.15]);
    rect(ctx, a, b);
  }
  for (const id of ['front', 'rear'] as const) {
    const p = panelById(id);
    for (const [x0, x1] of stripeX) {
      rect(ctx, carToTemplate(p, [x0, 0.72, 0]), carToTemplate(p, [x1, 1.65, 0]));
    }
  }

  // Side swoosh: a band rising from the front wheel to the rear pillar.
  for (const id of ['left', 'right'] as const) {
    const p = panelById(id);
    const pts: [number, number, number][] = [
      [0, 0.24, 2.15],
      [0, 0.5, 2.15],
      [0, 1.02, -2.15],
      [0, 0.72, -2.15],
    ];
    ctx.beginPath();
    pts.forEach((pt, i) => {
      const [px, py] = carToTemplate(p, pt);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fill();
  }
}

function rect(ctx: CanvasRenderingContext2D, a: [number, number], b: [number, number]) {
  ctx.fillRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
}
