export interface ClassPalette {
  key: 'cobalt' | 'teal' | 'coral' | 'amber';
  cardBg: string;
  cardText: string;
  cardSubtext: string;
  divider: string;
  badgeBg: string;
  badgeText: string;
  buttonBg: string;
  buttonText: string;
  stripBg: string;
  softContainerBg: string;
  softContainerText: string;
  hex: string;
}

const PALETTES: ClassPalette[] = [
  {
    key: 'cobalt',
    cardBg: 'bg-cobalt',
    cardText: 'text-white',
    cardSubtext: 'text-white/90',
    divider: 'border-white/20',
    badgeBg: 'bg-white',
    badgeText: 'text-navy-ink',
    buttonBg: 'bg-white hover:bg-light-surface-container-low',
    buttonText: 'text-navy-ink',
    stripBg: 'bg-cobalt',
    softContainerBg: 'bg-light-primary-container',
    softContainerText: 'text-light-on-primary-container',
    hex: '#2F5BEA',
  },
  {
    key: 'teal',
    cardBg: 'bg-teal',
    cardText: 'text-navy-ink',
    cardSubtext: 'text-navy-ink/85',
    divider: 'border-navy-ink/15',
    badgeBg: 'bg-white/80',
    badgeText: 'text-navy-ink',
    buttonBg: 'bg-navy-ink hover:bg-navy-ink/90',
    buttonText: 'text-white',
    stripBg: 'bg-teal',
    softContainerBg: 'bg-light-secondary-container',
    softContainerText: 'text-light-on-secondary-container',
    hex: '#0FA68A',
  },
  {
    key: 'coral',
    cardBg: 'bg-coral',
    cardText: 'text-navy-ink',
    cardSubtext: 'text-navy-ink/85',
    divider: 'border-navy-ink/15',
    badgeBg: 'bg-white/80',
    badgeText: 'text-navy-ink',
    buttonBg: 'bg-navy-ink hover:bg-navy-ink/90',
    buttonText: 'text-white',
    stripBg: 'bg-coral',
    softContainerBg: 'bg-light-error-container',
    softContainerText: 'text-light-on-error-container',
    hex: '#FF6B4A',
  },
  {
    key: 'amber',
    cardBg: 'bg-amber',
    cardText: 'text-navy-ink',
    cardSubtext: 'text-navy-ink/85',
    divider: 'border-navy-ink/15',
    badgeBg: 'bg-white/80',
    badgeText: 'text-navy-ink',
    buttonBg: 'bg-navy-ink hover:bg-navy-ink/90',
    buttonText: 'text-white',
    stripBg: 'bg-amber',
    softContainerBg: 'bg-light-tertiary-container',
    softContainerText: 'text-light-on-tertiary-container',
    hex: '#F5A524',
  },
];

export function getClassPalette(positionOrIndex: number): ClassPalette {
  const safeIndex = Math.abs(Math.floor(positionOrIndex)) % PALETTES.length;
  return PALETTES[safeIndex];
}

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB

export const ALLOWED_UPLOAD_EXTENSIONS = [
  '.pdf',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.xls',
  '.xlsx',
  '.csv',
  '.jpg',
  '.jpeg',
  '.png',
] as const;

export const UPLOAD_ACCEPT_ATTR = [
  '.pdf',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.xls',
  '.xlsx',
  '.csv',
  '.jpg',
  '.jpeg',
  '.png',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
  'image/jpeg',
  'image/png',
].join(',');

export const EXTENSION_TO_MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.csv': 'text/csv',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
};

export function getFileExtension(nameOrPath: string): string {
  const clean = (nameOrPath || '').split('?')[0].trim().toLowerCase();
  const idx = clean.lastIndexOf('.');
  if (idx <= 0 || idx === clean.length - 1) return '';
  return clean.slice(idx);
}

export function resolveMimeTypeForFile(file: { name: string; type?: string }): string {
  const ext = getFileExtension(file.name);
  if (ext && EXTENSION_TO_MIME[ext]) {
    return EXTENSION_TO_MIME[ext];
  }
  return file.type || 'application/octet-stream';
}

export function validateUploadFile(
  file: File
): { valid: true; mimeType: string } | { valid: false; error: string } {
  const ext = getFileExtension(file.name);
  if (!ext || !(ext in EXTENSION_TO_MIME)) {
    return {
      valid: false,
      error: `"${file.name}" is not a supported format. Allowed: PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX, CSV, JPG, PNG.`,
    };
  }
  if (file.size <= 0) {
    return {
      valid: false,
      error: `"${file.name}" appears to be empty.`,
    };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      valid: false,
      error: `"${file.name}" is ${formatBytes(file.size)}, which exceeds the 50 MB limit.`,
    };
  }
  return { valid: true, mimeType: EXTENSION_TO_MIME[ext] };
}

export type FileKind =
  | 'PDF'
  | 'DOC'
  | 'DOCX'
  | 'PPT'
  | 'PPTX'
  | 'XLS'
  | 'XLSX'
  | 'CSV'
  | 'JPG'
  | 'PNG'
  | 'IMG'
  | 'FILE';

export function getFileKind(mimeType: string, path = ''): FileKind {
  const ext = getFileExtension(path);
  const mime = (mimeType || '').toLowerCase();

  if (ext === '.pdf' || mime.includes('pdf')) return 'PDF';
  if (ext === '.docx' || mime.includes('wordprocessingml')) return 'DOCX';
  if (ext === '.doc' || mime === 'application/msword') return 'DOC';
  if (ext === '.pptx' || mime.includes('presentationml')) return 'PPTX';
  if (ext === '.ppt' || mime.includes('ms-powerpoint')) return 'PPT';
  if (ext === '.xlsx' || mime.includes('spreadsheetml')) return 'XLSX';
  if (ext === '.xls' || mime.includes('ms-excel')) return 'XLS';
  if (ext === '.csv' || mime === 'text/csv' || mime === 'application/csv') return 'CSV';
  if (ext === '.png' || mime === 'image/png') return 'PNG';
  if (ext === '.jpg' || ext === '.jpeg' || mime === 'image/jpeg' || mime === 'image/jpg') {
    return 'JPG';
  }
  if (mime.startsWith('image/') || /\.(gif|webp|bmp)$/.test(ext)) return 'IMG';
  return 'FILE';
}

export function isImageKind(kind: FileKind): boolean {
  return kind === 'JPG' || kind === 'PNG' || kind === 'IMG';
}

export function isPresentationSupported(kind: FileKind): boolean {
  return kind === 'PDF' || isImageKind(kind);
}

export function matchesFilterKind(kind: FileKind, filter: string): boolean {
  if (filter === 'ALL' || filter === 'all') return true;
  if (filter === 'DOCX') return kind === 'DOCX' || kind === 'DOC';
  if (filter === 'PPT') return kind === 'PPT' || kind === 'PPTX';
  if (filter === 'SHEET') return kind === 'XLS' || kind === 'XLSX' || kind === 'CSV';
  if (filter === 'IMG') return isImageKind(kind);
  return kind === filter;
}

export function getFileBadgeStyle(kind: FileKind): string {
  switch (kind) {
    case 'PDF':
      return 'bg-[#FFE8E2] text-[#9A2714] border border-[#F3B9AB]';
    case 'DOC':
      return 'bg-[#E3EBFE] text-[#1D3E9E] border border-[#B8CBFA]';
    case 'DOCX':
      return 'bg-[#EBF0FD] text-[#163596] border border-[#BACAF7]';
    case 'PPT':
      return 'bg-[#FFF0DB] text-[#9A4E00] border border-[#F3CC94]';
    case 'PPTX':
      return 'bg-[#FFEBD9] text-[#A23B00] border border-[#F0B88A]';
    case 'XLS':
      return 'bg-[#E2F5E8] text-[#156338] border border-[#B0DFC0]';
    case 'XLSX':
      return 'bg-[#DCF7EE] text-[#085446] border border-[#9CDCCA]';
    case 'CSV':
      return 'bg-[#E4F4F6] text-[#0D5B69] border border-[#A9DCE2]';
    case 'JPG':
      return 'bg-[#EFEAFE] text-[#4E2A9A] border border-[#C8B9FA]';
    case 'PNG':
    case 'IMG':
      return 'bg-[#E2F7F2] text-[#085446] border border-[#A2DFD0]';
    default:
      return 'bg-[#EFE7D5] text-navy-ink border border-[#D8CEB8]';
  }
}

export function toFriendlyError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const lower = raw.toLowerCase();

  if (!raw.trim()) return fallback;
  if (lower.includes('invalid login credentials') || lower.includes('invalid credentials')) {
    return 'Incorrect email or password. Please try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please verify your email address before signing in.';
  }
  if (lower.includes('user already registered') || lower.includes('already registered')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (lower.includes('password should be')) {
    return 'Please choose a password with at least 6 characters.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Network connection issue. Please check your internet and try again.';
  }
  if (lower.includes('payload too large') || lower.includes('maximum allowed size') || lower.includes('50 mb')) {
    return 'This file is too large. Maximum file size is 50 MB.';
  }
  if (
    lower.includes('row-level security') ||
    lower.includes('rls') ||
    lower.includes('policy') ||
    lower.includes('postgres') ||
    lower.includes('relation') ||
    lower.includes('schema') ||
    lower.includes('supabase') ||
    lower.includes('jwt') ||
    lower.includes('http://') ||
    lower.includes('https://') ||
    lower.includes('{"') ||
    raw.length > 140
  ) {
    return fallback;
  }
  return raw;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

export function formatShortDate(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  })} · ${date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

export function getInitials(nameOrEmail: string | null | undefined): string {
  if (!nameOrEmail) return 'CS';
  const cleaned = nameOrEmail.trim();
  if (!cleaned) return 'CS';
  const parts = cleaned.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}
