import React, { useState, useEffect } from 'react';
import { 
  Printer, 
  ArrowLeft, 
  Layers,
  Paperclip, 
  Loader2, 
  Check, 
  FileCheck2, 
  HardDrive, 
  ExternalLink,
  FileText,
  Download,
  Maximize2
} from 'lucide-react';
import { JobCard, CopyViewIndicator } from '../types/jobCard';
import { downloadElementsAsPdf, downloadElementAsPdf, generateElementsPdfBlob } from '../lib/pdfExport';
import { uploadPdfToGoogleDrive, uploadFileToGoogleDrive, DEFAULT_DRIVE_FOLDER_ID } from '../lib/googleDriveService';
import { googleSignIn, getAccessToken } from '../lib/googleAuth';
import { getAttachmentBlob } from '../lib/syncJobCardDrive';
import { JobCardSheet } from './JobCardSheet';
import { 
  isPdfAttachment, 
  resolveAttachmentViewUrl, 
  triggerAttachmentDownload, 
  openAttachmentInNewTab 
} from '../lib/fileViewerHelper';

interface PrintableViewProps {
  card: JobCard;
  initialCopyType?: CopyViewIndicator;
  onBack: () => void;
  onSyncDrive?: () => void;
  onUpdateCardSync?: (updatedCard: JobCard) => void;
}

export const PrintableView: React.FC<PrintableViewProps> = ({
  card,
  initialCopyType = 'CUSTOMER_COPY',
  onBack,
  onSyncDrive,
  onUpdateCardSync,
}) => {
  const isHybrid = card.mode === 'HYBRID_HARD_COPY';
  const [copyType, setCopyType] = useState<CopyViewIndicator>(initialCopyType);
  const [showAttachmentScan, setShowAttachmentScan] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  
  // Google Drive state
  const [isUploadingToDrive, setIsUploadingToDrive] = useState(false);
  const [driveUploadSuccess, setDriveUploadSuccess] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);

  // Core function to upload document directly to Google Drive (scanned attachment if present, plus sheet)
  const handleSaveDigitalCopyToDrive = async (): Promise<{ success: boolean; webViewLink?: string }> => {
    setDriveError(null);
    setIsUploadingToDrive(true);
    try {
      // 1. Check if authenticated, if not prompt Google Sign-In with OAuth Drive scopes
      let token = await getAccessToken();
      if (!token) {
        const authRes = await googleSignIn();
        if (!authRes?.accessToken) {
          throw new Error('Google Drive authorization was cancelled or failed.');
        }
        token = authRes.accessToken;
      }

      const cleanJobNumber = card.jobCardNumber.replace(/[\/\\]/g, '_');
      let driveResult: { fileId: string; webViewLink?: string } | null = null;
      let finalPath = '';
      let finalFilename = '';
      let finalSize = 0;

      // If card has an attached hard-copy scan, upload the actual scanned attachment!
      if (card.hardCopyFile) {
        const attachment = await getAttachmentBlob(card);
        if (attachment) {
          driveResult = await uploadFileToGoogleDrive(
            attachment.blob,
            attachment.filename,
            attachment.mimeType,
            DEFAULT_DRIVE_FOLDER_ID,
            token
          );
          finalFilename = attachment.filename;
          finalPath = `Google Drive/JobCards/${card.year}/${card.month}/${finalFilename}`;
          finalSize = attachment.blob.size;
        }
      }

      // If no attachment or in addition, generate sheet PDF
      if (!driveResult) {
        const sheetElement = document.getElementById('official-job-card-sheet-page1') || document.getElementById('official-job-card-sheet');
        if (!sheetElement) {
          throw new Error('Could not find Job Card layout on screen to render PDF.');
        }
        finalFilename = `${cleanJobNumber}_Digital_Copy.pdf`;
        finalPath = `Google Drive/JobCards/${card.year}/${card.month}/${finalFilename}`;
        const pdfBlob = await generateElementsPdfBlob([sheetElement], {
          scale: 3,
          margin: 6,
        });
        driveResult = await uploadPdfToGoogleDrive(
          pdfBlob,
          finalFilename,
          DEFAULT_DRIVE_FOLDER_ID,
          token
        );
        finalSize = pdfBlob.size;
      }

      // Update card metadata
      const updatedSyncMeta = {
        ...card.googleDriveSync,
        path: finalPath,
        filename: finalFilename,
        status: 'SYNCED' as const,
        syncedAt: new Date().toISOString(),
        fileSizeBytes: finalSize,
        webViewLink: driveResult?.webViewLink || `https://drive.google.com/file/d/${driveResult?.fileId}/view`,
      };

      if (onUpdateCardSync) {
        onUpdateCardSync({
          ...card,
          googleDriveSync: updatedSyncMeta,
        });
      }

      setDriveUploadSuccess(true);
      setTimeout(() => setDriveUploadSuccess(false), 4000);
      return { success: true, webViewLink: driveResult?.webViewLink };
    } catch (err: any) {
      console.error('Failed to save to Google Drive:', err);
      setDriveError(err.message || 'Failed to upload to Google Drive');
      return { success: false };
    } finally {
      setIsUploadingToDrive(false);
    }
  };

  const handlePrintSheet = async () => {
    try {
      setIsGeneratingPdf(true);
      setDownloadSuccess(false);

      const cleanJobNumber = card.jobCardNumber.replace(/[\/\\]/g, '_');

      if (isHybrid) {
        // Hybrid Hard-Copy Path: export 2 pages
        // Page 1: Customer Copy, Page 2: Book Copy
        const page1 = document.getElementById('official-job-card-sheet-page1');
        const page2 = document.getElementById('official-job-card-sheet-page2');

        if (page1 && page2) {
          const filename = `${cleanJobNumber}_Hybrid_HardCopy.pdf`;
          await downloadElementsAsPdf([page1, page2], {
            filename,
            scale: 3,
            margin: 6,
          });
        } else if (page1) {
          await downloadElementAsPdf(page1, {
            filename: `${cleanJobNumber}_Customer_Copy.pdf`,
            scale: 3,
            margin: 6,
          });
        }
      } else {
        // Pure Digital Copy: export 1 page
        const sheetElement = document.getElementById('official-job-card-sheet-page1') || document.getElementById('official-job-card-sheet');
        if (sheetElement) {
          const copySuffix = copyType === 'CUSTOMER_COPY' ? 'Customer_Copy' : 'Office_Copy';
          const filename = `${cleanJobNumber}_${copySuffix}.pdf`;
          await downloadElementAsPdf(sheetElement, {
            filename,
            scale: 3,
            margin: 6,
          });
        } else {
          window.print();
        }
      }

      setDownloadSuccess(true);
      setTimeout(() => setDownloadSuccess(false), 3000);
    } catch (err) {
      console.error('Failed to export PDF:', err);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-20">
      {/* Screen Controls Header (Hidden in Print) */}
      <div className="print:hidden bg-slate-900 text-white p-4 rounded-xl shadow-md flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
            title="Back to management"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-tight">Print & Official Document View</span>
              <span className="font-mono text-xs bg-blue-600 px-2 py-0.5 rounded font-bold">
                {card.jobCardNumber}
              </span>
              {isHybrid ? (
                <span className="text-[11px] font-semibold bg-teal-900/80 text-teal-200 border border-teal-600/50 px-2 py-0.5 rounded flex items-center gap-1">
                  <FileCheck2 className="w-3 h-3" />
                  Hybrid Hard-Copy (2-Page A4)
                </span>
              ) : (
                <span className="text-[11px] font-semibold bg-indigo-900/80 text-indigo-200 border border-indigo-600/50 px-2 py-0.5 rounded">
                  Digital Copy (1-Page A4)
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              {isHybrid 
                ? 'Generates 2-Page PDF: Page 1 (Customer Copy) & Page 2 (Book Copy)' 
                : 'Formatted for standard A4 high-contrast print and Google Drive PDF export'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* If Digital Copy, show copy selector */}
          {!isHybrid && (
            <div className="flex items-center bg-slate-800 p-1 rounded-lg border border-slate-700 text-xs">
              <button
                onClick={() => setCopyType('CUSTOMER_COPY')}
                className={`px-3 py-1 rounded font-medium transition cursor-pointer ${
                  copyType === 'CUSTOMER_COPY'
                    ? 'bg-blue-600 text-white shadow-xs font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Customer Copy
              </button>
              <button
                onClick={() => setCopyType('OFFICE_COPY')}
                className={`px-3 py-1 rounded font-medium transition cursor-pointer ${
                  copyType === 'OFFICE_COPY'
                    ? 'bg-slate-700 text-white shadow-xs font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Office Copy
              </button>
            </div>
          )}

          {card.hardCopyFile && (
            <button
              onClick={() => setShowAttachmentScan(!showAttachmentScan)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-teal-800/80 hover:bg-teal-700 text-teal-200 rounded-lg border border-teal-600 transition cursor-pointer"
            >
              <Paperclip className="w-3.5 h-3.5" />
              <span>{showAttachmentScan ? 'Hide Scan' : 'View Scanned Attachment'}</span>
            </button>
          )}

          {/* Google Drive Status Indicator (if already synced) */}
          {card.googleDriveSync?.status === 'SYNCED' && (
            <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-emerald-300 bg-slate-800/80 border border-emerald-500/30 rounded-lg">
              <HardDrive className="w-3.5 h-3.5 text-emerald-400" />
              <span>Drive Synced</span>
              {card.googleDriveSync.webViewLink && (
                <a
                  href={card.googleDriveSync.webViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-400 hover:text-emerald-200 ml-0.5 underline inline-flex items-center gap-0.5"
                  title="Open folder in Google Drive"
                >
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}

          {/* Print / Download PDF */}
          <button
            onClick={handlePrintSheet}
            disabled={isGeneratingPdf}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold rounded-lg transition shadow-sm cursor-pointer ${
              downloadSuccess
                ? 'bg-emerald-600 text-white'
                : 'bg-white hover:bg-slate-100 text-slate-900 active:scale-95'
            } ${isGeneratingPdf ? 'opacity-75 cursor-wait' : ''}`}
            title="Download high-resolution official A4 PDF document"
          >
            {isGeneratingPdf ? (
              <>
                <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
                <span>Generating {isHybrid ? '2-Page ' : ''}PDF...</span>
              </>
            ) : downloadSuccess ? (
              <>
                <Check className="w-4 h-4 text-white" />
                <span>PDF Downloaded</span>
              </>
            ) : (
              <>
                <Printer className="w-4 h-4 text-blue-600" />
                <span>{isHybrid ? 'Print 2-Page PDF' : 'Print Sheet'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Google Drive Status & Folder Link Banner */}
      {(card.googleDriveSync?.status === 'SYNCED' || driveUploadSuccess || driveError) && (
        <div className={`print:hidden p-3 rounded-xl border flex items-center justify-between gap-3 text-xs ${
          driveError 
            ? 'bg-rose-50 border-rose-200 text-rose-800'
            : 'bg-emerald-50 border-emerald-200 text-emerald-900'
        }`}>
          <div className="flex items-center gap-2">
            <HardDrive className={`w-4 h-4 shrink-0 ${driveError ? 'text-rose-600' : 'text-emerald-600'}`} />
            {driveError ? (
              <span>Drive sync issue: {driveError}</span>
            ) : (
              <span>
                <strong>Digital PDF Copy Synced to Google Drive</strong>
                {card.googleDriveSync?.syncedAt && ` on ${new Date(card.googleDriveSync.syncedAt).toLocaleDateString()} at ${new Date(card.googleDriveSync.syncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                {' '}(Folder: <code className="bg-emerald-100/60 px-1 py-0.5 rounded text-[11px] font-mono">JobCards</code>)
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {card.googleDriveSync?.webViewLink && (
              <a
                href={card.googleDriveSync.webViewLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:text-emerald-950 underline underline-offset-2"
              >
                <span>Open File in Drive</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            <a
              href="https://drive.google.com/drive/folders/1-WBRSj25e8EQlPZ_yyOpFRxwL5Jy4YqK"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] text-emerald-700 hover:text-emerald-900"
            >
              <span>View Folder</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      )}

      {/* ATTACHED HARD-COPY PREVIEW (If toggled on screen) */}
      {showAttachmentScan && card.hardCopyFile && (
        <div className="print:hidden bg-white p-4 rounded-xl border border-teal-300 shadow-sm space-y-3">
          <div className="flex items-center justify-between text-xs font-bold text-teal-900 flex-wrap gap-2">
            <span className="flex items-center gap-1.5">
              {isPdfAttachment(card.hardCopyFile) ? (
                <FileText className="w-4 h-4 text-rose-600" />
              ) : (
                <Paperclip className="w-4 h-4 text-teal-600" />
              )}
              Attached Field Document: {card.hardCopyFile.name}
              <span className={`text-[10px] uppercase tracking-wider font-bold px-1.5 py-0.2 rounded ml-1 ${
                isPdfAttachment(card.hardCopyFile)
                  ? 'bg-rose-100 text-rose-800 border border-rose-300'
                  : 'bg-teal-100 text-teal-800 border border-teal-300'
              }`}>
                {isPdfAttachment(card.hardCopyFile) ? 'PDF Document' : 'Image Scan'}
              </span>
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openAttachmentInNewTab(card.hardCopyFile!)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded border border-slate-300 cursor-pointer transition"
              >
                <Maximize2 className="w-3 h-3 text-slate-500" />
                <span>Open in Tab</span>
              </button>
              <button
                type="button"
                onClick={() => triggerAttachmentDownload(card.hardCopyFile!)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 rounded border border-teal-200 cursor-pointer transition"
              >
                <Download className="w-3 h-3 text-teal-600" />
                <span>Download Attachment</span>
              </button>
            </div>
          </div>

          <div className="text-[11px] text-slate-500 flex items-center justify-between border-t border-slate-100 pt-2">
            <span>Synced to: {card.googleDriveSync?.path}</span>
            {card.googleDriveSync?.webViewLink && (
              <a
                href={card.googleDriveSync.webViewLink}
                target="_blank"
                rel="noopener noreferrer"
                className="text-teal-700 hover:text-teal-900 font-semibold inline-flex items-center gap-1 underline"
              >
                <span>View in Drive</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          {/* Embedded PDF or Image Display */}
          {(() => {
            const isPdf = isPdfAttachment(card.hardCopyFile);
            const { url } = resolveAttachmentViewUrl(card.hardCopyFile);

            if (isPdf && url) {
              return (
                <div className="w-full rounded-lg overflow-hidden border border-slate-300 bg-slate-100 shadow-inner">
                  <iframe
                    src={`${url}#toolbar=1&navpanes=0`}
                    title={`Job Card Field Scan - ${card.hardCopyFile.name}`}
                    className="w-full h-[550px] border-0 bg-white"
                  />
                  <div className="p-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
                    <span>Embedded PDF field sheet reader with zoom & scrolling controls.</span>
                    <button
                      type="button"
                      onClick={() => openAttachmentInNewTab(card.hardCopyFile!)}
                      className="text-teal-700 hover:text-teal-900 font-semibold underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      Open in separate window
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            }

            if (!isPdf && url) {
              return (
                <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-100 p-2 max-h-[600px] overflow-y-auto flex justify-center">
                  <img
                    src={url}
                    alt={card.hardCopyFile.name || "Scanned Job Card Hard Copy"}
                    className="max-w-full h-auto rounded shadow-sm"
                  />
                </div>
              );
            }

            return (
              <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-lg">
                Attachment stored at <code>{card.hardCopyFile.fileUrl || card.hardCopyFile.name}</code>
              </div>
            );
          })()}
        </div>
      )}

      {/* ========================================================================= */}
      {/* THE OFFICIAL JOB CARD PRINT DOCUMENT SHEET(S)                             */}
      {/* ========================================================================= */}
      {isHybrid ? (
        <div className="space-y-8">
          {/* PAGE 1: CUSTOMER COPY */}
          <div className="relative">
            <div className="print:hidden text-xs font-bold text-slate-500 mb-2 flex items-center justify-between px-2">
              <span className="uppercase tracking-wider">Page 1 of 2 – Customer Copy</span>
              <span className="text-[11px] text-slate-400 font-normal">Included in PDF Download</span>
            </div>
            <JobCardSheet 
              card={card}
              copyLabel="Customer Copy"
              id="official-job-card-sheet-page1"
            />
          </div>

          {/* PAGE 2: BOOK COPY */}
          <div className="relative print:break-before-page">
            <div className="print:hidden text-xs font-bold text-slate-500 mb-2 flex items-center justify-between px-2 pt-4 border-t border-slate-200">
              <span className="uppercase tracking-wider">Page 2 of 2 – Book Copy</span>
              <span className="text-[11px] text-slate-400 font-normal">Included in PDF Download</span>
            </div>
            <JobCardSheet 
              card={card}
              copyLabel="Book Copy"
              id="official-job-card-sheet-page2"
            />
          </div>
        </div>
      ) : (
        /* PURE DIGITAL: 1 PAGE */
        <JobCardSheet 
          card={card}
          copyLabel={copyType === 'CUSTOMER_COPY' ? 'Customer Copy' : 'Office Copy'}
          id="official-job-card-sheet-page1"
        />
      )}
    </div>
  );
};

