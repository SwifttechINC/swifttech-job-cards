import React from 'react';
import sLogoImg from '../assets/s-only-logo.jpeg';
import { 
  FileText, 
  Plus, 
  HardDrive, 
  Database, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  FileSpreadsheet,
  Package,
  List,
  ExternalLink
} from 'lucide-react';
import { LifecycleStatus } from '../types/jobCard';

interface HeaderProps {
  statusCounts: Record<LifecycleStatus | 'TOTAL', number>;
  currentView: 'LIST' | 'FORM' | 'PRINT';
  onViewList: () => void;
  onNewJobCard: () => void;
  onOpenDriveExplorer: () => void;
  onOpenSchemaModal: () => void;
  currentFilterStatus: LifecycleStatus | 'ALL';
  onFilterByStatus: (status: LifecycleStatus | 'ALL') => void;
  isGoogleAuthorized?: boolean;
  googleUserEmail?: string | null;
  onConnectGoogleDrive?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  statusCounts,
  currentView,
  onViewList,
  onNewJobCard,
  onOpenDriveExplorer,
  onOpenSchemaModal,
  currentFilterStatus,
  onFilterByStatus,
  isGoogleAuthorized = false,
  googleUserEmail,
  onConnectGoogleDrive,
}) => {
  return (
    <header className="bg-white text-slate-900 border-b border-slate-200 shadow-xs">
      {/* Top Banner / Corporate Header */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div 
            onClick={onViewList}
            className="flex items-center gap-3.5 cursor-pointer group"
            title="Click to view all Job Cards"
          >
            <div className="h-10 w-10 p-1 rounded-xl bg-white border border-slate-200 shadow-2xs flex items-center justify-center shrink-0 group-hover:border-slate-300 transition overflow-hidden">
              <img src={sLogoImg} alt="SWIFTTECH" className="h-full w-full object-contain" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl font-bold tracking-tight text-slate-800 uppercase font-sans">
                  Job Card – Field Services
                </h1>
                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-200">
                  Enterprise v2.6
                </span>
              </div>
              <p className="text-[10px] text-slate-500 uppercase tracking-widest leading-tight mt-1">
                No.27, Somathalagala Mawatha, Gangodawila, Nugegoda | Tel: 0112866836
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Google Drive Status / Connect Button */}
            {isGoogleAuthorized ? (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-lg text-xs font-semibold">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Drive Connected</span>
                <a
                  href="https://drive.google.com/drive/folders/1-WBRSj25e8EQlPZ_yyOpFRxwL5Jy4YqK"
                  target="_blank"
                  rel="noreferrer"
                  className="text-emerald-700 hover:text-emerald-950 underline inline-flex items-center gap-0.5 ml-1"
                  title="Open connected Google Drive folder 1-WBRSj25e8EQlPZ_yyOpFRxwL5Jy4YqK"
                >
                  Folder <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            ) : (
              <button
                id="btn-connect-google-drive"
                onClick={onConnectGoogleDrive}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg border border-emerald-700 transition shadow-xs cursor-pointer"
                title="Connect Google Drive to save attachments into folder 1-WBRSj25e8EQlPZ_yyOpFRxwL5Jy4YqK"
              >
                <HardDrive className="w-4 h-4" />
                <span>Connect Google Drive</span>
              </button>
            )}

            <button
              id="btn-open-drive-explorer"
              onClick={onOpenDriveExplorer}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 rounded-lg border border-slate-300 transition shadow-2xs cursor-pointer"
              title="View Google Drive storage sync mapping"
            >
              <HardDrive className="w-4 h-4 text-emerald-600" />
              <span>Drive Sync</span>
            </button>

            <button
              id="btn-open-supabase-schema"
              onClick={onOpenSchemaModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 rounded-lg border border-slate-300 transition shadow-2xs cursor-pointer"
              title="Inspect Supabase PostgreSQL schema and queries"
            >
              <Database className="w-4 h-4 text-indigo-600" />
              <span>Supabase SQL</span>
            </button>

            <button
              id="btn-view-all-cards"
              onClick={onViewList}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition shadow-2xs cursor-pointer ${
                currentView === 'LIST'
                  ? 'bg-slate-100 text-slate-900 border-slate-400 font-bold'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
              }`}
              title="View all existing Job Cards"
            >
              <List className="w-4 h-4 text-slate-600" />
              <span>Job Cards List</span>
            </button>

            <button
              id="btn-create-new-jobcard"
              onClick={onNewJobCard}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg transition shadow-sm cursor-pointer ${
                currentView === 'FORM'
                  ? 'bg-indigo-600 hover:bg-indigo-700 text-white ring-2 ring-indigo-300'
                  : 'bg-slate-800 hover:bg-slate-900 text-white'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>New Job Card</span>
            </button>
          </div>
        </div>

        {/* Status Metrics Strip */}
        <div className="mt-4 pt-3.5 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <button
            onClick={() => onFilterByStatus('ALL')}
            className={`p-2.5 rounded-lg text-left transition flex items-center justify-between border cursor-pointer ${
              currentFilterStatus === 'ALL'
                ? 'bg-slate-50 border-slate-900 ring-1 ring-slate-900 shadow-2xs'
                : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
            }`}
          >
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Total Cards</span>
            </div>
            <span className="text-sm font-mono font-bold text-slate-800">{statusCounts.TOTAL || 0}</span>
          </button>

          <button
            onClick={() => onFilterByStatus('IN_PROGRESS')}
            className={`p-2.5 rounded-lg text-left transition flex items-center justify-between border cursor-pointer ${
              currentFilterStatus === 'IN_PROGRESS'
                ? 'bg-blue-50/40 border-blue-500 ring-1 ring-blue-500 shadow-2xs'
                : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">In Progress</span>
            </div>
            <span className="text-sm font-mono font-bold text-blue-700">{statusCounts.IN_PROGRESS || 0}</span>
          </button>

          <button
            onClick={() => onFilterByStatus('PENDING_CUSTOMER_DOC')}
            className={`p-2.5 rounded-lg text-left transition flex items-center justify-between border cursor-pointer ${
              currentFilterStatus === 'PENDING_CUSTOMER_DOC'
                ? 'bg-amber-50/40 border-amber-500 ring-1 ring-amber-500 shadow-2xs'
                : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
            }`}
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Pending Doc</span>
            </div>
            <span className="text-sm font-mono font-bold text-amber-700">{statusCounts.PENDING_CUSTOMER_DOC || 0}</span>
          </button>

          <button
            onClick={() => onFilterByStatus('PENDING_CUSTOMER_APPROVAL')}
            className={`p-2.5 rounded-lg text-left transition flex items-center justify-between border cursor-pointer ${
              currentFilterStatus === 'PENDING_CUSTOMER_APPROVAL'
                ? 'bg-indigo-50/40 border-indigo-500 ring-1 ring-indigo-500 shadow-2xs'
                : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
            }`}
          >
            <div className="flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-indigo-500" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Pending Sign</span>
            </div>
            <span className="text-sm font-mono font-bold text-indigo-700">{statusCounts.PENDING_CUSTOMER_APPROVAL || 0}</span>
          </button>

          <button
            onClick={() => onFilterByStatus('PENDING_SPARE_PARTS')}
            className={`p-2.5 rounded-lg text-left transition flex items-center justify-between border cursor-pointer ${
              currentFilterStatus === 'PENDING_SPARE_PARTS'
                ? 'bg-rose-50/40 border-rose-500 ring-1 ring-rose-500 shadow-2xs'
                : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
            }`}
          >
            <div className="flex items-center gap-2">
              <Package className="w-3.5 h-3.5 text-rose-500" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Spare Parts</span>
            </div>
            <span className="text-sm font-mono font-bold text-rose-700">{statusCounts.PENDING_SPARE_PARTS || 0}</span>
          </button>

          <button
            onClick={() => onFilterByStatus('CLOSED')}
            className={`p-2.5 rounded-lg text-left transition flex items-center justify-between border cursor-pointer ${
              currentFilterStatus === 'CLOSED'
                ? 'bg-emerald-50/40 border-emerald-500 ring-1 ring-emerald-500 shadow-2xs'
                : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Completed</span>
            </div>
            <span className="text-sm font-mono font-bold text-emerald-700">{statusCounts.CLOSED || 0}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
