/**
 * Format file size in human-readable format
 */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 Bytes";

  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  let unitIndex = Math.min(
    Math.floor(Math.log(bytes) / Math.log(k)),
    sizes.length - 1,
  );
  let value = bytes / k ** unitIndex;

  // Rounding 1023.6 KB should read as 1 MB, not 1024 KB.
  if (Math.round(value) >= k && unitIndex < sizes.length - 1) {
    unitIndex += 1;
    value = bytes / k ** unitIndex;
  }

  return `${Math.round(value)} ${sizes[unitIndex]}`;
}

export function bytesToMB(bytes: number): number {
  return bytes / (1024 * 1024);
}

export function mbToBytes(mb: number): number {
  return mb * (1024 * 1024);
}
