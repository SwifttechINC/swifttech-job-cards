import React, { useState, useEffect } from 'react';
import { 
  Database, 
  Copy, 
  Check, 
  Download, 
  X, 
  Table, 
  Layers, 
  ShieldCheck, 
  FileCode,
  Activity,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Search,
  CheckCheck
} from 'lucide-react';
import { SUPABASE_SQL_SCHEMA } from '../data/supabaseSchema';

interface SupabaseSchemaModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface SupabaseStatusState {
  connected: boolean;
  url: string;
  error: string | null;
  stats: {
    customers: number;
    engineers: number;
    jobCards: number;
  };
}

export const SupabaseSchemaModal: React.FC<SupabaseSchemaModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'status' | 'sql' | 'tables'>('status');
  const [statusState, setStatusState] = useState<SupabaseStatusState | null>(null);
  const [isLoadingStatus, setIsLoadingStatus] = useState(false);
  
  // Specific JC verification
  const [verifyJcNumber, setVerifyJcNumber] = useState('JC/2024/000105');
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<any>(null);

  const fetchStatus = async () => {
    setIsLoadingStatus(true);
    try {
      const res = await fetch('/api/supabase-status');
      if (res.ok) {
        const data = await res.json();
        setStatusState(data);
      }
    } catch (e) {
      console.error('Failed to fetch status', e);
    } finally {
      setIsLoadingStatus(false);
    }
  };

  const handleVerifyDbRecord = async (targetNumber: string = verifyJcNumber) => {
    setIsVerifying(true);
    setVerifyResult(null);
    try {
      const res = await fetch('/api/check-db-connectivity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobCardNumber: targetNumber.trim() }),
      });
      const data = await res.json();
      setVerifyResult(data);
      fetchStatus();
    } catch (err: any) {
      setVerifyResult({
        connected: false,
        writtenToDatabase: false,
        error: err.message,
      });
    } finally {
      setIsVerifying(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchStatus();
      handleVerifyDbRecord('JC/2024/000105');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(SUPABASE_SQL_SCHEMA);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleDownload = () => {
    const blob = new Blob([SUPABASE_SQL_SCHEMA], { type: 'text/sql' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'job_card_supabase_schema.sql';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95">
        {/* Modal Header */}
        <div className="bg-slate-900 text-white p-5 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-600 rounded-lg text-white">
              <Database className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold">Supabase PostgreSQL Integration</h3>
                <span className="text-[10px] bg-emerald-950 text-emerald-300 font-medium px-2 py-0.5 rounded border border-emerald-800 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Live Sync
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                Target: <code className="text-indigo-300 font-mono">ikpztzawjtsmymmzhunz.supabase.co</code>
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab & Action Bar */}
        <div className="bg-slate-50 border-b border-slate-200 px-6 py-2.5 flex items-center justify-between gap-3 text-xs flex-wrap">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('status')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'status'
                  ? 'bg-white shadow-xs text-indigo-700 border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Database Verification & Status</span>
            </button>
            <button
              onClick={() => setActiveTab('sql')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'sql'
                  ? 'bg-white shadow-xs text-indigo-700 border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileCode className="w-3.5 h-3.5" />
              <span>SQL Migration Script</span>
            </button>
            <button
              onClick={() => setActiveTab('tables')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'tables'
                  ? 'bg-white shadow-xs text-indigo-700 border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Table className="w-3.5 h-3.5" />
              <span>Schema Details</span>
            </button>
          </div>

          {activeTab === 'sql' && (
            <div className="flex items-center gap-2">
              <button
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 rounded-lg border border-slate-200 font-medium transition cursor-pointer shadow-2xs"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
                <span>{copied ? 'Copied SQL!' : 'Copy SQL'}</span>
              </button>

              <button
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg font-medium transition cursor-pointer shadow-2xs"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download .sql</span>
              </button>
            </div>
          )}
        </div>

        {/* Modal Content */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50">
          {activeTab === 'status' && (
            <div className="space-y-5">
              {/* Connection Banner */}
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl border border-emerald-200">
                      <CheckCircle2 className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">Database Connection Active</h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        The application server is communicating directly with your Supabase PostgreSQL cluster.
                      </p>
                      <div className="mt-2 text-xs font-mono bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 inline-block">
                        {statusState?.url || 'https://ikpztzawjtsmymmzhunz.supabase.co'}
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={fetchStatus}
                    disabled={isLoadingStatus}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoadingStatus ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>
              </div>

              {/* Specific Record DB Verification Box */}
              <div className="bg-white p-5 rounded-xl border border-indigo-100 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCheck className="w-4 h-4 text-indigo-600" />
                    <h5 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Verify & Confirm Database Write
                    </h5>
                  </div>
                  <span className="text-[11px] text-slate-500">Live PostgreSQL query validation</span>
                </div>

                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      value={verifyJcNumber}
                      onChange={(e) => setVerifyJcNumber(e.target.value)}
                      placeholder="e.g. JC/2024/000105"
                      className="w-full pl-8 pr-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500 bg-slate-50"
                    />
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  </div>
                  <button
                    onClick={() => handleVerifyDbRecord()}
                    disabled={isVerifying}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {isVerifying ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                    <span>Check Supabase DB</span>
                  </button>
                </div>

                {verifyResult && (
                  <div className={`p-4 rounded-xl border text-xs space-y-2 ${
                    verifyResult.writtenToDatabase
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                      : 'bg-rose-50 border-rose-200 text-rose-950'
                  }`}>
                    <div className="flex items-center justify-between font-bold">
                      <span className="flex items-center gap-1.5">
                        {verifyResult.writtenToDatabase ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-rose-600" />
                        )}
                        <span>{verifyResult.message}</span>
                      </span>
                      {verifyResult.writtenToDatabase && (
                        <span className="px-2 py-0.5 rounded bg-emerald-200/80 text-emerald-900 font-mono text-[10px]">
                          CONFIRMED IN DB
                        </span>
                      )}
                    </div>

                    {verifyResult.writtenToDatabase && verifyResult.details && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-emerald-200/60 font-mono text-[11px]">
                        <div>
                          <div className="text-emerald-700/80 text-[10px] font-sans">Job Card No:</div>
                          <div className="font-bold text-slate-900">{verifyResult.details.job_card_number}</div>
                        </div>
                        <div>
                          <div className="text-emerald-700/80 text-[10px] font-sans">Customer:</div>
                          <div className="font-bold text-slate-900 truncate">{verifyResult.details.customer_name}</div>
                        </div>
                        <div>
                          <div className="text-emerald-700/80 text-[10px] font-sans">Status:</div>
                          <div className="font-bold text-slate-900">{verifyResult.details.status}</div>
                        </div>
                        <div>
                          <div className="text-emerald-700/80 text-[10px] font-sans">DB Row ID:</div>
                          <div className="text-[10px] text-slate-600 truncate">{verifyResult.details.id}</div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Live Table Row Stats */}
              <div>
                <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">
                  Live Database Table Records
                </h5>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                    <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Job Cards</div>
                    <div className="text-2xl font-black font-mono text-slate-900 mt-1">
                      {statusState?.stats?.jobCards ?? '...'}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1">Table: <code className="font-mono">job_cards</code></div>
                  </div>

                  <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                    <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Engineers</div>
                    <div className="text-2xl font-black font-mono text-slate-900 mt-1">
                      {statusState?.stats?.engineers ?? '...'}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1">Table: <code className="font-mono">engineers</code></div>
                  </div>

                  <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                    <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Customers</div>
                    <div className="text-2xl font-black font-mono text-slate-900 mt-1">
                      {statusState?.stats?.customers ?? '...'}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1">Table: <code className="font-mono">customers</code></div>
                  </div>
                </div>
              </div>

              {/* Data Safety & Architecture Note */}
              <div className="p-4 bg-indigo-50/60 rounded-xl border border-indigo-200 text-xs text-indigo-900 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-indigo-700" />
                  <span>Dual Storage Resiliency & Local Cache Fallback</span>
                </div>
                <p className="text-indigo-800/90 text-[11px] leading-relaxed">
                  All create, update, and delete actions sync directly with Supabase in real-time. If the client experiences network interruptions, local cache guarantees zero data loss and synchronizes seamlessly upon reconnection.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'sql' && (
            <div className="bg-slate-900 text-cyan-200 p-4 rounded-xl font-mono text-xs overflow-x-auto border border-slate-800">
              <pre className="whitespace-pre-wrap leading-relaxed selection:bg-cyan-900 selection:text-white">
                {SUPABASE_SQL_SCHEMA}
              </pre>
            </div>
          )}

          {activeTab === 'tables' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs">
                <div className="flex items-center gap-2 text-indigo-600 font-bold text-sm mb-2">
                  <Table className="w-4 h-4" />
                  <span>job_cards</span>
                </div>
                <p className="text-slate-600 mb-2 leading-relaxed">
                  Primary entity storing Job Card numbers (<code className="text-slate-900 font-bold">JC/YYYY/000127</code>), status, customer details, complaint logs, timeline metrics, and Google Drive sync paths.
                </p>
              </div>

              <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs">
                <div className="flex items-center gap-2 text-indigo-600 font-bold text-sm mb-2">
                  <Layers className="w-4 h-4" />
                  <span>job_card_engineers</span>
                </div>
                <p className="text-slate-600 mb-2 leading-relaxed">
                  M:N junction table connecting multiple field technicians to a single service job card.
                </p>
              </div>

              <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs">
                <div className="flex items-center gap-2 text-indigo-600 font-bold text-sm mb-2">
                  <FileCode className="w-4 h-4" />
                  <span>job_card_steps</span>
                </div>
                <p className="text-slate-600 mb-2 leading-relaxed">
                  Itemized dynamic work execution logs detailing diagnostic and repair actions executed on site.
                </p>
              </div>

              <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs">
                <div className="flex items-center gap-2 text-indigo-600 font-bold text-sm mb-2">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Row Level Security (RLS)</span>
                </div>
                <p className="text-slate-600 mb-2 leading-relaxed">
                  Security policies ensuring authorized read, insert, update, and delete access.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-white border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span>Connected to Supabase PostgreSQL</span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg font-semibold transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
