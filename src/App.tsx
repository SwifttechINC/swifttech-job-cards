import React, { useState, useEffect, useMemo } from 'react';
import { Header } from './components/Header';
import { JobCardList } from './components/JobCardList';
import { JobCardForm } from './components/JobCardForm';
import { PrintableView } from './components/PrintableView';
import { GoogleDriveExplorerModal } from './components/GoogleDriveExplorerModal';
import { SupabaseSchemaModal } from './components/SupabaseSchemaModal';
import { HardCopyViewerModal } from './components/HardCopyViewerModal';
import { JobCard, Engineer, Customer, LifecycleStatus, CopyViewIndicator } from './types/jobCard';
import { api } from './lib/api';
import { getEffectiveStatus } from './lib/utils';
import { syncJobCardAndAttachmentToDrive } from './lib/syncJobCardDrive';
import { initAuth, googleSignIn, getAccessToken } from './lib/googleAuth';

type AppView = 'LIST' | 'FORM' | 'PRINT';

export default function App() {
  const [currentView, setCurrentView] = useState<AppView>('FORM');
  const [formInitialStage, setFormInitialStage] = useState<'INTAKE' | 'EXECUTION' | 'ALL'>('INTAKE');
  const [jobCards, setJobCards] = useState<JobCard[]>([]);
  const [engineers, setEngineers] = useState<Engineer[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCard, setSelectedCard] = useState<JobCard | null>(null);
  const [editingCard, setEditingCard] = useState<JobCard | null>(null);
  const [printCopyType, setPrintCopyType] = useState<CopyViewIndicator>('CUSTOMER_COPY');
  const [statusFilter, setStatusFilter] = useState<LifecycleStatus | 'ALL'>('ALL');

  // Google Drive Auth state
  const [isGoogleAuthorized, setIsGoogleAuthorized] = useState(false);
  const [googleUserEmail, setGoogleUserEmail] = useState<string | null>(null);

  // Modals
  const [isDriveExplorerOpen, setIsDriveExplorerOpen] = useState(false);
  const [isSchemaModalOpen, setIsSchemaModalOpen] = useState(false);
  const [hardCopyViewerCard, setHardCopyViewerCard] = useState<JobCard | null>(null);

  // Notification Banner
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'info' } | null>(null);

  const showNotification = (message: string, type: 'success' | 'info' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  // Google Auth Listener
  useEffect(() => {
    const unsubscribe = initAuth(
      (user) => {
        setIsGoogleAuthorized(true);
        setGoogleUserEmail(user.email || 'Connected');
      },
      () => {
        setIsGoogleAuthorized(false);
        setGoogleUserEmail(null);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleConnectGoogleDrive = async () => {
    try {
      const res = await googleSignIn();
      if (res?.accessToken) {
        setIsGoogleAuthorized(true);
        setGoogleUserEmail(res.user.email || 'Connected');
        showNotification('Google Drive connected! Attachments will save to folder 1-WBRSj25e8EQlPZ_yyOpFRxwL5Jy4YqK.');
      }
    } catch (err: any) {
      showNotification(err.message || 'Google Drive sign-in cancelled.', 'info');
    }
  };

  // Initial Load
  useEffect(() => {
    async function loadAllData() {
      try {
        const [cardsData, engsData, custsData] = await Promise.all([
          api.getJobCards(),
          api.getEngineers(),
          api.getCustomers(),
        ]);
        setJobCards(cardsData);
        setEngineers(engsData);
        setCustomers(custsData);
      } catch (err) {
        console.error('Failed to load initial data', err);
      }
    }
    loadAllData();
  }, []);

  // Status Metrics Count
  const statusCounts = useMemo(() => {
    const counts: Record<LifecycleStatus | 'TOTAL', number> = {
      TOTAL: jobCards.length,
      IN_PROGRESS: 0,
      PENDING_CUSTOMER_DOC: 0,
      PENDING_CUSTOMER_APPROVAL: 0,
      PENDING_SPARE_PARTS: 0,
      CLOSED: 0,
    };
    jobCards.forEach((c) => {
      const effectiveStatus = getEffectiveStatus(c);
      if (counts[effectiveStatus] !== undefined) {
        counts[effectiveStatus]++;
      }
    });
    return counts;
  }, [jobCards]);

  // Actions
  const refreshCustomers = () => {
    api.getCustomers().then(setCustomers).catch(() => {});
  };

  const refreshEngineers = () => {
    api.getEngineers().then(setEngineers).catch(() => {});
  };

  const handleNewJobCard = () => {
    setEditingCard(null);
    setFormInitialStage('INTAKE');
    setCurrentView('FORM');
    refreshCustomers();
    refreshEngineers();
  };

  const handleEditJobCard = (card: JobCard, stage: 'INTAKE' | 'EXECUTION' | 'ALL' = 'EXECUTION') => {
    setEditingCard(card);
    setFormInitialStage(stage);
    setCurrentView('FORM');
    refreshCustomers();
    refreshEngineers();
  };

  const handleSelectJobCard = (card: JobCard) => {
    setSelectedCard(card);
    setPrintCopyType('CUSTOMER_COPY');
    setCurrentView('PRINT');
  };

  const handlePrintJobCard = (card: JobCard, copyType: CopyViewIndicator = 'CUSTOMER_COPY') => {
    setSelectedCard(card);
    setPrintCopyType(copyType);
    setCurrentView('PRINT');
  };

  const handleSaveJobCard = async (
    payload: Partial<JobCard>,
    andPrint: boolean = false,
    copyType: CopyViewIndicator = 'CUSTOMER_COPY'
  ) => {
    let savedCard: JobCard;
    if (editingCard?.id) {
      savedCard = await api.updateJobCard(editingCard.id, payload);
      setJobCards((prev) => prev.map((c) => (c.id === savedCard.id ? savedCard : c)));
      showNotification(`Job Card ${savedCard.jobCardNumber} updated successfully.`);
    } else {
      savedCard = await api.createJobCard(payload);
      setJobCards((prev) => [savedCard, ...prev]);
      showNotification(`Job Card ${savedCard.jobCardNumber} created successfully.`);
    }

    // Immediately update customers state and refresh from server so Quick Load Saved Client reflects new clients
    if (savedCard.customerName?.trim()) {
      setCustomers((prev) => {
        const cleanName = savedCard.customerName.trim();
        const normName = cleanName.toLowerCase();
        const existingIdx = prev.findIndex(
          (c) => c.name.trim().toLowerCase() === normName || (savedCard.customerId && savedCard.customerId !== 'cust-custom' && c.id === savedCard.customerId)
        );
        const nextCustomer: Customer = {
          id: savedCard.customerId && savedCard.customerId !== 'cust-custom' ? savedCard.customerId : `STCUS-${Date.now()}`,
          name: cleanName,
          address: savedCard.customerAddress || '',
          contactPerson: savedCard.contactPerson || '',
          contactPhone: savedCard.contactPhone || '',
          contactEmail: savedCard.contactEmail || '',
        };
        const updatedList =
          existingIdx !== -1
            ? prev.map((c, idx) => (idx === existingIdx ? { ...c, ...nextCustomer } : c))
            : [...prev, nextCustomer];
        return updatedList.sort((a, b) => a.name.localeCompare(b.name));
      });
    }
    refreshCustomers();

    // Auto-sync attachment to Google Drive if hard-copy file exists
    if (savedCard.hardCopyFile) {
      showNotification(`Uploading attachment to Google Drive folder 1-WBRSj25e8EQlPZ_yyOpFRxwL5Jy4YqK...`);
      try {
        const syncRes = await syncJobCardAndAttachmentToDrive(savedCard, { interactiveAuth: true });
        if (syncRes.success && syncRes.updatedCard) {
          savedCard = syncRes.updatedCard;
          setJobCards((prev) =>
            prev.map((c) => (c.id === syncRes.updatedCard!.id ? syncRes.updatedCard! : c))
          );
          if (syncRes.uploadedToDrive) {
            showNotification(`Attachment successfully saved in Google Drive folder!`);
          }
        } else if (syncRes.error) {
          showNotification(`Drive upload: ${syncRes.error}`, 'info');
        }
      } catch (err: any) {
        console.warn('Drive sync error:', err);
      }
    }

    if (andPrint) {
      setSelectedCard(savedCard);
      setPrintCopyType(copyType);
      setCurrentView('PRINT');
      setTimeout(() => {
        window.print();
      }, 300);
    } else {
      setCurrentView('LIST');
    }
  };

  const handleDeleteJobCard = async (id: string) => {
    await api.deleteJobCard(id);
    setJobCards((prev) => prev.filter((c) => c.id !== id));
    showNotification('Job Card record removed.', 'info');
  };

  const handleSyncDrive = async (card: JobCard) => {
    const result = await syncJobCardAndAttachmentToDrive(card, { interactiveAuth: true });
    if (result.success) {
      const updated = result.updatedCard;
      if (updated) {
        setJobCards((prev) =>
          prev.map((c) => (c.id === updated.id ? updated : c))
        );
      }
      if (result.uploadedToDrive) {
        showNotification(`Attachment uploaded and saved to Google Drive folder 1-WBRSj25e8EQlPZ_yyOpFRxwL5Jy4YqK!`);
      } else {
        showNotification(`Synchronized to ${card.googleDriveSync?.path || 'Google Drive'}`);
      }
    } else {
      showNotification(result.error || 'Drive sync encountered an issue.', 'info');
    }
  };

  const handleSyncAllDrive = async () => {
    let syncedCount = 0;
    for (const card of jobCards) {
      if (card.googleDriveSync?.status !== 'SYNCED') {
        const res = await syncJobCardAndAttachmentToDrive(card, { interactiveAuth: false });
        if (res.success && res.updatedCard) {
          syncedCount++;
          setJobCards((prev) =>
            prev.map((c) => (c.id === res.updatedCard!.id ? res.updatedCard! : c))
          );
        }
      }
    }
    showNotification(`Synchronized ${syncedCount} Job Cards to Google Drive.`);
  };

  const handleAddNewEngineer = async (eng: Omit<Engineer, 'id'>) => {
    const created = await api.addEngineer(eng);
    setEngineers((prev) => [...prev, created]);
    showNotification(`Engineer ${created.name} (${created.code}) registered.`);
    return created;
  };

  const handleUpdateAssignedEngineers = async (card: JobCard, newEngineers: Engineer[]) => {
    const updatedCard = await api.updateJobCard(card.id, {
      assignedEngineers: newEngineers,
    });
    setJobCards((prev) => prev.map((c) => (c.id === updatedCard.id ? updatedCard : c)));
    if (selectedCard?.id === updatedCard.id) {
      setSelectedCard(updatedCard);
    }
    if (editingCard?.id === updatedCard.id) {
      setEditingCard(updatedCard);
    }
    showNotification(`Assigned engineers updated for ${updatedCard.jobCardNumber}.`);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans flex flex-col antialiased selection:bg-slate-800 selection:text-white">
      {/* Toast Notification */}
      {notification && (
        <div className="fixed top-4 right-4 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-xl border border-slate-700 flex items-center gap-2 animate-in fade-in slide-in-from-top-4">
          <span className={`w-2 h-2 rounded-full ${notification.type === 'success' ? 'bg-emerald-400' : 'bg-indigo-400'}`} />
          <span className="font-medium">{notification.message}</span>
        </div>
      )}

      {/* Main Header (Hidden during browser print) */}
      <div className="print:hidden">
        <Header
          statusCounts={statusCounts}
          currentView={currentView}
          onViewList={() => {
            setStatusFilter('ALL');
            setCurrentView('LIST');
          }}
          onNewJobCard={handleNewJobCard}
          onOpenDriveExplorer={() => setIsDriveExplorerOpen(true)}
          onOpenSchemaModal={() => setIsSchemaModalOpen(true)}
          currentFilterStatus={statusFilter}
          onFilterByStatus={(status) => {
            setStatusFilter(status);
            setCurrentView('LIST');
          }}
          isGoogleAuthorized={isGoogleAuthorized}
          googleUserEmail={googleUserEmail}
          onConnectGoogleDrive={handleConnectGoogleDrive}
        />
      </div>

      {/* Content Canvas */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 print:p-0 print:m-0 print:max-w-none">
        {currentView === 'LIST' && (
          <JobCardList
            jobCards={jobCards}
            engineers={engineers}
            onSelectJobCard={handleSelectJobCard}
            onEditJobCard={handleEditJobCard}
            onUpdateAssignedEngineers={handleUpdateAssignedEngineers}
            onPrintJobCard={handlePrintJobCard}
            onDeleteJobCard={handleDeleteJobCard}
            onSyncDrive={handleSyncDrive}
            onViewHardCopy={(card) => setHardCopyViewerCard(card)}
            currentStatusFilter={statusFilter}
            onChangeStatusFilter={setStatusFilter}
          />
        )}

        {currentView === 'FORM' && (
          <JobCardForm
            key={editingCard?.id || 'new-job-card'}
            initialCard={editingCard}
            initialStage={formInitialStage}
            engineers={engineers}
            customers={customers}
            onSave={handleSaveJobCard}
            onCancel={() => setCurrentView('LIST')}
            onAddNewEngineer={handleAddNewEngineer}
          />
        )}

        {currentView === 'PRINT' && selectedCard && (
          <PrintableView
            card={selectedCard}
            initialCopyType={printCopyType}
            onBack={() => setCurrentView('LIST')}
            onSyncDrive={() => handleSyncDrive(selectedCard)}
            onUpdateCardSync={(updatedCard) => {
              setSelectedCard(updatedCard);
              setJobCards((prev) => prev.map((c) => (c.id === updatedCard.id ? updatedCard : c)));
            }}
          />
        )}
      </main>

      {/* Footer (Hidden during browser print) */}
      <footer className="bg-white border-t border-slate-200 py-4 text-center text-xs text-slate-500 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          © 2026 Charitha Wickramarachchi Swifttech INC. All rights reserved. | Developed by Charitha Wickramarachchi
        </div>
      </footer>

      {/* Modals */}
      <GoogleDriveExplorerModal
        jobCards={jobCards}
        isOpen={isDriveExplorerOpen}
        onClose={() => setIsDriveExplorerOpen(false)}
        onSyncAll={handleSyncAllDrive}
        onSyncSingle={handleSyncDrive}
      />

      <SupabaseSchemaModal
        isOpen={isSchemaModalOpen}
        onClose={() => setIsSchemaModalOpen(false)}
      />

      <HardCopyViewerModal
        card={hardCopyViewerCard}
        isOpen={!!hardCopyViewerCard}
        onClose={() => setHardCopyViewerCard(null)}
        onSyncDrive={async (card) => {
          await handleSyncDrive(card);
          // Refresh hardCopyViewerCard with updated data
          setHardCopyViewerCard((prev) => {
            if (!prev) return null;
            const updated = jobCards.find((c) => c.id === prev.id);
            return updated || prev;
          });
        }}
      />
    </div>
  );
}
