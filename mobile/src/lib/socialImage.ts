import { File as ExpoFile, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { Platform } from 'react-native';
import QRCode from 'qrcode';
import { SOCIAL_STAMPS, type SocialCard } from '../data/socialCard';
import type { PreparedPhoto } from './cutoutPhoto';

export const STORY_SIZE = { width: 1080, height: 1920, file: 'story' } as const;
export const FEED_SIZE = { width: 1080, height: 1350, file: 'feed' } as const;
export type SocialSize = typeof STORY_SIZE | typeof FEED_SIZE;

const ATHLETIC = '"CollegeMatch Athletic", Impact, "Arial Narrow", sans-serif';

let fontReady: Promise<void> | null = null;

function loadAthleticFont(): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve();
  if (!fontReady) {
    fontReady = (async () => {
      try {
        const face = new FontFace('CollegeMatch Athletic', 'url(/fonts/bebas-neue.woff2)');
        await face.load();
        document.fonts.add(face);
      } catch {
        // Impact is the fallback when the condensed font cannot load.
      }
    })();
  }
  return fontReady;
}

export async function renderSocialPng(card: SocialCard, photo: PreparedPhoto | null, size: SocialSize): Promise<Uint8Array> {
  if (typeof document === 'undefined') throw new Error('Saving the image works in the web app.');
  await loadAthleticFont();
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not draw the image.');
  drawCard(ctx, card, photo, size.width, size.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Could not draw the image.');
  return new Uint8Array(await blob.arrayBuffer());
}

export async function shareSocialPng(bytes: Uint8Array, filename: string): Promise<'shared' | 'downloaded'> {
  if (Platform.OS === 'web') return shareOnWeb(bytes, filename);
  const file = new ExpoFile(Paths.cache, filename);
  file.write(bytes);
  if (await isAvailableAsync()) {
    await shareAsync(file.uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: 'Social profile' });
    return 'shared';
  }
  return 'downloaded';
}

async function shareOnWeb(bytes: Uint8Array, filename: string): Promise<'shared' | 'downloaded'> {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  const blob = new Blob([copy], { type: 'image/png' });
  const file = new File([blob], filename, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: 'CollegeMatch' });
      return 'shared';
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return 'shared';
    }
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return 'downloaded';
}

function drawCard(
  ctx: CanvasRenderingContext2D,
  card: SocialCard,
  photo: PreparedPhoto | null,
  width: number,
  height: number,
): void {
  const story = height >= 1600;
  const frame = story ? 28 : 22;
  ctx.save();
  rounded(ctx, 0, 0, width, height, story ? 8 : 6);
  ctx.clip();
  const foil = ctx.createLinearGradient(0, 0, width, height);
  foil.addColorStop(0, '#F8E7A0');
  foil.addColorStop(0.18, '#FFFDF6');
  foil.addColorStop(0.36, '#D8F26A');
  foil.addColorStop(0.55, '#C6A15A');
  foil.addColorStop(0.74, '#F4F1EA');
  foil.addColorStop(1, '#9BE15D');
  ctx.fillStyle = foil;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  const innerX = frame;
  const innerY = frame;
  const innerW = width - frame * 2;
  const innerH = height - frame * 2;
  ctx.save();
  rounded(ctx, innerX, innerY, innerW, innerH, 36);
  ctx.clip();
  const field = ctx.createLinearGradient(innerX, innerY, innerX + innerW, innerY + innerH);
  field.addColorStop(0, '#145C3A');
  field.addColorStop(0.42, '#0B2E22');
  field.addColorStop(1, '#07140F');
  ctx.fillStyle = field;
  ctx.fillRect(innerX, innerY, innerW, innerH);
  halftone(ctx, innerX, innerY, innerW, innerH);
  const glow = ctx.createRadialGradient(width / 2, story ? 820 : 560, 40, width / 2, story ? 820 : 560, story ? 620 : 420);
  glow.addColorStop(0, 'rgba(216, 242, 106, 0.28)');
  glow.addColorStop(1, 'rgba(216, 242, 106, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(innerX, innerY, innerW, innerH);
  ctx.restore();

  ctx.save();
  rounded(ctx, innerX + 10, innerY + 10, innerW - 20, innerH - 20, 28);
  ctx.strokeStyle = 'rgba(244, 241, 234, 0.35)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  const contentX = innerX + (story ? 44 : 36);
  const contentW = innerW - (story ? 88 : 72);
  const footerH = story ? 196 : 172;
  const footerY = innerY + innerH - footerH - (story ? 24 : 18);
  const headerH = story ? 72 : 58;
  const belowPhoto =
    measureIdentity(card, story) +
    measureStats(card.stats.length, story) +
    (card.honors.length ? (story ? 78 : 64) : 0) +
    (card.majors ? (story ? 52 : 44) : 0) +
    (card.quote ? (story ? 96 : 80) : 0) +
    (story ? 36 : 28);
  const photoTop = innerY + (story ? 28 : 22) + headerH;
  const photoH = Math.max(story ? 340 : 240, footerY - photoTop - belowPhoto - 12);
  const photoW = contentW;
  const photoX = contentX;

  drawHeader(ctx, card, contentX, innerY + (story ? 36 : 28), contentW, story);

  drawPhotoPanel(ctx, card, photo, photoX, photoTop, photoW, photoH);

  const nameBand = story ? 168 : 132;
  const scrim = ctx.createLinearGradient(0, photoTop + photoH - nameBand - 40, 0, photoTop + photoH);
  scrim.addColorStop(0, 'rgba(7, 20, 15, 0)');
  scrim.addColorStop(0.45, 'rgba(7, 20, 15, 0.78)');
  scrim.addColorStop(1, 'rgba(7, 20, 15, 0.94)');
  ctx.fillStyle = scrim;
  ctx.fillRect(photoX, photoTop + photoH - nameBand - 30, photoW, nameBand + 30);
  drawNameBlock(ctx, card, contentX + 8, photoTop + photoH - (story ? 28 : 20), contentW - 16, story);

  let cursor = photoTop + photoH + (story ? 18 : 14);
  cursor = drawIdentity(ctx, card, contentX, cursor, contentW, story);
  cursor = drawStatGrid(ctx, card, contentX, cursor, contentW, story);
  cursor = drawHonorBadges(ctx, card.honors, contentX, cursor, contentW, story);
  cursor = drawMajors(ctx, card.majors, contentX, cursor, contentW, story);
  drawQuote(ctx, card, contentX, cursor, contentW, story);
  drawFooter(ctx, card, contentX, footerY, contentW, footerH, story);
  if (card.stamp) drawStamp(ctx, card, width - (story ? 250 : 200), photoTop + (story ? 36 : 28), story);
}

function drawPhotoPanel(
  ctx: CanvasRenderingContext2D,
  card: SocialCard,
  photo: PreparedPhoto | null,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.save();
  rounded(ctx, x, y, w, h, 28);
  ctx.clip();
  if (photo?.image && photo.cutout) {
    ctx.fillStyle = '#0E4A32';
    ctx.fillRect(x, y, w, h);
    drawCutout(ctx, photo.image, x + w * 0.18, y, w * 0.64, h);
  } else if (photo?.image) {
    cover(ctx, photo.image, x, y, w, h);
  } else {
    ctx.fillStyle = '#146C43';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#D8F26A';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `400 ${Math.round(Math.min(w, h) * 0.28)}px ${ATHLETIC}`;
    ctx.fillText(initials(card.name), x + w / 2, y + h * 0.38);
    if (card.jerseyNumber != null) {
      ctx.globalAlpha = 0.2;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'alphabetic';
      ctx.font = `${Math.round(h * 0.42)}px ${ATHLETIC}`;
      ctx.fillText(String(card.jerseyNumber), x + w - 28, y + h * 0.34);
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
  ctx.save();
  rounded(ctx, x, y, w, h, 28);
  ctx.strokeStyle = '#D8F26A';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.restore();
}

function drawCutout(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const scale = Math.min(w / image.width, h / image.height);
  const dw = image.width * scale;
  const dh = image.height * scale;
  const dx = x + (w - dw) / 2;
  const dy = y + h - dh;
  ctx.save();
  ctx.shadowColor = 'rgba(216, 242, 106, 0.85)';
  ctx.shadowBlur = 36;
  ctx.drawImage(image, dx, dy, dw, dh);
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.filter = 'brightness(2)';
  const ring = 4;
  for (let step = 0; step < 8; step += 1) {
    const angle = (Math.PI * 2 * step) / 8;
    ctx.drawImage(image, dx + Math.cos(angle) * ring, dy + Math.sin(angle) * ring, dw, dh);
  }
  ctx.restore();
  ctx.drawImage(image, dx, dy, dw, dh);
}

function drawFramedPhoto(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.save();
  arch(ctx, x, y, w, h);
  ctx.clip();
  cover(ctx, image, x, y, w, h);
  const fade = ctx.createRadialGradient(x + w / 2, y + h * 0.42, w * 0.2, x + w / 2, y + h * 0.5, w * 0.72);
  fade.addColorStop(0, 'rgba(0, 0, 0, 0)');
  fade.addColorStop(1, 'rgba(7, 20, 15, 0.55)');
  ctx.fillStyle = fade;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
  ctx.save();
  arch(ctx, x, y, w, h);
  ctx.strokeStyle = '#D8F26A';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.restore();
}

function drawMonogram(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, w: number, h: number): void {
  ctx.save();
  arch(ctx, x, y, w, h);
  ctx.fillStyle = '#146C43';
  ctx.fill();
  ctx.fillStyle = '#D8F26A';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `400 ${Math.round(h * 0.28)}px ${ATHLETIC}`;
  ctx.fillText(initials(name), x + w / 2, y + h * 0.48);
  ctx.restore();
}

function drawHeader(
  ctx: CanvasRenderingContext2D,
  card: SocialCard,
  x: number,
  y: number,
  width: number,
  story: boolean,
): void {
  const year = `CLASS OF ${card.gradYear}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#D8F26A';
  const yearSize = fitWidth(ctx, year, width * 0.56, story ? 48 : 36, 22);
  ctx.font = `${yearSize}px ${ATHLETIC}`;
  track(ctx, '1px');
  ctx.fillText(year, x, y + (story ? 28 : 22));
  track(ctx, '0px');
  ctx.textAlign = 'right';
  ctx.fillStyle = '#F4F1EA';
  const sportSize = fitWidth(ctx, card.sport.toUpperCase(), width * 0.4, story ? 36 : 28, 16);
  ctx.font = `${sportSize}px ${ATHLETIC}`;
  ctx.fillText(card.sport.toUpperCase(), x + width, y + (story ? 28 : 22));
}

function drawNameBlock(
  ctx: CanvasRenderingContext2D,
  card: SocialCard,
  x: number,
  bottom: number,
  width: number,
  story: boolean,
): void {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#F7F4EE';
  const name = card.name.toUpperCase();
  const nameSize = fitWidth(ctx, name, width, story ? 96 : 76, story ? 42 : 34);
  ctx.font = `${nameSize}px ${ATHLETIC}`;
  ctx.fillText(name, x, bottom - (story ? 18 : 12));
}

function packLines(ctx: CanvasRenderingContext2D, text: string, width: number, size: number, maxLines: number): string[] {
  const parts = text.split(/\s*\/\s*/).map((part) => part.trim()).filter(Boolean);
  ctx.font = `${size}px ${ATHLETIC}`;
  const lines: string[] = [];
  let current = '';
  for (const part of parts) {
    const next = current ? `${current} / ${part}` : part;
    if (current && ctx.measureText(next).width > width) {
      lines.push(current);
      current = part;
    } else current = next;
  }
  if (current) lines.push(current);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = fitText(ctx, `${kept[maxLines - 1]} / ${lines.slice(maxLines).join(' / ')}`, width, size);
  return kept;
}

function measureIdentity(card: SocialCard, story: boolean): number {
  const lines =
    (card.position ? 2 : 0) +
    (card.club ? 1 : 0) +
    (card.highSchool ? 1 : 0) +
    (card.leagues.length ? 1 : 0) +
    (card.levelBadges.length ? 1 : 0);
  if (lines === 0) return 0;
  return lines * (story ? 36 : 30) + 8;
}

function drawIdentity(
  ctx: CanvasRenderingContext2D,
  card: SocialCard,
  x: number,
  y: number,
  width: number,
  story: boolean,
): number {
  if (!card.position && !card.club && !card.highSchool && card.leagues.length === 0 && card.levelBadges.length === 0) return y;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  let pen = y + (story ? 28 : 24);
  if (card.position) {
    const size = story ? 30 : 24;
    const lines = packLines(ctx, card.position.toUpperCase(), width, size, 2);
    ctx.fillStyle = '#D8F26A';
    ctx.font = `${size}px ${ATHLETIC}`;
    lines.forEach((line) => {
      ctx.fillText(line, x, pen);
      pen += story ? 34 : 28;
    });
  }
  if (card.club) {
    ctx.fillStyle = '#F7F4EE';
    const size = fitWidth(ctx, card.club.toUpperCase(), width, story ? 40 : 32, 18);
    ctx.font = `${size}px ${ATHLETIC}`;
    ctx.fillText(card.club.toUpperCase(), x, pen);
    pen += story ? 40 : 34;
  }
  if (card.highSchool) {
    ctx.fillStyle = '#D5E6DC';
    const label = card.highSchool.toUpperCase();
    const size = fitWidth(ctx, label, width, story ? 30 : 24, 16);
    ctx.font = `${size}px ${ATHLETIC}`;
    ctx.fillText(label, x, pen);
    pen += story ? 36 : 30;
  }
  if (card.leagues.length) {
    drawPills(ctx, card.leagues, x, pen - (story ? 22 : 18), width, story ? 36 : 30, true);
    pen += story ? 44 : 38;
  }
  if (card.levelBadges.length) {
    drawPills(ctx, card.levelBadges, x, pen - (story ? 18 : 14), width, story ? 34 : 28, false);
    pen += story ? 42 : 36;
  }
  return pen;
}

function measureStats(count: number, story: boolean): number {
  if (count === 0) return 0;
  const cols = count <= 3 ? count : 4;
  const rows = Math.ceil(count / cols);
  const rowH = story ? 108 : 92;
  return rows * rowH + (rows - 1) * 10 + 8;
}

function drawStatGrid(
  ctx: CanvasRenderingContext2D,
  card: SocialCard,
  x: number,
  y: number,
  width: number,
  story: boolean,
): number {
  const tiles = card.stats;
  if (tiles.length === 0) return y;
  const cols = tiles.length <= 3 ? tiles.length : 4;
  const gap = 10;
  const rowH = story ? 108 : 92;
  const tileW = (width - gap * (cols - 1)) / cols;
  tiles.forEach((stat, index) => {
    const left = x + (index % cols) * (tileW + gap);
    const top = y + Math.floor(index / cols) * (rowH + gap);
    rounded(ctx, left, top, tileW, rowH, 16);
    ctx.fillStyle = 'rgba(244, 241, 234, 0.1)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(216, 242, 106, 0.75)';
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#D8F26A';
    ctx.font = `${story ? 22 : 18}px ${ATHLETIC}`;
    ctx.fillText(stat.label.toUpperCase(), left + 14, top + (story ? 32 : 28));
    ctx.fillStyle = '#F7F4EE';
    const valueSize = fitWidth(ctx, stat.value, tileW - 28, story ? 40 : 32, 16);
    ctx.font = `${valueSize}px ${ATHLETIC}`;
    ctx.fillText(stat.value, left + 14, top + rowH - (story ? 22 : 18));
  });
  const rows = Math.ceil(tiles.length / cols);
  return y + rows * rowH + (rows - 1) * gap + 12;
}

function drawHonorBadges(
  ctx: CanvasRenderingContext2D,
  honors: string[],
  x: number,
  y: number,
  width: number,
  story: boolean,
): number {
  if (honors.length === 0) return y;
  const height = drawPills(ctx, honors, x, y, width, story ? 40 : 34, false);
  return y + height + 10;
}

function drawPills(
  ctx: CanvasRenderingContext2D,
  labels: string[],
  x: number,
  y: number,
  width: number,
  height: number,
  featuredFirst: boolean,
): number {
  const gap = 8;
  let cursor = x;
  let row = 0;
  const maxRows = 2;
  labels.forEach((label, index) => {
    const text = label.toUpperCase();
    ctx.font = `${Math.round(height * 0.46)}px ${ATHLETIC}`;
    const pillW = Math.min(width, ctx.measureText(text).width + 28);
    if (cursor > x && cursor + pillW > x + width) {
      if (row + 1 >= maxRows) return;
      row += 1;
      cursor = x;
    }
    const top = y + row * (height + gap);
    rounded(ctx, cursor, top, pillW, height, height / 2);
    const featured = featuredFirst && index === 0 && row === 0;
    ctx.fillStyle = featured || !featuredFirst ? '#D8F26A' : 'transparent';
    if (!featured && featuredFirst) {
      ctx.fillStyle = 'rgba(216, 242, 106, 0.14)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#D8F26A';
      ctx.stroke();
    } else {
      ctx.fill();
    }
    ctx.fillStyle = featured || !featuredFirst ? '#0C3B2C' : '#D8F26A';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const shown = fitText(ctx, text, pillW - 20, Math.round(height * 0.46));
    ctx.fillText(shown, cursor + pillW / 2, top + height / 2 + 1);
    cursor += pillW + gap;
  });
  return (row + 1) * height + row * gap;
}

function drawMajors(
  ctx: CanvasRenderingContext2D,
  majors: string,
  x: number,
  y: number,
  width: number,
  story: boolean,
): number {
  if (!majors) return y;
  const text = majors.toUpperCase();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#D5E6DC';
  const size = fitWidth(ctx, text, width, story ? 28 : 22, 14);
  ctx.font = `${size}px ${ATHLETIC}`;
  ctx.fillText(text, x, y + (story ? 28 : 24));
  return y + (story ? 44 : 38);
}

function drawQuote(
  ctx: CanvasRenderingContext2D,
  card: SocialCard,
  x: number,
  y: number,
  width: number,
  story: boolean,
): void {
  const text = card.quote.trim();
  if (!text) return;
  const size = story ? 26 : 22;
  const lines = wrapLine(ctx, text, width - 28, size);
  ctx.fillStyle = '#D8F26A';
  ctx.fillRect(x, y + 4, 6, lines.length * (size + 6));
  ctx.fillStyle = '#F7F4EE';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `${size}px ${ATHLETIC}`;
  lines.forEach((line, index) => ctx.fillText(line, x + 18, y + size + index * (size + 6)));
  if (story && card.aside) {
    const extra = wrapLine(ctx, card.aside, width - 28, 22).slice(0, 1);
    ctx.fillStyle = '#D5E6DC';
    ctx.font = `22px ${ATHLETIC}`;
    extra.forEach((line) => ctx.fillText(line, x + 18, y + lines.length * (size + 6) + 28));
  }
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  card: SocialCard,
  x: number,
  y: number,
  width: number,
  height: number,
  story: boolean,
): void {
  const qr = story ? 132 : 116;
  const target = card.bioUrl || card.highlightUrl || card.site;
  drawQr(ctx, target, x, y + (height - qr) / 2, qr);
  const textX = x + qr + 20;
  const textW = width - qr - 20;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const lines: { text: string; color: string; size: number }[] = [{ text: 'COLLEGEMATCH', color: '#F7F4EE', size: story ? 32 : 26 }];
  if (card.bioLink) {
    lines.push({ text: 'HER BIO', color: '#D8F26A', size: story ? 20 : 16 });
    lines.push({ text: card.bioLink.toUpperCase(), color: '#F7F4EE', size: story ? 24 : 20 });
  }
  if (card.filmLink) {
    lines.push({ text: 'FILM', color: '#D8F26A', size: story ? 20 : 16 });
    lines.push({ text: card.filmLink.toUpperCase(), color: '#F7F4EE', size: story ? 24 : 20 });
  }
  if (!card.bioLink && !card.filmLink) {
    lines.push({ text: 'FIND YOUR COLLEGE MATCH', color: '#D8F26A', size: story ? 22 : 18 });
  }
  const block = lines.reduce((sum, line) => sum + line.size + 6, 0);
  let pen = y + (height - block) / 2 + lines[0].size;
  lines.forEach((line) => {
    ctx.fillStyle = line.color;
    const size = fitWidth(ctx, line.text, textW, line.size, 12);
    ctx.font = `${size}px ${ATHLETIC}`;
    ctx.fillText(line.text, textX, pen);
    pen += line.size + 6;
  });
}

function drawStamp(ctx: CanvasRenderingContext2D, card: SocialCard, x: number, y: number, story: boolean): void {
  const spec = SOCIAL_STAMPS.find((item) => item.id === card.stamp);
  if (!spec) return;
  const school = card.schoolColors;
  const fill = school ? school[0] : spec.id === 'uncommitted' ? 'rgba(7, 20, 15, 0.2)' : '#D8F26A';
  const ink = school ? school[1] : '#0C3B2C';
  const width = card.schoolName ? (story ? 390 : 320) : story ? 280 : 230;
  const schoolLines = card.schoolName ? wrapLine(ctx, card.schoolName.toUpperCase(), width - 56, story ? 20 : 16) : [];
  const height = (story ? 78 : 66) + schoolLines.length * (story ? 24 : 20);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.22);
  ribbon(ctx, width, height);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = ink;
  ctx.stroke();
  ribbon(ctx, width - 16, height - 16);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lines = spec.lines;
  const lineH = story ? 30 : 24;
  const schoolH = story ? 22 : 18;
  const blockH = lines.length * lineH + schoolLines.length * schoolH;
  let pen = -blockH / 2 + lineH / 2;
  lines.forEach((line) => {
    ctx.font = `${story ? 34 : 26}px ${ATHLETIC}`;
    ctx.fillText(line, 0, pen);
    pen += lineH;
  });
  schoolLines.forEach((line) => {
    ctx.font = `${schoolH}px ${ATHLETIC}`;
    ctx.fillText(line, 0, pen);
    pen += schoolH;
  });
  ctx.restore();
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((part) => part[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function fitWidth(ctx: CanvasRenderingContext2D, text: string, max: number, start: number, min: number): number {
  let size = start;
  while (size > min) {
    ctx.font = `${size}px ${ATHLETIC}`;
    if (ctx.measureText(text).width <= max) return size;
    size -= 2;
  }
  return min;
}

function wrapLine(ctx: CanvasRenderingContext2D, text: string, max: number, size: number): string[] {
  ctx.font = `${size}px ${ATHLETIC}`;
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width > max && current) {
      lines.push(current);
      current = word;
    } else current = next;
  }
  if (current) lines.push(current);
  return lines.slice(0, 2).map((line) => fitText(ctx, line, max, size));
}

function fitText(ctx: CanvasRenderingContext2D, text: string, max: number, size: number): string {
  ctx.font = `${size}px ${ATHLETIC}`;
  if (ctx.measureText(text).width <= max) return text;
  let next = text;
  while (next.length > 1 && ctx.measureText(`${next}…`).width > max) next = next.slice(0, -1);
  return `${next}…`;
}

function track(ctx: CanvasRenderingContext2D, value: string): void {
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = value;
}

function cover(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): void {
  const scale = Math.max(dw / image.width, dh / image.height);
  const sw = dw / scale;
  const sh = dh / scale;
  ctx.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, dx, dy, dw, dh);
}

function halftone(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.save();
  ctx.fillStyle = 'rgba(216, 242, 106, 0.09)';
  const gap = 18;
  for (let row = 0; row < h; row += gap) {
    for (let col = (row / gap) % 2 === 0 ? 0 : gap / 2; col < w; col += gap) {
      ctx.beginPath();
      ctx.arc(x + col, y + row, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function arch(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  const radius = w / 2;
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + radius);
  ctx.arc(x + radius, y + radius, radius, Math.PI, 0);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}

function ribbon(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const notch = Math.min(22, h * 0.28);
  ctx.beginPath();
  ctx.moveTo(-w / 2 + notch, -h / 2);
  ctx.lineTo(w / 2 - notch, -h / 2);
  ctx.lineTo(w / 2, 0);
  ctx.lineTo(w / 2 - notch, h / 2);
  ctx.lineTo(-w / 2 + notch, h / 2);
  ctx.lineTo(-w / 2, 0);
  ctx.closePath();
}

function drawQr(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number): void {
  const code = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const modules = code.modules.size;
  const pad = 8;
  rounded(ctx, x - pad, y - pad, size + pad * 2, size + pad * 2, 12);
  ctx.fillStyle = '#FFFCF7';
  ctx.fill();
  const cell = size / modules;
  ctx.fillStyle = '#0C3B2C';
  for (let row = 0; row < modules; row += 1) {
    for (let col = 0; col < modules; col += 1) {
      if (code.modules.get(row, col)) ctx.fillRect(x + col * cell, y + row * cell, cell + 0.4, cell + 0.4);
    }
  }
}
