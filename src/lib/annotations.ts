export type BoardTool =
  | 'view'
  | 'pen'
  | 'highlighter'
  | 'pointer-stick'
  | 'laser'
  | 'shape'
  | 'text'
  | 'sticky-note'
  | 'eraser'
  | 'spotlight';

export type ShapeKind = 'line' | 'arrow' | 'rect' | 'circle';

export interface NormPoint {
  x: number;
  y: number;
}

export interface StrokeAnnotation {
  id: string;
  kind: 'pen' | 'highlighter';
  color: string;
  widthNorm: number;
  points: NormPoint[];
}

export interface ShapeAnnotation {
  id: string;
  kind: 'shape';
  shape: ShapeKind;
  color: string;
  widthNorm: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface TextAnnotation {
  id: string;
  kind: 'text';
  color: string;
  fontNorm: number;
  x: number;
  y: number;
  text: string;
}

export interface StickyNoteAnnotation {
  id: string;
  kind: 'sticky-note';
  noteColor: string;
  x: number;
  y: number;
  widthNorm: number;
  heightNorm: number;
  text: string;
}

export type AnnotationItem =
  | StrokeAnnotation
  | ShapeAnnotation
  | TextAnnotation
  | StickyNoteAnnotation;

export interface WhiteboardPageDef {
  id: string;
  afterSlideIndex: number; // 0-based original page index after which this whiteboard appears (or -1 for start)
  title: string;
  aspectRatio: number; // width / height
}

export interface SavedDeckAnnotations {
  pages: Record<string, AnnotationItem[]>;
  whiteboards: WhiteboardPageDef[];
}

export const BOARD_COLORS = [
  { id: 'red', hex: '#EF4444', label: 'Red' },
  { id: 'blue', hex: '#2F5BEA', label: 'Cobalt Blue' },
  { id: 'green', hex: '#0B9E7D', label: 'Emerald' },
  { id: 'yellow', hex: '#FACC15', label: 'Highlighter Yellow' },
  { id: 'ink', hex: '#101828', label: 'Ink Black' },
  { id: 'white', hex: '#FFFFFF', label: 'Chalk White' },
] as const;

export const STICKY_NOTE_COLORS = [
  { id: 'yellow', hex: '#FEF08A', border: '#EAB308', label: 'Yellow Note' },
  { id: 'coral', hex: '#FED7D7', border: '#F87171', label: 'Coral Note' },
  { id: 'mint', hex: '#CCFBF1', border: '#2DD4BF', label: 'Mint Note' },
  { id: 'sky', hex: '#DBEAFE', border: '#60A5FA', label: 'Blue Note' },
] as const;

export const THICKNESS_PRESETS = [
  { id: 'thin', label: 'Thin', widthNorm: 0.0024, pxPreview: 3 },
  { id: 'medium', label: 'Medium', widthNorm: 0.0044, pxPreview: 6 },
  { id: 'thick', label: 'Thick', widthNorm: 0.0075, pxPreview: 10 },
  { id: 'bold', label: 'Bold', widthNorm: 0.012, pxPreview: 14 },
] as const;

const STORAGE_PREFIX = 'classshelf_board_v1_';

export function makeAnnotationId(): string {
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function loadDeckAnnotations(fileId: string): SavedDeckAnnotations {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${fileId}`);
    if (!raw) return { pages: {}, whiteboards: [] };
    const parsed = JSON.parse(raw) as Partial<SavedDeckAnnotations>;
    return {
      pages: parsed.pages && typeof parsed.pages === 'object' ? parsed.pages : {},
      whiteboards: Array.isArray(parsed.whiteboards) ? parsed.whiteboards : [],
    };
  } catch {
    return { pages: {}, whiteboards: [] };
  }
}

export function saveDeckAnnotations(fileId: string, data: SavedDeckAnnotations): void {
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${fileId}`, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors safely
  }
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

export function drawSingleAnnotation(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  item: AnnotationItem
): void {
  if (width <= 0 || height <= 0) return;

  if (item.kind === 'pen' || item.kind === 'highlighter') {
    const pts = item.points;
    if (pts.length === 0) return;

    ctx.save();
    ctx.strokeStyle = item.color;
    ctx.fillStyle = item.color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const basePx = Math.max(1.5, item.widthNorm * width);
    ctx.lineWidth = item.kind === 'highlighter' ? basePx * 3.4 : basePx;
    ctx.globalAlpha = item.kind === 'highlighter' ? 0.34 : 1;

    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(pts[0].x * width, pts[0].y * height, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    ctx.beginPath();
    ctx.moveTo(pts[0].x * width, pts[0].y * height);
    for (let i = 1; i < pts.length - 1; i += 1) {
      const midX = ((pts[i].x + pts[i + 1].x) / 2) * width;
      const midY = ((pts[i].y + pts[i + 1].y) / 2) * height;
      ctx.quadraticCurveTo(pts[i].x * width, pts[i].y * height, midX, midY);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x * width, last.y * height);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (item.kind === 'shape') {
    ctx.save();
    ctx.strokeStyle = item.color;
    ctx.fillStyle = item.color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, item.widthNorm * width);

    const x1 = item.x1 * width;
    const y1 = item.y1 * height;
    const x2 = item.x2 * width;
    const y2 = item.y2 * height;

    if (item.shape === 'line') {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    } else if (item.shape === 'arrow') {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      const angle = Math.atan2(y2 - y1, x2 - x1);
      const headLen = Math.max(12, ctx.lineWidth * 3.8);
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(
        x2 - headLen * Math.cos(angle - Math.PI / 6),
        y2 - headLen * Math.sin(angle - Math.PI / 6)
      );
      ctx.moveTo(x2, y2);
      ctx.lineTo(
        x2 - headLen * Math.cos(angle + Math.PI / 6),
        y2 - headLen * Math.sin(angle + Math.PI / 6)
      );
      ctx.stroke();
    } else if (item.shape === 'rect') {
      ctx.strokeRect(
        Math.min(x1, x2),
        Math.min(y1, y2),
        Math.abs(x2 - x1),
        Math.abs(y2 - y1)
      );
    } else if (item.shape === 'circle') {
      const cx = (x1 + x2) / 2;
      const cy = (y1 + y2) / 2;
      const rx = Math.max(1, Math.abs(x2 - x1) / 2);
      const ry = Math.max(1, Math.abs(y2 - y1) / 2);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (item.kind === 'text') {
    ctx.save();
    const fontSize = Math.max(13, item.fontNorm * width);
    ctx.font = `600 ${fontSize}px Inter, system-ui, sans-serif`;
    ctx.textBaseline = 'top';
    const x = item.x * width;
    const y = item.y * height;
    const lines = item.text.split('\n');
    const lineHeight = fontSize * 1.3;

    // Subtle cream halo if drawing white/light or dark ink so text reads on any surface
    ctx.lineWidth = Math.max(2.5, fontSize * 0.14);
    ctx.strokeStyle = item.color.toLowerCase() === '#ffffff' ? 'rgba(16,24,40,0.85)' : 'rgba(255,253,248,0.88)';
    ctx.fillStyle = item.color;
    lines.forEach((line, idx) => {
      const py = y + idx * lineHeight;
      ctx.strokeText(line, x, py);
      ctx.fillText(line, x, py);
    });
    ctx.restore();
    return;
  }

  if (item.kind === 'sticky-note') {
    ctx.save();
    const x = item.x * width;
    const y = item.y * height;
    const w = Math.max(110, item.widthNorm * width);
    const h = Math.max(82, item.heightNorm * height);

    ctx.shadowColor = 'rgba(16, 24, 40, 0.22)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;

    ctx.fillStyle = item.noteColor || '#FEF08A';
    ctx.strokeStyle = 'rgba(16, 24, 40, 0.22)';
    ctx.lineWidth = 1.5;

    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.stroke();

    // Top pin dot
    ctx.fillStyle = '#C4321C';
    ctx.beginPath();
    ctx.arc(x + w / 2, y + 9, 4, 0, Math.PI * 2);
    ctx.fill();

    // Text inside note
    const fontSize = Math.max(11, Math.min(16, w * 0.085));
    ctx.font = `500 ${fontSize}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = '#101828';
    ctx.textBaseline = 'top';
    const padding = 12;
    const lines = wrapTextLines(ctx, item.text, w - padding * 2);
    const maxLines = Math.max(1, Math.floor((h - 28) / (fontSize * 1.32)));
    lines.slice(0, maxLines).forEach((line, idx) => {
      ctx.fillText(line, x + padding, y + 20 + idx * (fontSize * 1.32));
    });
    ctx.restore();
  }
}

export function renderAnnotationsToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  items: AnnotationItem[]
): void {
  ctx.clearRect(0, 0, width, height);
  for (const item of items) {
    drawSingleAnnotation(ctx, width, height, item);
  }
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function hitTestAnnotation(
  item: AnnotationItem,
  xNorm: number,
  yNorm: number,
  tolerance = 0.026
): boolean {
  if (item.kind === 'pen' || item.kind === 'highlighter') {
    const pts = item.points;
    const hitTol = tolerance + item.widthNorm * (item.kind === 'highlighter' ? 1.8 : 0.8);
    if (pts.length === 1) {
      return Math.hypot(xNorm - pts[0].x, yNorm - pts[0].y) <= hitTol;
    }
    for (let i = 0; i < pts.length - 1; i += 1) {
      if (distToSegment(xNorm, yNorm, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y) <= hitTol) {
        return true;
      }
    }
    return false;
  }

  if (item.kind === 'shape') {
    if (item.shape === 'line' || item.shape === 'arrow') {
      return distToSegment(xNorm, yNorm, item.x1, item.y1, item.x2, item.y2) <= tolerance;
    }
    const minX = Math.min(item.x1, item.x2) - tolerance;
    const maxX = Math.max(item.x1, item.x2) + tolerance;
    const minY = Math.min(item.y1, item.y2) - tolerance;
    const maxY = Math.max(item.y1, item.y2) + tolerance;
    if (xNorm < minX || xNorm > maxX || yNorm < minY || yNorm > maxY) return false;
    // Also allow clicking inside or near the outline
    return true;
  }

  if (item.kind === 'text') {
    const lines = item.text.split('\n');
    const maxLineLen = Math.max(4, ...lines.map((l) => l.length));
    const estW = Math.min(0.45, maxLineLen * item.fontNorm * 0.58);
    const estH = Math.max(0.035, lines.length * item.fontNorm * 1.4);
    return (
      xNorm >= item.x - 0.01 &&
      xNorm <= item.x + estW + 0.01 &&
      yNorm >= item.y - 0.01 &&
      yNorm <= item.y + estH + 0.01
    );
  }

  if (item.kind === 'sticky-note') {
    return (
      xNorm >= item.x &&
      xNorm <= item.x + item.widthNorm &&
      yNorm >= item.y &&
      yNorm <= item.y + item.heightNorm
    );
  }

  return false;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function sanitizeExportName(title: string): string {
  return (title || 'study-material').trim().replace(/[\\/:*?"<>|]/g, '_') || 'study-material';
}

export async function exportAnnotatedImage(
  imageUrl: string,
  items: AnnotationItem[],
  title: string
): Promise<void> {
  const res = await fetch(imageUrl);
  if (!res.ok) throw new Error('Could not load image for export.');
  const blob = await res.blob();
  const imgUrl = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image.'));
      el.src = imgUrl;
    });

    const w = img.naturalWidth || 1200;
    const h = img.naturalHeight || 900;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not prepare image export.');

    ctx.drawImage(img, 0, 0, w, h);
    for (const item of items) {
      drawSingleAnnotation(ctx, w, h, item);
    }

    const outBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Export failed.'))),
        'image/png'
      );
    });
    downloadBlob(outBlob, `${sanitizeExportName(title)}-annotated.png`);
  } finally {
    URL.revokeObjectURL(imgUrl);
  }
}

export type DeckExportSlide =
  | { type: 'pdf-page'; pdfPageNumber: number; key: string }
  | { type: 'image-page'; key: string }
  | { type: 'whiteboard'; whiteboard: WhiteboardPageDef; key: string };

export async function exportAnnotatedDeckAsPdf(options: {
  sourceKind: 'pdf' | 'image';
  sourceUrl: string;
  slides: DeckExportSlide[];
  pagesMap: Record<string, AnnotationItem[]>;
  title: string;
}): Promise<void> {
  const { PDFDocument } = await import('pdf-lib');

  let pdfDoc: Awaited<ReturnType<typeof PDFDocument.create>>;

  if (options.sourceKind === 'pdf') {
    const res = await fetch(options.sourceUrl);
    if (!res.ok) throw new Error('Could not load original PDF.');
    const origBytes = await res.arrayBuffer();
    pdfDoc = await PDFDocument.load(origBytes);
  } else {
    pdfDoc = await PDFDocument.create();
    const res = await fetch(options.sourceUrl);
    if (!res.ok) throw new Error('Could not load original image.');
    const imgBytes = await res.arrayBuffer();
    const isPng = options.sourceUrl.toLowerCase().includes('.png');
    const embedded = isPng
      ? await pdfDoc.embedPng(imgBytes).catch(() => pdfDoc.embedJpg(imgBytes))
      : await pdfDoc.embedJpg(imgBytes).catch(() => pdfDoc.embedPng(imgBytes));
    const page = pdfDoc.addPage([embedded.width, embedded.height]);
    page.drawImage(embedded, {
      x: 0,
      y: 0,
      width: embedded.width,
      height: embedded.height,
    });
  }

  // Insert blank whiteboards in order and track actual page indices in pdfDoc
  const resolvedPageIndices: Array<{ pageIndex: number; key: string }> = [];
  let insertedOffset = 0;

  for (const slide of options.slides) {
    if (slide.type === 'pdf-page') {
      const idx = slide.pdfPageNumber - 1 + insertedOffset;
      resolvedPageIndices.push({ pageIndex: idx, key: slide.key });
    } else if (slide.type === 'image-page') {
      resolvedPageIndices.push({ pageIndex: 0 + insertedOffset, key: slide.key });
    } else {
      const insertAt = Math.min(
        pdfDoc.getPageCount(),
        Math.max(0, slide.whiteboard.afterSlideIndex + 1 + insertedOffset)
      );
      const refPage =
        insertAt > 0
          ? pdfDoc.getPage(insertAt - 1)
          : pdfDoc.getPageCount() > 0
          ? pdfDoc.getPage(0)
          : null;
      const w = refPage ? refPage.getWidth() : 842;
      const h = refPage ? refPage.getHeight() : 595;
      pdfDoc.insertPage(insertAt, [w, h]);
      resolvedPageIndices.push({ pageIndex: insertAt, key: slide.key });
      insertedOffset += 1;
    }
  }

  const totalPages = pdfDoc.getPageCount();

  for (const entry of resolvedPageIndices) {
    const items = options.pagesMap[entry.key] || [];
    if (items.length === 0 || entry.pageIndex < 0 || entry.pageIndex >= totalPages) {
      continue;
    }

    const pdfPage = pdfDoc.getPage(entry.pageIndex);
    const pw = pdfPage.getWidth();
    const ph = pdfPage.getHeight();

    const scale = Math.min(2, Math.max(1.25, 1400 / Math.max(pw, ph)));
    const cw = Math.round(pw * scale);
    const ch = Math.round(ph * scale);

    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    renderAnnotationsToCanvas(ctx, cw, ch, items);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (!pngBlob) continue;
    const pngBytes = await pngBlob.arrayBuffer();
    const pngImage = await pdfDoc.embedPng(pngBytes);
    pdfPage.drawImage(pngImage, {
      x: 0,
      y: 0,
      width: pw,
      height: ph,
    });
  }

  const outBytes = await pdfDoc.save();
  const outBlob = new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  downloadBlob(outBlob, `${sanitizeExportName(options.title)}-annotated.pdf`);
}
