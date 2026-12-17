import React from 'react';
import {
  Camera,
  File,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FileType,
  Image as ImageIcon,
  MonitorPlay,
  Presentation,
  Sheet,
  Table2,
} from 'lucide-react';
import { getFileBadgeStyle, type FileKind } from '@/src/lib/theme';

interface FileTypeIconProps {
  kind: FileKind;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const FileTypeIcon = React.memo(function FileTypeIcon({
  kind,
  size = 'md',
  className = '',
}: FileTypeIconProps) {
  const badgeStyle = getFileBadgeStyle(kind);

  const renderGlyph = (iconSize: string) => {
    switch (kind) {
      case 'PDF':
        return <FileText className={iconSize} aria-hidden="true" />;
      case 'DOC':
        return <FileCheck2 className={iconSize} aria-hidden="true" />;
      case 'DOCX':
        return <FileType className={iconSize} aria-hidden="true" />;
      case 'PPT':
        return <MonitorPlay className={iconSize} aria-hidden="true" />;
      case 'PPTX':
        return <Presentation className={iconSize} aria-hidden="true" />;
      case 'XLS':
        return <Sheet className={iconSize} aria-hidden="true" />;
      case 'XLSX':
        return <FileSpreadsheet className={iconSize} aria-hidden="true" />;
      case 'CSV':
        return <Table2 className={iconSize} aria-hidden="true" />;
      case 'JPG':
        return <Camera className={iconSize} aria-hidden="true" />;
      case 'PNG':
      case 'IMG':
        return <ImageIcon className={iconSize} aria-hidden="true" />;
      default:
        return <File className={iconSize} aria-hidden="true" />;
    }
  };

  if (size === 'sm') {
    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold shrink-0 whitespace-nowrap ${badgeStyle} ${className}`}
      >
        {renderGlyph('w-3 h-3 shrink-0')}
        <span>{kind}</span>
      </span>
    );
  }

  if (size === 'lg') {
    return (
      <div
        className={`w-16 h-16 rounded-2xl flex flex-col items-center justify-center gap-1 font-mono font-bold shrink-0 ${badgeStyle} ${className}`}
      >
        {renderGlyph('w-6 h-6 shrink-0')}
        <span className="text-[10px] leading-none">{kind}</span>
      </div>
    );
  }

  return (
    <div
      className={`w-11 h-11 rounded-xl flex flex-col items-center justify-center gap-0.5 font-mono font-semibold shrink-0 ${badgeStyle} ${className}`}
    >
      {renderGlyph('w-4 h-4 shrink-0')}
      <span className="text-[9px] leading-none tracking-tight">{kind}</span>
    </div>
  );
});
