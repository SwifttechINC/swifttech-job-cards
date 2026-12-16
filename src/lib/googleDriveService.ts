import { DEFAULT_DRIVE_FOLDER_ID, getAccessToken } from './googleAuth';
export { DEFAULT_DRIVE_FOLDER_ID };

export interface DriveUploadResult {
  fileId: string;
  name: string;
  webViewLink?: string;
  webContentLink?: string;
  folderId: string;
}

/**
 * Uploads or overwrites any file (PDF, PNG, JPG, scan) in the user's target Google Drive folder.
 * Uses Google Drive REST API multipart upload with Bearer token authentication.
 */
export async function uploadFileToGoogleDrive(
  fileBlob: Blob,
  filename: string,
  mimeType: string = 'application/pdf',
  folderId: string = DEFAULT_DRIVE_FOLDER_ID,
  customAccessToken?: string
): Promise<DriveUploadResult> {
  const token = customAccessToken || (await getAccessToken());

  if (!token) {
    throw new Error('NOT_AUTHENTICATED: Please sign in with Google to grant Drive folder permissions.');
  }

  const effectiveMimeType = mimeType || (filename.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream');

  // Check if a file with the same name already exists in the target folder to update/edit or create
  let existingFileId: string | null = null;
  try {
    const q = `'${folderId}' in parents and name = '${filename.replace(/'/g, "\\'")}' and trashed = false`;
    const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name,webViewLink)&supportsAllDrives=true&includeItemsFromAllDrives=true`;
    const searchRes = await fetch(searchUrl, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (searchRes.ok) {
      const searchData = await searchRes.json();
      if (searchData.files && searchData.files.length > 0) {
        existingFileId = searchData.files[0].id;
      }
    }
  } catch (searchErr) {
    console.warn('Could not check for existing file in Google Drive:', searchErr);
  }

  if (existingFileId) {
    // Update existing file content directly via uploadType=media
    const uploadUrl = `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=media&supportsAllDrives=true`;

    const patchRes = await fetch(uploadUrl, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': effectiveMimeType,
      },
      body: fileBlob,
    });

    if (!patchRes.ok) {
      const errText = await patchRes.text();
      if (patchRes.status === 401) {
        throw new Error('NOT_AUTHENTICATED: Google Drive authorization expired. Please sign in again.');
      }
      throw new Error(`Failed to update existing file in Google Drive: ${patchRes.status} ${errText}`);
    }

    // Fetch full metadata including webViewLink
    let webViewLink = `https://drive.google.com/file/d/${existingFileId}/view?usp=drivesdk`;
    try {
      const metaRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${existingFileId}?fields=id,name,webViewLink,webContentLink&supportsAllDrives=true`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (metaRes.ok) {
        const metaData = await metaRes.json();
        webViewLink = metaData.webViewLink || webViewLink;
      }
    } catch {}

    return {
      fileId: existingFileId,
      name: filename,
      webViewLink,
      folderId,
    };
  }

  // Step 1: Create file resource metadata in the target Google Drive folder
  const createMetaUrl = `https://www.googleapis.com/drive/v3/files?supportsAllDrives=true`;
  const metaBody = {
    name: filename,
    mimeType: effectiveMimeType,
    parents: [folderId],
  };

  const createRes = await fetch(createMetaUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(metaBody),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    if (createRes.status === 401) {
      throw new Error('NOT_AUTHENTICATED: Google Drive authorization expired. Please sign in again.');
    }
    throw new Error(`Google Drive create error: ${createRes.status} ${errText}`);
  }

  const createdFile = await createRes.json();
  const fileId = createdFile.id;

  // Step 2: Upload file binary data directly into the created file ID
  const mediaUploadUrl = `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media&supportsAllDrives=true`;
  const uploadRes = await fetch(mediaUploadUrl, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': effectiveMimeType,
    },
    body: fileBlob,
  });

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    throw new Error(`Google Drive media upload error: ${uploadRes.status} ${errText}`);
  }

  // Step 3: Fetch file details to obtain webViewLink
  let webViewLink = `https://drive.google.com/file/d/${fileId}/view?usp=drivesdk`;
  let webContentLink: string | undefined;
  try {
    const detailsRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${fileId}?fields=id,name,webViewLink,webContentLink&supportsAllDrives=true`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );
    if (detailsRes.ok) {
      const details = await detailsRes.json();
      webViewLink = details.webViewLink || webViewLink;
      webContentLink = details.webContentLink;
    }
  } catch {}

  return {
    fileId,
    name: filename,
    webViewLink,
    webContentLink,
    folderId,
  };
}

/**
 * Backward compatibility alias for uploadFileToGoogleDrive with PDF default.
 */
export async function uploadPdfToGoogleDrive(
  pdfBlob: Blob,
  filename: string,
  folderId: string = DEFAULT_DRIVE_FOLDER_ID,
  customAccessToken?: string
): Promise<DriveUploadResult> {
  return uploadFileToGoogleDrive(pdfBlob, filename, 'application/pdf', folderId, customAccessToken);
}

/**
 * Checks if a specific folder is accessible or exists with the current token.
 */
export async function getDriveFolderDetails(folderId: string = DEFAULT_DRIVE_FOLDER_ID, tokenOverride?: string) {
  const token = tokenOverride || (await getAccessToken());
  if (!token) return null;

  try {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${folderId}?fields=id,name,webViewLink,capabilities&supportsAllDrives=true`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );
    if (res.ok) {
      return await res.json();
    }
  } catch (e) {
    console.error('Error checking folder details:', e);
  }
  return null;
}
