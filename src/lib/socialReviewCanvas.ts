export type SocialVisualTheme = 'light' | 'blue';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawVectorStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerRadius: number,
  innerRadius: number,
  filled: boolean
) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = filled ? '#F59E0B' : '#E2E8F0';
  ctx.fill();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().replace(/\s+/g, ' ').split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  } else if (current && lines.length === maxLines) {
    let last = lines[maxLines - 1];
    while (last.length > 4 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1);
    }
    lines[maxLines - 1] = `${last}…`;
  }

  return lines;
}

function truncateLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let result = text;
  while (result.length > 3 && ctx.measureText(`${result}…`).width > maxWidth) {
    result = result.slice(0, -1);
  }
  return `${result}…`;
}

export function renderSocialReviewCanvas(
  canvas: HTMLCanvasElement,
  params: {
    quote: string;
    authorName: string;
    rating: number;
    businessName: string;
    tradeName: string;
    city?: string;
    theme?: SocialVisualTheme;
  }
): string {
  const size = 1080;
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const theme = params.theme ?? 'blue';

  // 1. Arrière-plan carré (1080 x 1080)
  if (theme === 'blue') {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#1D4ED8');
    grad.addColorStop(0.65, '#1E3A8A');
    grad.addColorStop(1, '#0F172A');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.beginPath();
    ctx.arc(960, 120, 220, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.beginPath();
    ctx.arc(120, 960, 180, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = '#EFF6FF';
    ctx.beginPath();
    ctx.arc(980, 100, 240, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ECFDF5';
    ctx.beginPath();
    ctx.arc(110, 980, 200, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Carte blanche centrale nette
  const cardX = 84;
  const cardY = 84;
  const cardW = size - 168;
  const cardH = size - 168;

  ctx.save();
  ctx.shadowColor = theme === 'blue' ? 'rgba(15, 23, 42, 0.35)' : 'rgba(15, 23, 42, 0.09)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 16;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  if (theme === 'light') {
    ctx.save();
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  // Barre d'accent en haut de la carte
  ctx.save();
  drawRoundedRect(ctx, cardX + 64, cardY + 58, 96, 10, 5);
  ctx.fillStyle = '#1D4ED8';
  ctx.fill();
  ctx.restore();

  // Badge label en haut à droite
  ctx.fillStyle = '#64748B';
  ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'right';
  ctx.fillText('AVIS CLIENT VÉRIFIÉ', cardX + cardW - 64, cardY + 52);
  ctx.textAlign = 'left';

  // 3. 5 étoiles dorées vectorielles
  const starCount = Math.max(1, Math.min(5, Math.round(params.rating)));
  const starY = cardY + 132;
  for (let i = 0; i < 5; i++) {
    drawVectorStar(ctx, cardX + 86 + i * 54, starY, 22, 9.5, i < starCount);
  }

  // Guillemet décoratif
  ctx.fillStyle = '#DBEAFE';
  ctx.font = '900 120px Georgia, serif';
  ctx.textBaseline = 'top';
  ctx.fillText('«', cardX + 58, cardY + 188);

  // 4. Citation client centrée verticalement dans la zone de texte
  const quoteText = params.quote.trim() || 'Service impeccable et travail très soigné.';
  const fontSize = quoteText.length > 180 ? 32 : quoteText.length > 110 ? 38 : 44;
  const lineHeight = Math.round(fontSize * 1.38);
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.fillStyle = '#0F172A';
  const maxTextWidth = cardW - 140;
  const lines = wrapTextLines(ctx, `${quoteText} »`, maxTextWidth, 7);

  const blockStartY = cardY + 286;
  lines.forEach((line, idx) => {
    ctx.fillText(line, cardX + 70, blockStartY + idx * lineHeight);
  });

  // 5. Prénom du client
  const authorY = blockStartY + lines.length * lineHeight + 30;
  ctx.fillStyle = '#1D4ED8';
  ctx.font = '800 30px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    truncateLine(ctx, `— ${params.authorName.trim() || 'Client vérifié'}`, maxTextWidth),
    cardX + 70,
    Math.min(authorY, cardY + cardH - 220)
  );

  // 6. Pied de carte avec nom de l'entreprise et métier
  const footerY = cardY + cardH - 156;
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cardX + 64, footerY);
  ctx.lineTo(cardX + cardW - 64, footerY);
  ctx.stroke();

  // Pastille initiale entreprise
  ctx.save();
  drawRoundedRect(ctx, cardX + 64, footerY + 28, 76, 76, 20);
  ctx.fillStyle = '#1D4ED8';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 36px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    (params.businessName.trim()[0] || 'B').toUpperCase(),
    cardX + 102,
    footerY + 67
  );
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    truncateLine(ctx, params.businessName, cardW - 230),
    cardX + 162,
    footerY + 32
  );

  const subline = params.city
    ? `${params.tradeName} · ${params.city}`
    : params.tradeName;
  ctx.fillStyle = '#475569';
  ctx.font = '600 24px "DM Sans", system-ui, sans-serif';
  ctx.fillText(
    truncateLine(ctx, subline, cardW - 230),
    cardX + 162,
    footerY + 74
  );

  return canvas.toDataURL('image/png');
}
