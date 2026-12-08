import { sanitizeDownloadFilename } from '../engine/validation.ts';

/**
 * Safely triggers a browser CSV download with a sanitized filename and
 * revokes the temporary object URL immediately afterward.
 *
 * @param filename - Desired output filename.
 * @param content - Sanitized CSV string payload.
 */
export function triggerCsvDownload(filename: string, content: string): void {
  const safeName = sanitizeDownloadFilename(filename);
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = safeName;
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
