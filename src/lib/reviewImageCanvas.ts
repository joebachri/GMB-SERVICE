export async function resizePhotoFileToDataUrl(
  file: File,
  maxDimension = 960
): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Impossible de lire le fichier image.'));
    };
    reader.onerror = () => reject(new Error('Erreur de lecture du fichier image.'));
    reader.readAsDataURL(file);
  });

  const img = await loadImage(rawUrl);
  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawUrl;

  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', 0.84);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Chargement de l’image impossible.'));
    img.src = src;
  });
}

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

export async function renderPersonalizedReviewCanvas(
  canvas: HTMLCanvasElement,
  params: {
    clientFirstName: string;
    businessName: string;
    tradeName: string;
    photoDataUrl?: string;
  }
): Promise<string> {
  const width = 900;
  const height = 600;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Fond : photo de l'artisan ou visuel studio pro par défaut
  if (params.photoDataUrl) {
    try {
      const img = await loadImage(params.photoDataUrl);
      const imgRatio = img.width / img.height;
      const canvasRatio = width / height;
      let drawW = width;
      let drawH = height;
      let offsetX = 0;
      let offsetY = 0;

      if (imgRatio > canvasRatio) {
        drawW = height * imgRatio;
        offsetX = (width - drawW) / 2;
      } else {
        drawH = width / imgRatio;
        offsetY = (height - drawH) / 2;
      }

      ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

      // Voile progressif bas pour garantir la lisibilité du badge
      const grad = ctx.createLinearGradient(0, height * 0.3, 0, height);
      grad.addColorStop(0, 'rgba(15, 23, 42, 0.08)');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0.72)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    } catch {
      drawDefaultVisualBackground(ctx, width, height);
    }
  } else {
    drawDefaultVisualBackground(ctx, width, height);
  }

  // En-tête subtil avec 5 étoiles dorées
  ctx.save();
  drawRoundedRect(ctx, 44, 40, 210, 46, 23);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.fill();
  ctx.font = 'bold 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#F59E0B';
  ctx.textBaseline = 'middle';
  ctx.fillText('★ ★ ★ ★ ★', 66, 64);
  ctx.restore();

  // Carte badge élégante en bas
  const cardX = 44;
  const cardY = 380;
  const cardW = width - 88;
  const cardH = 176;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.fill();
  ctx.restore();

  // Trait d'accent bleu Business Pro Local en haut du badge
  ctx.save();
  drawRoundedRect(ctx, cardX + 28, cardY + 24, 58, 6, 3);
  ctx.fillStyle = '#1D4ED8';
  ctx.fill();
  ctx.restore();

  const firstName = params.clientFirstName.trim();
  const thankYouLine = firstName
    ? `Merci ${firstName} pour votre confiance !`
    : 'Merci pour votre confiance !';

  ctx.fillStyle = '#0F172A';
  ctx.font = '800 34px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText(truncateCanvasText(ctx, thankYouLine, cardW - 60), cardX + 28, cardY + 46);

  ctx.fillStyle = '#1D4ED8';
  ctx.font = '700 23px "DM Sans", system-ui, sans-serif';
  ctx.fillText(truncateCanvasText(ctx, params.businessName, cardW - 60), cardX + 28, cardY + 98);

  ctx.fillStyle = '#475569';
  ctx.font = '500 18px "DM Sans", system-ui, sans-serif';
  ctx.fillText(
    truncateCanvasText(
      ctx,
      `${params.tradeName} · Votre avis en 20 secondes compte énormément`,
      cardW - 60
    ),
    cardX + 28,
    cardY + 134
  );

  return canvas.toDataURL('image/png');
}

function drawDefaultVisualBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
) {
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#1E3A8A');
  bg.addColorStop(0.55, '#1D4ED8');
  bg.addColorStop(1, '#0F172A');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Motifs géométriques sobres
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.beginPath();
  ctx.arc(width - 90, 90, 170, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.beginPath();
  ctx.arc(130, 170, 110, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 310);
  ctx.lineTo(width, 230);
  ctx.stroke();
  ctx.restore();
}

function truncateCanvasText(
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
