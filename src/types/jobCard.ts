export type LifecycleStatus =
  | 'IN_PROGRESS'
  | 'PENDING_CUSTOMER_DOC'
  | 'PENDING_CUSTOMER_APPROVAL'
  | 'PENDING_SPARE_PARTS'
  | 'CLOSED';

export type JobMode = 'PURE_DIGITAL' | 'HYBRID_HARD_COPY';

export type CopyViewIndicator = 'CUSTOMER_COPY' | 'OFFICE_COPY';

export interface Engineer {
  id: string;
  name: string;
  code: string;
  phone?: string;
  email?: string;
  specialization?: string;
}

export interface Customer {
  id: string;
  name: string;
  address: string;
  contactPerson: string;
  contactPhone: string;
  contactEmail?: string;
}

export interface JobCardStep {
  id: string;
  stepNumber: number;
  description: string;
  completedAt?: string;
  engineerName?: string;
}

export interface CustomerConfirmation {
  personName: string;
  designation: string;
  remarks: string;
  confirmedAt?: string;
  signaturePlaceholder?: string; // UI disabled, reserved for Phase 2
}

export interface HardCopyFile {
  name: string;
  size: number;
  mimeType: string;
  uploadedAt: string;
  dataUrl?: string;
  fileUrl?: string;
}

export interface GoogleDriveSyncMeta {
  path: string; // e.g. "Google Drive/JobCards/2026/08/JC_2026_000127.pdf"
  filename: string; // e.g. "JC_2026_000127.pdf"
  status: 'SYNCED' | 'PENDING' | 'NOT_SYNCED';
  syncedAt?: string;
  fileSizeBytes?: number;
  driveFolderId?: string;
  webViewLink?: string;
}

export interface JobCard {
  id: string;
  jobCardNumber: string; // e.g. "JC/2026/000127"
  sequenceNumber: number;
  year: number;
  month: string; // "01" - "12"
  status: LifecycleStatus;
  mode: JobMode;
  
  // Client & Assignment Metadata
  customerId: string;
  customerName: string;
  customerAddress: string;
  contactPerson: string;
  contactPhone: string;
  contactEmail?: string;
  assignedEngineers: Engineer[];

  // Intake & Timeline Metrics
  complaintNature: string;
  loggedDate: string; // YYYY-MM-DD
  loggedTime: string; // HH:mm
  attendedDate: string; // YYYY-MM-DD
  attendedTime: string; // HH:mm
  completedDate: string; // YYYY-MM-DD
  completedTime: string; // HH:mm

  // Technical Work Logs
  workDoneSteps: JobCardStep[];
  statusSummary: string;
  sparePartsRequired?: string;
  sparePartsStatus?: 'NOT_REQUIRED' | 'ORDERED' | 'RECEIVED' | 'INSTALLED';

  // Customer Confirmation (Digital Mode)
  customerConfirmation: CustomerConfirmation;

  // Hard Copy Path
  hardCopyFile?: HardCopyFile;

  // Google Drive
  googleDriveSync: GoogleDriveSyncMeta;

  createdAt: string;
  updatedAt: string;
}

export interface JobCardFilters {
  search: string;
  status: LifecycleStatus | 'ALL';
  mode: JobMode | 'ALL';
  engineerId: string | 'ALL';
  year: string | 'ALL';
  month: string | 'ALL';
}
