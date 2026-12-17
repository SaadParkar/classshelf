import React from 'react';
import {
  Download,
  Eraser,
  Highlighter,
  MousePointer,
  PenTool,
  Presentation,
  Redo2,
  Trash2,
  Undo2,
} from 'lucide-react';
import {
  BOARD_COLORS,
  THICKNESS_PRESETS,
  type BoardTool,
} from '@/src/lib/annotations';

interface TeacherAnnotationToolbarProps {
  tool: BoardTool;
  onChangeTool: (tool: BoardTool) => void;
  color: string;
  onChangeColor: (hex: string) => void;
  widthNorm: number;
  onChangeWidthNorm: (w: number) => void;
  canUndo: boolean;
  canRedo: boolean;
  hasAnnotations: boolean;
  exporting: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onClearPage: () => void;
  onDownloadAnnotated: () => void;
  onOpenPresentation: () => void;
}

export const TeacherAnnotationToolbar = React.memo(function TeacherAnnotationToolbar({
  tool,
  onChangeTool,
  color,
  onChangeColor,
  widthNorm,
  onChangeWidthNorm,
  canUndo,
  canRedo,
  hasAnnotations,
  exporting,
  onUndo,
  onRedo,
  onClearPage,
  onDownloadAnnotated,
  onOpenPresentation,
}: TeacherAnnotationToolbarProps) {
  return (
    <div className="px-4 sm:px-5 py-2.5 border-b border-dashed border-[#DFD5C0] bg-[#FAF4E4] flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-semibold text-[#6B5F4B] mr-1">
          Teacher Ink:
        </span>

        {(
          [
            { id: 'view', label: 'Pan', icon: MousePointer },
            { id: 'pen', label: 'Pen', icon: PenTool },
            { id: 'highlighter', label: 'Highlight', icon: Highlighter },
            { id: 'eraser', label: 'Eraser', icon: Eraser },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tool === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeTool(item.id)}
              className={`min-h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-cobalt text-white border-cobalt'
                  : 'bg-[#FFFDF8] border-[#D8CEB8] text-navy-ink hover:bg-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}

        {/* Color Dots */}
        <div className="flex items-center gap-1.5 pl-2 ml-1 border-l border-[#DFD5C0]">
          {BOARD_COLORS.slice(0, 5).map((c) => (
            <button
              key={c.id}
              type="button"
              aria-label={`Ink color ${c.label}`}
              onClick={() => onChangeColor(c.hex)}
              style={{ backgroundColor: c.hex }}
              className={`w-5 h-5 rounded-full border cursor-pointer transition-transform ${
                color === c.hex
                  ? 'border-navy-ink scale-110 ring-2 ring-cobalt/35'
                  : 'border-black/20 hover:scale-105'
              }`}
            />
          ))}
        </div>

        {/* Thickness */}
        <div className="flex items-center gap-1 pl-2 ml-1 border-l border-[#DFD5C0]">
          {THICKNESS_PRESETS.slice(0, 3).map((preset) => (
            <button
              key={preset.id}
              type="button"
              aria-label={`${preset.label} thickness`}
              onClick={() => onChangeWidthNorm(preset.widthNorm)}
              className={`w-7 h-7 rounded-md border flex items-center justify-center cursor-pointer ${
                Math.abs(widthNorm - preset.widthNorm) < 0.0008
                  ? 'bg-[#EBF0FD] border-cobalt'
                  : 'bg-[#FFFDF8] border-[#D8CEB8] hover:bg-white'
              }`}
            >
              <span
                style={{ width: preset.pxPreview, height: preset.pxPreview }}
                className="rounded-full bg-navy-ink block"
              />
            </button>
          ))}
        </div>

        {/* Undo / Redo / Clear */}
        <div className="flex items-center gap-1 pl-2 ml-1 border-l border-[#DFD5C0]">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            aria-label="Undo annotation"
            title="Undo"
            className="min-h-8 px-2 rounded-lg border border-[#D8CEB8] bg-[#FFFDF8] hover:bg-white disabled:opacity-40 text-navy-ink inline-flex items-center cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            aria-label="Redo annotation"
            title="Redo"
            className="min-h-8 px-2 rounded-lg border border-[#D8CEB8] bg-[#FFFDF8] hover:bg-white disabled:opacity-40 text-navy-ink inline-flex items-center cursor-pointer"
          >
            <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={!hasAnnotations}
            onClick={onClearPage}
            aria-label="Clear annotations on this page"
            title="Clear page annotations"
            className="min-h-8 px-2 rounded-lg border border-[#D8CEB8] bg-[#FFFDF8] hover:bg-[#FFEAE5] hover:text-light-on-error-container disabled:opacity-40 text-[#5A5243] inline-flex items-center cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          disabled={exporting}
          onClick={onDownloadAnnotated}
          className="min-h-8 px-3 rounded-lg border border-[#D8CEB8] bg-[#FFFDF8] hover:bg-white disabled:opacity-50 text-xs font-semibold text-navy-ink inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{exporting ? 'Exporting...' : 'Download annotated copy'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenPresentation}
          className="min-h-8 px-3.5 rounded-lg bg-navy-ink hover:bg-[#1E293B] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
        >
          <Presentation className="w-3.5 h-3.5 text-[#FACC15]" aria-hidden="true" />
          <span>Smart Board</span>
        </button>
      </div>
    </div>
  );
});
