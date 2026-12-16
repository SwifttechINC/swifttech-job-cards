import React, { useState, useEffect, useMemo } from 'react';
import { 
  Save, 
  Printer, 
  ArrowLeft, 
  Plus, 
  Trash2, 
  Upload, 
  FileText, 
  HardDrive, 
  CheckCircle,
  CheckCircle2, 
  AlertTriangle, 
  UserCheck, 
  Wrench, 
  Building, 
  Calendar, 
  Clock, 
  Layers, 
  X, 
  Eye, 
  Sparkles,
  FileCheck,
  Paperclip,
  Check,
  RefreshCw,
  Info,
  ExternalLink,
  Edit3
} from 'lucide-react';
import { HardCopyViewerModal } from './HardCopyViewerModal';
import { 
  JobCard, 
  Engineer, 
  Customer, 
  JobCardStep, 
  LifecycleStatus, 
  JobMode, 
  CopyViewIndicator 
} from '../types/jobCard';
import { 
  formatJobCardNumber, 
  formatDrivePath, 
  formatDriveFilename, 
  formatFileSize, 
  generateSampleScannedJobCardImage,
  getStatusLabel,
  getCurrentSystemDate,
  getCurrentSystemTime,
  validateJobCardDates
} from '../lib/utils';
import { api } from '../lib/api';
import { syncJobCardAndAttachmentToDrive, getAttachmentBlob } from '../lib/syncJobCardDrive';
import { getAccessToken, googleSignIn, DEFAULT_DRIVE_FOLDER_ID, DRIVE_FOLDER_URL } from '../lib/googleAuth';
import { uploadFileToGoogleDrive } from '../lib/googleDriveService';

interface JobCardFormProps {
  initialCard?: JobCard | null;
  initialStage?: 'INTAKE' | 'EXECUTION' | 'ALL';
  engineers: Engineer[];
  customers: Customer[];
  onSave: (card: Partial<JobCard>, andPrint?: boolean, copyType?: CopyViewIndicator) => Promise<void>;
  onCancel: () => void;
  onAddNewEngineer: (eng: Omit<Engineer, 'id'>) => Promise<Engineer>;
}

export const JobCardForm: React.FC<JobCardFormProps> = ({
  initialCard,
  initialStage,
  engineers,
  customers,
  onSave,
  onCancel,
  onAddNewEngineer,
}) => {
  const isEditing = !!initialCard?.id;
  const currentYear = new Date().getFullYear();
  const currentMonth = String(new Date().getMonth() + 1).padStart(2, '0');
  const todayStr = getCurrentSystemDate();
  const currentTimeStr = getCurrentSystemTime();

  // Progressive 2-Stage Workflow State:
  // - INTAKE: Step 1 (Job Card Entry Team) -> Up to Nature of Complaint
  // - EXECUTION: Step 2 (Allocated Engineers / Service Team) -> Work steps, parts, scan & customer sign-off
  // - ALL: Unified full view of all sections
  const [activeStage, setActiveStage] = useState<'INTAKE' | 'EXECUTION' | 'ALL'>(
    initialStage || (isEditing && (initialCard?.workDoneSteps?.length || 0) > 0 ? 'EXECUTION' : 'INTAKE')
  );

  // Core Form States
  const [jobCardNumber, setJobCardNumber] = useState(initialCard?.jobCardNumber || '');
  const [sequenceNumber, setSequenceNumber] = useState<number | undefined>(initialCard?.sequenceNumber);
  const [year, setYear] = useState<number>(initialCard?.year || currentYear);
  const [month, setMonth] = useState<string>(initialCard?.month || currentMonth);
  const [mode, setMode] = useState<JobMode>(initialCard?.mode || 'HYBRID_HARD_COPY');
  const [status, setStatus] = useState<LifecycleStatus>(
    initialCard?.completedDate && initialCard.completedDate.trim() !== ''
      ? 'CLOSED'
      : initialCard?.status || 'IN_PROGRESS'
  );

  // Database Next-Number Automatic Check & Increment States
  const [isLoadingNumber, setIsLoadingNumber] = useState(false);
  const [lastDbNumber, setLastDbNumber] = useState<string | null>(null);
  const [isManualOverride, setIsManualOverride] = useState(false);

  // Check last number from database and increment by 1
  const fetchNextSequentialNumber = async (targetYear: number) => {
    setIsLoadingNumber(true);
    try {
      const res = await api.getNextJobCardNumber(targetYear);
      if (res && res.nextJobCardNumber) {
        setJobCardNumber(res.nextJobCardNumber);
        setSequenceNumber(res.sequenceNumber);
        setLastDbNumber(res.lastJobCardNumber);
        setIsManualOverride(false);
      }
    } catch (e) {
      console.error('Failed to retrieve next sequential job card number from database', e);
    } finally {
      setIsLoadingNumber(false);
    }
  };

  // Automatically fetch next incremented Job Card number from DB on new job card creation
  useEffect(() => {
    if (!isEditing) {
      fetchNextSequentialNumber(year);
    }
  }, [isEditing]);

  // Handle year change and re-evaluate sequence from DB
  const handleYearChange = (newYear: number) => {
    setYear(newYear);
    if (!isEditing && !isManualOverride) {
      fetchNextSequentialNumber(newYear);
    }
  };

  // Customer & Location
  const [customerId, setCustomerId] = useState<string>(initialCard?.customerId || '');
  const [customerName, setCustomerName] = useState<string>(initialCard?.customerName || '');
  const [customerAddress, setCustomerAddress] = useState<string>(initialCard?.customerAddress || '');
  const [contactPerson, setContactPerson] = useState<string>(initialCard?.contactPerson || '');
  const [contactPhone, setContactPhone] = useState<string>(initialCard?.contactPhone || '');
  const [contactEmail, setContactEmail] = useState<string>(initialCard?.contactEmail || '');

  // Assigned Engineers (Multi-select)
  const [assignedEngineers, setAssignedEngineers] = useState<Engineer[]>(
    initialCard?.assignedEngineers || (engineers.length > 0 ? [engineers[0]] : [])
  );
  const [isEditingEngineersInExec, setIsEditingEngineersInExec] = useState(false);
  const [showAddEngineerModal, setShowAddEngineerModal] = useState(false);
  const [newEngName, setNewEngName] = useState('');
  const [newEngCode, setNewEngCode] = useState('');
  const [newEngPhone, setNewEngPhone] = useState('');

  const isSameEngineer = (a: Engineer, b: Engineer) =>
    a.id === b.id || Boolean(a.code && b.code && a.code === b.code);

  const availableEngineers = useMemo(() => {
    const merged = [...engineers];
    for (const eng of assignedEngineers) {
      if (!merged.some((m) => isSameEngineer(m, eng))) {
        merged.push(eng);
      }
    }
    return merged;
  }, [engineers, assignedEngineers]);

  // Intake & Timelines
  const [complaintNature, setComplaintNature] = useState<string>(
    initialCard?.complaintNature || ''
  );
  const [loggedDate, setLoggedDate] = useState<string>(initialCard?.loggedDate || todayStr);
  const [loggedTime, setLoggedTime] = useState<string>(initialCard?.loggedTime || currentTimeStr);
  const [attendedDate, setAttendedDate] = useState<string>(initialCard?.attendedDate || todayStr);
  const [attendedTime, setAttendedTime] = useState<string>(initialCard?.attendedTime || currentTimeStr);
  const [completedDate, setCompletedDate] = useState<string>(initialCard?.completedDate || '');
  const [completedTime, setCompletedTime] = useState<string>(initialCard?.completedTime || '');

  // Work Done Steps
  const [workDoneSteps, setWorkDoneSteps] = useState<JobCardStep[]>(
    initialCard?.workDoneSteps && initialCard.workDoneSteps.length > 0
      ? initialCard.workDoneSteps
      : [
          {
            id: `step-${Date.now()}-1`,
            stepNumber: 1,
            description: '',
            engineerName: engineers[0]?.name || '',
            completedAt: '11:00',
          },
        ]
  );

  // Status Summary & Spare Parts
  const [statusSummary, setStatusSummary] = useState<string>(initialCard?.statusSummary || '');
  const [sparePartsRequired, setSparePartsRequired] = useState<string>(
    initialCard?.sparePartsRequired || ''
  );
  const [sparePartsStatus, setSparePartsStatus] = useState<
    'NOT_REQUIRED' | 'ORDERED' | 'RECEIVED' | 'INSTALLED'
  >(initialCard?.sparePartsStatus || 'NOT_REQUIRED');

  // Customer Confirmation
  const [confirmationName, setConfirmationName] = useState<string>(
    initialCard?.customerConfirmation?.personName || ''
  );
  const [confirmationDesignation, setConfirmationDesignation] = useState<string>(
    initialCard?.customerConfirmation?.designation || ''
  );
  const [confirmationRemarks, setConfirmationRemarks] = useState<string>(
    initialCard?.customerConfirmation?.remarks || ''
  );

  // Hard-Copy Upload & Storage
  const [hardCopyFile, setHardCopyFile] = useState(initialCard?.hardCopyFile || undefined);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showPreviewScanModal, setShowPreviewScanModal] = useState(false);

  // Google Drive state
  const [isDriveConnected, setIsDriveConnected] = useState(false);
  const [driveWebViewLink, setDriveWebViewLink] = useState<string | undefined>(
    initialCard?.googleDriveSync?.webViewLink
  );
  const [isUploadingToDrive, setIsUploadingToDrive] = useState(false);
  const [driveUploadSuccessMsg, setDriveUploadSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    getAccessToken().then((tok) => {
      setIsDriveConnected(!!tok);
    });
  }, []);

  const handleConnectDrive = async () => {
    try {
      const res = await googleSignIn();
      if (res?.accessToken) {
        setIsDriveConnected(true);
      }
    } catch (err: any) {
      alert(err.message || 'Google Drive connection failed');
    }
  };

  const handleUploadAttachmentToDriveNow = async () => {
    if (!hardCopyFile) return;
    setIsUploadingToDrive(true);
    setDriveUploadSuccessMsg(null);
    try {
      let token = await getAccessToken();
      if (!token) {
        const res = await googleSignIn();
        token = res?.accessToken || null;
        if (token) setIsDriveConnected(true);
      }
      if (!token) throw new Error('Google Drive authorization is required to save attachments.');

      // Get attachment blob
      const dummyCard: Partial<JobCard> = {
        jobCardNumber: jobCardNumber || 'JC_NEW',
        hardCopyFile,
      };
      const attachment = await getAttachmentBlob(dummyCard as JobCard);
      if (!attachment) throw new Error('Could not access attachment data.');

      const driveRes = await uploadFileToGoogleDrive(
        attachment.blob,
        attachment.filename,
        attachment.mimeType,
        DEFAULT_DRIVE_FOLDER_ID,
        token
      );

      if (driveRes.webViewLink) {
        setDriveWebViewLink(driveRes.webViewLink);
      }
      setDriveUploadSuccessMsg(`Saved directly into Google Drive folder 1-WBRSj25e8EQlPZ_yyOpFRxwL5Jy4YqK!`);
    } catch (err: any) {
      alert(err.message || 'Failed to upload attachment to Google Drive');
    } finally {
      setIsUploadingToDrive(false);
    }
  };

  // Validation & Saving states
  const [isSaving, setIsSaving] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Real-time chronological date validation
  const dateValidation = useMemo(
    () =>
      validateJobCardDates({
        loggedDate,
        loggedTime,
        attendedDate,
        attendedTime,
        completedDate,
        completedTime,
        cardYear: year,
      }),
    [loggedDate, loggedTime, attendedDate, attendedTime, completedDate, completedTime, year]
  );

  // Auto-fill customer details when customer is selected from dropdown
  const handleCustomerSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selectedId = e.target.value;
    setCustomerId(selectedId);
    const found = customers.find((c) => c.id === selectedId);
    if (found) {
      setCustomerName(found.name);
      setCustomerAddress(found.address);
      setContactPerson(found.contactPerson);
      setContactPhone(found.contactPhone);
      setContactEmail(found.contactEmail || '');
      if (!confirmationName) {
        setConfirmationName(found.contactPerson);
      }
    }
  };

  // Toggle engineer in multi-select
  const toggleEngineer = (eng: Engineer) => {
    const exists = assignedEngineers.some((e) => isSameEngineer(e, eng));
    if (exists) {
      if (assignedEngineers.length === 1) {
        alert('At least one engineer must be assigned to this job card.');
        return;
      }
      setAssignedEngineers(assignedEngineers.filter((e) => !isSameEngineer(e, eng)));
    } else {
      setAssignedEngineers([...assignedEngineers, eng]);
    }
  };

  // Handler for Date & Time Completed - auto-marks status as CLOSED (Completed)
  const handleCompletedDateChange = (val: string) => {
    setCompletedDate(val);
    if (val.trim()) {
      setStatus('CLOSED');
    }
  };

  const handleCompletedTimeChange = (val: string) => {
    setCompletedTime(val);
    if (val.trim()) {
      if (!completedDate) {
        setCompletedDate(attendedDate || todayStr);
      }
      setStatus('CLOSED');
    }
  };

  const handleMarkCompletedNow = () => {
    const now = new Date();
    const nowHours = String(now.getHours()).padStart(2, '0');
    const nowMinutes = String(now.getMinutes()).padStart(2, '0');
    const currentTime = `${nowHours}:${nowMinutes}`;
    setCompletedDate(todayStr);
    setCompletedTime(currentTime);
    setStatus('CLOSED');
  };

  // Work steps manipulation
  const addWorkStep = () => {
    const newStep: JobCardStep = {
      id: `step-${Date.now()}-${workDoneSteps.length + 1}`,
      stepNumber: workDoneSteps.length + 1,
      description: '',
      engineerName: assignedEngineers[0]?.name || engineers[0]?.name || '',
      completedAt: '',
    };
    setWorkDoneSteps([...workDoneSteps, newStep]);
  };

  const updateWorkStep = (index: number, field: keyof JobCardStep, value: any) => {
    const updated = [...workDoneSteps];
    updated[index] = { ...updated[index], [field]: value };
    setWorkDoneSteps(updated);
  };

  const removeWorkStep = (index: number) => {
    if (workDoneSteps.length <= 1) {
      setWorkDoneSteps([{ id: `step-${Date.now()}`, stepNumber: 1, description: '', engineerName: '' }]);
      return;
    }
    const filtered = workDoneSteps.filter((_, i) => i !== index);
    const renumbered = filtered.map((step, idx) => ({
      ...step,
      stepNumber: idx + 1,
    }));
    setWorkDoneSteps(renumbered);
  };

  // File upload handler
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setUploadError(null);

    try {
      const uploaded = await api.uploadHardCopyFile(file, jobCardNumber || 'JC_NEW');
      setHardCopyFile({
        name: uploaded.name,
        size: uploaded.size,
        mimeType: uploaded.mimeType,
        uploadedAt: uploaded.uploadedAt,
        fileUrl: uploaded.fileUrl,
        dataUrl: uploaded.dataUrl,
      });

      // If status was PENDING_CUSTOMER_DOC, automatically advance to IN_PROGRESS or CLOSED
      if (status === 'PENDING_CUSTOMER_DOC') {
        setStatus('IN_PROGRESS');
      }
    } catch (err: any) {
      setUploadError(err.message || 'Failed to upload document');
    } finally {
      setIsUploading(false);
    }
  };

  // Generate sample scanned hard-copy sheet (useful testing tool)
  const handleGenerateSampleScan = () => {
    const dataUrl = generateSampleScannedJobCardImage(
      jobCardNumber || 'JC/2026/000128',
      customerName || 'Standard Client'
    );
    setHardCopyFile({
      name: `${(jobCardNumber || 'JC_2026_000128').replace(/\//g, '_')}_Scanned_Field_Sheet.png`,
      size: 320000,
      mimeType: 'image/png',
      uploadedAt: new Date().toISOString(),
      dataUrl,
    });
    if (status === 'PENDING_CUSTOMER_DOC') {
      setStatus('IN_PROGRESS');
    }
  };

  // Add new engineer
  const handleCreateEngineer = async () => {
    if (!newEngName.trim() || !newEngCode.trim()) {
      alert('Please provide Engineer Name and Code (e.g., ENG-050)');
      return;
    }
    try {
      const created = await onAddNewEngineer({
        name: newEngName.trim(),
        code: newEngCode.trim().toUpperCase(),
        phone: newEngPhone.trim(),
      });
      setAssignedEngineers([...assignedEngineers, created]);
      setShowAddEngineerModal(false);
      setNewEngName('');
      setNewEngCode('');
      setNewEngPhone('');
    } catch (err: any) {
      alert(err.message || 'Failed to add engineer');
    }
  };

  // Save Submission
  const handleSubmit = async (andPrint: boolean = false) => {
    setValidationError(null);

    // Basic Validations
    if (!customerName.trim()) {
      setValidationError('Please enter or select a Customer Name.');
      return;
    }
    if (!complaintNature.trim()) {
      setValidationError('Please specify the Nature of Complaint.');
      return;
    }
    if (assignedEngineers.length === 0) {
      setValidationError('Please assign at least one field engineer.');
      return;
    }

    // Chronological Date Validation
    if (!dateValidation.isValid) {
      setValidationError(
        dateValidation.error || 'Invalid date entry: Please ensure Logged, Attended, and Completed dates are in chronological order.'
      );
      return;
    }

    // Status rule: If completedDate is selected/present, mark as CLOSED (Completed)
    let computedStatus = status;
    if (completedDate && completedDate.trim() !== '') {
      computedStatus = 'CLOSED';
    }

    // Lifecycle Hard-Copy rule:
    // Only if attempting to close without an attached scanned hard-copy softcopy/PDF
    if (mode === 'HYBRID_HARD_COPY' && computedStatus === 'CLOSED') {
      if (!hardCopyFile?.name) {
        setValidationError(
          'Cannot close Job Card: In Hybrid Hard-Copy mode, a scanned hard-copy softcopy/PDF must be attached before finalizing as CLOSED. To save your progress without closing, please select "In Progress".'
        );
        return;
      }
    }

    // Spare parts check
    if (sparePartsRequired && sparePartsStatus === 'ORDERED' && status === 'CLOSED') {
      if (
        !window.confirm(
          'Spare parts are marked as ORDERED (not installed yet). Are you sure you want to mark this Job Card as CLOSED?'
        )
      ) {
        return;
      }
    }

    setIsSaving(true);
    try {
      const activeJCNumber = jobCardNumber || formatJobCardNumber(131, year);
      const drivePath = formatDrivePath(activeJCNumber, year, month);
      const driveFilename = formatDriveFilename(activeJCNumber);

      const payload: Partial<JobCard> = {
        ...(initialCard || {}),
        jobCardNumber: activeJCNumber,
        sequenceNumber: sequenceNumber || (activeJCNumber.match(/JC[\/\-_](?:\d{4}[\/\-_])?(\d+)/i) ? parseInt(activeJCNumber.match(/JC[\/\-_](?:\d{4}[\/\-_])?(\d+)/i)![1], 10) : undefined),
        year,
        month,
        status: computedStatus,
        mode,
        customerId: customerId || 'cust-custom',
        customerName: customerName.trim(),
        customerAddress: customerAddress.trim(),
        contactPerson: contactPerson.trim(),
        contactPhone: contactPhone.trim(),
        contactEmail: contactEmail.trim(),
        assignedEngineers,
        complaintNature: complaintNature.trim(),
        loggedDate,
        loggedTime,
        attendedDate,
        attendedTime,
        completedDate,
        completedTime,
        workDoneSteps: workDoneSteps.filter((s) => s.description.trim().length > 0),
        statusSummary: statusSummary.trim(),
        sparePartsRequired: sparePartsRequired.trim(),
        sparePartsStatus,
        customerConfirmation: {
          personName: confirmationName.trim(),
          designation: confirmationDesignation.trim(),
          remarks: confirmationRemarks.trim(),
          confirmedAt: confirmationName.trim() ? new Date().toISOString() : undefined,
        },
        hardCopyFile,
        googleDriveSync: {
          path: drivePath,
          filename: driveFilename,
          status: driveWebViewLink ? 'SYNCED' : (initialCard?.googleDriveSync?.status || 'PENDING'),
          syncedAt: driveWebViewLink ? new Date().toISOString() : initialCard?.googleDriveSync?.syncedAt,
          fileSizeBytes: hardCopyFile?.size || 220000,
          webViewLink: driveWebViewLink || initialCard?.googleDriveSync?.webViewLink,
        },
      };

      await onSave(payload, andPrint, 'CUSTOMER_COPY');
    } catch (err: any) {
      setValidationError(err.message || 'Failed to save Job Card');
    } finally {
      setIsSaving(false);
    }
  };

  // Preview drive sync path
  const previewDrivePath = formatDrivePath(
    jobCardNumber || formatJobCardNumber(131, year),
    year,
    month
  );

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-16">
      {/* Top Breadcrumb & Actions Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="flex items-center gap-3">
          <button
            onClick={onCancel}
            className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition cursor-pointer"
            title="Back to list"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-800 uppercase tracking-tight">
                {isEditing ? `Edit Job Card: ${jobCardNumber}` : 'New Job Card Registration'}
              </h2>
              <span className="text-xs font-mono font-bold bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded border border-indigo-200">
                {jobCardNumber || formatJobCardNumber(131, year)}
              </span>
            </div>
            <p className="text-[10px] text-slate-400 uppercase tracking-widest leading-tight mt-0.5">
              Official Field Services Intake, Technical Execution & Lifecycle Processing
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleSubmit(false)}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg transition shadow-2xs cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4 text-slate-600" />
            <span>{isSaving ? 'Saving...' : 'Save Data'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSubmit(true)}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-slate-800 hover:bg-slate-900 text-white rounded-lg transition shadow-xs cursor-pointer disabled:opacity-50"
          >
            <Printer className="w-4 h-4 text-slate-300" />
            <span>Save & Print</span>
          </button>
        </div>
      </div>

      {/* Validation Error Alert */}
      {validationError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-3 text-rose-800 text-xs">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold text-rose-900">Validation Notice</p>
            <p className="mt-0.5">{validationError}</p>
          </div>
          <button
            onClick={() => setValidationError(null)}
            className="text-rose-500 hover:text-rose-800 text-base leading-none"
          >
            ×
          </button>
        </div>
      )}

      {/* 2-STAGE ROLE-BASED PROCESS SELECTOR */}
      <div className="bg-slate-100 p-1.5 rounded-xl border border-slate-200 flex flex-col sm:flex-row items-center gap-1.5 shadow-2xs">
        <button
          type="button"
          onClick={() => setActiveStage('INTAKE')}
          className={`flex-1 w-full sm:w-auto px-4 py-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
            activeStage === 'INTAKE'
              ? 'bg-white text-indigo-900 shadow-sm border border-slate-200 ring-1 ring-indigo-500/20'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
          }`}
        >
          <span className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 font-extrabold text-[11px] flex items-center justify-center shrink-0">
            1
          </span>
          <div className="text-left">
            <div className="leading-tight">Step 1: Job Intake & Dispatch</div>
            <div className="text-[10px] font-normal text-slate-500">Entry Team (Up to Complaint Nature)</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveStage('EXECUTION')}
          className={`flex-1 w-full sm:w-auto px-4 py-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
            activeStage === 'EXECUTION'
              ? 'bg-white text-emerald-900 shadow-sm border border-slate-200 ring-1 ring-emerald-500/20'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
          }`}
        >
          <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-extrabold text-[11px] flex items-center justify-center shrink-0">
            2
          </span>
          <div className="text-left">
            <div className="leading-tight">Step 2: Technical Execution & Sign-Off</div>
            <div className="text-[10px] font-normal text-slate-500">Allocated Engineers / Service Team</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveStage('ALL')}
          className={`px-3 py-2.5 rounded-lg text-xs font-medium transition cursor-pointer ${
            activeStage === 'ALL'
              ? 'bg-white text-slate-900 shadow-xs border border-slate-200 font-bold'
              : 'text-slate-500 hover:text-slate-800'
          }`}
          title="Show all sections together"
        >
          Full Form View
        </button>
      </div>

      {/* STAGE 1: INTAKE & DISPATCH (Sections 1, 2, and 3 up to Nature of Complaint) */}
      {(activeStage === 'INTAKE' || activeStage === 'ALL') && (
        <>
          {/* WORKFLOW MODE SELECTOR & STATUS PANEL */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                  1. Service Workflow Path & Lifecycle
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select between end-to-end digital entry or paper-based field hard-copy intake.
                </p>
              </div>

              {/* Workflow Toggle */}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setMode('PURE_DIGITAL');
                    if (status === 'PENDING_CUSTOMER_DOC') setStatus('IN_PROGRESS');
                  }}
                  className={`px-3.5 py-2.5 rounded-xl border text-xs font-medium flex items-center gap-2.5 cursor-pointer transition ${
                    mode === 'PURE_DIGITAL'
                      ? 'bg-indigo-50/40 border-indigo-600 text-indigo-900 ring-1 ring-indigo-600'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <FileCheck className="w-4 h-4 text-indigo-600" />
                  <div className="text-left">
                    <span className="block font-bold">Digital Copy</span>
                    <span className="text-[10px] text-slate-400 font-normal">Full step logging & web sign-off</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMode('HYBRID_HARD_COPY');
                    if (!hardCopyFile?.name && status === 'CLOSED') {
                      setStatus('PENDING_CUSTOMER_DOC');
                    }
                  }}
                  className={`px-3.5 py-2.5 rounded-xl border text-xs font-medium flex items-center gap-2.5 cursor-pointer transition ${
                    mode === 'HYBRID_HARD_COPY'
                      ? 'bg-teal-50/40 border-teal-600 text-teal-900 ring-1 ring-teal-600'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Paperclip className="w-4 h-4 text-teal-600" />
                  <div className="text-left">
                    <span className="block font-bold">Hybrid Hard-Copy Path</span>
                    <span className="text-[10px] text-slate-400 font-normal">Paper field sheet + scan upload</span>
                  </div>
                </button>
              </div>
            </div>

            {/* Status Lifecycle & Document Indicator */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Job Card Number
                  </label>
                  {!isEditing && (
                    <button
                      type="button"
                      onClick={() => fetchNextSequentialNumber(year)}
                      disabled={isLoadingNumber}
                      className="text-[10px] text-indigo-600 hover:text-indigo-800 flex items-center gap-1 font-medium transition cursor-pointer disabled:opacity-50"
                      title="Check database and re-calculate next sequential number"
                    >
                      <RefreshCw className={`w-2.5 h-2.5 ${isLoadingNumber ? 'animate-spin' : ''}`} />
                      <span>Sync DB</span>
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type="text"
                    value={jobCardNumber}
                    onChange={(e) => {
                      setJobCardNumber(e.target.value);
                      setIsManualOverride(true);
                    }}
                    placeholder="e.g. JC/2026/000131"
                    className="w-full text-xs font-mono font-bold bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-indigo-700 focus:bg-white focus:ring-1 focus:ring-slate-800 focus:outline-none"
                  />
                  {isLoadingNumber && (
                    <div className="absolute right-2.5 top-2.5 text-indigo-500">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    </div>
                  )}
                </div>
                {!isEditing && (
                  <div className="mt-1 text-[10px] flex items-center flex-wrap gap-1 text-slate-500">
                    {lastDbNumber ? (
                      <>
                        <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"></span>
                        <span className="truncate">
                          DB Last: <strong className="font-mono text-slate-700">{lastDbNumber}</strong> &rarr; Next: <strong className="font-mono text-indigo-700">{jobCardNumber || '...'}</strong>
                        </span>
                      </>
                    ) : (
                      <span className="text-slate-400">Auto-incremented from database</span>
                    )}
                    {isManualOverride && (
                      <button
                        type="button"
                        onClick={() => fetchNextSequentialNumber(year)}
                        className="ml-auto text-indigo-600 hover:text-indigo-800 font-semibold cursor-pointer underline decoration-dotted"
                      >
                        Reset to DB Next
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Lifecycle Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as LifecycleStatus)}
                  className="w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:ring-1 focus:ring-slate-800 focus:outline-none cursor-pointer"
                >
                  <option value="IN_PROGRESS">IN PROGRESS (Active)</option>
                  <option value="PENDING_CUSTOMER_DOC">PENDING CUSTOMER DOC (Scan Required)</option>
                  <option value="PENDING_CUSTOMER_APPROVAL">PENDING CUSTOMER APPROVAL</option>
                  <option value="PENDING_SPARE_PARTS">PENDING SPARE PARTS</option>
                  <option value="CLOSED">CLOSED (Completed & Signed)</option>
                </select>
                <span className="text-[10px] text-slate-400 mt-1 block">
                  {mode === 'HYBRID_HARD_COPY'
                    ? 'Requires hard-copy scanned attachment before closing'
                    : 'Digital lifecycle managed online'}
                </span>
              </div>
            </div>
          </div>

      {/* CLIENT & ASSIGNMENT METADATA */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
              <Building className="w-3.5 h-3.5 text-slate-500" />
              2. Client & Engineer Allocation
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Customer details and multi-engineer allocation (M:N mapping).
            </p>
          </div>
        </div>

        {/* Customer Select / Manual */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Customer Name *</label>
              {customers.length > 0 && (
                <select
                  onChange={handleCustomerSelect}
                  value={customers.some((c) => c.id === customerId) ? customerId : ''}
                  className="text-[10px] text-indigo-600 bg-indigo-50 border border-indigo-200 rounded px-2 py-0.5 cursor-pointer font-medium"
                >
                  <option value="">-- Quick Load Saved Client --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <input
              type="text"
              value={customerName}
              onChange={(e) => {
                const newName = e.target.value;
                setCustomerName(newName);
                const selectedCust = customers.find((c) => c.id === customerId);
                if (selectedCust && selectedCust.name.trim().toLowerCase() !== newName.trim().toLowerCase()) {
                  setCustomerId('');
                }
              }}
              placeholder="e.g. The Eden Beruwala"
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:ring-1 focus:ring-slate-800 focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Customer Address *
            </label>
            <input
              type="text"
              value={customerAddress}
              onChange={(e) => setCustomerAddress(e.target.value)}
              placeholder="e.g. Kaluwamodara, Beruwala, Sri Lanka"
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:ring-1 focus:ring-slate-800 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Contact Person
            </label>
            <input
              type="text"
              value={contactPerson}
              onChange={(e) => {
                setContactPerson(e.target.value);
                if (!confirmationName) setConfirmationName(e.target.value);
              }}
              placeholder="e.g. Mr. Asanka"
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:ring-1 focus:ring-slate-800 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Contact Phone
              </label>
              <input
                type="text"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="e.g. 034 227 6075"
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:ring-1 focus:ring-slate-800 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Contact Email
              </label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="e.g. asanka@edenberuwala.com"
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:ring-1 focus:ring-slate-800 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Assigned Engineers (Multi-Select) */}
        <div className="pt-2">
          <div className="flex items-center justify-between mb-2">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Assigned Field Engineers (M:N Multi-select) *
            </label>
            <button
              type="button"
              onClick={() => setShowAddEngineerModal(true)}
              className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Register New Engineer</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2 p-3 bg-slate-50 border border-slate-200 rounded-lg">
            {availableEngineers.map((eng) => {
              const isSelected = assignedEngineers.some((e) => isSameEngineer(e, eng));
              return (
                <button
                  key={eng.id}
                  type="button"
                  onClick={() => toggleEngineer(eng)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                    isSelected
                      ? 'bg-slate-800 text-white border-slate-800 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {isSelected ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : null}
                  <span>{eng.name}</span>
                  <span className={`text-[10px] ${isSelected ? 'text-slate-300' : 'text-slate-400'}`}>
                    ({eng.code})
                  </span>
                </button>
              );
            })}
          </div>
          <p className="text-[10px] text-slate-400 mt-1">
            Click to allocate or remove engineers. Multiple technicians can be assigned to a single job card.
          </p>
        </div>
      </div>

      {/* INTAKE & TIMELINE METRICS (Step 1 Entry: Logged Time & Nature of Complaint) */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
          <div className="pb-3 border-b border-slate-100">
            <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              3. Intake & Complaint Details
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Entry team registers the fault complaint and official intake timestamp.
            </p>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Nature of Complaint *
            </label>
            <textarea
              rows={3}
              value={complaintNature}
              onChange={(e) => setComplaintNature(e.target.value)}
              placeholder="e.g. PABX System not working. Incoming lines disconnected and front office extensions showing busy/dead tone."
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:ring-1 focus:ring-slate-800 focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Logged Date & Time */}
            <div className={`p-3 rounded-lg border transition ${
              dateValidation.fieldErrors.loggedDate
                ? 'bg-rose-50/50 border-rose-300 ring-1 ring-rose-400/30'
                : 'bg-slate-50 border-slate-200'
            }`}>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Logged Date & Time (Job Insertion) *
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setLoggedDate(getCurrentSystemDate());
                    setLoggedTime(getCurrentSystemTime());
                  }}
                  className="text-[10px] text-indigo-600 hover:text-indigo-800 font-semibold cursor-pointer underline decoration-dotted"
                  title="Reset to current system date & time"
                >
                  Set to Now
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={loggedDate}
                  onChange={(e) => {
                    const val = e.target.value;
                    setLoggedDate(val);
                    if (val) {
                      const parts = val.split('-');
                      if (parts[0]) setYear(parseInt(parts[0], 10));
                      if (parts[1]) setMonth(parts[1]);
                    }
                  }}
                  className={`w-full text-xs bg-white border rounded px-2.5 py-1.5 text-slate-800 ${
                    dateValidation.fieldErrors.loggedDate
                      ? 'border-rose-400 ring-1 ring-rose-400'
                      : 'border-slate-200 focus:ring-1 focus:ring-slate-800'
                  }`}
                  required
                />
                <input
                  type="time"
                  value={loggedTime}
                  onChange={(e) => setLoggedTime(e.target.value)}
                  className={`w-full text-xs bg-white border rounded px-2.5 py-1.5 text-slate-800 ${
                    dateValidation.fieldErrors.loggedDate
                      ? 'border-rose-400 ring-1 ring-rose-400'
                      : 'border-slate-200 focus:ring-1 focus:ring-slate-800'
                  }`}
                  required
                />
              </div>
              {dateValidation.fieldErrors.loggedDate && (
                <p className="text-[11px] text-rose-600 font-medium mt-1.5 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-500" />
                  <span>{dateValidation.fieldErrors.loggedDate}</span>
                </p>
              )}
            </div>

            {/* Stage 1 Helper Notice */}
            <div className="p-3 bg-indigo-50/50 rounded-lg border border-indigo-100 flex items-center gap-3">
              <Info className="w-5 h-5 text-indigo-600 shrink-0" />
              <div className="text-[11px] text-indigo-900 leading-tight">
                <span className="font-bold block text-indigo-950">Job Card Entry Team Phase</span>
                After entering the complaint above and saving, the Job Card will be dispatched to the allocated field engineer(s) for execution.
              </div>
            </div>
          </div>

          {/* Dedicated Step 1 Action Bar */}
          {activeStage === 'INTAKE' && (
            <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50 p-4 rounded-xl">
              <div>
                <span className="text-xs font-bold text-slate-800 block">Complete Job Card Intake</span>
                <span className="text-[11px] text-slate-500">Save and dispatch this ticket to field service queue.</span>
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => handleSubmit(false)}
                  disabled={isSaving}
                  className="flex-1 sm:flex-initial px-4 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition shadow-xs cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSaving ? 'Saving...' : 'Save & Issue Job Card'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSubmit(true)}
                  disabled={isSaving}
                  className="flex-1 sm:flex-initial px-3.5 py-2 text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg transition cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                >
                  <Printer className="w-4 h-4 text-slate-500" />
                  <span>Save & Print Slip</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveStage('EXECUTION')}
                  className="px-3 py-2 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 rounded-lg transition cursor-pointer"
                >
                  Enter Field Work &rarr;
                </button>
              </div>
            </div>
          )}
        </div>
        </>
      )}

      {/* STAGE 2: TECHNICAL EXECUTION & COMPLETION (Allocated Engineers / Service Team) */}
      {(activeStage === 'EXECUTION' || activeStage === 'ALL') && (
        <>
          {/* Intake Context Reference Banner for Field Team */}
          {activeStage === 'EXECUTION' && (
            <div className="bg-slate-900 text-white p-5 rounded-xl shadow-md border border-slate-800 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-800">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold uppercase tracking-wider text-indigo-400">
                    Allocated Field Service Execution
                  </span>
                  <span className="font-mono text-xs font-bold bg-slate-800 px-2 py-0.5 rounded text-slate-200 border border-slate-700">
                    {jobCardNumber || 'JC-NEW'}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                      status === 'CLOSED'
                        ? 'bg-emerald-950/80 text-emerald-300 border-emerald-700'
                        : 'bg-amber-950/80 text-amber-300 border-amber-700'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${status === 'CLOSED' ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                    {status === 'CLOSED' ? 'Completed' : getStatusLabel(status)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveStage('INTAKE')}
                  className="text-xs text-indigo-300 hover:text-white underline decoration-dotted self-start sm:self-auto cursor-pointer"
                >
                  &larr; View / Edit Intake Details
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">Customer</span>
                  <span className="font-semibold text-slate-100">{customerName || 'No customer specified'}</span>
                  <div className="text-[11px] text-slate-400 mt-0.5">{contactPerson} {contactPhone ? `• ${contactPhone}` : ''}</div>
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Assigned Engineers</span>
                    <button
                      type="button"
                      onClick={() => setIsEditingEngineersInExec((prev) => !prev)}
                      className="text-[10px] text-indigo-300 hover:text-white font-semibold inline-flex items-center gap-1 cursor-pointer underline decoration-dotted"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>{isEditingEngineersInExec ? 'Done' : 'Change'}</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {assignedEngineers.map((e) => (
                      <span key={e.id} className="px-1.5 py-0.5 bg-slate-800 text-slate-200 rounded text-[10px] border border-slate-700">
                        {e.name}
                      </span>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">Reported Complaint</span>
                  <p className="text-[11px] text-slate-300 line-clamp-2 italic mt-0.5">
                    "{complaintNature || 'No complaint details entered'}"
                  </p>
                </div>
              </div>

              {isEditingEngineersInExec && (
                <div className="pt-3 border-t border-slate-800 space-y-2">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                      Select Assigned Field Engineers (Click to Add / Remove)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAddEngineerModal(true)}
                      className="text-[10px] text-emerald-300 hover:text-emerald-200 font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Register New Engineer</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {availableEngineers.map((eng) => {
                      const isSelected = assignedEngineers.some((e) => isSameEngineer(e, eng));
                      return (
                        <button
                          key={eng.id}
                          type="button"
                          onClick={() => toggleEngineer(eng)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                            isSelected
                              ? 'bg-indigo-600 text-white border-indigo-400 shadow-xs'
                              : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                          }`}
                        >
                          {isSelected ? <Check className="w-3 h-3 text-emerald-300" /> : null}
                          <span>{eng.name}</span>
                          <span className={`text-[10px] ${isSelected ? 'text-indigo-200' : 'text-slate-400'}`}>
                            ({eng.code})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Field Execution Timelines (Attended & Completed) */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
            <div className="pb-3 border-b border-slate-100">
              <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                3b. Field Service Timelines
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Record actual site arrival and technical job completion timestamps.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Attended Date & Time */}
              <div className={`p-3 rounded-lg border transition ${
                dateValidation.fieldErrors.attendedDate
                  ? 'bg-rose-50/50 border-rose-300 ring-1 ring-rose-400/30'
                  : 'bg-slate-50 border-slate-200'
              }`}>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Date & Time Attended
                  </label>
                  {loggedDate && (
                    <span className="text-[10px] text-slate-400">
                      Earliest: {loggedDate}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    min={loggedDate || undefined}
                    value={attendedDate}
                    onChange={(e) => setAttendedDate(e.target.value)}
                    className={`w-full text-xs bg-white border rounded px-2.5 py-1.5 text-slate-800 ${
                      dateValidation.fieldErrors.attendedDate
                        ? 'border-rose-400 ring-1 ring-rose-400 focus:ring-rose-500'
                        : 'border-slate-200 focus:ring-1 focus:ring-slate-800'
                    }`}
                  />
                  <input
                    type="time"
                    value={attendedTime}
                    onChange={(e) => setAttendedTime(e.target.value)}
                    className={`w-full text-xs bg-white border rounded px-2.5 py-1.5 text-slate-800 ${
                      dateValidation.fieldErrors.attendedDate
                        ? 'border-rose-400 ring-1 ring-rose-400 focus:ring-rose-500'
                        : 'border-slate-200 focus:ring-1 focus:ring-slate-800'
                    }`}
                  />
                </div>
                {dateValidation.fieldErrors.attendedDate ? (
                  <p className="text-[11px] text-rose-600 font-medium mt-1.5 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-500" />
                    <span>{dateValidation.fieldErrors.attendedDate}</span>
                  </p>
                ) : (
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    Actual arrival timestamp on site.
                  </span>
                )}
              </div>

              {/* Completed Date & Time */}
              <div className={`p-3 rounded-lg border transition ${
                dateValidation.fieldErrors.completedDate
                  ? 'bg-rose-50/70 border-rose-400 ring-1 ring-rose-400/40'
                  : completedDate
                  ? 'bg-emerald-50/50 border-emerald-300 ring-1 ring-emerald-400/20'
                  : 'bg-slate-50 border-slate-200'
              }`}>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Date & Time Completed
                  </label>
                  <div className="flex items-center gap-1.5">
                    {dateValidation.fieldErrors.completedDate ? (
                      <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 text-rose-600" />
                        Date Conflict
                      </span>
                    ) : completedDate ? (
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                        <CheckCircle className="w-3 h-3 text-emerald-600" />
                        Marked as Completed
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={handleMarkCompletedNow}
                      className="text-[10px] text-indigo-600 hover:text-indigo-800 font-semibold cursor-pointer underline decoration-dotted"
                      title="Fill with current date & time and mark completed"
                    >
                      Set to Now
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    min={attendedDate || loggedDate || undefined}
                    value={completedDate}
                    onChange={(e) => handleCompletedDateChange(e.target.value)}
                    className={`w-full text-xs bg-white border rounded px-2.5 py-1.5 text-slate-800 focus:outline-none ${
                      dateValidation.fieldErrors.completedDate
                        ? 'border-rose-400 ring-1 ring-rose-400 focus:ring-rose-500'
                        : 'border-slate-200 focus:ring-1 focus:ring-emerald-500'
                    }`}
                  />
                  <input
                    type="time"
                    value={completedTime}
                    onChange={(e) => handleCompletedTimeChange(e.target.value)}
                    className={`w-full text-xs bg-white border rounded px-2.5 py-1.5 text-slate-800 focus:outline-none ${
                      dateValidation.fieldErrors.completedDate
                        ? 'border-rose-400 ring-1 ring-rose-400 focus:ring-rose-500'
                        : 'border-slate-200 focus:ring-1 focus:ring-emerald-500'
                    }`}
                  />
                </div>
                {dateValidation.fieldErrors.completedDate ? (
                  <div className="p-2 mt-2 bg-rose-100/80 rounded-md border border-rose-200 text-rose-800 text-[11px] font-semibold flex items-start gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{dateValidation.fieldErrors.completedDate}</span>
                  </div>
                ) : (
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    Selecting completed date/time automatically marks this Job Card as Completed.
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* TECHNICAL WORK LOGS (Dynamic steps & Summary) */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-slate-500" />
                  4. Technical Work Logs & Steps
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Itemized array of engineering actions taken on site by the allocated team.
                </p>
              </div>
              <button
                type="button"
                onClick={addWorkStep}
                className="text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-800 hover:bg-slate-200 border border-slate-300 px-3 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Work Step</span>
              </button>
            </div>

            {/* Steps List */}
            <div className="space-y-2.5">
              {workDoneSteps.map((step, idx) => (
                <div
                  key={step.id}
                  className="flex items-start gap-2.5 p-3 bg-slate-50 rounded-lg border border-slate-200"
                >
                  <span className="w-5 h-5 rounded-full bg-slate-800 text-white font-bold text-[10px] flex items-center justify-center shrink-0 mt-1">
                    {idx + 1}
                  </span>
                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <div className="sm:col-span-8">
                      <input
                        type="text"
                        value={step.description}
                        onChange={(e) => updateWorkStep(idx, 'description', e.target.value)}
                        placeholder={`e.g. Step ${idx + 1}: Tested line voltage, isolated faulty PCB fuse`}
                        className="w-full text-xs bg-white border border-slate-200 rounded px-2.5 py-1.5 text-slate-800 focus:ring-1 focus:ring-slate-800 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-4 flex items-center gap-2">
                      <select
                        value={step.engineerName || ''}
                        onChange={(e) => updateWorkStep(idx, 'engineerName', e.target.value)}
                        className="w-full text-xs bg-white border border-slate-200 rounded px-2 py-1.5 text-slate-700"
                      >
                        <option value="">Select Tech</option>
                        {assignedEngineers.map((e) => (
                          <option key={e.id} value={e.name}>
                            {e.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => removeWorkStep(idx)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition cursor-pointer shrink-0"
                        title="Remove step"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Status Summary Statement */}
            <div className="pt-2">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Status Summary Statement
              </label>
              <textarea
                rows={2}
                value={statusSummary}
                onChange={(e) => setStatusSummary(e.target.value)}
                placeholder="e.g. The PABX system has been successfully restored. Extension routing verified and operational."
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:ring-1 focus:ring-slate-800 focus:outline-none"
              />
            </div>

            {/* Spare Parts Requisition */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Spare Parts Required / Replaced
                </label>
                <input
                  type="text"
                  value={sparePartsRequired}
                  onChange={(e) => setSparePartsRequired(e.target.value)}
                  placeholder="e.g. 1x 48V DC PBX Power Supply Module, 2x 5A Fuse"
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:ring-1 focus:ring-slate-800 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Spare Parts Status
                </label>
                <select
                  value={sparePartsStatus}
                  onChange={(e) => setSparePartsStatus(e.target.value as any)}
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:ring-1 focus:ring-slate-800 focus:outline-none cursor-pointer"
                >
                  <option value="NOT_REQUIRED">Not Required</option>
                  <option value="ORDERED">Ordered / Requisitioned</option>
                  <option value="RECEIVED">Received in Stock</option>
                  <option value="INSTALLED">Installed & Tested</option>
                </select>
              </div>
            </div>
          </div>

      {/* HARD-COPY FILE STORAGE & GOOGLE DRIVE MAPPING */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-emerald-600" />
              5. Hard-Copy Scan Upload & Google Drive Mapping
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Synchronize signed field sheets and digital copies into mapped Google Drive repository.
            </p>
          </div>
          <span className="text-[10px] font-mono text-slate-500 bg-slate-100 px-2.5 py-1 rounded border border-slate-200">
            {previewDrivePath}
          </span>
        </div>

        {/* Upload Zone for Hybrid Hard-Copy */}
        <div className="space-y-3">
          <div className="p-4 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50 text-center hover:bg-slate-100/70 transition">
            {hardCopyFile ? (
              <div className="flex items-center justify-between bg-white p-3 rounded-lg border border-slate-200">
                <div className="flex items-center gap-3 text-left">
                  <div className="p-2 rounded-lg bg-teal-50 text-teal-700 border border-teal-200">
                    <FileCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-800">{hardCopyFile.name}</p>
                    <p className="text-[10px] text-slate-400">
                      {formatFileSize(hardCopyFile.size)} • Uploaded {new Date(hardCopyFile.uploadedAt).toLocaleTimeString()}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap justify-end">
                  <button
                    type="button"
                    onClick={() => setShowPreviewScanModal(true)}
                    className="px-2.5 py-1 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 rounded border border-teal-200 cursor-pointer inline-flex items-center gap-1 transition"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Preview Scan</span>
                  </button>

                  {driveWebViewLink ? (
                    <a
                      href={driveWebViewLink}
                      target="_blank"
                      rel="noreferrer"
                      className="px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-emerald-100 hover:bg-emerald-200 rounded border border-emerald-300 inline-flex items-center gap-1 transition"
                    >
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Saved in Drive</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={handleUploadAttachmentToDriveNow}
                      disabled={isUploadingToDrive}
                      className="px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded border border-emerald-300 cursor-pointer inline-flex items-center gap-1 transition disabled:opacity-50"
                      title="Upload attached scan directly to designated Google Drive folder"
                    >
                      <HardDrive className="w-3 h-3 text-emerald-600" />
                      <span>{isUploadingToDrive ? 'Saving to Drive...' : 'Save to Drive Now'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setHardCopyFile(undefined);
                      setDriveWebViewLink(undefined);
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600 transition cursor-pointer"
                    title="Remove attachment"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <Upload className="w-7 h-7 text-slate-400 mx-auto mb-2" />
                <p className="text-xs font-semibold text-slate-700">
                  Drag and drop signed hard-copy PDF/JPG scans, or browse file
                </p>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  Required when Hybrid Hard-Copy Path is active to close the Job Card.
                </p>

                <div className="mt-3 flex items-center justify-center gap-3">
                  <label className="px-3.5 py-1.5 text-xs font-bold bg-slate-800 hover:bg-slate-900 text-white rounded-lg cursor-pointer transition shadow-2xs">
                    <span>{isUploading ? 'Uploading...' : 'Browse Document'}</span>
                    <input
                      type="file"
                      accept=".pdf,image/*"
                      onChange={handleFileUpload}
                      className="hidden"
                      disabled={isUploading}
                    />
                  </label>

                  <button
                    type="button"
                    onClick={handleGenerateSampleScan}
                    className="px-3 py-1.5 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg cursor-pointer transition inline-flex items-center gap-1"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    <span>Generate Sample Scan</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {driveUploadSuccessMsg && (
            <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg text-xs font-medium text-emerald-900 flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{driveUploadSuccessMsg}</span>
            </div>
          )}

          {uploadError && (
            <p className="text-xs text-rose-600 font-medium">{uploadError}</p>
          )}

          {/* Google Drive Path & Connection Box */}
          <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-lg space-y-2 text-xs text-emerald-900">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="font-bold text-emerald-900">Google Drive Target Folder:</span>
              </div>
              <div className="flex items-center gap-2">
                {isDriveConnected ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
                    <Check className="w-3 h-3 text-emerald-600" />
                    Connected
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleConnectDrive}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer shadow-xs transition"
                  >
                    <HardDrive className="w-3 h-3" />
                    Connect Google Drive
                  </button>
                )}
                <a
                  href={DRIVE_FOLDER_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 underline underline-offset-2"
                >
                  <span>Open Folder in Drive</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            <div className="font-mono text-[11px] text-emerald-900 bg-white px-2.5 py-1.5 rounded border border-emerald-200 flex items-center justify-between">
              <span>{previewDrivePath}</span>
              <span className="text-[10px] text-slate-400 font-sans">Folder ID: {DEFAULT_DRIVE_FOLDER_ID}</span>
            </div>
            <span className="text-[10px] text-emerald-700 block">
              All attached job card scans and generated PDF copies are saved directly into folder: <code className="font-bold">1-WBRSj25e8EQlPZ_yyOpFRxwL5Jy4YqK</code>
            </span>
          </div>
        </div>
      </div>

      {/* CUSTOMER CONFIRMATION (Digital Copy) */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <div className="pb-3 border-b border-slate-100">
          <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5 text-indigo-600" />
            6. Customer Confirmation (Digital Copy)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Client representative verification and sign-off remarks.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Customer Signatory Name
            </label>
            <input
              type="text"
              value={confirmationName}
              onChange={(e) => setConfirmationName(e.target.value)}
              placeholder="e.g. Mr. Asanka"
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:ring-1 focus:ring-slate-800 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Designation
            </label>
            <input
              type="text"
              value={confirmationDesignation}
              onChange={(e) => setConfirmationDesignation(e.target.value)}
              placeholder="e.g. IT / Operations Manager"
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:ring-1 focus:ring-slate-800 focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Customer Remarks
            </label>
            <textarea
              rows={2}
              value={confirmationRemarks}
              onChange={(e) => setConfirmationRemarks(e.target.value)}
              placeholder="e.g. Fast response and full restoration of front-desk telecom services. System verified in working order."
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:ring-1 focus:ring-slate-800 focus:outline-none"
            />
          </div>

          {/* Signature canvas UI-disabled notice per spec */}
          <div className="md:col-span-2 p-3 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-700">Digital Stylus Signature Canvas:</span>
              <span className="text-[10px] font-medium bg-slate-200 text-slate-600 px-2 py-0.5 rounded">
                UI-Disabled (Reserved for Phase 2 Hardware Stylus Rollout)
              </span>
            </div>
            <span className="text-xs font-mono text-slate-400 italic">Signature pad offline</span>
          </div>
        </div>
      </div>
      </>
      )}

      {/* FOOTER ACTIONS */}
      <div className="bg-white border border-slate-200 text-slate-800 p-4 rounded-xl shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
          {activeStage === 'INTAKE' && (
            <span className="text-indigo-600 font-semibold">Stage 1: Job Card Entry & Dispatch</span>
          )}
          {activeStage === 'EXECUTION' && (
            <span className="text-emerald-700 font-semibold">Stage 2: Technical Execution & Sign-Off</span>
          )}
          {activeStage === 'ALL' && (
            <span>Official Company Footer: <span className="text-slate-600 italic">"This is a system Generated document"</span></span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={() => handleSubmit(false)}
            disabled={isSaving}
            className="px-4 py-2 text-xs font-bold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg transition shadow-2xs cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
          >
            <Save className="w-4 h-4" />
            <span>
              {isSaving
                ? 'Saving...'
                : activeStage === 'INTAKE'
                ? 'Save Intake'
                : activeStage === 'EXECUTION'
                ? 'Save Execution Data'
                : 'Save Job Card'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSubmit(true)}
            disabled={isSaving}
            className="px-5 py-2 text-xs font-bold bg-slate-800 hover:bg-slate-900 text-white rounded-lg transition shadow-xs cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4 text-slate-300" />
            <span>
              {activeStage === 'INTAKE'
                ? 'Save & Print Slip'
                : 'Save & Print Layout'}
            </span>
          </button>
        </div>
      </div>

      {/* REGISTER NEW ENGINEER MODAL */}
      {showAddEngineerModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full p-5 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h4 className="font-bold text-sm text-slate-900">Register New Field Engineer</h4>
              <button
                onClick={() => setShowAddEngineerModal(false)}
                className="text-slate-400 hover:text-slate-600 text-lg leading-none"
              >
                ×
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Engineer Name *</label>
                <input
                  type="text"
                  value={newEngName}
                  onChange={(e) => setNewEngName(e.target.value)}
                  placeholder="e.g. S. Rathnayake"
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Employee Code *</label>
                <input
                  type="text"
                  value={newEngCode}
                  onChange={(e) => setNewEngCode(e.target.value)}
                  placeholder="e.g. ENG-135"
                  className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
                <input
                  type="text"
                  value={newEngPhone}
                  onChange={(e) => setNewEngPhone(e.target.value)}
                  placeholder="e.g. 077 555 1234"
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddEngineerModal(false)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateEngineer}
                className="px-4 py-1.5 text-xs font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                Register & Allocate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HARD-COPY SCAN PREVIEW MODAL */}
      {showPreviewScanModal && hardCopyFile && (
        <HardCopyViewerModal
          card={{
            id: initialCard?.id || 'temp-preview',
            jobCardNumber: jobCardNumber || 'JC_PREVIEW',
            sequenceNumber: 1,
            year: year || new Date().getFullYear(),
            month: month || String(new Date().getMonth() + 1).padStart(2, '0'),
            status: status,
            mode: mode,
            customerId: customerId,
            customerName: customerName || 'Customer',
            customerAddress: customerAddress,
            contactPerson: contactPerson,
            contactPhone: contactPhone,
            assignedEngineers: assignedEngineers,
            complaintNature: complaintNature,
            loggedDate: loggedDate,
            loggedTime: loggedTime,
            attendedDate: attendedDate,
            attendedTime: attendedTime,
            completedDate: completedDate,
            completedTime: completedTime,
            workDoneSteps: workDoneSteps,
            statusSummary: statusSummary,
            customerConfirmation: {
              personName: confirmationName,
              designation: confirmationDesignation,
              remarks: confirmationRemarks,
            },
            hardCopyFile: hardCopyFile,
            googleDriveSync: {
              path: previewDrivePath,
              filename: `${(jobCardNumber || 'JC_PREVIEW').replace(/[\/\\]/g, '_')}.pdf`,
              status: 'PENDING',
            },
            createdAt: initialCard?.createdAt || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }}
          isOpen={showPreviewScanModal}
          onClose={() => setShowPreviewScanModal(false)}
          onSyncDrive={async (cardToSync) => {
            const res = await syncJobCardAndAttachmentToDrive(cardToSync, { interactiveAuth: true });
            if (res.success && res.webViewLink) {
              setUploadError(null);
            }
          }}
        />
      )}
    </div>
  );
};
