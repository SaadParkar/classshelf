import { createClient } from '@supabase/supabase-js';
import { getFileExtension, resolveMimeTypeForFile, toFriendlyError } from '@/src/lib/theme';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const SUPABASE_PUBLISHABLE_KEY = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || ''
).trim();

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);
export const NOTES_BUCKET = 'notes';

export const supabase = createClient(
  SUPABASE_URL || 'https://placeholder.invalid',
  SUPABASE_PUBLISHABLE_KEY || 'missing-publishable-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  }
);

export function sanitizeFileName(name: string): string {
  return name
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 120);
}

export function buildStoragePath(
  classId: string,
  subjectId: string,
  unitId: string,
  fileName: string
): string {
  const uniqueId =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${classId}/${subjectId}/${unitId}/${uniqueId}_${sanitizeFileName(fileName)}`;
}

/**
 * Uploads a file to the private "notes" bucket with real XHR progress events
 * and accurate Content-Type resolved from file extension.
 */
export async function uploadFileToNotesBucket(
  path: string,
  file: File,
  onProgress?: (percent: number) => void,
  explicitMimeType?: string
): Promise<void> {
  if (!isSupabaseConfigured) {
    throw new Error('App configuration is incomplete.');
  }
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) {
    throw new Error('Please sign in to upload study materials.');
  }

  const contentType = explicitMimeType || resolveMimeTypeForFile(file);

  const encodedPath = path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');

  const url = `${SUPABASE_URL}/storage/v1/object/${NOTES_BUCKET}/${encodedPath}`;

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.setRequestHeader('apikey', SUPABASE_PUBLISHABLE_KEY);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.setRequestHeader('Content-Type', contentType);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve();
      } else {
        if (xhr.status === 413) {
          reject(new Error('File is larger than the 50 MB limit.'));
        } else if (xhr.status === 415) {
          reject(new Error('This file type is not allowed for upload.'));
        } else {
          reject(new Error('Could not upload this file. Please try again.'));
        }
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading file.'));
    };

    xhr.send(file);
  });
}

export async function createSignedNoteUrl(
  path: string,
  expiresInSeconds = 300,
  downloadFilename?: string
): Promise<string> {
  const options = downloadFilename ? { download: downloadFilename } : undefined;
  const { data, error } = await supabase.storage
    .from(NOTES_BUCKET)
    .createSignedUrl(path, expiresInSeconds, options);

  if (error || !data?.signedUrl) {
    throw new Error(toFriendlyError(error, 'Could not open this file right now.'));
  }
  return data.signedUrl;
}

export async function fetchSignedBytes(signedUrl: string): Promise<ArrayBuffer> {
  const response = await fetch(signedUrl);
  if (!response.ok) {
    throw new Error('Could not load file contents.');
  }
  return response.arrayBuffer();
}

export async function triggerSignedDownload(
  path: string,
  title: string,
  mimeType: string
): Promise<void> {
  const ext = inferExtensionFromMimeOrPath(mimeType, path);
  const cleanTitle = title.trim().replace(/[\\/:*?"<>|]/g, '_') || 'study-material';
  const filename = cleanTitle.toLowerCase().endsWith(ext)
    ? cleanTitle
    : `${cleanTitle}${ext}`;

  const signedUrl = await createSignedNoteUrl(path, 120, filename);
  const response = await fetch(signedUrl);
  if (!response.ok) {
    throw new Error('Could not download this file right now.');
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
}

export async function deleteStoragePaths(paths: string[]): Promise<void> {
  const validPaths = paths.filter((p) => typeof p === 'string' && p.trim().length > 0);
  if (validPaths.length === 0) return;

  const { error } = await supabase.storage.from(NOTES_BUCKET).remove(validPaths);
  if (error) {
    throw new Error(toFriendlyError(error, 'Could not remove file. Please try again.'));
  }
}

export function inferExtensionFromMimeOrPath(mimeType: string, path: string): string {
  const pathExt = getFileExtension(path);
  if (pathExt) return pathExt;

  const mime = (mimeType || '').toLowerCase();
  if (mime.includes('pdf')) return '.pdf';
  if (mime.includes('wordprocessingml')) return '.docx';
  if (mime === 'application/msword') return '.doc';
  if (mime.includes('presentationml')) return '.pptx';
  if (mime.includes('ms-powerpoint')) return '.ppt';
  if (mime.includes('spreadsheetml')) return '.xlsx';
  if (mime.includes('ms-excel')) return '.xls';
  if (mime === 'text/csv' || mime === 'application/csv') return '.csv';
  if (mime.includes('png')) return '.png';
  if (mime.includes('jpeg') || mime.includes('jpg')) return '.jpg';
  if (mime.includes('webp')) return '.webp';
  return '';
}
