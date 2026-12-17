import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BOARD_COLORS,
  drawSingleAnnotation,
  hitTestAnnotation,
  makeAnnotationId,
  renderAnnotationsToCanvas,
  STICKY_NOTE_COLORS,
  type AnnotationItem,
  type BoardTool,
  type NormPoint,
  type ShapeKind,
} from '@/src/lib/annotations';

interface AnnotationOverlayProps {
  width: number;
  height: number;
  items: AnnotationItem[];
  tool: BoardTool;
  color: string;
  widthNorm: number;
  shapeKind: ShapeKind;
  spotlightRadiusPx?: number;
  onAddAnnotation: (item: AnnotationItem) => void;
  onEraseAnnotations: (ids: string[]) => void;
}

interface LaserTrailPoint {
  x: number;
  y: number;
  createdAt: number;
}

export const AnnotationOverlay = React.memo(function AnnotationOverlay({
  width,
  height,
  items,
  tool,
  color,
  widthNorm,
  shapeKind,
  spotlightRadiusPx = 115,
  onAddAnnotation,
  onEraseAnnotations,
}: AnnotationOverlayProps) {
  const staticCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const activeStrokeRef = useRef<NormPoint[] | null>(null);
  const activeShapeStartRef = useRef<NormPoint | null>(null);
  const activeShapeEndRef = useRef<NormPoint | null>(null);
  const erasedIdsRef = useRef<Set<string>>(new Set());
  const isDrawingRef = useRef(false);

  const pointerPosRef = useRef<NormPoint | null>(null);
  const laserTrailRef = useRef<LaserTrailPoint[]>([]);
  const rafRef = useRef<number | null>(null);

  // Floating editors for Text & Sticky Note placement
  const [draftText, setDraftText] = useState<{
    x: number;
    y: number;
    value: string;
  } | null>(null);

  const [draftNote, setDraftNote] = useState<{
    x: number;
    y: number;
    value: string;
    noteColor: string;
  } | null>(null);

  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;

  // Draw committed annotations whenever items or dimensions change (NOT on pointer move!)
  useEffect(() => {
    const canvas = staticCanvasRef.current;
    if (!canvas || width <= 0 || height <= 0) return;

    const targetW = Math.floor(width * dpr);
    const targetH = Math.floor(height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderAnnotationsToCanvas(ctx, width, height, items);
  }, [items, width, height, dpr]);

  // Keep live canvas sized cleanly
  useEffect(() => {
    const canvas = liveCanvasRef.current;
    if (!canvas || width <= 0 || height <= 0) return;
    const targetW = Math.floor(width * dpr);
    const targetH = Math.floor(height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
  }, [width, height, dpr]);

  // Clear ephemeral live canvas when switching tools
  useEffect(() => {
    activeStrokeRef.current = null;
    activeShapeStartRef.current = null;
    activeShapeEndRef.current = null;
    isDrawingRef.current = false;
    pointerPosRef.current = null;
    laserTrailRef.current = [];
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const canvas = liveCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    if (tool !== 'text') setDraftText(null);
    if (tool !== 'sticky-note') setDraftNote(null);
  }, [tool]);

  // Draw ephemeral overlay frame on demand
  const drawLiveFrame = useCallback(() => {
    const canvas = liveCanvasRef.current;
    if (!canvas || width <= 0 || height <= 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // 1. Live freehand pen/highlighter stroke
    if ((tool === 'pen' || tool === 'highlighter') && activeStrokeRef.current) {
      drawSingleAnnotation(ctx, width, height, {
        id: 'live',
        kind: tool,
        color,
        widthNorm,
        points: activeStrokeRef.current,
      });
    }

    // 2. Live shape drag preview
    if (tool === 'shape' && activeShapeStartRef.current && activeShapeEndRef.current) {
      drawSingleAnnotation(ctx, width, height, {
        id: 'live-shape',
        kind: 'shape',
        shape: shapeKind,
        color,
        widthNorm,
        x1: activeShapeStartRef.current.x,
        y1: activeShapeStartRef.current.y,
        x2: activeShapeEndRef.current.x,
        y2: activeShapeEndRef.current.y,
      });
    }

    // 3. Pointer stick baton
    if (tool === 'pointer-stick' && pointerPosRef.current) {
      const px = pointerPosRef.current.x * width;
      const py = pointerPosRef.current.y * height;
      const stickEndX = px + 68;
      const stickEndY = py + 58;

      ctx.save();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.moveTo(stickEndX, stickEndY);
      ctx.lineTo(px + 8, py + 7);
      ctx.stroke();

      ctx.strokeStyle = '#F5A524';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(px + 12, py + 10);
      ctx.lineTo(px, py);
      ctx.stroke();

      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Spotlight mask
    if (tool === 'spotlight') {
      ctx.save();
      ctx.fillStyle = 'rgba(6, 9, 16, 0.78)';
      ctx.fillRect(0, 0, width, height);

      const cx = (pointerPosRef.current?.x ?? 0.5) * width;
      const cy = (pointerPosRef.current?.y ?? 0.45) * height;
      ctx.globalCompositeOperation = 'destination-out';
      const grad = ctx.createRadialGradient(
        cx,
        cy,
        spotlightRadiusPx * 0.65,
        cx,
        cy,
        spotlightRadiusPx
      );
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, spotlightRadiusPx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, spotlightRadiusPx * 0.85, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Laser pointer fading trail
    if (tool === 'laser') {
      const now = performance.now();
      const maxAge = 650;
      laserTrailRef.current = laserTrailRef.current.filter((p) => now - p.createdAt < maxAge);
      const pts = laserTrailRef.current;

      if (pts.length > 1) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 1; i < pts.length; i += 1) {
          const age = now - pts[i].createdAt;
          const alpha = Math.max(0, 1 - age / maxAge);
          ctx.strokeStyle = `rgba(239, 68, 68, ${alpha * 0.78})`;
          ctx.lineWidth = 3 + alpha * 4;
          ctx.beginPath();
          ctx.moveTo(pts[i - 1].x * width, pts[i - 1].y * height);
          ctx.lineTo(pts[i].x * width, pts[i].y * height);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (pointerPosRef.current) {
        const px = pointerPosRef.current.x * width;
        const py = pointerPosRef.current.y * height;
        ctx.save();
        ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
        ctx.beginPath();
        ctx.arc(px, py, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FF3B30';
        ctx.beginPath();
        ctx.arc(px, py, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(px, py, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }, [width, height, dpr, tool, color, widthNorm, shapeKind, spotlightRadiusPx]);

  // Draw initial spotlight when enabled
  useEffect(() => {
    if (tool === 'spotlight') {
      drawLiveFrame();
    }
  }, [tool, spotlightRadiusPx, drawLiveFrame]);

  // Laser animation loop ONLY while laser trail points exist
  const scheduleLaserLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    const tick = () => {
      rafRef.current = null;
      drawLiveFrame();
      if (tool === 'laser' && laserTrailRef.current.length > 0) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [drawLiveFrame, tool]);

  const getNormPoint = (e: React.PointerEvent<HTMLCanvasElement>): NormPoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool === 'view') return;
    e.preventDefault();
    const pt = getNormPoint(e);
    pointerPosRef.current = pt;

    if (tool === 'text') {
      setDraftNote(null);
      setDraftText({
        x: Math.min(0.75, Math.max(0.03, pt.x)),
        y: Math.min(0.85, Math.max(0.03, pt.y)),
        value: '',
      });
      return;
    }

    if (tool === 'sticky-note') {
      setDraftText(null);
      setDraftNote({
        x: Math.min(0.72, Math.max(0.03, pt.x)),
        y: Math.min(0.78, Math.max(0.03, pt.y)),
        value: '',
        noteColor: STICKY_NOTE_COLORS[0].hex,
      });
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;

    if (tool === 'pen' || tool === 'highlighter') {
      activeStrokeRef.current = [pt];
      drawLiveFrame();
    } else if (tool === 'shape') {
      activeShapeStartRef.current = pt;
      activeShapeEndRef.current = pt;
      drawLiveFrame();
    } else if (tool === 'eraser') {
      erasedIdsRef.current = new Set();
      for (const item of items) {
        if (hitTestAnnotation(item, pt.x, pt.y)) {
          erasedIdsRef.current.add(item.id);
        }
      }
      if (erasedIdsRef.current.size > 0) {
        onEraseAnnotations(Array.from(erasedIdsRef.current));
        erasedIdsRef.current.clear();
      }
    } else if (tool === 'laser') {
      laserTrailRef.current.push({ x: pt.x, y: pt.y, createdAt: performance.now() });
      scheduleLaserLoop();
    } else if (tool === 'pointer-stick' || tool === 'spotlight') {
      drawLiveFrame();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool === 'view') return;
    const pt = getNormPoint(e);
    pointerPosRef.current = pt;

    if (tool === 'pointer-stick' || tool === 'spotlight') {
      drawLiveFrame();
      return;
    }

    if (tool === 'laser') {
      laserTrailRef.current.push({ x: pt.x, y: pt.y, createdAt: performance.now() });
      scheduleLaserLoop();
      return;
    }

    if (!isDrawingRef.current) return;

    if ((tool === 'pen' || tool === 'highlighter') && activeStrokeRef.current) {
      const pts = activeStrokeRef.current;
      const prev = pts[pts.length - 1];
      if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 0.0018) {
        pts.push(pt);
        drawLiveFrame();
      }
    } else if (tool === 'shape' && activeShapeStartRef.current) {
      activeShapeEndRef.current = pt;
      drawLiveFrame();
    } else if (tool === 'eraser') {
      const newlyHit: string[] = [];
      for (const item of items) {
        if (!erasedIdsRef.current.has(item.id) && hitTestAnnotation(item, pt.x, pt.y)) {
          erasedIdsRef.current.add(item.id);
          newlyHit.push(item.id);
        }
      }
      if (newlyHit.length > 0) {
        onEraseAnnotations(newlyHit);
      }
    }
  };

  const finishPointerAction = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;

    if ((tool === 'pen' || tool === 'highlighter') && activeStrokeRef.current) {
      const pts = activeStrokeRef.current;
      activeStrokeRef.current = null;
      if (pts.length > 0) {
        onAddAnnotation({
          id: makeAnnotationId(),
          kind: tool,
          color,
          widthNorm,
          points: pts,
        });
      }
      drawLiveFrame();
    } else if (tool === 'shape' && activeShapeStartRef.current && activeShapeEndRef.current) {
      const start = activeShapeStartRef.current;
      const end = activeShapeEndRef.current;
      activeShapeStartRef.current = null;
      activeShapeEndRef.current = null;
      if (Math.hypot(end.x - start.x, end.y - start.y) >= 0.008) {
        onAddAnnotation({
          id: makeAnnotationId(),
          kind: 'shape',
          shape: shapeKind,
          color,
          widthNorm,
          x1: start.x,
          y1: start.y,
          x2: end.x,
          y2: end.y,
        });
      }
      drawLiveFrame();
    } else if (tool === 'eraser') {
      erasedIdsRef.current.clear();
    }
  };

  const handleCommitText = () => {
    if (!draftText) return;
    const trimmed = draftText.value.trim();
    if (trimmed) {
      onAddAnnotation({
        id: makeAnnotationId(),
        kind: 'text',
        color: color === '#FFFFFF' ? '#101828' : color,
        fontNorm: Math.max(0.018, Math.min(0.032, widthNorm * 3.5)),
        x: draftText.x,
        y: draftText.y,
        text: trimmed,
      });
    }
    setDraftText(null);
  };

  const handleCommitStickyNote = () => {
    if (!draftNote) return;
    const trimmed = draftNote.value.trim();
    if (trimmed) {
      onAddAnnotation({
        id: makeAnnotationId(),
        kind: 'sticky-note',
        noteColor: draftNote.noteColor,
        x: draftNote.x,
        y: draftNote.y,
        widthNorm: 0.24,
        heightNorm: 0.16,
        text: trimmed,
      });
    }
    setDraftNote(null);
  };

  const cursorClass =
    tool === 'view'
      ? 'pointer-events-none'
      : tool === 'eraser'
      ? 'cursor-cell'
      : tool === 'text'
      ? 'cursor-text'
      : tool === 'laser' || tool === 'pointer-stick' || tool === 'spotlight'
      ? 'cursor-none'
      : 'cursor-crosshair';

  return (
    <div className="absolute inset-0">
      <canvas
        ref={staticCanvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none"
      />
      <canvas
        ref={liveCanvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointerAction}
        onPointerCancel={finishPointerAction}
        onPointerLeave={() => {
          if (tool === 'pointer-stick' || tool === 'laser') {
            pointerPosRef.current = null;
            drawLiveFrame();
          }
        }}
        style={tool === 'view' ? undefined : { touchAction: 'none' }}
        className={`absolute inset-0 w-full h-full ${cursorClass}`}
      />

      {/* Inline Text Tool Box */}
      {draftText && (
        <div
          style={{ left: `${draftText.x * 100}%`, top: `${draftText.y * 100}%` }}
          className="absolute z-30 min-w-[220px] max-w-[300px] bg-[#FFFDF8] border border-cobalt rounded-xl p-2.5 shadow-lg space-y-2"
        >
          <textarea
            autoFocus
            rows={2}
            value={draftText.value}
            onChange={(e) => setDraftText((prev) => (prev ? { ...prev, value: e.target.value } : null))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleCommitText();
              } else if (e.key === 'Escape') {
                setDraftText(null);
              }
            }}
            placeholder="Type note label..."
            className="w-full px-2.5 py-1.5 rounded-lg border border-[#D4CBB6] bg-white text-sm text-navy-ink focus:outline-none focus:border-cobalt"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#6B5F4B]">Enter to place</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDraftText(null)}
                className="px-2.5 py-1 rounded-md border border-[#D8CEB8] text-xs font-semibold text-[#5A5243] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCommitText}
                className="px-2.5 py-1 rounded-md bg-cobalt text-white text-xs font-semibold cursor-pointer"
              >
                Place
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline Sticky Note Box */}
      {draftNote && (
        <div
          style={{
            left: `${draftNote.x * 100}%`,
            top: `${draftNote.y * 100}%`,
            backgroundColor: draftNote.noteColor,
          }}
          className="absolute z-30 w-[250px] border border-[#C7B356] rounded-xl p-3 shadow-xl space-y-2.5 text-navy-ink"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#5E4716]">New Sticky Note</span>
            <div className="flex items-center gap-1">
              {STICKY_NOTE_COLORS.map((swatch) => (
                <button
                  key={swatch.id}
                  type="button"
                  aria-label={swatch.label}
                  onClick={() =>
                    setDraftNote((prev) => (prev ? { ...prev, noteColor: swatch.hex } : null))
                  }
                  style={{ backgroundColor: swatch.hex }}
                  className={`w-4 h-4 rounded-full border cursor-pointer ${
                    draftNote.noteColor === swatch.hex
                      ? 'border-navy-ink scale-110'
                      : 'border-black/25'
                  }`}
                />
              ))}
            </div>
          </div>
          <textarea
            autoFocus
            rows={3}
            value={draftNote.value}
            onChange={(e) =>
              setDraftNote((prev) => (prev ? { ...prev, value: e.target.value } : null))
            }
            onKeyDown={(e) => {
              if (e.key === 'Escape') setDraftNote(null);
            }}
            placeholder="Write a sticky note for this slide..."
            className="w-full px-2.5 py-1.5 rounded-lg border border-black/20 bg-white/80 text-sm text-navy-ink focus:outline-none"
          />
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setDraftNote(null)}
              className="px-2.5 py-1 rounded-md bg-white/75 border border-black/15 text-xs font-semibold text-navy-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleCommitStickyNote}
              className="px-2.5 py-1 rounded-md bg-navy-ink text-white text-xs font-semibold cursor-pointer"
            >
              Pin Note
            </button>
          </div>
        </div>
      )}
    </div>
  );
});

export { BOARD_COLORS };
