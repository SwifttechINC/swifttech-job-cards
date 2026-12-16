/**
 * Utility helpers for handling, inspecting, previewing, and downloading 
 * attachments (PDFs, images, scans) across the application.
 */

export interface AttachmentFileInfo {
  name?: string;
  size?: number;
  mimeType?: string;
  dataUrl?: string;
  fileUrl?: string;
}

/**
 * Accurately determines if a file is a PDF document based on MIME type,
 * file extension, data URL prefix, or storage URL.
 */
export function isPdfAttachment(file?: AttachmentFileInfo | null): boolean {
  if (!file) return false;
  const name = (file.name || '').toLowerCase();
  const mime = (file.mimeType || '').toLowerCase();
  const data = (file.dataUrl || '').toLowerCase();
  const url = (file.fileUrl || '').toLowerCase();

  return (
    mime.includes('pdf') ||
    name.endsWith('.pdf') ||
    data.startsWith('data:application/pdf') ||
    url.includes('.pdf')
  );
}

export function dataUrlToBlob(dataUrl: string, fallbackMime = 'application/pdf'): Blob | null {
  try {
    if (!dataUrl.startsWith('data:')) {
      return null;
    }

    const parts = dataUrl.split(';base64,');
    if (parts.length !== 2) {
      return null;
    }

    const contentType = parts[0].replace('data:', '') || fallbackMime;
    const byteCharacters = window.atob(parts[1]);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    return new Blob([byteArray], { type: contentType });
  } catch (err) {
    console.warn('Failed to convert Data URL to Blob:', err);
    return null;
  }
}

/**
 * Converts a base64 Data URL to a native Blob URL.
 * Crucial for PDFs because Chromium/Firefox block top-frame navigation 
 * to large data: URLs and <img src="data:application/pdf..."> fails.
 */
export function dataUrlToBlobUrl(dataUrl: string, fallbackMime = 'application/pdf'): {
  blobUrl: string;
  revoke: () => void;
} | null {
  try {
    const blob = dataUrlToBlob(dataUrl, fallbackMime);
    if (!blob) return null;
    const blobUrl = URL.createObjectURL(blob);

    return {
      blobUrl,
      revoke: () => {
        try {
          URL.revokeObjectURL(blobUrl);
        } catch (_) {}
      },
    };
  } catch (err) {
    console.warn('Failed to convert Data URL to Blob URL:', err);
    return null;
  }
}

/**
 * Resolves the cleanest and most compatible viewing URL for an attachment.
 * Prioritizes:
 * 1. Converted Blob URL (ensures PDF rendering works inside iframes and across browsers)
 * 2. Static backend fileUrl (e.g. /uploads/...)
 * 3. Raw dataUrl
 */
export function resolveAttachmentViewUrl(file?: AttachmentFileInfo | null): {
  url: string;
  isBlob: boolean;
  revoke?: () => void;
} {
  if (!file) return { url: '', isBlob: false };

  if (file.dataUrl && file.dataUrl.startsWith('data:')) {
    const blobResult = dataUrlToBlobUrl(file.dataUrl, file.mimeType || 'application/pdf');
    if (blobResult) {
      return {
        url: blobResult.blobUrl,
        isBlob: true,
        revoke: blobResult.revoke,
      };
    }
  }

  return {
    url: file.fileUrl || file.dataUrl || '',
    isBlob: false,
  };
}

/**
 * Downloads the attached file to the client's device with proper naming.
 */
export function triggerAttachmentDownload(file: AttachmentFileInfo, fallbackName = 'document.pdf') {
  const filename = file.name || fallbackName;
  const { url, isBlob, revoke } = resolveAttachmentViewUrl(file);

  if (!url) {
    console.error('No valid URL to download attachment');
    return;
  }

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  if (isBlob && revoke) {
    // Revoke object URL after delay to allow browser download to finish
    setTimeout(revoke, 10000);
  }
}

/**
 * Opens the attachment in a new browser tab/window safely.
 * Solves the Chromium restriction "Not allowed to navigate top frame to data URL".
 */
export function openAttachmentInNewTab(file: AttachmentFileInfo) {
  const { url } = resolveAttachmentViewUrl(file);
  if (url) {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}
