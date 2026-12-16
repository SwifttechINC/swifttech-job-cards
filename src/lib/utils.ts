import { LifecycleStatus, JobMode } from '../types/jobCard';

export function getCurrentSystemDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getCurrentSystemTime(): string {
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function formatJobCardNumber(seq: number, year: number = 2026): string {
  const padded = String(seq).padStart(6, '0');
  return `JC/${year}/${padded}`;
}

export function formatDriveFilename(jobCardNumber: string): string {
  return `${jobCardNumber.replace(/\//g, '_')}.pdf`;
}

export function formatDrivePath(jobCardNumber: string, year: number = 2026, month: string = '08'): string {
  const filename = formatDriveFilename(jobCardNumber);
  const formattedMonth = String(month).padStart(2, '0');
  return `Google Drive/JobCards/${year}/${formattedMonth}/${filename}`;
}

export function getEffectiveStatus(card?: { status?: LifecycleStatus; completedDate?: string } | null): LifecycleStatus {
  if (!card) return 'IN_PROGRESS';
  if (card.completedDate && card.completedDate.trim() !== '') {
    return 'CLOSED';
  }
  return card.status || 'IN_PROGRESS';
}

export interface DateValidationParams {
  loggedDate?: string;
  loggedTime?: string;
  attendedDate?: string;
  attendedTime?: string;
  completedDate?: string;
  completedTime?: string;
  cardYear?: number;
}

export interface DateValidationResult {
  isValid: boolean;
  error?: string;
  fieldErrors: {
    loggedDate?: string;
    attendedDate?: string;
    completedDate?: string;
  };
}

/**
 * Validates the chronological sequence and data integrity of job card dates:
 * Logged/Inserted Date <= Attended Date <= Completed Date
 */
export function validateJobCardDates(params: DateValidationParams): DateValidationResult {
  const { loggedDate, loggedTime, attendedDate, attendedTime, completedDate, completedTime } = params;
  const fieldErrors: { loggedDate?: string; attendedDate?: string; completedDate?: string } = {};

  // Clean strings
  const cleanLogged = loggedDate?.trim();
  const cleanAttended = attendedDate?.trim();
  const cleanCompleted = completedDate?.trim();
  const lTime = loggedTime?.trim() || '00:00';
  const aTime = attendedTime?.trim() || '00:00';
  const cTime = completedTime?.trim() || '00:00';

  // 1. Attended Date vs Logged Date
  if (cleanAttended && cleanLogged) {
    if (cleanAttended < cleanLogged) {
      const loggedYear = cleanLogged.split('-')[0];
      const attendedYear = cleanAttended.split('-')[0];
      if (attendedYear < loggedYear) {
        fieldErrors.attendedDate = `Attended year (${attendedYear}) cannot be earlier than Job Inserted/Logged year (${loggedYear}).`;
      } else {
        fieldErrors.attendedDate = `Attended date (${cleanAttended}) cannot be earlier than Job Inserted/Logged date (${cleanLogged}).`;
      }
    } else if (cleanAttended === cleanLogged && attendedTime && loggedTime && aTime < lTime) {
      fieldErrors.attendedDate = `Attended time (${aTime}) cannot be earlier than Logged time (${lTime}) on the same date.`;
    }
  }

  // 2. Completed Date vs Attended & Logged Dates
  if (cleanCompleted) {
    // Check against Attended Date if present
    if (cleanAttended) {
      if (cleanCompleted < cleanAttended) {
        const completedYear = cleanCompleted.split('-')[0];
        const attendedYear = cleanAttended.split('-')[0];
        if (completedYear < attendedYear) {
          fieldErrors.completedDate = `Completed date (${cleanCompleted}) is in ${completedYear}, which is before the Attended year (${attendedYear}).`;
        } else {
          fieldErrors.completedDate = `Completed date (${cleanCompleted}) cannot be earlier than Attended date (${cleanAttended}).`;
        }
      } else if (cleanCompleted === cleanAttended && completedTime && attendedTime && cTime < aTime) {
        fieldErrors.completedDate = `Completed time (${cTime}) cannot be earlier than Attended time (${aTime}) on the same date.`;
      }
    }

    // Check against Logged Date
    if (cleanLogged) {
      if (cleanCompleted < cleanLogged) {
        const completedYear = cleanCompleted.split('-')[0];
        const loggedYear = cleanLogged.split('-')[0];
        if (completedYear < loggedYear) {
          fieldErrors.completedDate = `Completed date (${cleanCompleted}) is in ${completedYear}, but the Job Inserted/Logged date is ${cleanLogged} (${loggedYear}).`;
        } else {
          fieldErrors.completedDate = `Completed date (${cleanCompleted}) cannot be earlier than Job Inserted/Logged date (${cleanLogged}).`;
        }
      } else if (cleanCompleted === cleanLogged && completedTime && loggedTime && cTime < lTime) {
        fieldErrors.completedDate = `Completed time (${cTime}) cannot be earlier than Logged time (${lTime}) on the same date.`;
      }
    }
  }

  const errorList = Object.values(fieldErrors).filter(Boolean);
  return {
    isValid: errorList.length === 0,
    error: errorList.length > 0 ? errorList[0] : undefined,
    fieldErrors,
  };
}

export function getStatusLabel(status: LifecycleStatus): string {
  switch (status) {
    case 'IN_PROGRESS':
      return 'In Progress';
    case 'PENDING_CUSTOMER_DOC':
      return 'Pending Customer Doc';
    case 'PENDING_CUSTOMER_APPROVAL':
      return 'Pending Approval';
    case 'PENDING_SPARE_PARTS':
      return 'Pending Spare Parts';
    case 'CLOSED':
      return 'Completed';
    default:
      return status;
  }
}

export function getStatusBadgeClasses(status: LifecycleStatus): { bg: string; text: string; border: string; dot: string } {
  switch (status) {
    case 'IN_PROGRESS':
      return {
        bg: 'bg-amber-50',
        text: 'text-amber-800',
        border: 'border-amber-200',
        dot: 'bg-amber-500',
      };
    case 'PENDING_CUSTOMER_DOC':
      return {
        bg: 'bg-orange-50',
        text: 'text-orange-800',
        border: 'border-orange-200',
        dot: 'bg-orange-500',
      };
    case 'PENDING_CUSTOMER_APPROVAL':
      return {
        bg: 'bg-blue-50',
        text: 'text-blue-800',
        border: 'border-blue-200',
        dot: 'bg-blue-500',
      };
    case 'PENDING_SPARE_PARTS':
      return {
        bg: 'bg-rose-50',
        text: 'text-rose-800',
        border: 'border-rose-200',
        dot: 'bg-rose-500',
      };
    case 'CLOSED':
      return {
        bg: 'bg-emerald-50',
        text: 'text-emerald-800',
        border: 'border-emerald-200',
        dot: 'bg-emerald-500',
      };
    default:
      return {
        bg: 'bg-slate-50',
        text: 'text-slate-800',
        border: 'border-slate-200',
        dot: 'bg-slate-500',
      };
  }
}

export function getModeBadgeClasses(mode: JobMode): { bg: string; text: string; border: string } {
  switch (mode) {
    case 'PURE_DIGITAL':
      return {
        bg: 'bg-indigo-50',
        text: 'text-indigo-700',
        border: 'border-indigo-200',
      };
    case 'HYBRID_HARD_COPY':
      return {
        bg: 'bg-teal-50',
        text: 'text-teal-700',
        border: 'border-teal-200',
      };
  }
}

export function formatDateString(dateStr?: string): string {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

export function formatFileSize(bytes?: number): string {
  if (!bytes) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Generates an authentic scanned document placeholder image for simulated hard-copy files
 */
export function generateSampleScannedJobCardImage(jobCardNumber: string, customer: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 1100;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Paper background with warm subtle tint
  ctx.fillStyle = '#fbf9f4';
  ctx.fillRect(0, 0, 800, 1100);

  // Border & slight paper grain
  ctx.strokeStyle = '#d4cfc4';
  ctx.lineWidth = 1;
  ctx.strokeRect(30, 30, 740, 1040);

  // Official Header
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 22px serif';
  ctx.textAlign = 'center';
  ctx.fillText('JOB CARD – FIELD SERVICES', 400, 75);

  ctx.font = '11px sans-serif';
  ctx.fillStyle = '#475569';
  ctx.fillText('No.27, Somathalagala Mawatha, Gangodawila, Nugegoda | Tel: 0112866836', 400, 100);

  // Stamp / Watermark
  ctx.strokeStyle = '#059669';
  ctx.lineWidth = 2;
  ctx.strokeRect(580, 50, 170, 60);
  ctx.fillStyle = '#059669';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('CUSTOMER COPY', 665, 75);
  ctx.fillText(jobCardNumber, 665, 95);

  // Divider
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(40, 120);
  ctx.lineTo(760, 120);
  ctx.stroke();

  // Details
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('CLIENT METADATA:', 50, 150);
  
  ctx.font = '12px sans-serif';
  ctx.fillStyle = '#334155';
  ctx.fillText(`Customer Name: ${customer}`, 50, 175);
  ctx.fillText('Hard Copy Field Log Attachment (Physical Sign-off Verified)', 50, 195);

  // Handwritten simulation look
  ctx.strokeStyle = '#1e3a8a';
  ctx.lineWidth = 1.5;
  ctx.font = 'italic 16px cursive';
  ctx.fillStyle = '#1e3a8a';
  ctx.fillText('Work Completed on-site. Telephony / Infrastructure restored.', 60, 240);
  ctx.fillText('Technician Signature: A. Serasinghe (ENG-042)', 60, 310);
  ctx.fillText('Customer Authorized Sign-off: Verified on Hard Copy', 60, 370);

  // Box for physical stamp
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1;
  ctx.strokeRect(50, 420, 700, 520);
  ctx.fillStyle = '#64748b';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('[ SCANNED HARD-COPY DOCUMENT INGESTION ]', 400, 660);
  ctx.font = '10px monospace';
  ctx.fillText(`Archive Path: Google Drive/JobCards/2026/08/${jobCardNumber.replace(/\//g, '_')}.pdf`, 400, 685);

  // Footer
  ctx.textAlign = 'center';
  ctx.font = 'italic 10px sans-serif';
  ctx.fillStyle = '#64748b';
  ctx.fillText('This is a system Generated document', 400, 1050);

  return canvas.toDataURL('image/png');
}
