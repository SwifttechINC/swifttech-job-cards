import { JobCard } from '../types/jobCard';
import { uploadFileToGoogleDrive, DEFAULT_DRIVE_FOLDER_ID } from './googleDriveService';
import { getAccessToken, googleSignIn } from './googleAuth';
import { dataUrlToBlob, isPdfAttachment } from './fileViewerHelper';
import { api } from './api';

export interface DriveSyncOptions {
  interactiveAuth?: boolean;
}

export interface DriveSyncResult {
  success: boolean;
  uploadedToDrive: boolean;
  webViewLink?: string;
  error?: string;
  updatedCard?: JobCard;
}

/**
 * Resolves the binary Blob for a JobCard's hard-copy scan/attachment.
 * Checks:
 * 1. Base64 dataUrl on hardCopyFile
 * 2. Fetches from backend /uploads/... via fileUrl
 */
export async function getAttachmentBlob(card: JobCard): Promise<{ blob: Blob; filename: string; mimeType: string } | null> {
  const file = card.hardCopyFile;
  if (!file) return null;

  const isPdf = isPdfAttachment(file);
  const fallbackMime = isPdf ? 'application/pdf' : (file.mimeType || 'image/png');
  const cleanJobNumber = card.jobCardNumber.replace(/[\/\\]/g, '_');
  const extension = isPdf ? 'pdf' : (file.name?.split('.').pop() || 'png');
  const cleanOriginalName = file.name ? file.name.replace(/[^a-zA-Z0-9._-]/g, '_') : `Scanned_Field_Sheet.${extension}`;
  const targetFilename = `${cleanJobNumber}_${cleanOriginalName}`;

  // 1. Check raw blob in memory if available
  if ((file as any).blob instanceof Blob) {
    return { blob: (file as any).blob, filename: targetFilename, mimeType: fallbackMime };
  }

  // 2. Try from dataUrl
  if (file.dataUrl && file.dataUrl.startsWith('data:')) {
    const blob = dataUrlToBlob(file.dataUrl, fallbackMime);
    if (blob) {
      return { blob, filename: targetFilename, mimeType: fallbackMime };
    }
  }

  // 3. Try fetching from fileUrl
  if (file.fileUrl) {
    try {
      const res = await fetch(file.fileUrl);
      if (res.ok) {
        const blob = await res.blob();
        return { 
          blob, 
          filename: targetFilename, 
          mimeType: blob.type || fallbackMime 
        };
      }
    } catch (err) {
      console.warn(`Could not fetch attachment from fileUrl: ${file.fileUrl}`, err);
    }
  }

  return null;
}

/**
 * Robustly syncs a Job Card to Google Drive.
 * If the Job Card has an attached hard-copy scan (PDF or image), it uploads the actual
 * file content directly into the user's Google Drive folder, obtaining a real Google Drive
 * webViewLink, and updates the backend database & metadata.
 */
export async function syncJobCardAndAttachmentToDrive(
  card: JobCard,
  options: DriveSyncOptions = {}
): Promise<DriveSyncResult> {
  const { interactiveAuth = false } = options;

  let token = await getAccessToken();
  if (!token && interactiveAuth) {
    try {
      const authRes = await googleSignIn();
      token = authRes?.accessToken || null;
    } catch (authErr: any) {
      console.error('Google Sign-In failed or cancelled:', authErr);
      return {
        success: false,
        uploadedToDrive: false,
        error: authErr.message || 'Google Drive authentication cancelled.',
      };
    }
  }

  // If card has an attachment and no token is available
  if (card.hardCopyFile && !token) {
    return {
      success: false,
      uploadedToDrive: false,
      error: 'Google Drive authorization required to save attachment into Drive folder.',
    };
  }

  let driveResult: { fileId: string; webViewLink?: string; name?: string } | null = null;
  let uploadError: string | null = null;

  // If token is available and card has an attachment, upload to Google Drive
  if (token && card.hardCopyFile) {
    try {
      const attachment = await getAttachmentBlob(card);
      if (attachment) {
        driveResult = await uploadFileToGoogleDrive(
          attachment.blob,
          attachment.filename,
          attachment.mimeType,
          DEFAULT_DRIVE_FOLDER_ID,
          token
        );
      } else {
        uploadError = 'Attachment file data was not accessible for upload.';
      }
    } catch (err: any) {
      console.error('Failed uploading attachment to Google Drive:', err);
      uploadError = err.message || 'Failed to upload attachment file to Google Drive.';
      return {
        success: false,
        uploadedToDrive: false,
        error: uploadError,
      };
    }
  }

  // Persist Drive metadata
  try {
    const filename = driveResult?.name || `${card.jobCardNumber.replace(/[\/\\]/g, '_')}.pdf`;
    const backendSync = await api.syncToGoogleDrive(card.id, {
      path: `Google Drive/JobCards/${card.year || new Date().getFullYear()}/${card.month || '01'}/${filename}`,
      filename,
      status: 'SYNCED',
      driveFolderId: DEFAULT_DRIVE_FOLDER_ID,
      webViewLink: driveResult?.webViewLink,
    });

    let updatedCard: JobCard = {
      ...card,
      googleDriveSync: {
        ...backendSync.syncMeta,
        driveFolderId: DEFAULT_DRIVE_FOLDER_ID,
        status: 'SYNCED',
        syncedAt: new Date().toISOString(),
        ...(driveResult?.webViewLink ? { webViewLink: driveResult.webViewLink } : {}),
      },
    };

    if (driveResult?.webViewLink) {
      try {
        updatedCard = await api.updateJobCard(card.id, {
          googleDriveSync: updatedCard.googleDriveSync,
        });
      } catch (saveErr) {
        console.warn('Failed to update card with drive link:', saveErr);
      }
    }

    return {
      success: true,
      uploadedToDrive: !!driveResult,
      webViewLink: updatedCard.googleDriveSync?.webViewLink,
      updatedCard,
      error: uploadError || undefined,
    };
  } catch (err: any) {
    console.error('Backend sync failed:', err);
    return {
      success: false,
      uploadedToDrive: !!driveResult,
      error: err.message || uploadError || 'Failed to complete Google Drive sync.',
    };
  }
}
