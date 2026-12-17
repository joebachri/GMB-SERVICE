import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { slugifyBusinessName } from './urlSafety';

export async function generateQrDataUrl(
  url: string,
  darkColor = '#0F172A'
): Promise<string> {
  return QRCode.toDataURL(url, {
    width: 600,
    margin: 2,
    color: {
      dark: darkColor,
      light: '#FFFFFF',
    },
    errorCorrectionLevel: 'M',
  });
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [29, 78, 216];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [r, g, b];
}

export async function downloadA4PosterPdf(params: {
  businessName: string;
  tradeName: string;
  city: string;
  headline: string;
  subheadline: string;
  themeHex: string;
  reviewUrl: string;
  noteGoogle?: number;
  footerCredit?: string;
}): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const [r, g, b] = hexToRgb(params.themeHex);

  // Fond général blanc pur
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');

  // Bande supérieure couleur thème
  doc.setFillColor(r, g, b);
  doc.rect(0, 0, pageWidth, 54, 'F');

  // Nom entreprise + métier dans le bandeau
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text(params.businessName, pageWidth / 2, 24, {
    align: 'center',
    maxWidth: 180,
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.text(`${params.tradeName} · ${params.city}`, pageWidth / 2, 37, {
    align: 'center',
    maxWidth: 180,
  });

  // Grand titre accrocheur
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  const headlineLines = doc.splitTextToSize(params.headline, 168);
  doc.text(headlineLines, pageWidth / 2, 76, { align: 'center' });

  const afterHeadlineY = 76 + headlineLines.length * 10 + 4;
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(13);
  const subLines = doc.splitTextToSize(params.subheadline, 160);
  doc.text(subLines, pageWidth / 2, afterHeadlineY, { align: 'center' });

  // Cadre central du QR Code
  const qrBoxSize = 104;
  const qrBoxX = (pageWidth - qrBoxSize) / 2;
  const qrBoxY = Math.max(112, afterHeadlineY + subLines.length * 6 + 10);

  doc.setDrawColor(r, g, b);
  doc.setLineWidth(1.2);
  doc.roundedRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 6, 6, 'S');

  const qrDataUrl = await generateQrDataUrl(params.reviewUrl, '#0F172A');
  doc.addImage(qrDataUrl, 'PNG', qrBoxX + 6, qrBoxY + 6, qrBoxSize - 12, qrBoxSize - 12);

  // Badge 5 étoiles vectorielles sous le QR code
  const starsY = qrBoxY + qrBoxSize + 13;
  drawFiveGoldStars(doc, pageWidth / 2, starsY, 4.2, 11);

  if (typeof params.noteGoogle === 'number') {
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(12);
    doc.text(
      `Note actuelle : ${params.noteGoogle.toFixed(1).replace('.', ',')} / 5 sur Google`,
      pageWidth / 2,
      starsY + 11,
      { align: 'center' }
    );
  }

  // Instructions simples en 3 étapes en bas de page
  const stepsY = starsY + 24;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.5);
  doc.roundedRect(20, stepsY, pageWidth - 40, 34, 4, 4, 'FD');

  doc.setTextColor(r, g, b);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Comment faire ? C’est simple et rapide (20 secondes) :', 28, stepsY + 10);

  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.text('1. Ouvrez l’appareil photo de votre téléphone', 28, stepsY + 18);
  doc.text('2. Pointez vers ce carré et touchez le lien qui apparaît', 28, stepsY + 24);
  doc.text('3. Choisissez vos étoiles et publiez votre avis — Merci beaucoup !', 28, stepsY + 30);

  // Pied de page discret
  doc.setTextColor(148, 163, 184);
  doc.setFontSize(9);
  doc.text(params.reviewUrl, pageWidth / 2, 280, { align: 'center', maxWidth: 180 });
  if (params.footerCredit) {
    doc.setFontSize(8.5);
    doc.text(params.footerCredit, pageWidth / 2, 287, { align: 'center', maxWidth: 180 });
  }

  const fileSlug = slugifyBusinessName(params.businessName);
  doc.save(`affiche-avis-${fileSlug}.pdf`);
}

function drawFiveGoldStars(
  doc: jsPDF,
  centerX: number,
  centerY: number,
  outerRadius: number,
  spacing: number
): void {
  const innerRadius = outerRadius * 0.42;
  doc.setFillColor(245, 158, 11);

  for (let s = 0; s < 5; s++) {
    const cx = centerX + (s - 2) * spacing;
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < 10; i++) {
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? outerRadius : innerRadius;
      pts.push([cx + Math.cos(angle) * rad, centerY + Math.sin(angle) * rad]);
    }
    const vectors: Array<[number, number]> = [];
    for (let i = 1; i < pts.length; i++) {
      vectors.push([pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]]);
    }
    doc.lines(vectors, pts[0][0], pts[0][1], [1, 1], 'F', true);
  }
}
