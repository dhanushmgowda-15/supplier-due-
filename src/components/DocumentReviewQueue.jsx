import React, { useState } from 'react';
import { CheckCircle2, Download, XCircle } from 'lucide-react';
import { StatusBadge } from './StatusBadge.jsx';

export function DocumentReviewQueue({
  queue,
  loading,
  statusFilter,
  onStatusFilterChange,
  canReview,
  onReviewSubmit,
  onViewPrivateFile,
  onOpenSupplier,
}) {
  const [remarksByDoc, setRemarksByDoc] = useState({});
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  async function handleAction(docId, nextStatus) {
    setError('');
    const remarks = (remarksByDoc[docId] || '').trim();
    if (nextStatus === 'Rejected' && !remarks) {
      setError('Please enter verification remarks explaining why the document is rejected.');
      return;
    }

    setBusyId(docId);
    try {
      await onReviewSubmit(docId, { status: nextStatus, remarks });
      setRemarksByDoc((prev) => ({ ...prev, [docId]: '' }));
    } catch (err) {
      setError(err.message || 'Review update failed');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Document Verification Queue</h1>
          <p className="page-subtitle">
            Review submitted, rejected, and expired supplier documents and record manual verification
            remarks.
          </p>
        </div>

        <select
          aria-label="Filter review queue status"
          className="select"
          style={{ width: 'auto', minWidth: 190 }}
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value)}
        >
          <option value="ALL">Pending, Expired &amp; Rejected</option>
          <option value="Submitted">Submitted Only</option>
          <option value="Expired">Expired Only</option>
          <option value="Rejected">Rejected Only</option>
          <option value="Verified">Verified History</option>
        </select>
      </div>

      {!canReview && (
        <div className="alert alert-warning">
          Read-only view: Only authorized Compliance Officers or Admins can verify or reject documents.
        </div>
      )}

      {error && <div className="alert alert-danger">{error}</div>}

      <div className="card">
        {loading ? (
          <p className="muted">Loading verification queue...</p>
        ) : queue.length === 0 ? (
          <div className="alert alert-success" style={{ marginBottom: 0 }}>
            No documents match the selected review filter.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Supplier</th>
                  <th>Document &amp; Reference</th>
                  <th>Dates &amp; Status</th>
                  <th>Verification Remarks &amp; Decision</th>
                </tr>
              </thead>
              <tbody>
                {queue.map((doc) => (
                  <tr key={doc.id}>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => onOpenSupplier(doc.supplierId)}
                      >
                        {doc.supplierName}
                      </button>
                      <div className="muted" style={{ marginTop: 4 }}>
                        <code>{doc.supplierRegistrationNumber}</code>
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{doc.title}</div>
                      <div className="muted">
                        Ref: {doc.referenceNumber || '—'} ·{' '}
                        {doc.originalFilename || 'Metadata only'}
                      </div>
                      {doc.hasFile && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ marginTop: 6 }}
                          onClick={() => onViewPrivateFile(doc.id)}
                        >
                          <Download size={13} /> Inspect Private File
                        </button>
                      )}
                    </td>
                    <td>
                      <StatusBadge status={doc.status} />
                      <div className="muted" style={{ marginTop: 4 }}>
                        Issue: {doc.issueDate || '—'}
                      </div>
                      <div className="muted">Expiry: {doc.expiryDate || '—'}</div>
                      {doc.expiringSoon && (
                        <span className="badge badge-expiring" style={{ marginTop: 4 }}>
                          Expiring in {doc.daysUntilExpiry}d
                        </span>
                      )}
                    </td>
                    <td style={{ minWidth: 280 }}>
                      {doc.remarks && (
                        <div className="muted" style={{ marginBottom: 6 }}>
                          Last remarks: <em>{doc.remarks}</em> ({doc.reviewedBy})
                        </div>
                      )}
                      {canReview && (
                        <>
                          <input
                            aria-label={`Remarks for ${doc.title}`}
                            className="input"
                            placeholder="Enter verification or rejection remarks..."
                            value={remarksByDoc[doc.id] ?? ''}
                            onChange={(e) =>
                              setRemarksByDoc((prev) => ({ ...prev, [doc.id]: e.target.value }))
                            }
                          />
                          <div className="actions-row" style={{ marginTop: 8 }}>
                            <button
                              type="button"
                              className="btn btn-sm btn-success"
                              disabled={busyId === doc.id || doc.isExpired}
                              onClick={() => handleAction(doc.id, 'Verified')}
                            >
                              <CheckCircle2 size={13} /> Verify
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              disabled={busyId === doc.id}
                              onClick={() => handleAction(doc.id, 'Rejected')}
                            >
                              <XCircle size={13} /> Reject
                            </button>
                          </div>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
