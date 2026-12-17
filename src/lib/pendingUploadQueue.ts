let pendingDroppedFiles: File[] = [];

export function queueFilesForUpload(files: File[] | FileList): number {
  const arr = Array.from(files);
  if (arr.length === 0) return 0;
  pendingDroppedFiles = [...pendingDroppedFiles, ...arr];
  return arr.length;
}

export function consumeQueuedUploadFiles(): File[] {
  if (pendingDroppedFiles.length === 0) return [];
  const next = [...pendingDroppedFiles];
  pendingDroppedFiles = [];
  return next;
}
