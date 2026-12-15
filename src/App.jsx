import React, { useCallback, useEffect, useState } from 'react';
import { ClipboardCheck, ShieldCheck, Users } from 'lucide-react';
import { api } from './api/client.js';
import { CsvImportModal } from './components/CsvImportModal.jsx';
import { DocumentChecklist } from './components/DocumentChecklist.jsx';
import { DocumentReviewQueue } from './components/DocumentReviewQueue.jsx';
import { SupplierFormModal } from './components/SupplierFormModal.jsx';
import { SupplierList } from './components/SupplierList.jsx';
import { SupplierProfile } from './components/SupplierProfile.jsx';

const DEMO_USERS = [
  { id: 'u-officer-1', role: 'COMPLIANCE_OFFICER', name: 'Priya Verma (Compliance Officer)' },
  { id: 'u-staff-1', role: 'PROCUREMENT_STAFF', name: 'Alex Mercer (Procurement Staff)' },
  { id: 'u-auditor-1', role: 'AUDITOR', name: 'Samira Rao (Read-Only Auditor)' },
];

export function App() {
  const [currentUser, setCurrentUser] = useState(DEMO_USERS[0]);
  const [view, setView] = useState('list'); // 'list' | 'profile' | 'documents' | 'reviews'
  const [suppliers, setSuppliers] = useState([]);
  const [loadingSuppliers, setLoadingSuppliers] = useState(true);
  const [filters, setFilters] = useState({
    q: '',
    category: 'ALL',
    location: '',
    complianceStatus: 'ALL',
    active: 'true',
  });

  const [selectedSupplier, setSelectedSupplier] = useState(null);
  const [docData, setDocData] = useState({ documents: [], summary: null });
  const [documentTypes, setDocumentTypes] = useState([]);

  const [reviewQueue, setReviewQueue] = useState([]);
  const [loadingQueue, setLoadingQueue] = useState(false);
  const [queueFilter, setQueueFilter] = useState('ALL');

  const [formModalState, setFormModalState] = useState({ open: false, supplier: null });
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [globalError, setGlobalError] = useState('');

  const canWrite = ['ADMIN', 'COMPLIANCE_OFFICER', 'PROCUREMENT_STAFF'].includes(currentUser.role);
  const canArchive = ['ADMIN', 'COMPLIANCE_OFFICER', 'PROCUREMENT_STAFF'].includes(currentUser.role);
  const canReview = ['ADMIN', 'COMPLIANCE_OFFICER'].includes(currentUser.role);
  const canUpload = ['ADMIN', 'COMPLIANCE_OFFICER', 'PROCUREMENT_STAFF', 'SUPPLIER'].includes(
    currentUser.role
  );

  const loadSuppliers = useCallback(async () => {
    setLoadingSuppliers(true);
    setGlobalError('');
    try {
      const data = await api.listSuppliers(filters, currentUser);
      setSuppliers(data.suppliers);
    } catch (err) {
      setGlobalError(err.message);
    } finally {
      setLoadingSuppliers(false);
    }
  }, [filters, currentUser]);

  const loadSupplierDetail = useCallback(
    async (supplierId) => {
      try {
        const [supRes, docsRes] = await Promise.all([
          api.getSupplier(supplierId, currentUser),
          api.listSupplierDocuments(supplierId, currentUser),
        ]);
        setSelectedSupplier(supRes.supplier);
        setDocData(docsRes);
      } catch (err) {
        setGlobalError(err.message);
      }
    },
    [currentUser]
  );

  const loadReviewQueue = useCallback(async () => {
    setLoadingQueue(true);
    try {
      const res = await api.listReviewQueue(queueFilter, currentUser);
      setReviewQueue(res.documents);
    } catch (err) {
      setGlobalError(err.message);
    } finally {
      setLoadingQueue(false);
    }
  }, [queueFilter, currentUser]);

  useEffect(() => {
    api
      .getDocumentTypes(currentUser)
      .then((res) => setDocumentTypes(res.documentTypes))
      .catch(() => {});
  }, [currentUser]);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  useEffect(() => {
    if (view === 'reviews') {
      loadReviewQueue();
    }
  }, [view, loadReviewQueue]);

  async function handleSaveSupplier(payload, editId) {
    if (editId) {
      await api.updateSupplier(editId, payload, currentUser);
      if (selectedSupplier?.id === editId) {
        await loadSupplierDetail(editId);
      }
    } else {
      await api.createSupplier(payload, currentUser);
    }
    await loadSuppliers();
  }

  async function handleArchiveToggle(supplierId, nextActive) {
    await api.archiveSupplier(supplierId, nextActive, currentUser);
    await loadSupplierDetail(supplierId);
    await loadSuppliers();
  }

  async function handleUploadDocument(supplierId, formData) {
    await api.uploadSupplierDocument(supplierId, formData, currentUser);
    await loadSupplierDetail(supplierId);
    await loadSuppliers();
  }

  async function handleReviewSubmit(docId, payload) {
    await api.reviewDocument(docId, payload, currentUser);
    await loadReviewQueue();
    await loadSuppliers();
    if (selectedSupplier) {
      await loadSupplierDetail(selectedSupplier.id);
    }
  }

  async function handleViewPrivateFile(docId) {
    try {
      const objectUrl = await api.downloadPrivateDocument(docId, currentUser);
      window.open(objectUrl, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch (err) {
      setGlobalError(err.message || 'Unable to download private file');
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <ShieldCheck size={22} color="#60a5fa" />
          <span>SupplierGuard AI</span>
          <span className="brand-tag">Member 2 · Suppliers &amp; Verification</span>
        </div>

        <nav className="nav-tabs" aria-label="Main navigation">
          <button
            type="button"
            className={`nav-tab ${view !== 'reviews' ? 'active' : ''}`}
            onClick={() => setView('list')}
          >
            <Users size={16} /> Suppliers
          </button>
          <button
            type="button"
            className={`nav-tab ${view === 'reviews' ? 'active' : ''}`}
            onClick={() => setView('reviews')}
          >
            <ClipboardCheck size={16} /> Document Review Queue
          </button>
        </nav>

        <div className="auth-switcher">
          <label htmlFor="role-select">Role:</label>
          <select
            id="role-select"
            value={currentUser.id}
            onChange={(e) => {
              const found = DEMO_USERS.find((u) => u.id === e.target.value);
              if (found) setCurrentUser(found);
            }}
          >
            {DEMO_USERS.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </div>
      </header>

      <main className="main-container">
        {globalError && <div className="alert alert-danger">{globalError}</div>}

        {view === 'list' && (
          <SupplierList
            suppliers={suppliers}
            loading={loadingSuppliers}
            filters={filters}
            onFilterChange={setFilters}
            canWrite={canWrite}
            onCreateSupplier={() => setFormModalState({ open: true, supplier: null })}
            onEditSupplier={(supplier) => setFormModalState({ open: true, supplier })}
            onOpenImport={() => setImportModalOpen(true)}
            onSelectSupplier={async (id) => {
              await loadSupplierDetail(id);
              setView('profile');
            }}
            onOpenDocuments={async (id) => {
              await loadSupplierDetail(id);
              setView('documents');
            }}
          />
        )}

        {view === 'profile' && selectedSupplier && (
          <SupplierProfile
            supplier={selectedSupplier}
            canWrite={canWrite}
            canArchive={canArchive}
            onBack={() => setView('list')}
            onEdit={(s) => setFormModalState({ open: true, supplier: s })}
            onOpenDocuments={() => setView('documents')}
            onArchiveToggle={handleArchiveToggle}
          />
        )}

        {view === 'documents' && selectedSupplier && (
          <DocumentChecklist
            supplier={selectedSupplier}
            documents={docData.documents}
            summary={docData.summary}
            documentTypes={documentTypes}
            canUpload={canUpload}
            onBackToProfile={() => setView('profile')}
            onUploadDocument={handleUploadDocument}
            onViewPrivateFile={handleViewPrivateFile}
          />
        )}

        {view === 'reviews' && (
          <DocumentReviewQueue
            queue={reviewQueue}
            loading={loadingQueue}
            statusFilter={queueFilter}
            onStatusFilterChange={setQueueFilter}
            canReview={canReview}
            onReviewSubmit={handleReviewSubmit}
            onViewPrivateFile={handleViewPrivateFile}
            onOpenSupplier={async (id) => {
              await loadSupplierDetail(id);
              setView('profile');
            }}
          />
        )}
      </main>

      {formModalState.open && (
        <SupplierFormModal
          initialSupplier={formModalState.supplier}
          onClose={() => setFormModalState({ open: false, supplier: null })}
          onSave={handleSaveSupplier}
        />
      )}

      {importModalOpen && (
        <CsvImportModal
          onClose={() => setImportModalOpen(false)}
          onPreview={(csv) => api.importSuppliersCsv(csv, true, currentUser)}
          onCommit={async (csv) => {
            const res = await api.importSuppliersCsv(csv, false, currentUser);
            await loadSuppliers();
            return res;
          }}
        />
      )}
    </div>
  );
}

export default App;
