import { JobCard, Engineer, Customer, GoogleDriveSyncMeta } from '../types/jobCard';
import { INITIAL_JOB_CARDS, INITIAL_ENGINEERS, INITIAL_CUSTOMERS } from '../data/initialData';
import { validateJobCardDates } from './utils';

const LOCAL_STORAGE_KEY = 'swift_job_cards_v1';
const LOCAL_ENG_KEY = 'swift_engineers_v1';
const LOCAL_CUST_KEY = 'swift_customers_v1';

function getLocalJobCards(): JobCard[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.error('Error reading localStorage for job cards', e);
  }
  return [];
}

function setLocalJobCards(cards: JobCard[]) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(cards));
  } catch (e) {
    console.error('Failed to set localStorage', e);
  }
}

function getLocalCustomers(): Customer[] {
  try {
    const raw = localStorage.getItem(LOCAL_CUST_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [...INITIAL_CUSTOMERS];
}

function setLocalCustomers(customers: Customer[]) {
  try {
    const sorted = [...customers].sort((a, b) => a.name.localeCompare(b.name));
    localStorage.setItem(LOCAL_CUST_KEY, JSON.stringify(sorted));
  } catch (e) {
    console.error('Failed to set localStorage customers', e);
  }
}

function upsertLocalCustomer(input: Partial<Customer> & { name?: string }): Customer | null {
  const cleanName = input.name?.trim();
  if (!cleanName) return null;

  const list = getLocalCustomers();
  const normName = cleanName.toLowerCase();
  const validId = input.id && input.id !== 'cust-custom' ? input.id : undefined;

  const idx = list.findIndex(
    (c) => c.name.trim().toLowerCase() === normName || (validId && c.id === validId)
  );

  if (idx !== -1) {
    const existing = list[idx];
    const updated: Customer = {
      ...existing,
      name: cleanName,
      address: input.address?.trim() || existing.address,
      contactPerson: input.contactPerson?.trim() || existing.contactPerson,
      contactPhone: input.contactPhone?.trim() || existing.contactPhone,
      contactEmail: input.contactEmail?.trim() || existing.contactEmail || '',
    };
    list[idx] = updated;
    setLocalCustomers(list);
    return updated;
  }

  const created: Customer = {
    id: validId || `STCUS${Date.now().toString().slice(-6)}`,
    name: cleanName,
    address: input.address?.trim() || '',
    contactPerson: input.contactPerson?.trim() || '',
    contactPhone: input.contactPhone?.trim() || '',
    contactEmail: input.contactEmail?.trim() || '',
  };
  list.push(created);
  setLocalCustomers(list);
  return created;
}

export const api = {
  // Get Next Sequential Job Card Number from Database
  async getNextJobCardNumber(year?: number): Promise<{
    nextJobCardNumber: string;
    sequenceNumber: number;
    lastJobCardNumber: string | null;
    lastSequenceNumber?: number | null;
    year: number;
  }> {
    const targetYear = year || new Date().getFullYear();
    try {
      const res = await fetch(`/api/job-cards/next-number?year=${targetYear}`);
      if (res.ok) {
        return await res.json();
      }
    } catch (err) {
      console.warn('API getNextJobCardNumber unavailable, computing locally', err);
    }

    const local = getLocalJobCards();
    const sameYear = local.filter((c) => c.year === targetYear);
    const validSeqs = sameYear
      .map((c) => c.sequenceNumber || 0)
      .filter((s) => s > 0 && s < 900);
    const maxSeq = validSeqs.length > 0 ? Math.max(...validSeqs) : (targetYear === 2026 ? 130 : 105);
    const nextSeq = maxSeq + 1;
    const padded = String(nextSeq).padStart(6, '0');
    const lastCard = sameYear.find((c) => c.sequenceNumber === maxSeq);

    return {
      nextJobCardNumber: `JC/${targetYear}/${padded}`,
      sequenceNumber: nextSeq,
      lastJobCardNumber: lastCard?.jobCardNumber || `JC/${targetYear}/${String(maxSeq).padStart(6, '0')}`,
      lastSequenceNumber: maxSeq,
      year: targetYear,
    };
  },

  // Get Job Cards
  async getJobCards(): Promise<JobCard[]> {
    try {
      const res = await fetch('/api/job-cards');
      if (res.ok) {
        const data = await res.json();
        setLocalJobCards(data);
        return data;
      }
    } catch (err) {
      console.warn('API unavailable, using client storage', err);
    }
    return getLocalJobCards();
  },

  // Get Single Job Card
  async getJobCard(id: string): Promise<JobCard | null> {
    try {
      const res = await fetch(`/api/job-cards/${encodeURIComponent(id)}`);
      if (res.ok) return await res.json();
    } catch (err) {
      console.warn('API unavailable, checking client storage', err);
    }
    const local = getLocalJobCards();
    return local.find((c) => c.id === id || c.jobCardNumber === id) || null;
  },

  // Create Job Card
  async createJobCard(payload: Partial<JobCard>): Promise<JobCard> {
    try {
      const res = await fetch('/api/job-cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        return await res.json();
      } else {
        const errJson = await res.json().catch(() => ({}));
        if (errJson.error) {
          throw new Error(errJson.error);
        }
      }
    } catch (err: any) {
      if (err.message) {
        throw err;
      }
      console.warn('API error, saving locally', err);
    }

    // Local fallback creation
    const year = payload.year || new Date().getFullYear();
    const month = payload.month || String(new Date().getMonth() + 1).padStart(2, '0');

    // Chronological Date Validation for local fallback
    const dateValidation = validateJobCardDates({
      loggedDate: payload.loggedDate,
      loggedTime: payload.loggedTime,
      attendedDate: payload.attendedDate,
      attendedTime: payload.attendedTime,
      completedDate: payload.completedDate,
      completedTime: payload.completedTime,
      cardYear: year,
    });
    if (!dateValidation.isValid) {
      throw new Error(dateValidation.error);
    }

    const local = getLocalJobCards();
    const sameYear = local.filter((c) => c.year === year);
    const maxSeq = sameYear.reduce((max, c) => Math.max(max, c.sequenceNumber || 0), 0);
    const seq = maxSeq > 0 ? maxSeq + 1 : 131;
    const padded = String(seq).padStart(6, '0');
    const jcNumber = payload.jobCardNumber || `JC/${year}/${padded}`;
    const filename = `${jcNumber.replace(/\//g, '_')}.pdf`;

    let status = payload.status || 'IN_PROGRESS';
    if (payload.completedDate && String(payload.completedDate).trim() !== '') {
      status = 'CLOSED';
    }
    if (payload.mode === 'HYBRID_HARD_COPY' && status === 'CLOSED' && (!payload.hardCopyFile || !payload.hardCopyFile.name)) {
      status = 'PENDING_CUSTOMER_DOC';
    }

    const newCard: JobCard = {
      id: `jc-${Date.now()}`,
      jobCardNumber: jcNumber,
      sequenceNumber: seq,
      year,
      month,
      status,
      mode: payload.mode || 'HYBRID_HARD_COPY',
      customerId: payload.customerId || 'cust-1',
      customerName: payload.customerName || 'Customer',
      customerAddress: payload.customerAddress || 'Address',
      contactPerson: payload.contactPerson || 'Contact Person',
      contactPhone: payload.contactPhone || 'Phone',
      contactEmail: payload.contactEmail || '',
      assignedEngineers: payload.assignedEngineers || [],
      complaintNature: payload.complaintNature || '',
      loggedDate: payload.loggedDate || new Date().toISOString().split('T')[0],
      loggedTime: payload.loggedTime || '09:00',
      attendedDate: payload.attendedDate || new Date().toISOString().split('T')[0],
      attendedTime: payload.attendedTime || '10:00',
      completedDate: payload.completedDate || '',
      completedTime: payload.completedTime || '',
      workDoneSteps: payload.workDoneSteps || [],
      statusSummary: payload.statusSummary || '',
      sparePartsRequired: payload.sparePartsRequired || '',
      sparePartsStatus: payload.sparePartsStatus || 'NOT_REQUIRED',
      customerConfirmation: payload.customerConfirmation || {
        personName: '',
        designation: '',
        remarks: '',
      },
      hardCopyFile: payload.hardCopyFile,
      googleDriveSync: payload.googleDriveSync || {
        path: `Google Drive/JobCards/${year}/${month}/${filename}`,
        filename,
        status: 'PENDING',
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const savedCust = upsertLocalCustomer({
      id: newCard.customerId,
      name: newCard.customerName,
      address: newCard.customerAddress,
      contactPerson: newCard.contactPerson,
      contactPhone: newCard.contactPhone,
      contactEmail: newCard.contactEmail,
    });
    if (savedCust) {
      newCard.customerId = savedCust.id;
    }

    local.unshift(newCard);
    setLocalJobCards(local);
    return newCard;
  },

  // Update Job Card
  async updateJobCard(id: string, payload: Partial<JobCard>): Promise<JobCard> {
    try {
      const res = await fetch(`/api/job-cards/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        return await res.json();
      } else {
        const errJson = await res.json().catch(() => ({}));
        if (errJson.error) {
          throw new Error(errJson.error);
        }
      }
    } catch (err: any) {
      if (err.message) {
        throw err;
      }
      console.warn('API error during update, applying locally', err);
    }

    // Local fallback update
    const local = getLocalJobCards();
    const idx = local.findIndex((c) => c.id === id || c.jobCardNumber === id);
    if (idx === -1) throw new Error('Job Card not found');

    const existing = local[idx];

    // Chronological Date Validation for local fallback
    const dateValidation = validateJobCardDates({
      loggedDate: payload.loggedDate ?? existing.loggedDate,
      loggedTime: payload.loggedTime ?? existing.loggedTime,
      attendedDate: payload.attendedDate ?? existing.attendedDate,
      attendedTime: payload.attendedTime ?? existing.attendedTime,
      completedDate: payload.completedDate ?? existing.completedDate,
      completedTime: payload.completedTime ?? existing.completedTime,
      cardYear: payload.year ?? existing.year,
    });
    if (!dateValidation.isValid) {
      throw new Error(dateValidation.error);
    }

    const mode = payload.mode !== undefined ? payload.mode : existing.mode;
    const hardCopyFile = payload.hardCopyFile !== undefined ? payload.hardCopyFile : existing.hardCopyFile;
    let status = payload.status !== undefined ? payload.status : existing.status;

    if (mode === 'HYBRID_HARD_COPY') {
      if (!hardCopyFile || !hardCopyFile.name) {
        if (status === 'CLOSED') {
          throw new Error('Cannot close Job Card: Hybrid Hard-Copy mode requires an attached signed document scan/PDF.');
        }
      }
    }

    const updated: JobCard = {
      ...existing,
      ...payload,
      status,
      mode,
      hardCopyFile,
      updatedAt: new Date().toISOString(),
    };

    const savedCust = upsertLocalCustomer({
      id: updated.customerId,
      name: updated.customerName,
      address: updated.customerAddress,
      contactPerson: updated.contactPerson,
      contactPhone: updated.contactPhone,
      contactEmail: updated.contactEmail,
    });
    if (savedCust) {
      updated.customerId = savedCust.id;
    }

    local[idx] = updated;
    setLocalJobCards(local);
    return updated;
  },

  // Delete Job Card
  async deleteJobCard(id: string): Promise<boolean> {
    try {
      const res = await fetch(`/api/job-cards/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) return true;
    } catch (err) {
      console.warn('API error deleting, deleting locally', err);
    }
    const local = getLocalJobCards();
    const filtered = local.filter((c) => c.id !== id && c.jobCardNumber !== id);
    setLocalJobCards(filtered);
    return true;
  },

  // Sync to Google Drive
  async syncToGoogleDrive(id: string, meta?: Partial<GoogleDriveSyncMeta>): Promise<{ success: boolean; syncMeta: GoogleDriveSyncMeta }> {
    try {
      const res = await fetch(`/api/gdrive-sync/${encodeURIComponent(id)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(meta || {}),
      });
      if (res.ok) {
        const data = await res.json();
        return { success: true, syncMeta: data.syncMeta };
      }
    } catch (err) {
      console.warn('API gdrive sync offline, generating local sync record', err);
    }

    // Local fallback sync
    const local = getLocalJobCards();
    const idx = local.findIndex((c) => c.id === id || c.jobCardNumber === id);
    if (idx === -1) throw new Error('Job card not found');
    const card = local[idx];
    const filename = meta?.filename || `${card.jobCardNumber.replace(/\//g, '_')}.pdf`;
    const syncMeta: GoogleDriveSyncMeta = {
      path: meta?.path || `Google Drive/JobCards/${card.year}/${card.month}/${filename}`,
      filename,
      status: meta?.status || 'SYNCED',
      syncedAt: new Date().toISOString(),
      fileSizeBytes: card.hardCopyFile?.size || 245000,
      driveFolderId: meta?.driveFolderId || '1-WBRSj25e8EQlPZ_yyOpFRxwL5Jy4YqK',
      webViewLink: meta?.webViewLink || `https://drive.google.com/drive/folders/1-WBRSj25e8EQlPZ_yyOpFRxwL5Jy4YqK`,
    };
    local[idx] = { ...card, googleDriveSync: syncMeta, updatedAt: new Date().toISOString() };
    setLocalJobCards(local);
    return { success: true, syncMeta };
  },

  // Upload Hard Copy File
  async uploadHardCopyFile(file: File, jobCardNumber: string): Promise<{ name: string; size: number; mimeType: string; uploadedAt: string; fileUrl?: string; dataUrl?: string }> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64Data = reader.result as string;
        try {
          const res = await fetch('/api/upload', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              filename: file.name,
              fileData: base64Data,
              mimeType: file.type,
              jobCardNumber,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            resolve({
              name: data.name,
              size: data.size,
              mimeType: data.mimeType,
              uploadedAt: data.uploadedAt,
              fileUrl: data.fileUrl,
              dataUrl: base64Data,
            });
            return;
          }
        } catch (err) {
          console.warn('Backend upload failed, keeping base64 in local state', err);
        }

        // Local fallback
        resolve({
          name: file.name,
          size: file.size,
          mimeType: file.type,
          uploadedAt: new Date().toISOString(),
          dataUrl: base64Data,
        });
      };
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(file);
    });
  },

  // Get Engineers
  async getEngineers(): Promise<Engineer[]> {
    try {
      const res = await fetch('/api/engineers');
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn('API engineers unavailable, using local', e);
    }
    const raw = localStorage.getItem(LOCAL_ENG_KEY);
    if (raw) {
      try {
        return JSON.parse(raw);
      } catch {}
    }
    localStorage.setItem(LOCAL_ENG_KEY, JSON.stringify(INITIAL_ENGINEERS));
    return INITIAL_ENGINEERS;
  },

  // Add Engineer
  async addEngineer(engineer: Omit<Engineer, 'id'>): Promise<Engineer> {
    const newEng: Engineer = {
      ...engineer,
      id: `eng-${Date.now()}`,
    };
    try {
      const res = await fetch('/api/engineers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(engineer),
      });
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn('API add engineer error, saving locally', e);
    }
    const engs = await this.getEngineers();
    engs.push(newEng);
    localStorage.setItem(LOCAL_ENG_KEY, JSON.stringify(engs));
    return newEng;
  },

  // Get Customers
  async getCustomers(): Promise<Customer[]> {
    try {
      const res = await fetch('/api/customers');
      if (res.ok) {
        const data: Customer[] = await res.json();
        setLocalCustomers(data);
        return data;
      }
    } catch (e) {
      console.warn('API customers unavailable, using local', e);
    }

    // Merge local customers with customers found in local job cards
    const localCards = getLocalJobCards();
    for (let i = localCards.length - 1; i >= 0; i--) {
      const c = localCards[i];
      if (c.customerName?.trim()) {
        upsertLocalCustomer({
          id: c.customerId,
          name: c.customerName,
          address: c.customerAddress,
          contactPerson: c.contactPerson,
          contactPhone: c.contactPhone,
          contactEmail: c.contactEmail,
        });
      }
    }
    return getLocalCustomers().sort((a, b) => a.name.localeCompare(b.name));
  },
};
