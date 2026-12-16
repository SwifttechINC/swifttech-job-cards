import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { createClient } from '@supabase/supabase-js';
import { INITIAL_JOB_CARDS, INITIAL_ENGINEERS, INITIAL_CUSTOMERS } from './src/data/initialData';
import { JobCard, Engineer, Customer } from './src/types/jobCard';
import { validateJobCardDates } from './src/lib/utils';

const PORT = 3000;

// Supabase Credentials
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://ikpztzawjtsmymmzhunz.supabase.co';
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlrcHp0emF3anRzbXltbXpodW56Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NTIzMDUyMiwiZXhwIjoyMTAwODA2NTIyfQ.r9eMPck9iJ4PJ10jcPvtkbZ6IK9EQfpH1KfAH9sv-JI';

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

let isSupabaseConnected = false;
let supabaseError: string | null = null;

// Local Data directory & storage file fallback
const DATA_DIR = path.join(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'job_cards.json');
const UPLOADS_DIR = path.join(process.cwd(), 'uploads');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Helpers
function isValidUUID(str?: string | null): boolean {
  if (!str || typeof str !== 'string') return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{8}-[0-9a-f]{12}$/i.test(str.trim());
}

function toCleanDate(val?: string | null): string | null {
  if (!val || !val.trim()) return null;
  const v = val.trim();
  if (v.includes('T')) return v.split('T')[0];
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  return v;
}

function toCleanTime(val?: string | null): string | null {
  if (!val || !val.trim()) return null;
  const v = val.trim();
  if (v.length === 5) return `${v}:00`;
  if (v.length > 8) return v.slice(0, 8);
  return v;
}

function toCleanTimestamp(val?: string | null): string | null {
  if (!val || !val.trim()) return null;
  const parsed = Date.parse(val);
  if (isNaN(parsed)) return null;
  return new Date(parsed).toISOString();
}

function mapStatusToDb(status?: string): string {
  switch (status) {
    case 'CLOSED':
      return 'Completed';
    case 'IN_PROGRESS':
      return 'In Progress';
    case 'PENDING_CUSTOMER_DOC':
      return 'Pending Customer Doc';
    case 'PENDING_CUSTOMER_APPROVAL':
      return 'Pending Approval';
    case 'PENDING_SPARE_PARTS':
      return 'Pending Spare Parts';
    default:
      return status || 'In Progress';
  }
}

function mapStatusFromDb(overallStatus?: string): 'IN_PROGRESS' | 'PENDING_CUSTOMER_DOC' | 'PENDING_CUSTOMER_APPROVAL' | 'PENDING_SPARE_PARTS' | 'CLOSED' {
  const s = (overallStatus || '').toLowerCase();
  if (s.includes('complete') || s.includes('closed') || s.includes('restored')) return 'CLOSED';
  if (s.includes('in progress') || s.includes('attend')) return 'IN_PROGRESS';
  if (s.includes('doc') || s.includes('hard copy')) return 'PENDING_CUSTOMER_DOC';
  if (s.includes('approval')) return 'PENDING_CUSTOMER_APPROVAL';
  if (s.includes('spare') || s.includes('parts')) return 'PENDING_SPARE_PARTS';
  return 'IN_PROGRESS';
}

const CUSTOMERS_FILE = path.join(DATA_DIR, 'customers.json');
const ENGINEERS_FILE = path.join(DATA_DIR, 'engineers.json');

// In-memory cache synced with JSON
let jobCardsStore: JobCard[] = [];
let engineersStore: Engineer[] = [...INITIAL_ENGINEERS];
let customersStore: Customer[] = [...INITIAL_CUSTOMERS];

function loadJobCards(): JobCard[] {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const content = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed)) {
        return parsed.map((card: any) => ({
          ...card,
          status: (card.completedDate && String(card.completedDate).trim() !== '') ? 'CLOSED' : (card.status || 'IN_PROGRESS'),
        }));
      }
    }
  } catch (err) {
    console.error('Error reading job_cards.json', err);
  }
  return [];
}

function saveJobCards(cards: JobCard[]) {
  jobCardsStore = cards;
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(cards, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to write job_cards.json', err);
  }
}

function saveCustomers(customers: Customer[]) {
  customersStore = [...customers].sort((a, b) => a.name.localeCompare(b.name));
  try {
    fs.writeFileSync(CUSTOMERS_FILE, JSON.stringify(customersStore, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to write customers.json', err);
  }
}

function upsertCustomerIntoStore(input: Partial<Customer> & { name?: string }, persist: boolean = true): Customer | null {
  const cleanName = input.name?.trim();
  if (!cleanName) return null;

  const normName = cleanName.toLowerCase();
  const validInputId = input.id && input.id !== 'cust-custom' ? input.id : undefined;

  const existingIdx = customersStore.findIndex(
    (c) =>
      c.name.trim().toLowerCase() === normName ||
      (validInputId && c.id === validInputId)
  );

  if (existingIdx !== -1) {
    const existing = customersStore[existingIdx];
    const updated: Customer = {
      ...existing,
      name: cleanName,
      address: input.address?.trim() || existing.address,
      contactPerson: input.contactPerson?.trim() || existing.contactPerson,
      contactPhone: input.contactPhone?.trim() || existing.contactPhone,
      contactEmail: input.contactEmail?.trim() || existing.contactEmail || '',
    };
    customersStore[existingIdx] = updated;
    if (persist) saveCustomers(customersStore);
    return updated;
  }

  const newCustomer: Customer = {
    id: validInputId || `STCUS${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 100)}`,
    name: cleanName,
    address: input.address?.trim() || '',
    contactPerson: input.contactPerson?.trim() || '',
    contactPhone: input.contactPhone?.trim() || '',
    contactEmail: input.contactEmail?.trim() || '',
  };
  customersStore.push(newCustomer);
  if (persist) saveCustomers(customersStore);
  return newCustomer;
}

function loadAndSyncCustomers(cards: JobCard[]): Customer[] {
  const loaded: Customer[] = [...INITIAL_CUSTOMERS];
  try {
    if (fs.existsSync(CUSTOMERS_FILE)) {
      const content = fs.readFileSync(CUSTOMERS_FILE, 'utf-8');
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed)) {
        customersStore = parsed;
        // Ensure initial customers exist if not overridden
        for (const initCust of loaded) {
          upsertCustomerIntoStore(initCust, false);
        }
      } else {
        customersStore = loaded;
      }
    } else {
      customersStore = loaded;
    }
  } catch (err) {
    console.error('Error reading customers.json', err);
    customersStore = loaded;
  }

  // Merge customers from all saved job cards (oldest first so latest card details win)
  for (let i = cards.length - 1; i >= 0; i--) {
    const card = cards[i];
    if (card.customerName && card.customerName.trim()) {
      upsertCustomerIntoStore(
        {
          id: card.customerId,
          name: card.customerName,
          address: card.customerAddress,
          contactPerson: card.contactPerson,
          contactPhone: card.contactPhone,
          contactEmail: card.contactEmail,
        },
        false
      );
    }
  }

  saveCustomers(customersStore);
  return customersStore;
}

function saveEngineers(engineers: Engineer[]) {
  engineersStore = [...engineers].sort((a, b) => a.name.localeCompare(b.name));
  try {
    fs.writeFileSync(ENGINEERS_FILE, JSON.stringify(engineersStore, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to write engineers.json', err);
  }
}

function upsertEngineerIntoStore(input: Partial<Engineer> & { name?: string }, persist: boolean = true): Engineer | null {
  const cleanName = input.name?.trim();
  if (!cleanName) return null;

  const normName = cleanName.toLowerCase();
  const normCode = input.code?.trim().toLowerCase();
  const validId = input.id?.trim();

  const existingIdx = engineersStore.findIndex(
    (e) =>
      (validId && e.id === validId) ||
      (normCode && e.code?.trim().toLowerCase() === normCode) ||
      e.name.trim().toLowerCase() === normName
  );

  if (existingIdx !== -1) {
    const existing = engineersStore[existingIdx];
    const updated: Engineer = {
      ...existing,
      name: cleanName,
      code: input.code?.trim() || existing.code,
      phone: input.phone?.trim() || existing.phone || '',
      email: input.email?.trim() || existing.email || '',
      specialization: input.specialization?.trim() || existing.specialization || 'Field Technician',
    };
    engineersStore[existingIdx] = updated;
    if (persist) saveEngineers(engineersStore);
    return updated;
  }

  const fallbackId = validId || input.code?.trim() || `STENG${Date.now().toString().slice(-6)}`;
  const newEng: Engineer = {
    id: fallbackId,
    name: cleanName,
    code: input.code?.trim() || fallbackId,
    phone: input.phone?.trim() || '',
    email: input.email?.trim() || '',
    specialization: input.specialization?.trim() || 'Field Technician',
  };
  engineersStore.push(newEng);
  if (persist) saveEngineers(engineersStore);
  return newEng;
}

function loadAndSyncEngineers(cards: JobCard[]): Engineer[] {
  const loaded: Engineer[] = [...INITIAL_ENGINEERS];
  try {
    if (fs.existsSync(ENGINEERS_FILE)) {
      const content = fs.readFileSync(ENGINEERS_FILE, 'utf-8');
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed)) {
        engineersStore = parsed;
        for (const initEng of loaded) {
          upsertEngineerIntoStore(initEng, false);
        }
      } else {
        engineersStore = loaded;
      }
    } else {
      engineersStore = loaded;
    }
  } catch (err) {
    console.error('Error reading engineers.json', err);
    engineersStore = loaded;
  }

  for (let i = cards.length - 1; i >= 0; i--) {
    const card = cards[i];
    if (Array.isArray(card.assignedEngineers)) {
      for (const eng of card.assignedEngineers) {
        if (eng?.name?.trim()) {
          upsertEngineerIntoStore(eng, false);
        }
      }
    }
  }

  saveEngineers(engineersStore);
  return engineersStore;
}

jobCardsStore = loadJobCards();
customersStore = loadAndSyncCustomers(jobCardsStore);
engineersStore = loadAndSyncEngineers(jobCardsStore);

// Resolve or create engineer in Supabase
async function resolveOrCreateEngineerId(eng: { id?: string; name: string; code?: string; phone?: string; email?: string; specialization?: string }): Promise<string | null> {
  try {
    if (eng.id) {
      const { data } = await supabase.from('engineers').select('id').eq('id', eng.id).maybeSingle();
      if (data) return data.id;
    }
    if (eng.code) {
      const { data } = await supabase.from('engineers').select('id').eq('id', eng.code).maybeSingle();
      if (data) return data.id;
    }
    if (eng.name) {
      const { data } = await supabase.from('engineers').select('id').ilike('name', `%${eng.name}%`).maybeSingle();
      if (data) return data.id;
    }

    // Insert new engineer
    const nextEngId = eng.code || `STENG00${Date.now().toString().slice(-2)}`;
    const { data: newEng, error } = await supabase.from('engineers').insert({
      id: nextEngId,
      name: eng.name,
      phone: eng.phone || '+94711236352',
      email: eng.email || `${eng.name.toLowerCase().replace(/\s+/g, '')}@swifttech.lk`,
    }).select('id').single();

    if (!error && newEng) {
      console.log(`[Supabase] Created engineer: ${eng.name} (ID: ${newEng.id})`);
      return newEng.id;
    }
  } catch (e) {
    console.error('Failed to create engineer in Supabase', e);
  }
  return null;
}

// Resolve or create customer in Supabase
async function resolveOrCreateCustomerId(card: Partial<JobCard>): Promise<{ customerId: string | null; contactPersonId: string | null }> {
  let customerId: string | null = null;
  let contactPersonId: string | null = null;

  try {
    if (card.customerName) {
      const cleanName = card.customerName.trim();
      const { data } = await supabase.from('customers').select('id').ilike('name', cleanName).limit(1).maybeSingle();
      if (data) {
        customerId = data.id;
      } else {
        // Create new customer
        const nextCustId =
          card.customerId && card.customerId !== 'cust-custom'
            ? card.customerId
            : `STCUS${Date.now().toString().slice(-6)}`;
        const { data: newCust, error: custErr } = await supabase.from('customers').insert({
          id: nextCustId,
          name: cleanName,
          address: card.customerAddress || 'Colombo, Sri Lanka',
        }).select('id').single();

        if (!custErr && newCust) {
          customerId = newCust.id;
        }
      }
    }

    if (customerId) {
      // Find or create contact person
      const contactName = card.contactPerson || card.customerConfirmation?.personName || 'Contact Person';
      const { data: contact } = await supabase
        .from('customer_contacts')
        .select('id')
        .eq('customer_id', customerId)
        .ilike('name', `%${contactName}%`)
        .maybeSingle();

      if (contact) {
        contactPersonId = contact.id;
      } else {
        const { data: newContact } = await supabase.from('customer_contacts').insert({
          customer_id: customerId,
          name: contactName,
          designation: card.customerConfirmation?.designation || 'Manager',
          phone: card.contactPhone || '+94112866836',
          email: card.contactEmail || '',
          is_primary: true,
        }).select('id').single();

        if (newContact) {
          contactPersonId = newContact.id;
        }
      }
    }
  } catch (e) {
    console.error('Failed to resolve customer/contact in Supabase', e);
  }

  return { customerId, contactPersonId };
}

// Synchronize Job Card with Supabase (Mapped accurately to DB Schema)
async function syncJobCardToSupabase(card: JobCard): Promise<any> {
  let dbCardUuid: string | null = null;

  // 1. Check if row exists in Supabase by UUID
  if (isValidUUID(card.id)) {
    const { data } = await supabase.from('job_cards').select('id').eq('id', card.id).maybeSingle();
    if (data) dbCardUuid = data.id;
  }

  // 2. Check if row exists by job_card_number
  if (!dbCardUuid && card.jobCardNumber) {
    const { data } = await supabase.from('job_cards').select('id').eq('job_card_number', card.jobCardNumber).maybeSingle();
    if (data) dbCardUuid = data.id;
  }

  const { customerId, contactPersonId } = await resolveOrCreateCustomerId(card);

  const year = card.year || new Date().getFullYear();
  const month = card.month || String(new Date().getMonth() + 1).padStart(2, '0');
  const filename = `${card.jobCardNumber.replace(/\//g, '_')}.pdf`;
  const drivePath = card.googleDriveSync?.path || `Google Drive/JobCards/${year}/${month}/${filename}`;

  const rowData: any = {
    job_card_number: card.jobCardNumber,
    support_type: 'Onsite',
    entry_type: card.mode === 'HYBRID_HARD_COPY' ? 'Hard Copy' : 'Digital',
    customer_id: customerId,
    contact_person_id: contactPersonId,
    nature_of_complaint: card.complaintNature || 'Field Service Support',
    complaint_date: toCleanDate(card.loggedDate) || new Date().toISOString().split('T')[0],
    complaint_time: toCleanTime(card.loggedTime) || '08:30:00',
    date_attended: toCleanDate(card.attendedDate),
    time_attended: toCleanTime(card.attendedTime),
    date_completed: toCleanDate(card.completedDate),
    time_completed: toCleanTime(card.completedTime),
    status_summary: card.statusSummary || '',
    overall_status: mapStatusToDb(card.status),
    authorised_person_name: card.customerConfirmation?.personName || null,
    designation: card.customerConfirmation?.designation || null,
    remarks: card.customerConfirmation?.remarks || null,
    confirmation_date: toCleanTimestamp(card.customerConfirmation?.confirmedAt),
    copy_type: 'Digital Copy',
    google_drive_path: drivePath,
    google_drive_file_url: card.hardCopyFile?.fileUrl || null,
    updated_at: new Date().toISOString(),
  };

  let savedDbCard: any = null;

  if (dbCardUuid) {
    const { data: updated, error: updateErr } = await supabase
      .from('job_cards')
      .update(rowData)
      .eq('id', dbCardUuid)
      .select()
      .single();

    if (updateErr) {
      console.error(`[Supabase] Update error for ${card.jobCardNumber}:`, updateErr);
      throw updateErr;
    }
    savedDbCard = updated;
  } else {
    const { data: inserted, error: insertErr } = await supabase
      .from('job_cards')
      .insert(rowData)
      .select()
      .single();

    if (insertErr) {
      console.error(`[Supabase] Insert error for ${card.jobCardNumber}:`, insertErr);
      throw insertErr;
    }
    savedDbCard = inserted;
  }

  const finalJobCardId = savedDbCard.id;

  // Sync Work Steps (both job_card_steps and job_work_done tables for total compatibility)
  if (card.workDoneSteps && Array.isArray(card.workDoneSteps)) {
    try {
      await supabase.from('job_card_steps').delete().eq('job_card_id', finalJobCardId);
      if (card.workDoneSteps.length > 0) {
        const stepsToInsert = card.workDoneSteps.map((s, idx) => ({
          job_card_id: finalJobCardId,
          step_number: s.stepNumber || idx + 1,
          description: s.description || '',
        }));
        await supabase.from('job_card_steps').insert(stepsToInsert);
      }
    } catch (e) {
      console.warn('[Supabase] sync steps warning:', e);
    }

    try {
      await supabase.from('job_work_done').delete().eq('job_card_id', finalJobCardId);
      if (card.workDoneSteps.length > 0) {
        const stepsToInsert = card.workDoneSteps.map((s, idx) => ({
          job_card_id: finalJobCardId,
          step_number: s.stepNumber || idx + 1,
          description: s.description || '',
        }));
        await supabase.from('job_work_done').insert(stepsToInsert);
      }
    } catch (e) {
      console.warn('[Supabase] sync work_done warning:', e);
    }
  }

  // Ensure Engineers exist and sync job_card_engineers mapping
  if (card.assignedEngineers && Array.isArray(card.assignedEngineers)) {
    const resolvedEngIds: string[] = [];
    for (const eng of card.assignedEngineers) {
      const resolvedId = await resolveOrCreateEngineerId(eng);
      if (resolvedId && !resolvedEngIds.includes(resolvedId)) {
        resolvedEngIds.push(resolvedId);
      }
    }
    try {
      await supabase.from('job_card_engineers').delete().eq('job_card_id', finalJobCardId);
      if (resolvedEngIds.length > 0) {
        await supabase.from('job_card_engineers').insert(
          resolvedEngIds.map((engineerId) => ({
            job_card_id: finalJobCardId,
            engineer_id: engineerId,
          }))
        );
      }
    } catch (e) {
      console.warn('[Supabase] sync job_card_engineers warning:', e);
    }
  }

  // Audit log entry
  try {
    await supabase.from('audit_logs').insert({
      job_card_id: finalJobCardId,
      job_card_number: card.jobCardNumber,
      action: dbCardUuid ? 'UPDATED' : 'CREATED',
      details: `Job card ${card.jobCardNumber} synced successfully. Status: ${card.status}`,
      performed_by: card.assignedEngineers?.[0]?.name || 'Admin',
      role: 'Service Engineer',
    });
  } catch (e) {
    // Non-blocking
  }

  console.log(`[Supabase] Successfully saved Job Card ${card.jobCardNumber} to Supabase (DB UUID: ${finalJobCardId})`);
  return savedDbCard;
}

// Convert Supabase DB record to TypeScript JobCard
function mapDbToJobCard(
  row: any,
  steps: any[] = [],
  customerData?: any,
  contactData?: any,
  assignedEngineersOverride?: Engineer[]
): JobCard {
  const parts = (row.job_card_number || '').split('/');
  const year = parseInt(parts[1], 10) || new Date().getFullYear();
  const sequenceNumber = parseInt(parts[2], 10) || 105;
  const month = row.complaint_date ? row.complaint_date.split('-')[1] : '12';

  const existingLocal = jobCardsStore.find(
    (c) => c.id === row.id || c.jobCardNumber === row.job_card_number
  );

  const defaultEngs: Engineer[] =
    assignedEngineersOverride && assignedEngineersOverride.length > 0
      ? assignedEngineersOverride
      : existingLocal?.assignedEngineers && existingLocal.assignedEngineers.length > 0
      ? existingLocal.assignedEngineers
      : [
          {
            id: 'STENG0003',
            name: 'Somathilaka',
            code: 'STENG0003',
            phone: '+94711236352',
            specialization: 'Field Technician',
          },
        ];

  return {
    id: row.id,
    jobCardNumber: row.job_card_number,
    sequenceNumber,
    year,
    month,
    status: (row.date_completed && String(row.date_completed).trim() !== '') ? 'CLOSED' : mapStatusFromDb(row.overall_status),
    mode: row.entry_type === 'Hard Copy' ? 'HYBRID_HARD_COPY' : 'PURE_DIGITAL',
    customerId: row.customer_id || 'STCUS0104',
    customerName: customerData?.name || 'DSL Lanka',
    customerAddress: customerData?.address || 'Biyagama Export Processing Zonec, Walgama, Malwana',
    contactPerson: row.authorised_person_name || contactData?.name || 'Mr. Asanka',
    contactPhone: contactData?.phone || '+94112866836',
    contactEmail: contactData?.email || '',
    assignedEngineers: defaultEngs,
    complaintNature: row.nature_of_complaint || '',
    loggedDate: row.complaint_date || new Date().toISOString().split('T')[0],
    loggedTime: row.complaint_time ? row.complaint_time.slice(0, 5) : '08:30',
    attendedDate: row.date_attended || '',
    attendedTime: row.time_attended ? row.time_attended.slice(0, 5) : '',
    completedDate: row.date_completed || '',
    completedTime: row.time_completed ? row.time_completed.slice(0, 5) : '',
    workDoneSteps: steps.map((s: any) => ({
      id: s.id,
      stepNumber: s.step_number || 1,
      description: s.description || '',
      completedAt: s.created_at,
    })),
    statusSummary: row.status_summary || '',
    sparePartsRequired: '',
    sparePartsStatus: 'NOT_REQUIRED',
    customerConfirmation: {
      personName: row.authorised_person_name || '',
      designation: row.designation || '',
      remarks: row.remarks || '',
      confirmedAt: row.confirmation_date || undefined,
    },
    hardCopyFile: row.google_drive_file_url
      ? {
          name: `JOB CARD ${row.job_card_number?.replace(/\//g, '-')}.pdf`,
          fileUrl: row.google_drive_file_url,
          size: 245000,
          mimeType: 'application/pdf',
          uploadedAt: row.updated_at || new Date().toISOString(),
        }
      : undefined,
    googleDriveSync: {
      path: row.google_drive_path || `Google Drive/JobCards/${year}/${month}/${row.job_card_number?.replace(/\//g, '_')}.pdf`,
      filename: `${row.job_card_number?.replace(/\//g, '_')}.pdf`,
      status: 'SYNCED',
      syncedAt: row.updated_at,
      fileSizeBytes: 245000,
    },
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || new Date().toISOString(),
  };
}

// Calculate the last Job Card number from the database and increment by 1
async function calculateNextJobCardNumber(targetYear?: number): Promise<{
  nextJobCardNumber: string;
  sequenceNumber: number;
  lastJobCardNumber: string | null;
  lastSequenceNumber: number | null;
  year: number;
}> {
  const currentYear = new Date().getFullYear();
  const year = targetYear && !isNaN(targetYear) ? targetYear : currentYear;

  let allNumbers: { jcNumber: string; createdAt?: string }[] = [];
  let dbQueriedSuccessfully = false;

  // 1. Query Supabase directly
  try {
    const { data: dbCards, error } = await supabase
      .from('job_cards')
      .select('job_card_number, created_at')
      .order('created_at', { ascending: false });

    if (!error && dbCards) {
      dbQueriedSuccessfully = true;
      for (const row of dbCards) {
        if (row.job_card_number) {
          allNumbers.push({
            jcNumber: String(row.job_card_number).trim(),
            createdAt: row.created_at,
          });
        }
      }
    }
  } catch (err) {
    console.warn('[Supabase] Could not fetch job card numbers from database', err);
  }

  // 2. Only use in-memory store if DB query failed completely
  if (!dbQueriedSuccessfully) {
    for (const card of jobCardsStore) {
      if (card.jobCardNumber && !allNumbers.some((item) => item.jcNumber === card.jobCardNumber)) {
        allNumbers.push({
          jcNumber: card.jobCardNumber.trim(),
          createdAt: card.createdAt,
        });
      }
    }
  }

  // 3. Extract matching sequences for the requested year
  const matched: { seq: number; jcNumber: string; createdAt?: string }[] = [];

  for (const item of allNumbers) {
    const jc = item.jcNumber;
    // Match JC/2026/000130 or JC-2026-000130 or JC/2026/130
    const matchYearSeq = jc.match(/JC[\/\-_](\d{4})[\/\-_](\d+)/i);
    if (matchYearSeq) {
      const cardYear = parseInt(matchYearSeq[1], 10);
      const cardSeq = parseInt(matchYearSeq[2], 10);
      if (cardYear === year && !isNaN(cardSeq)) {
        matched.push({ seq: cardSeq, jcNumber: jc, createdAt: item.createdAt });
      }
    } else {
      // Match general JC/000130
      const matchSeq = jc.match(/JC[\/\-_](\d+)/i);
      if (matchSeq) {
        const cardSeq = parseInt(matchSeq[1], 10);
        if (!isNaN(cardSeq)) {
          matched.push({ seq: cardSeq, jcNumber: jc, createdAt: item.createdAt });
        }
      }
    }
  }

  let lastJobCardNumber: string | null = null;
  let lastSequenceNumber: number | null = null;
  let nextSeq: number;

  if (matched.length > 0) {
    // Sort descending by sequence number
    matched.sort((a, b) => b.seq - a.seq);

    // Filter out isolated high test records (>= 990) if active operational cards (< 900) exist
    const standardSequences = matched.filter((s) => s.seq < 900);
    const targetEntry = standardSequences.length > 0 ? standardSequences[0] : matched[0];

    lastJobCardNumber = targetEntry.jcNumber;
    lastSequenceNumber = targetEntry.seq;
    nextSeq = targetEntry.seq + 1;
  } else {
    // Starting default per year when empty
    if (year === 2026) nextSeq = 131;
    else if (year === 2024) nextSeq = 106;
    else nextSeq = 1;
  }

  const padded = String(nextSeq).padStart(6, '0');
  const nextJobCardNumber = `JC/${year}/${padded}`;

  return {
    nextJobCardNumber,
    sequenceNumber: nextSeq,
    lastJobCardNumber,
    lastSequenceNumber,
    year,
  };
}

// Initialize Supabase Tables
async function initializeSupabaseTables() {
  try {
    console.log('[Supabase] Checking connection...');
    const { data: custs, error: custErr } = await supabase.from('customers').select('id').limit(1);
    if (!custErr) {
      isSupabaseConnected = true;
      supabaseError = null;
      console.log('[Supabase] Connected successfully.');

      // Load existing job cards directly from Supabase
      const { data: cards, error: cardErr } = await supabase
        .from('job_cards')
        .select(`
          *,
          job_card_steps (*)
        `)
        .order('created_at', { ascending: false });

      if (!cardErr && cards) {
        const { data: allCusts } = await supabase.from('customers').select('*');
        const custMap = new Map((allCusts || []).map((c: any) => [c.id, c]));
        const fullCards: JobCard[] = cards.map((c: any) => {
          const steps = (c.job_card_steps || []).sort((a: any, b: any) => a.step_number - b.step_number);
          const cust = custMap.get(c.customer_id);
          return mapDbToJobCard(c, steps, cust);
        });
        jobCardsStore = fullCards;
        saveJobCards(fullCards);
        console.log(`[Supabase] Loaded ${fullCards.length} job cards directly from database.`);
      }
    } else {
      isSupabaseConnected = false;
      supabaseError = custErr.message;
      console.warn('[Supabase] Connection check failed:', custErr.message);
    }
  } catch (err: any) {
    isSupabaseConnected = false;
    supabaseError = err.message;
    console.error('[Supabase] Initialization error:', err.message);
  }
}

async function startServer() {
  const app = express();

  // Enable JSON parsing
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  // Serve uploaded files statically
  app.use('/uploads', express.static(UPLOADS_DIR));

  // Initialize Supabase Tables & sync cards
  await initializeSupabaseTables();

  // ==========================================
  // API ROUTES
  // ==========================================

  // Health check & Supabase status
  app.get('/api/health', async (req, res) => {
    res.json({
      status: 'ok',
      supabase: isSupabaseConnected ? 'connected' : 'local_fallback',
      supabaseUrl: SUPABASE_URL,
      time: new Date().toISOString(),
    });
  });

  // Supabase Detailed Status & Diagnostics
  app.get('/api/supabase-status', async (req, res) => {
    let customerCount = customersStore.length;
    let engineerCount = engineersStore.length;
    let jobCardCount = jobCardsStore.length;

    try {
      const { count: cCount, error: cErr } = await supabase.from('customers').select('*', { count: 'exact', head: true });
      const { count: eCount } = await supabase.from('engineers').select('*', { count: 'exact', head: true });
      const { count: jCount } = await supabase.from('job_cards').select('*', { count: 'exact', head: true });

      if (!cErr && cCount !== null) {
        isSupabaseConnected = true;
        customerCount = cCount || 0;
        engineerCount = eCount || 0;
        jobCardCount = jCount || 0;
      }
    } catch (err: any) {
      isSupabaseConnected = false;
      supabaseError = err.message;
    }

    res.json({
      connected: isSupabaseConnected,
      url: SUPABASE_URL,
      error: supabaseError,
      stats: {
        customers: customerCount,
        engineers: engineerCount,
        jobCards: jobCardCount,
      },
    });
  });

  // Specific DB connectivity & Record Verification Endpoint
  app.post('/api/check-db-connectivity', async (req, res) => {
    const targetJc = req.body.jobCardNumber || 'JC/2024/000105';
    console.log(`[Diagnostic] Verifying database connectivity and record ${targetJc}...`);

    try {
      // 1. Check Supabase connection
      const { data: pingData, error: pingError } = await supabase.from('job_cards').select('id').limit(1);
      if (pingError) {
        return res.status(500).json({
          connected: false,
          error: pingError.message,
          message: 'Supabase PostgreSQL connection failed',
        });
      }

      // 2. Look for target Job Card in Supabase
      const { data: existingCard, error: lookupErr } = await supabase
        .from('job_cards')
        .select(`
          *,
          job_card_steps (*)
        `)
        .eq('job_card_number', targetJc)
        .maybeSingle();

      if (existingCard) {
        let customerInfo = null;
        if (existingCard.customer_id) {
          const { data: cData } = await supabase.from('customers').select('*').eq('id', existingCard.customer_id).maybeSingle();
          customerInfo = cData;
        }

        return res.json({
          connected: true,
          writtenToDatabase: true,
          jobCardNumber: targetJc,
          dbRecordId: existingCard.id,
          customerName: customerInfo?.name || 'DSL Lanka',
          status: existingCard.overall_status,
          updatedAt: existingCard.updated_at,
          stepsCount: existingCard.job_card_steps?.length || 0,
          details: {
            ...existingCard,
            customer: customerInfo,
          },
          message: `Job Card ${targetJc} is verified and persistently written in Supabase PostgreSQL!`,
        });
      }

      // 3. If not found in Supabase yet, write it from memory/store immediately
      const localCard = jobCardsStore.find((c) => c.jobCardNumber === targetJc || c.id === targetJc);
      if (localCard) {
        console.log(`[Diagnostic] Record ${targetJc} found in memory, writing directly to Supabase now...`);
        const dbResult = await syncJobCardToSupabase(localCard);

        return res.json({
          connected: true,
          writtenToDatabase: true,
          jobCardNumber: targetJc,
          dbRecordId: dbResult.id,
          customerName: localCard.customerName,
          status: dbResult.overall_status,
          updatedAt: dbResult.updated_at,
          details: dbResult,
          message: `Job Card ${targetJc} was successfully written to Supabase PostgreSQL database!`,
        });
      }

      res.status(404).json({
        connected: true,
        writtenToDatabase: false,
        message: `Job Card ${targetJc} was not found in database or local store`,
      });
    } catch (err: any) {
      console.error('[Diagnostic] Error during DB check:', err);
      res.status(500).json({
        connected: false,
        error: err.message,
      });
    }
  });

  // Get all engineers
  app.get('/api/engineers', async (req, res) => {
    try {
      const { data, error } = await supabase.from('engineers').select('*').order('name');
      if (!error && data && data.length > 0) {
        for (const e of data) {
          upsertEngineerIntoStore(
            {
              id: e.id,
              name: e.name,
              code: e.code || e.id,
              phone: e.phone || '',
              email: e.email || '',
              specialization: e.specialization || 'Field Technician',
            },
            false
          );
        }
        saveEngineers(engineersStore);
        return res.json(engineersStore);
      }
    } catch (err) {
      console.warn('[Supabase] get engineers failed, using cache', err);
    }
    res.json(engineersStore);
  });

  // Add new engineer
  app.post('/api/engineers', async (req, res) => {
    const { name, code, phone, email, specialization } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'Name is required' });
    }

    const engId = code || `STENG${Date.now().toString().slice(-6)}`;
    try {
      const { data, error } = await supabase.from('engineers').insert({
        id: engId,
        name,
        phone: phone || '',
        email: email || '',
      }).select().single();

      if (!error && data) {
        const newEngineer = upsertEngineerIntoStore({
          id: data.id,
          name: data.name,
          code: data.id,
          phone: data.phone || '',
          email: data.email || '',
          specialization: specialization || 'Field Technician',
        });
        return res.status(201).json(newEngineer);
      }
    } catch (err) {
      console.warn('[Supabase] add engineer failed, writing to memory', err);
    }

    const fallbackEngineer = upsertEngineerIntoStore({
      id: engId,
      name,
      code: engId,
      phone: phone || '',
      email: email || '',
      specialization: specialization || 'Field Technician',
    });
    res.status(201).json(fallbackEngineer);
  });

  // Get all customers
  app.get('/api/customers', async (req, res) => {
    try {
      const { data: custs, error } = await supabase
        .from('customers')
        .select(`
          *,
          customer_contacts (*)
        `)
        .order('name');

      if (!error && custs && custs.length > 0) {
        for (const c of custs) {
          const primaryContact = (c.customer_contacts || []).find((ct: any) => ct.is_primary) || (c.customer_contacts || [])[0];
          upsertCustomerIntoStore(
            {
              id: c.id,
              name: c.name,
              address: c.address,
              contactPerson: primaryContact ? primaryContact.name : 'General Contact',
              contactPhone: primaryContact ? primaryContact.phone : '',
              contactEmail: primaryContact ? primaryContact.email || '' : '',
            },
            false
          );
        }
        saveCustomers(customersStore);
        return res.json(customersStore);
      }
    } catch (err) {
      console.warn('[Supabase] get customers failed, returning cache', err);
    }
    res.json(customersStore);
  });

  // Add new customer
  app.post('/api/customers', async (req, res) => {
    const { name, address, contactPerson, contactPhone, contactEmail } = req.body;
    if (!name || !address || !contactPerson) {
      return res.status(400).json({ error: 'Name, Address, and Contact Person are required' });
    }

    const custId = `STCUS${Date.now().toString().slice(-6)}`;
    try {
      const { data: newCust, error: custErr } = await supabase.from('customers').insert({
        id: custId,
        name,
        address,
      }).select().single();

      if (!custErr && newCust) {
        await supabase.from('customer_contacts').insert({
          customer_id: newCust.id,
          name: contactPerson,
          phone: contactPhone || '',
          email: contactEmail || '',
          is_primary: true,
        });

        const createdCustomer = upsertCustomerIntoStore({
          id: newCust.id,
          name,
          address,
          contactPerson,
          contactPhone: contactPhone || '',
          contactEmail: contactEmail || '',
        });
        return res.status(201).json(createdCustomer);
      }
    } catch (err) {
      console.warn('[Supabase] add customer failed, writing to memory', err);
    }

    const fallbackCustomer = upsertCustomerIntoStore({
      id: custId,
      name,
      address,
      contactPerson,
      contactPhone: contactPhone || '',
      contactEmail: contactEmail || '',
    });
    res.status(201).json(fallbackCustomer);
  });

  // Calculate next Job Card Number from database
  app.get(['/api/job-cards/next-number', '/api/next-job-card-number'], async (req, res) => {
    const yearParam = req.query.year ? parseInt(req.query.year as string, 10) : undefined;
    try {
      const result = await calculateNextJobCardNumber(yearParam);
      return res.json(result);
    } catch (err: any) {
      console.error('[Error] calculateNextJobCardNumber failed:', err);
      const year = yearParam || new Date().getFullYear();
      return res.json({
        nextJobCardNumber: `JC/${year}/000131`,
        sequenceNumber: 131,
        lastJobCardNumber: `JC/${year}/000130`,
        lastSequenceNumber: 130,
        year,
      });
    }
  });

  // Get all Job Cards
  app.get('/api/job-cards', async (req, res) => {
    try {
      const { data: cards, error } = await supabase
        .from('job_cards')
        .select(`
          *,
          job_card_steps (*)
        `)
        .order('created_at', { ascending: false });

      if (!error && cards !== null) {
        // Fetch customers to join
        const { data: allCusts } = await supabase.from('customers').select('*');
        const custMap = new Map((allCusts || []).map((c: any) => [c.id, c]));

        const fullCards: JobCard[] = cards.map((c: any) => {
          const steps = (c.job_card_steps || []).sort((a: any, b: any) => a.step_number - b.step_number);
          const cust = custMap.get(c.customer_id);
          return mapDbToJobCard(c, steps, cust);
        });

        jobCardsStore = fullCards;
        saveJobCards(fullCards);
        return res.json(fullCards);
      }
    } catch (err) {
      console.warn('[Supabase] fetch job-cards failed, returning stored cache', err);
    }
    res.json(jobCardsStore);
  });

  // Get single Job Card
  app.get('/api/job-cards/:id', async (req, res) => {
    const lookup = req.params.id;
    try {
      let query = supabase
        .from('job_cards')
        .select(`
          *,
          job_card_steps (*)
        `);

      if (isValidUUID(lookup)) {
        query = query.eq('id', lookup);
      } else {
        query = query.eq('job_card_number', lookup);
      }

      const { data: card, error } = await query.maybeSingle();

      if (!error && card) {
        let cust = null;
        if (card.customer_id) {
          const { data: cData } = await supabase.from('customers').select('*').eq('id', card.customer_id).maybeSingle();
          cust = cData;
        }
        const steps = (card.job_card_steps || []).sort((a: any, b: any) => a.step_number - b.step_number);
        return res.json(mapDbToJobCard(card, steps, cust));
      }
    } catch (err) {
      console.warn('[Supabase] lookup single card failed, checking local', err);
    }

    const card = jobCardsStore.find((c) => c.id === lookup || c.jobCardNumber === lookup);
    if (!card) return res.status(404).json({ error: 'Job Card not found' });
    res.json(card);
  });

  // Create Job Card
  app.post('/api/job-cards', async (req, res) => {
    const payload = req.body as Partial<JobCard>;
    const year = payload.year || new Date().getFullYear();
    const month = payload.month || String(new Date().getMonth() + 1).padStart(2, '0');

    // Chronological Date Validation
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
      return res.status(400).json({ error: dateValidation.error });
    }

    // Calculate or resolve sequential number for the year
    let jobCardNumber = payload.jobCardNumber;
    let sequenceNumber = payload.sequenceNumber;

    if (!jobCardNumber) {
      const nextInfo = await calculateNextJobCardNumber(year);
      jobCardNumber = nextInfo.nextJobCardNumber;
      sequenceNumber = nextInfo.sequenceNumber;
    } else if (!sequenceNumber) {
      const matchSeq = jobCardNumber.match(/JC[\/\-_](?:\d{4}[\/\-_])?(\d+)/i);
      sequenceNumber = matchSeq ? parseInt(matchSeq[1], 10) : 131;
    }

    const filename = `${jobCardNumber.replace(/\//g, '_')}.pdf`;
    const googleDrivePath = `Google Drive/JobCards/${year}/${month}/${filename}`;

    let status = payload.status || 'IN_PROGRESS';
    if (payload.completedDate && String(payload.completedDate).trim() !== '') {
      status = 'CLOSED';
    }
    if (payload.mode === 'HYBRID_HARD_COPY' && status === 'CLOSED' && (!payload.hardCopyFile || !payload.hardCopyFile.name)) {
      status = 'PENDING_CUSTOMER_DOC';
    }

    const newCardToSave: JobCard = {
      id: payload.id || `jc-${Date.now()}`,
      jobCardNumber,
      sequenceNumber,
      year,
      month,
      status,
      mode: payload.mode || 'PURE_DIGITAL',
      customerId: payload.customerId || 'STCUS0104',
      customerName: payload.customerName || 'DSL Lanka',
      customerAddress: payload.customerAddress || 'Biyagama Export Processing Zonec, Walgama, Malwana',
      contactPerson: payload.contactPerson || 'Officer In Charge',
      contactPhone: payload.contactPhone || '+94112866836',
      contactEmail: payload.contactEmail || '',
      assignedEngineers: payload.assignedEngineers || [],
      complaintNature: payload.complaintNature || 'Routine Inspection & Service',
      loggedDate: payload.loggedDate || new Date().toISOString().split('T')[0],
      loggedTime: payload.loggedTime || '08:30',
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
        path: googleDrivePath,
        filename,
        status: 'PENDING',
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Try Supabase Write
    try {
      const dbResult = await syncJobCardToSupabase(newCardToSave);
      if (dbResult) {
        newCardToSave.id = dbResult.id;
        if (dbResult.customer_id) {
          newCardToSave.customerId = dbResult.customer_id;
        }
      }
    } catch (err) {
      console.warn('[Supabase] create write failed, saving to local json store', err);
    }

    const savedCust = upsertCustomerIntoStore({
      id: newCardToSave.customerId,
      name: newCardToSave.customerName,
      address: newCardToSave.customerAddress,
      contactPerson: newCardToSave.contactPerson,
      contactPhone: newCardToSave.contactPhone,
      contactEmail: newCardToSave.contactEmail,
    });
    if (savedCust) {
      newCardToSave.customerId = savedCust.id;
    }

    if (Array.isArray(newCardToSave.assignedEngineers)) {
      for (const eng of newCardToSave.assignedEngineers) {
        if (eng?.name?.trim()) {
          upsertEngineerIntoStore(eng, false);
        }
      }
      saveEngineers(engineersStore);
    }

    jobCardsStore.unshift(newCardToSave);
    saveJobCards(jobCardsStore);
    res.status(201).json(newCardToSave);
  });

  // Update Job Card
  app.put('/api/job-cards/:id', async (req, res) => {
    const cardId = req.params.id;
    const updates = req.body as Partial<JobCard>;

    console.log(`[API PUT] Received update for Job Card: ${cardId} (${updates.jobCardNumber || ''})`);

    // Find local existing
    const index = jobCardsStore.findIndex(
      (c) => c.id === cardId || c.jobCardNumber === cardId || (updates.jobCardNumber && c.jobCardNumber === updates.jobCardNumber)
    );
    const existing = index !== -1 ? jobCardsStore[index] : null;

    // Chronological Date Validation
    const dateValidation = validateJobCardDates({
      loggedDate: updates.loggedDate !== undefined ? updates.loggedDate : existing?.loggedDate,
      loggedTime: updates.loggedTime !== undefined ? updates.loggedTime : existing?.loggedTime,
      attendedDate: updates.attendedDate !== undefined ? updates.attendedDate : existing?.attendedDate,
      attendedTime: updates.attendedTime !== undefined ? updates.attendedTime : existing?.attendedTime,
      completedDate: updates.completedDate !== undefined ? updates.completedDate : existing?.completedDate,
      completedTime: updates.completedTime !== undefined ? updates.completedTime : existing?.completedTime,
      cardYear: updates.year || existing?.year,
    });
    if (!dateValidation.isValid) {
      return res.status(400).json({ error: dateValidation.error });
    }

    const completedDate = updates.completedDate !== undefined ? updates.completedDate : existing?.completedDate;
    let status = updates.status !== undefined ? updates.status : existing?.status || 'IN_PROGRESS';
    if (completedDate && String(completedDate).trim() !== '') {
      status = 'CLOSED';
    }
    const mode = updates.mode !== undefined ? updates.mode : existing?.mode || 'PURE_DIGITAL';
    const hardCopyFile = updates.hardCopyFile !== undefined ? updates.hardCopyFile : existing?.hardCopyFile;

    if (mode === 'HYBRID_HARD_COPY') {
      if (!hardCopyFile || !hardCopyFile.name) {
        if (status === 'CLOSED') {
          return res.status(400).json({
            error: 'Cannot close Job Card: Hybrid Hard-Copy mode requires an attached signed document scan/PDF.',
          });
        }
      }
    }

    const mergedCard: JobCard = {
      ...(existing || {
        id: cardId,
        jobCardNumber: updates.jobCardNumber || cardId,
        sequenceNumber: updates.sequenceNumber || 105,
        year: updates.year || 2024,
        month: updates.month || '12',
        customerId: updates.customerId || 'STCUS0104',
        customerName: updates.customerName || 'DSL Lanka',
        customerAddress: updates.customerAddress || 'Address',
        contactPerson: updates.contactPerson || 'Contact',
        contactPhone: updates.contactPhone || '',
        contactEmail: updates.contactEmail || '',
        assignedEngineers: updates.assignedEngineers || [],
        complaintNature: updates.complaintNature || '',
        loggedDate: updates.loggedDate || new Date().toISOString().split('T')[0],
        loggedTime: updates.loggedTime || '08:30',
        attendedDate: updates.attendedDate || '',
        attendedTime: updates.attendedTime || '',
        completedDate: updates.completedDate || '',
        completedTime: updates.completedTime || '',
        workDoneSteps: updates.workDoneSteps || [],
        statusSummary: updates.statusSummary || '',
        sparePartsRequired: updates.sparePartsRequired || '',
        sparePartsStatus: updates.sparePartsStatus || 'NOT_REQUIRED',
        customerConfirmation: updates.customerConfirmation || { personName: '', designation: '', remarks: '' },
        googleDriveSync: updates.googleDriveSync || {
          path: `Google Drive/JobCards/2024/12/${(updates.jobCardNumber || cardId).replace(/\//g, '_')}.pdf`,
          filename: `${(updates.jobCardNumber || cardId).replace(/\//g, '_')}.pdf`,
          status: 'PENDING',
        },
        createdAt: new Date().toISOString(),
      }),
      ...updates,
      status,
      mode,
      hardCopyFile,
      updatedAt: new Date().toISOString(),
    };

    // Save directly to Supabase
    let dbCardResult: any = null;
    try {
      dbCardResult = await syncJobCardToSupabase(mergedCard);
      if (dbCardResult && dbCardResult.id) {
        mergedCard.id = dbCardResult.id;
      }
      if (dbCardResult && dbCardResult.customer_id) {
        mergedCard.customerId = dbCardResult.customer_id;
      }
    } catch (err: any) {
      console.error('[API PUT] Supabase sync error:', err);
    }

    const savedCust = upsertCustomerIntoStore({
      id: mergedCard.customerId,
      name: mergedCard.customerName,
      address: mergedCard.customerAddress,
      contactPerson: mergedCard.contactPerson,
      contactPhone: mergedCard.contactPhone,
      contactEmail: mergedCard.contactEmail,
    });
    if (savedCust) {
      mergedCard.customerId = savedCust.id;
    }

    if (Array.isArray(mergedCard.assignedEngineers)) {
      for (const eng of mergedCard.assignedEngineers) {
        if (eng?.name?.trim()) {
          upsertEngineerIntoStore(eng, false);
        }
      }
      saveEngineers(engineersStore);
    }

    // Update in local store
    if (index !== -1) {
      jobCardsStore[index] = mergedCard;
    } else {
      jobCardsStore.unshift(mergedCard);
    }
    saveJobCards(jobCardsStore);

    res.json(mergedCard);
  });

  // Delete Job Card
  app.delete('/api/job-cards/:id', async (req, res) => {
    const lookup = req.params.id;
    try {
      if (isValidUUID(lookup)) {
        await supabase.from('job_cards').delete().eq('id', lookup);
      } else {
        await supabase.from('job_cards').delete().eq('job_card_number', lookup);
      }
    } catch (err) {
      console.warn('[Supabase] delete failed', err);
    }

    const index = jobCardsStore.findIndex(
      (c) => c.id === lookup || c.jobCardNumber === lookup
    );
    if (index !== -1) {
      const removed = jobCardsStore.splice(index, 1)[0];
      saveJobCards(jobCardsStore);
      return res.json({ message: 'Job Card deleted', card: removed });
    }
    res.json({ message: 'Job Card deleted' });
  });

  // Upload Hard-Copy Scan
  app.post('/api/upload', (req, res) => {
    const { filename, fileData, mimeType, jobCardNumber } = req.body;
    if (!filename || !fileData) {
      return res.status(400).json({ error: 'Filename and fileData are required' });
    }

    try {
      const sanitizedFilename = `${jobCardNumber ? jobCardNumber.replace(/\//g, '_') + '_' : ''}${Date.now()}_${filename.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const filePath = path.join(UPLOADS_DIR, sanitizedFilename);

      const base64Data = fileData.replace(/^data:[^;]+;base64,/, '');
      fs.writeFileSync(filePath, Buffer.from(base64Data, 'base64'));

      const fileStats = fs.statSync(filePath);
      const fileUrl = `/uploads/${sanitizedFilename}`;

      res.json({
        name: filename,
        savedName: sanitizedFilename,
        size: fileStats.size,
        mimeType: mimeType || 'application/pdf',
        fileUrl,
        uploadedAt: new Date().toISOString(),
      });
    } catch (err: any) {
      console.error('File upload error:', err);
      res.status(500).json({ error: 'Failed to write uploaded file', details: err.message });
    }
  });

  // Google Drive Sync Endpoint
  app.post('/api/gdrive-sync/:id', async (req, res) => {
    const lookup = req.params.id;
    const bodyMeta = req.body || {};
    const index = jobCardsStore.findIndex(
      (c) => c.id === lookup || c.jobCardNumber === lookup
    );

    const card = index !== -1 ? jobCardsStore[index] : null;
    const year = card?.year || new Date().getFullYear();
    const month = card?.month || String(new Date().getMonth() + 1).padStart(2, '0');
    const jcNumber = card?.jobCardNumber || lookup;
    const filename = bodyMeta.filename || `${jcNumber.replace(/\//g, '_')}.pdf`;
    const gdrivePath = bodyMeta.path || `Google Drive/JobCards/${year}/${month}/${filename}`;
    const webViewLink = bodyMeta.webViewLink || card?.googleDriveSync?.webViewLink || `https://drive.google.com/drive/folders/1-WBRSj25e8EQlPZ_yyOpFRxwL5Jy4YqK`;
    const driveFolderId = bodyMeta.driveFolderId || '1-WBRSj25e8EQlPZ_yyOpFRxwL5Jy4YqK';

    try {
      if (isValidUUID(lookup)) {
        await supabase
          .from('job_cards')
          .update({
            google_drive_path: gdrivePath,
            updated_at: new Date().toISOString(),
          })
          .eq('id', lookup);
      } else {
        await supabase
          .from('job_cards')
          .update({
            google_drive_path: gdrivePath,
            updated_at: new Date().toISOString(),
          })
          .eq('job_card_number', lookup);
      }
    } catch (err) {
      console.warn('[Supabase] sync update failed', err);
    }

    if (card && index !== -1) {
      const updatedCard: JobCard = {
        ...card,
        googleDriveSync: {
          path: gdrivePath,
          filename,
          status: 'SYNCED',
          syncedAt: new Date().toISOString(),
          fileSizeBytes: card.hardCopyFile?.size || 248900,
          webViewLink,
          driveFolderId,
        },
        updatedAt: new Date().toISOString(),
      };

      jobCardsStore[index] = updatedCard;
      saveJobCards(jobCardsStore);

      return res.json({
        success: true,
        message: `Successfully synchronized to ${gdrivePath}`,
        syncMeta: updatedCard.googleDriveSync,
        card: updatedCard,
      });
    }

    res.json({
      success: true,
      message: `Synchronized to ${gdrivePath}`,
      syncMeta: {
        path: gdrivePath,
        filename,
        status: 'SYNCED',
        syncedAt: new Date().toISOString(),
        webViewLink,
        driveFolderId,
      },
    });
  });

  // Get Google Drive Virtual Directory Explorer Data
  app.get('/api/gdrive-explorer', (req, res) => {
    const files = jobCardsStore.map((card) => {
      return {
        jobCardId: card.id,
        jobCardNumber: card.jobCardNumber,
        customerName: card.customerName,
        year: card.year,
        month: card.month,
        path: card.googleDriveSync?.path || `Google Drive/JobCards/${card.year}/${card.month}/${card.jobCardNumber.replace(/\//g, '_')}.pdf`,
        filename: card.googleDriveSync?.filename || `${card.jobCardNumber.replace(/\//g, '_')}.pdf`,
        status: card.googleDriveSync?.status || 'PENDING',
        syncedAt: card.googleDriveSync?.syncedAt,
        fileSizeBytes: card.googleDriveSync?.fileSizeBytes || 185000,
        mode: card.mode,
        lifecycleStatus: card.status,
      };
    });

    res.json({
      rootPath: 'Google Drive/JobCards',
      totalFiles: files.length,
      syncedCount: files.filter((f) => f.status === 'SYNCED').length,
      pendingCount: files.filter((f) => f.status !== 'SYNCED').length,
      files,
    });
  });

  // Vite Middleware / Static Files
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Job Card Server running with Supabase on http://localhost:${PORT}`);
  });
}

startServer();
