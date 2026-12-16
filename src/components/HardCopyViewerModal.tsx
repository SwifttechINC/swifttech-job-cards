import React, { useState, useEffect } from 'react';
import { 
  X, 
  Download, 
  Paperclip, 
  ExternalLink, 
  HardDrive, 
  CheckCircle2, 
  FileText, 
  Image as ImageIcon,
  Maximize2
} from 'lucide-react';
import { JobCard } from '../types/jobCard';
import { formatFileSize } from '../lib/utils';
import { 
  isPdfAttachment, 
  resolveAttachmentViewUrl, 
  triggerAttachmentDownload, 
  openAttachmentInNewTab 
} from '../lib/fileViewerHelper';

interface HardCopyViewerModalProps {
  card: JobCard | null;
  isOpen: boolean;
  onClose: () => void;
  onSyncDrive?: (card: JobCard) => Promise<void>;
}

export const HardCopyViewerModal: React.FC<HardCopyViewerModalProps> = ({
  card,
  isOpen,
  onClose,
  onSyncDrive,
}) => {
  if (!isOpen || !card || !card.hardCopyFile) return null;

  const file = card.hardCopyFile;
  const isPdf = isPdfAttachment(file);

  const [viewUrl, setViewUrl] = useState<string>('');
  const [revokeFn, setRevokeFn] = useState<(() => void) | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);

  useEffect(() => {
    const resolved = resolveAttachmentViewUrl(file);
    setViewUrl(resolved.url);
    setRevokeFn(() => resolved.revoke || null);

    return () => {
      if (resolved.revoke) {
        resolved.revoke();
      }
    };
  }, [file]);

  const handleDownload = () => {
    triggerAttachmentDownload(file, `${card.jobCardNumber.replace(/[\/\\]/g, '_')}_Attachment.${isPdf ? 'pdf' : 'png'}`);
  };

  const handleOpenNewTab = () => {
    openAttachmentInNewTab(file);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 z-50 animate-in fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-5xl w-full max-h-[95vh] flex flex-col overflow-hidden animate-in zoom-in-95">
        {/* Header */}
        <div className="bg-slate-900 text-white p-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-lg text-white ${isPdf ? 'bg-rose-600' : 'bg-teal-600'}`}>
              {isPdf ? <FileText className="w-5 h-5" /> : <Paperclip className="w-5 h-5" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold">Hard-Copy Scanned Field Sheet</h3>
                <span className="font-mono text-xs bg-slate-800 text-teal-300 border border-teal-500/30 px-2 py-0.5 rounded font-bold">
                  {card.jobCardNumber}
                </span>
                <span className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                  isPdf ? 'bg-rose-900/70 text-rose-200 border border-rose-700/50' : 'bg-teal-900/70 text-teal-200 border border-teal-700/50'
                }`}>
                  {isPdf ? 'PDF Document' : 'Image Scan'}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                {file.name} ({formatFileSize(file.size)}) • Customer: {card.customerName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleOpenNewTab}
              className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition inline-flex items-center gap-1 text-xs font-semibold px-2.5 cursor-pointer"
              title="Open attachment in a separate browser tab"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Open in Tab</span>
            </button>

            <button
              onClick={handleDownload}
              className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition inline-flex items-center gap-1 text-xs font-semibold px-2.5 cursor-pointer"
              title="Download original attachment file"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Download</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
              title="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sync & Location Strip */}
        <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-2 flex items-center justify-between text-xs text-emerald-900 flex-wrap gap-2">
          <div className="flex items-center gap-2 font-mono text-[11px]">
            <HardDrive className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Drive Archive: {card.googleDriveSync?.path || `Google Drive/JobCards/${card.jobCardNumber.replace(/[\/\\]/g, '_')}.pdf`}</span>
          </div>
          
          <div className="flex items-center gap-3">
            {card.googleDriveSync?.webViewLink && (
              <a
                href={card.googleDriveSync.webViewLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 hover:text-emerald-950 underline"
              >
                <span>Open in Drive</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {onSyncDrive && (
              <button
                onClick={async () => {
                  setIsSyncing(true);
                  setSyncFeedback(null);
                  try {
                    await onSyncDrive(card);
                    setSyncFeedback('Saved to Drive!');
                  } catch (e: any) {
                    setSyncFeedback('Sync failed');
                  } finally {
                    setIsSyncing(false);
                  }
                }}
                disabled={isSyncing}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded cursor-pointer transition disabled:opacity-50"
              >
                <HardDrive className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Uploading to Drive...' : 'Save to Google Drive'}</span>
              </button>
            )}
            {syncFeedback && (
              <span className="text-[11px] font-bold text-emerald-800">{syncFeedback}</span>
            )}
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
              <CheckCircle2 className="w-3.5 h-3.5" /> Softcopy Ingested
            </span>
          </div>
        </div>

        {/* Action Toolbar above Document */}
        <div className="bg-slate-100 border-b border-slate-200 px-4 py-2 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-slate-600">
            {isPdf ? (
              <span className="font-semibold flex items-center gap-1 text-slate-700">
                <FileText className="w-3.5 h-3.5 text-rose-600" />
                Interactive PDF Document Viewer
              </span>
            ) : (
              <span className="font-semibold flex items-center gap-1 text-slate-700">
                <ImageIcon className="w-3.5 h-3.5 text-teal-600" />
                Scanned Image Preview
              </span>
            )}
            <span className="text-slate-400">|</span>
            <span className="text-slate-500 font-mono text-[11px]">{file.name}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleOpenNewTab}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded font-medium text-xs transition cursor-pointer shadow-2xs"
            >
              <Maximize2 className="w-3 h-3 text-slate-500" />
              <span>Full Screen / New Tab</span>
            </button>
            <button
              onClick={handleDownload}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded font-medium text-xs transition cursor-pointer shadow-2xs"
            >
              <Download className="w-3 h-3 text-slate-500" />
              <span>Save File</span>
            </button>
          </div>
        </div>

        {/* Main Viewer Content Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-slate-200/60 flex flex-col items-center justify-center min-h-[500px]">
          {isPdf ? (
            /* PDF DOCUMENT EMBEDDED VIEWER */
            <div className="w-full h-full flex flex-col flex-1 min-h-[550px]">
              {viewUrl ? (
                <div className="w-full h-full flex-1 flex flex-col bg-white rounded-xl shadow-md border border-slate-300 overflow-hidden">
                  <iframe
                    src={`${viewUrl}#toolbar=1&navpanes=0`}
                    title={`Job Card PDF - ${file.name}`}
                    className="w-full h-[65vh] min-h-[520px] border-0"
                  />
                  <div className="p-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
                    <span>Displaying high-resolution signed field document.</span>
                    <button
                      onClick={handleOpenNewTab}
                      className="text-teal-700 hover:text-teal-900 font-semibold inline-flex items-center gap-1 underline cursor-pointer"
                    >
                      Trouble viewing embedded PDF? Click to open in separate tab
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-center p-12 bg-white rounded-xl shadow-sm border border-slate-200 w-full">
                  <FileText className="w-12 h-12 text-rose-500 mx-auto mb-3 animate-pulse" />
                  <p className="font-bold text-sm text-slate-800">Preparing PDF document...</p>
                </div>
              )}
            </div>
          ) : (
            /* IMAGE SCAN VIEWER */
            viewUrl ? (
              <div className="bg-white p-3 rounded-xl shadow-md border border-slate-300 max-h-[70vh] overflow-auto flex items-center justify-center">
                <img
                  src={viewUrl}
                  alt={file.name || "Scanned Job Card Hard Copy"}
                  className="max-w-full max-h-[62vh] object-contain rounded"
                />
              </div>
            ) : (
              <div className="text-center p-8 bg-white rounded-xl shadow-sm border border-slate-200">
                <Paperclip className="w-10 h-10 text-teal-600 mx-auto mb-2" />
                <p className="font-bold text-sm text-slate-800">{file.name}</p>
                <p className="text-xs text-slate-500 mt-1">
                  Stored at: <code>{file.fileUrl}</code>
                </p>
              </div>
            )
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span>Official audit copy archived in Google Drive workspace.</span>
          <div className="flex items-center gap-2">
            <button
              onClick={handleDownload}
              className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg font-semibold transition cursor-pointer"
            >
              Download File
            </button>
            <button
              onClick={onClose}
              className="px-4 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg font-semibold transition cursor-pointer"
            >
              Close Viewer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
