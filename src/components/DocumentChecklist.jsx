import React, { useState } from 'react';
import { ArrowLeft, Download, FileWarning, Plus, Upload } from 'lucide-react';
import { StatusBadge } from './StatusBadge.jsx';

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set(['application/pdf', 'image/jpeg', 'image/png']);

export function DocumentChecklist({
  supplier,
  documents,
  summary,
  documentTypes,
  canUpload,
  onBackToProfile,
  onUploadDocument,
  onViewPrivateFile,
}) {
  const [selectedDocId, setSelectedDocId] = useState('');
  const [docType, setDocType] = useState('GST_REGISTRATION');
  const [title, setTitle] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function selectChecklistItem(doc) {
    setSelectedDocId(doc.id);
    setDocType(doc.type);
    setTitle(doc.title);
    setReferenceNumber(doc.referenceNumber || '');
    setIssueDate(doc.issueDate || '');
    setExpiryDate(doc.expiryDate || '');
    setError('');
    setSuccess('');
  }

  function resetToAdditional() {
    setSelectedDocId('');
    setDocType('ISO_CERTIFICATION');
    setTitle('');
    setReferenceNumber('');
    setIssueDate('');
    setExpiryDate('');
    setFile(null);
    setError('');
    setSuccess('');
  }

  function handleFileSelect(e) {
    setError('');
    const chosen = e.target.files?.[0] || null;
    if (!chosen) {
      setFile(null);
      return;
    }
    if (!ALLOWED_MIME.has(chosen.type)) {
      setError('Unsupported file type. Only PDF, JPG, and PNG files are allowed.');
      setFile(null);
      e.target.value = '';
      return;
    }
    if (chosen.size > MAX_BYTES) {
      setError('File exceeds the 5 MB maximum upload limit.');
      setFile(null);
      e.target.value = '';
      return;
    }
    setFile(chosen);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (issueDate && expiryDate && expiryDate < issueDate) {
      setError('Expiry date cannot be earlier than issue date.');
      return;
    }
    if (!file && !referenceNumber.trim()) {
      setError('Please attach a PDF/JPG/PNG file or enter a registration/certificate reference number.');
      return;
    }

    const fd = new FormData();
    if (selectedDocId) fd.append('documentId', selectedDocId);
    fd.append('type', docType);
    if (title.trim()) fd.append('title', title.trim());
    if (referenceNumber.trim()) fd.append('referenceNumber', referenceNumber.trim());
    if (issueDate) fd.append('issueDate', issueDate);
    if (expiryDate) fd.append('expiryDate', expiryDate);
    if (file) fd.append('file', file);

    setSubmitting(true);
    try {
      await onUploadDocument(supplier.id, fd);
      setSuccess('Document submitted for manual verification.');
      setFile(null);
    } catch (err) {
      setError(err.message || 'Upload failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={onBackToProfile}
            style={{ marginBottom: '0.6rem' }}
          >
            <ArrowLeft size={14} /> Back to Supplier Profile
          </button>
          <h1 className="page-title">Document Checklist — {supplier.name}</h1>
          <p className="page-subtitle">
            Upload GST registration, business licences, and required certifications in private storage.
          </p>
        </div>
        {summary && <StatusBadge status={summary.complianceStatus} />}
      </div>

      {summary && summary.missingDocuments.length > 0 && (
        <div className="alert alert-warning">
          <strong>
            <FileWarning size={15} style={{ verticalAlign: 'text-bottom' }} /> Required Documents
            Still Missing ({summary.missingDocuments.length}):
          </strong>{' '}
          {summary.missingDocuments.map((d) => d.title).join(', ')}
        </div>
      )}

      <div className="card">
        <div className="modal-header">
          <h3 style={{ margin: 0 }}>Compliance Checklist</h3>
          {canUpload && supplier.active && (
            <button type="button" className="btn btn-sm" onClick={resetToAdditional}>
              <Plus size={14} /> Add Additional Certificate
            </button>
          )}
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Document</th>
                <th>Status</th>
                <th>Reference / Dates</th>
                <th>Review Remarks</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {documents.map((doc) => (
                <tr key={doc.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{doc.title}</div>
                    <div className="muted">
                      <code>{doc.type}</code> · {doc.mandatory ? 'Mandatory' : 'Optional'}
                    </div>
                  </td>
                  <td>
                    <StatusBadge status={doc.status} />
                    {doc.expiringSoon && (
                      <div style={{ marginTop: 4 }}>
                        <span className="badge badge-expiring">
                          Expiring in {doc.daysUntilExpiry}d
                        </span>
                      </div>
                    )}
                  </td>
                  <td>
                    <div>{doc.referenceNumber ? `Ref: ${doc.referenceNumber}` : 'No reference'}</div>
                    <div className="muted">
                      Issue: {doc.issueDate || '—'} · Expiry: {doc.expiryDate || '—'}
                    </div>
                  </td>
                  <td>
                    <div>{doc.remarks || '—'}</div>
                    {doc.reviewedBy && (
                      <div className="muted">
                        By {doc.reviewedBy} on {new Date(doc.reviewedAt).toLocaleDateString()}
                      </div>
                    )}
                  </td>
                  <td>
                    <div className="actions-row">
                      {doc.hasFile && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => onViewPrivateFile(doc.id)}
                        >
                          <Download size={13} /> View File
                        </button>
                      )}
                      {canUpload && supplier.active && (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => selectChecklistItem(doc)}
                        >
                          <Upload size={13} /> {doc.hasFile ? 'Replace' : 'Upload'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {canUpload && supplier.active && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>
            {selectedDocId ? `Upload / Update: ${title || docType}` : 'Add New Document or Certification'}
          </h3>

          {error && <div className="alert alert-danger">{error}</div>}
          {success && <div className="alert alert-success">{success}</div>}

          <form onSubmit={handleSubmit}>
            <div className="form-grid">
              <div className="form-field">
                <label htmlFor="doc-type">Document Type</label>
                <select
                  id="doc-type"
                  className="select"
                  value={docType}
                  disabled={Boolean(selectedDocId)}
                  onChange={(e) => {
                    const next = e.target.value;
                    setDocType(next);
                    const found = documentTypes.find((t) => t.type === next);
                    if (found) setTitle(found.label);
                  }}
                >
                  {documentTypes.map((t) => (
                    <option key={t.type} value={t.type}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="doc-title">Document Title</label>
                <input
                  id="doc-title"
                  className="input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. ISO 9001 Certification"
                />
              </div>

              <div className="form-field">
                <label htmlFor="doc-ref">Registration / Licence / Certificate Number</label>
                <input
                  id="doc-ref"
                  className="input"
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  placeholder="e.g. 27AABCA1234F1Z5"
                />
              </div>

              <div className="form-field">
                <label htmlFor="doc-issue">Issue Date</label>
                <input
                  id="doc-issue"
                  type="date"
                  className="input"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label htmlFor="doc-expiry">Expiry Date</label>
                <input
                  id="doc-expiry"
                  type="date"
                  className="input"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label htmlFor="doc-file">Private File Upload (PDF, JPG, PNG · max 5 MB)</label>
                <input
                  id="doc-file"
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  className="input"
                  onChange={handleFileSelect}
                />
              </div>
            </div>

            <div className="actions-row" style={{ marginTop: '1rem' }}>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                <Upload size={15} /> {submitting ? 'Uploading...' : 'Submit Document'}
              </button>
              {selectedDocId && (
                <button type="button" className="btn" onClick={resetToAdditional}>
                  Clear Selection
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
