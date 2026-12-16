import React, { useState, useMemo } from 'react';
import { 
  Search, 
  Filter, 
  Printer, 
  Edit3, 
  Trash2, 
  HardDrive, 
  CheckCircle, 
  Clock, 
  AlertCircle, 
  Layers, 
  FileCheck, 
  FileText, 
  Paperclip, 
  User, 
  Calendar,
  Building2,
  ExternalLink,
  ChevronRight,
  Eye,
  RefreshCw,
  SlidersHorizontal,
  Table as TableIcon,
  LayoutGrid,
  Check,
  X,
  UserCheck
} from 'lucide-react';
import { JobCard, Engineer, LifecycleStatus, JobMode, CopyViewIndicator } from '../types/jobCard';
import { 
  getStatusLabel, 
  getStatusBadgeClasses, 
  getModeBadgeClasses, 
  formatDateString,
  getEffectiveStatus
} from '../lib/utils';

interface JobCardListProps {
  jobCards: JobCard[];
  engineers: Engineer[];
  onSelectJobCard: (card: JobCard) => void;
  onEditJobCard: (card: JobCard, stage?: 'INTAKE' | 'EXECUTION' | 'ALL') => void;
  onUpdateAssignedEngineers: (card: JobCard, newEngineers: Engineer[]) => Promise<void>;
  onPrintJobCard: (card: JobCard, copyType: CopyViewIndicator) => void;
  onDeleteJobCard: (id: string) => void;
  onSyncDrive: (card: JobCard) => void;
  onViewHardCopy: (card: JobCard) => void;
  currentStatusFilter: LifecycleStatus | 'ALL';
  onChangeStatusFilter: (status: LifecycleStatus | 'ALL') => void;
}

export const JobCardList: React.FC<JobCardListProps> = ({
  jobCards,
  engineers,
  onSelectJobCard,
  onEditJobCard,
  onUpdateAssignedEngineers,
  onPrintJobCard,
  onDeleteJobCard,
  onSyncDrive,
  onViewHardCopy,
  currentStatusFilter,
  onChangeStatusFilter,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [modeFilter, setModeFilter] = useState<JobMode | 'ALL'>('ALL');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [reassignCard, setReassignCard] = useState<JobCard | null>(null);
  const [draftEngineers, setDraftEngineers] = useState<Engineer[]>([]);
  const [isSavingEngineers, setIsSavingEngineers] = useState(false);

  const isSameEngineer = (a: Engineer, b: Engineer) =>
    a.id === b.id || Boolean(a.code && b.code && a.code === b.code);

  const openReassignModal = (e: React.MouseEvent, card: JobCard) => {
    e.stopPropagation();
    setReassignCard(card);
    setDraftEngineers(card.assignedEngineers || []);
  };

  const toggleDraftEngineer = (eng: Engineer) => {
    const exists = draftEngineers.some((e) => isSameEngineer(e, eng));
    if (exists) {
      if (draftEngineers.length === 1) {
        alert('At least one engineer must be assigned to this job card.');
        return;
      }
      setDraftEngineers(draftEngineers.filter((e) => !isSameEngineer(e, eng)));
    } else {
      setDraftEngineers([...draftEngineers, eng]);
    }
  };

  const handleSaveReassignedEngineers = async () => {
    if (!reassignCard || draftEngineers.length === 0) return;
    setIsSavingEngineers(true);
    try {
      await onUpdateAssignedEngineers(reassignCard, draftEngineers);
      setReassignCard(null);
    } finally {
      setIsSavingEngineers(false);
    }
  };

  // Filter logic
  const filteredCards = useMemo(() => {
    return jobCards.filter((card) => {
      // Status (checks explicit status and completedDate)
      const effectiveStatus = getEffectiveStatus(card);
      if (currentStatusFilter !== 'ALL' && effectiveStatus !== currentStatusFilter) {
        return false;
      }
      // Mode
      if (modeFilter !== 'ALL' && card.mode !== modeFilter) {
        return false;
      }
      // Year
      if (yearFilter !== 'ALL' && String(card.year) !== yearFilter) {
        return false;
      }
      // Search text
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        const jcNum = card.jobCardNumber.toLowerCase();
        const custName = (card.customerName || '').toLowerCase();
        const contact = (card.contactPerson || '').toLowerCase();
        const complaint = (card.complaintNature || '').toLowerCase();
        const engNames = card.assignedEngineers.map((e) => e.name.toLowerCase()).join(' ');

        return (
          jcNum.includes(query) ||
          custName.includes(query) ||
          contact.includes(query) ||
          complaint.includes(query) ||
          engNames.includes(query)
        );
      }
      return true;
    });
  }, [jobCards, currentStatusFilter, modeFilter, yearFilter, searchTerm]);

  // Distinct years
  const availableYears = useMemo(() => {
    const years = Array.from(new Set(jobCards.map((c) => String(c.year))));
    return years.sort().reverse();
  }, [jobCards]);

  const handleDriveSync = async (e: React.MouseEvent, card: JobCard) => {
    e.stopPropagation();
    setSyncingId(card.id);
    try {
      await onSyncDrive(card);
    } finally {
      setSyncingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Controls & Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="input-search-jobcards"
              type="text"
              placeholder="Search JC #, Customer, Engineer, Complaint..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-800 focus:bg-white transition text-slate-800"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {/* Filters & View switchers */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Status Filter */}
            <div className="flex items-center gap-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider hidden sm:inline">Status:</span>
              <select
                id="select-status-filter"
                value={currentStatusFilter}
                onChange={(e) => onChangeStatusFilter(e.target.value as any)}
                className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-slate-800 cursor-pointer"
              >
                <option value="ALL">All Statuses</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="PENDING_CUSTOMER_DOC">Pending Customer Doc</option>
                <option value="PENDING_CUSTOMER_APPROVAL">Pending Approval</option>
                <option value="PENDING_SPARE_PARTS">Pending Spare Parts</option>
                <option value="CLOSED">Completed</option>
              </select>
            </div>

            {/* Workflow Mode Filter */}
            <div className="flex items-center gap-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider hidden sm:inline">Workflow:</span>
              <select
                id="select-mode-filter"
                value={modeFilter}
                onChange={(e) => setModeFilter(e.target.value as any)}
                className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-slate-800 cursor-pointer"
              >
                <option value="ALL">All Workflows</option>
                <option value="PURE_DIGITAL">Digital Copy</option>
                <option value="HYBRID_HARD_COPY">Hybrid Hard-Copy Path</option>
              </select>
            </div>

            {/* Year Filter */}
            {availableYears.length > 1 && (
              <select
                id="select-year-filter"
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-slate-800 cursor-pointer"
              >
                <option value="ALL">All Years</option>
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            )}

            {/* Layout Toggle */}
            <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden bg-slate-50 p-0.5">
              <button
                onClick={() => setViewMode('table')}
                className={`p-1.5 rounded text-xs transition cursor-pointer ${
                  viewMode === 'table' ? 'bg-white shadow-xs text-slate-900 font-bold' : 'text-slate-400 hover:text-slate-700'
                }`}
                title="Table view"
              >
                <TableIcon className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded text-xs transition cursor-pointer ${
                  viewMode === 'grid' ? 'bg-white shadow-xs text-slate-900 font-bold' : 'text-slate-400 hover:text-slate-700'
                }`}
                title="Grid view"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Results summary & Active filter tags */}
        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span className="text-[11px]">
            Showing <strong className="text-slate-800 font-semibold">{filteredCards.length}</strong> of{' '}
            <strong className="text-slate-800 font-semibold">{jobCards.length}</strong> Job Cards
          </span>
          <div className="flex items-center gap-2">
            {currentStatusFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider">
                Status: {getStatusLabel(currentStatusFilter)}
                <button
                  onClick={() => onChangeStatusFilter('ALL')}
                  className="text-slate-400 hover:text-slate-700 ml-1 text-xs"
                >
                  ×
                </button>
              </span>
            )}
            {modeFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider">
                Workflow: {modeFilter === 'PURE_DIGITAL' ? 'Digital' : 'Hard-Copy'}
                <button
                  onClick={() => setModeFilter('ALL')}
                  className="text-slate-400 hover:text-slate-700 ml-1 text-xs"
                >
                  ×
                </button>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Empty State */}
      {filteredCards.length === 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center shadow-xs">
          <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-200 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <FileText className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide">No Job Cards Found</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
            No service records match your current filter or search criteria. Try clearing filters or register a new job card.
          </p>
        </div>
      )}

      {/* TABLE VIEW */}
      {viewMode === 'table' && filteredCards.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/70 border-b border-slate-200 text-slate-400 font-bold uppercase tracking-widest text-[10px]">
                <tr>
                  <th className="py-3 px-4">Job Card #</th>
                  <th className="py-3 px-4">Customer & Location</th>
                  <th className="py-3 px-4">Engineers</th>
                  <th className="py-3 px-4">Complaint / Work</th>
                  <th className="py-3 px-4">Status & Workflow</th>
                  <th className="py-3 px-4">Dates</th>
                  <th className="py-3 px-4">Google Drive</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredCards.map((card) => {
                  const effectiveStatus = getEffectiveStatus(card);
                  const statusBadge = getStatusBadgeClasses(effectiveStatus);
                  const modeBadge = getModeBadgeClasses(card.mode);
                  const hasScan = card.mode === 'HYBRID_HARD_COPY' && !!card.hardCopyFile;

                  return (
                    <tr
                      key={card.id}
                      onClick={() => onSelectJobCard(card)}
                      className="hover:bg-slate-50/80 transition cursor-pointer group"
                    >
                      {/* Job Card # */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-indigo-600 text-sm">
                            {card.jobCardNumber}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono">
                          Seq #{String(card.sequenceNumber).padStart(6, '0')}
                        </span>
                      </td>

                      {/* Customer */}
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-800 line-clamp-1">
                          {card.customerName}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <User className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>{card.contactPerson || 'N/A'}</span>
                        </div>
                      </td>

                      {/* Engineers */}
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap items-center gap-1 max-w-[200px]">
                          {card.assignedEngineers && card.assignedEngineers.length > 0 ? (
                            card.assignedEngineers.map((eng) => (
                              <span
                                key={eng.id}
                                className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-medium border border-slate-200"
                              >
                                {eng.name}
                              </span>
                            ))
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">Unassigned</span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => openReassignModal(e, card)}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 cursor-pointer transition"
                            title="Change Assigned Field Engineers"
                          >
                            <Edit3 className="w-2.5 h-2.5" />
                            <span>Change</span>
                          </button>
                        </div>
                      </td>

                      {/* Complaint & Work summary */}
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="line-clamp-1 font-medium text-slate-800 text-[11px]">
                          {card.complaintNature}
                        </div>
                        {card.statusSummary ? (
                          <div className="text-[10px] text-slate-500 line-clamp-1 mt-0.5 italic">
                            {card.statusSummary}
                          </div>
                        ) : (
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {card.workDoneSteps?.length || 0} steps logged
                          </div>
                        )}
                      </td>

                      {/* Status & Workflow Mode */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex flex-col gap-1 items-start">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide uppercase border ${statusBadge.bg} ${statusBadge.text} ${statusBadge.border}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`} />
                            {getStatusLabel(effectiveStatus)}
                          </span>
                          
                          <div className="flex items-center gap-1">
                            <span
                              className={`text-[9px] px-1.5 py-0.2 rounded font-bold uppercase tracking-wider border ${modeBadge.bg} ${modeBadge.text} ${modeBadge.border}`}
                            >
                              {card.mode === 'PURE_DIGITAL' ? 'Digital' : 'Hard-Copy'}
                            </span>
                            {hasScan && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onViewHardCopy(card);
                                }}
                                className="text-[9px] text-teal-700 bg-teal-50 border border-teal-200 hover:bg-teal-100 px-1.5 py-0.2 rounded font-bold uppercase tracking-wider inline-flex items-center gap-0.5 cursor-pointer"
                                title="View attached scanned hard-copy"
                              >
                                <Paperclip className="w-2.5 h-2.5" /> Scan Attached
                              </button>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Dates */}
                      <td className="py-3.5 px-4 whitespace-nowrap text-[11px] text-slate-600">
                        <div className="flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          <span>Logged: {formatDateString(card.loggedDate)}</span>
                        </div>
                        {card.completedDate && (
                          <div className="text-[10px] text-emerald-600 font-medium mt-0.5">
                            Completed: {formatDateString(card.completedDate)}
                          </div>
                        )}
                      </td>

                      {/* Google Drive Sync */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {card.googleDriveSync?.status === 'SYNCED' ? (
                            <div className="flex items-center gap-1 text-emerald-700 font-semibold text-[11px]" title={`Mapped to: ${card.googleDriveSync.path}`}>
                              <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
                              <span>Synced</span>
                            </div>
                          ) : (
                            <button
                              onClick={(e) => handleDriveSync(e, card)}
                              disabled={syncingId === card.id}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded border border-slate-200 cursor-pointer transition"
                              title="Sync to Google Drive"
                            >
                              <RefreshCw className={`w-2.5 h-2.5 text-slate-500 ${syncingId === card.id ? 'animate-spin' : ''}`} />
                              <span>Sync Drive</span>
                            </button>
                          )}
                        </div>
                        <div className="text-[9px] font-mono text-slate-400 truncate max-w-[120px] mt-0.5" title={card.googleDriveSync?.path}>
                          {card.googleDriveSync?.filename || `${card.jobCardNumber.replace(/\//g, '_')}.pdf`}
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          {/* Print Customer Copy */}
                          <button
                            onClick={() => onPrintJobCard(card, 'CUSTOMER_COPY')}
                            className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                            title="Print Customer Copy"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>

                          {/* Edit */}
                          <button
                            onClick={() => onEditJobCard(card)}
                            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                            title="Edit Job Card"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          {/* Delete */}
                          <button
                            onClick={() => {
                              if (window.confirm(`Are you sure you want to delete ${card.jobCardNumber}?`)) {
                                onDeleteJobCard(card.id);
                              }
                            }}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                            title="Delete Job Card"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* GRID VIEW */}
      {viewMode === 'grid' && filteredCards.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCards.map((card) => {
            const effectiveStatus = getEffectiveStatus(card);
            const statusBadge = getStatusBadgeClasses(effectiveStatus);
            const modeBadge = getModeBadgeClasses(card.mode);
            const hasScan = card.mode === 'HYBRID_HARD_COPY' && !!card.hardCopyFile;

            return (
              <div
                key={card.id}
                onClick={() => onSelectJobCard(card)}
                className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs hover:border-slate-300 transition cursor-pointer flex flex-col justify-between group"
              >
                <div>
                  {/* Top Bar with JC# & Status */}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="font-mono font-bold text-indigo-600 text-sm">
                      {card.jobCardNumber}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide uppercase border ${statusBadge.bg} ${statusBadge.text} ${statusBadge.border}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`} />
                      {getStatusLabel(effectiveStatus)}
                    </span>
                  </div>

                  {/* Customer Info */}
                  <h4 className="font-bold text-slate-800 text-sm line-clamp-1 mb-1">
                    {card.customerName}
                  </h4>
                  <p className="text-xs text-slate-500 line-clamp-1 mb-3">
                    Contact: {card.contactPerson} {card.contactPhone ? `(${card.contactPhone})` : ''}
                  </p>

                  {/* Nature of Complaint */}
                  <div className="bg-slate-50/70 rounded-lg p-3 border border-slate-100 mb-3">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
                      Complaint
                    </span>
                    <p className="text-xs text-slate-800 line-clamp-2 leading-relaxed font-sans">
                      {card.complaintNature}
                    </p>
                  </div>

                  {/* Engineers & Steps */}
                  <div className="space-y-1.5 mb-3 text-xs text-slate-600">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">Assigned:</span>
                      <div className="flex flex-wrap items-center gap-1 justify-end max-w-[75%]">
                        {card.assignedEngineers.map((e) => (
                          <span
                            key={e.id}
                            className="bg-slate-100 text-slate-700 text-[10px] px-1.5 py-0.5 rounded font-medium"
                          >
                            {e.name}
                          </span>
                        ))}
                        <button
                          type="button"
                          onClick={(e) => openReassignModal(e, card)}
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 cursor-pointer transition"
                          title="Change Assigned Field Engineers"
                        >
                          <Edit3 className="w-2.5 h-2.5" />
                          <span>Change</span>
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">Logged:</span>
                      <span className="font-medium text-slate-700 text-[11px]">
                        {formatDateString(card.loggedDate)} at {card.loggedTime || '09:00'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Card Footer with Workflow Badge & Action Buttons */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider border ${modeBadge.bg} ${modeBadge.text} ${modeBadge.border}`}
                    >
                      {card.mode === 'PURE_DIGITAL' ? 'Digital' : 'Hard-Copy'}
                    </span>
                    {hasScan && (
                      <span className="text-[9px] text-teal-700 bg-teal-50 border border-teal-200 px-1.5 py-0.5 rounded flex items-center gap-0.5 font-bold uppercase tracking-wider">
                        <Paperclip className="w-2.5 h-2.5" /> Scan
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => onPrintJobCard(card, 'CUSTOMER_COPY')}
                      className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                      title="Print Customer Copy"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onEditJobCard(card)}
                      className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                      title="Edit Job Card"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        if (window.confirm(`Delete ${card.jobCardNumber}?`)) {
                          onDeleteJobCard(card.id);
                        }
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {/* Reassign Field Engineers Modal */}
      {reassignCard && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => !isSavingEngineers && setReassignCard(null)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-lg w-full p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-indigo-600" />
                  <h3 className="text-sm font-bold text-slate-900">Change Assigned Field Engineers</h3>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  <span className="font-mono font-semibold text-slate-700">{reassignCard.jobCardNumber}</span>
                  {' • '}
                  <span>{reassignCard.customerName}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => !isSavingEngineers && setReassignCard(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Select Assigned Engineers (Multi-Select)
              </label>
              <div className="flex flex-wrap gap-2 p-3 bg-slate-50 border border-slate-200 rounded-lg max-h-60 overflow-y-auto">
                {(() => {
                  const merged = [...engineers];
                  for (const eng of draftEngineers) {
                    if (!merged.some((m) => isSameEngineer(m, eng))) {
                      merged.push(eng);
                    }
                  }
                  return merged.map((eng) => {
                    const isSelected = draftEngineers.some((e) => isSameEngineer(e, eng));
                    return (
                      <button
                        key={eng.id}
                        type="button"
                        onClick={() => toggleDraftEngineer(eng)}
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
                  });
                })()}
              </div>
              <p className="text-[11px] text-slate-400">
                Click an engineer to assign or remove them from this Job Card.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setReassignCard(null)}
                disabled={isSavingEngineers}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveReassignedEngineers}
                disabled={isSavingEngineers || draftEngineers.length === 0}
                className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition shadow-xs cursor-pointer disabled:opacity-50"
              >
                {isSavingEngineers ? 'Saving...' : 'Save Engineers'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
