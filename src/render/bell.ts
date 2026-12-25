/** The ship's bell, hanging from (0, 0). `swing` tilts it on its hook, and the clapper trails behind. */
export function paintBell(ctx: CanvasRenderingContext2D, s: number, swing = 0): void {
  ctx.save();
  ctx.rotate(swing);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#ffe08a';
  ctx.lineWidth = s * 0.16;
  // The hook.
  ctx.beginPath();
  ctx.arc(0, s * 0.2, s * 0.17, 0, Math.PI * 2);
  ctx.stroke();
  // The clapper goes first: the lip hides its rod.
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(-Math.sin(swing) * s * 0.5, s * 1.62, s * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#a8690f';
  ctx.beginPath();
  ctx.moveTo(-s * 0.2, s * 0.42);
  ctx.quadraticCurveTo(-s * 0.56, s * 0.5, -s * 0.56, s * 0.98);
  ctx.quadraticCurveTo(-s * 0.56, s * 1.28, -s * 0.82, s * 1.5);
  ctx.lineTo(s * 0.82, s * 1.5);
  ctx.quadraticCurveTo(s * 0.56, s * 1.28, s * 0.56, s * 0.98);
  ctx.quadraticCurveTo(s * 0.56, s * 0.5, s * 0.2, s * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Somebody polishes it.
  ctx.strokeStyle = '#fff3c4';
  ctx.lineWidth = s * 0.12;
  ctx.beginPath();
  ctx.moveTo(-s * 0.26, s * 0.76);
  ctx.quadraticCurveTo(-s * 0.32, s * 0.95, -s * 0.3, s * 1.14);
  ctx.stroke();
  ctx.restore();
}
