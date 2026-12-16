import React, { useState } from 'react';
import { 
  HardDrive, 
  Folder, 
  FileText, 
  CheckCircle2, 
  Clock, 
  RefreshCw, 
  ExternalLink, 
  X, 
  Download,
  Search,
  Check,
  FolderOpen
} from 'lucide-react';
import { JobCard } from '../types/jobCard';
import { formatFileSize, formatDrivePath } from '../lib/utils';

interface GoogleDriveExplorerModalProps {
  jobCards: JobCard[];
  isOpen: boolean;
  onClose: () => void;
  onSyncAll: () => Promise<void>;
  onSyncSingle: (card: JobCard) => Promise<void>;
}

export const GoogleDriveExplorerModal: React.FC<GoogleDriveExplorerModalProps> = ({
  jobCards,
  isOpen,
  onClose,
  onSyncAll,
  onSyncSingle,
}) => {
  const [selectedYear, setSelectedYear] = useState<string>('2026');
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');
  const [isSyncingAll, setIsSyncingAll] = useState(false);
  const [syncingCardId, setSyncingCardId] = useState<string | null>(null);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  if (!isOpen) return null;

  const syncedCount = jobCards.filter((c) => c.googleDriveSync?.status === 'SYNCED').length;
  const pendingCount = jobCards.length - syncedCount;

  // Filtered files
  const filteredFiles = jobCards.filter((card) => {
    if (selectedYear !== 'ALL' && String(card.year) !== selectedYear) return false;
    if (selectedMonth !== 'ALL' && card.month !== selectedMonth) return false;
    return true;
  });

  const handleSyncAll = async () => {
    setIsSyncingAll(true);
    try {
      await onSyncAll();
    } finally {
      setIsSyncingAll(false);
    }
  };

  const handleSyncCard = async (card: JobCard) => {
    setSyncingCardId(card.id);
    try {
      await onSyncSingle(card);
    } finally {
      setSyncingCardId(null);
    }
  };

  const copyToClipboard = (path: string) => {
    navigator.clipboard.writeText(path);
    setCopiedPath(path);
    setTimeout(() => setCopiedPath(null), 2000);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95">
        {/* Modal Header */}
        <div className="bg-slate-900 text-white p-5 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-600 rounded-lg text-white">
              <HardDrive className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold">Google Drive Storage Mapping</h3>
                <span className="text-[10px] bg-emerald-900/80 text-emerald-300 font-medium px-2 py-0.5 rounded border border-emerald-700">
                  Folder Structure Active
                </span>
              </div>
              <p className="text-xs text-slate-300 font-mono mt-0.5">
                Google Drive/JobCards/{'{YEAR}'}/{'{MONTH}'}/{'{JOB_CARD_NUMBER}'}.pdf
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sync Metric Bar */}
        <div className="bg-slate-50 border-b border-slate-200 px-6 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span className="font-semibold text-slate-800">{syncedCount}</span>
              <span className="text-slate-500">Synced to Drive</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-amber-500" />
              <span className="font-semibold text-slate-800">{pendingCount}</span>
              <span className="text-slate-500">Pending Sync</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleSyncAll}
              disabled={isSyncingAll || pendingCount === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingAll ? 'animate-spin' : ''}`} />
              <span>{isSyncingAll ? 'Synchronizing...' : 'Sync All Pending'}</span>
            </button>
          </div>
        </div>

        {/* Directory Explorer Filters */}
        <div className="p-4 bg-white border-b border-slate-100 flex items-center justify-between gap-3 text-xs flex-wrap">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="font-bold text-slate-700">Target Folder:</span>
            <span className="font-mono bg-slate-100 px-2 py-0.5 rounded text-slate-800 font-semibold">
              Google Drive / JobCards
            </span>
            <a
              href="https://drive.google.com/drive/folders/1-WBRSj25e8EQlPZ_yyOpFRxwL5Jy4YqK"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 transition"
              title="Open your connected Google Drive folder"
            >
              <span>Open in Google Drive</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded px-2.5 py-1 text-xs text-slate-700 font-medium cursor-pointer"
            >
              <option value="ALL">All Years</option>
              <option value="2026">2026</option>
              <option value="2025">2025</option>
            </select>

            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded px-2.5 py-1 text-xs text-slate-700 font-medium cursor-pointer"
            >
              <option value="ALL">All Months</option>
              <option value="08">Month 08 (August)</option>
              <option value="07">Month 07 (July)</option>
              <option value="06">Month 06 (June)</option>
            </select>
          </div>
        </div>

        {/* File Tree List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2 max-h-[420px]">
          {filteredFiles.length === 0 ? (
            <div className="text-center py-10 text-slate-400 text-xs">
              No files mapped under this folder path.
            </div>
          ) : (
            filteredFiles.map((card) => {
              const drivePath = card.googleDriveSync?.path || formatDrivePath(card.jobCardNumber, card.year, card.month);
              const isSynced = card.googleDriveSync?.status === 'SYNCED';
              const filename = card.googleDriveSync?.filename || `${card.jobCardNumber.replace(/\//g, '_')}.pdf`;

              return (
                <div
                  key={card.id}
                  className="p-3 bg-slate-50 hover:bg-slate-100/80 rounded-xl border border-slate-200 flex items-center justify-between gap-4 transition"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className={`p-2 rounded-lg shrink-0 ${isSynced ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-xs text-slate-900 truncate">
                          {filename}
                        </span>
                        <span className={`text-[10px] px-2 py-0.2 rounded-full font-semibold border ${
                          isSynced ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}>
                          {isSynced ? 'Synced' : 'Pending'}
                        </span>
                      </div>
                      
                      <div className="font-mono text-[11px] text-slate-500 truncate mt-0.5">
                        {drivePath}
                      </div>

                      <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-2">
                        <span>Customer: <strong className="text-slate-600">{card.customerName}</strong></span>
                        <span>•</span>
                        <span>Size: {formatFileSize(card.googleDriveSync?.fileSizeBytes || 245000)}</span>
                        {card.googleDriveSync?.syncedAt && (
                          <>
                            <span>•</span>
                            <span>Synced: {new Date(card.googleDriveSync.syncedAt).toLocaleDateString()}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => copyToClipboard(drivePath)}
                      className="px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded hover:bg-slate-50 transition cursor-pointer"
                      title="Copy mapped path"
                    >
                      {copiedPath === drivePath ? (
                        <span className="text-emerald-600 flex items-center gap-1">
                          <Check className="w-3 h-3" /> Copied
                        </span>
                      ) : (
                        'Copy Path'
                      )}
                    </button>

                    {!isSynced ? (
                      <button
                        onClick={() => handleSyncCard(card)}
                        disabled={syncingCardId === card.id}
                        className="px-2.5 py-1 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded transition cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                      >
                        <RefreshCw className={`w-3 h-3 ${syncingCardId === card.id ? 'animate-spin' : ''}`} />
                        <span>Sync</span>
                      </button>
                    ) : (
                      <a
                        href={card.googleDriveSync?.webViewLink || '#'}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded border border-emerald-200 transition inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Open Link</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span>
            Drive sync triggers automatically on <strong>Save & Print</strong> and <strong>Scan Ingestion</strong>.
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 font-semibold text-slate-700 hover:bg-slate-200 rounded-lg transition"
          >
            Close Explorer
          </button>
        </div>
      </div>
    </div>
  );
};
