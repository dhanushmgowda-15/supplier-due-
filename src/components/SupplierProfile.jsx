import React from 'react';
import { Archive, ArrowLeft, Edit3, FileCheck2, RotateCcw, ShieldAlert } from 'lucide-react';
import { StatusBadge } from './StatusBadge.jsx';

export function SupplierProfile({
  supplier,
  onBack,
  onEdit,
  onOpenDocuments,
  onArchiveToggle,
  canWrite,
  canArchive,
}) {
  if (!supplier) return null;
  const summary = supplier.complianceSummary;

  return (
    <div>
      <div className="page-header">
        <div>
          <button type="button" className="btn btn-sm" onClick={onBack} style={{ marginBottom: '0.6rem' }}>
            <ArrowLeft size={14} /> Back to Suppliers
          </button>
          <h1 className="page-title">
            {supplier.name}{' '}
            <StatusBadge status={summary.complianceStatus} />{' '}
            {!supplier.active && <span className="badge badge-archived">Archived</span>}
          </h1>
          <p className="page-subtitle">
            Registration No: <code>{supplier.registrationNumber}</code> · {supplier.category} ·{' '}
            {supplier.location}
          </p>
        </div>

        <div className="actions-row">
          <button type="button" className="btn btn-primary" onClick={() => onOpenDocuments(supplier.id)}>
            <FileCheck2 size={16} /> Document Checklist &amp; Upload
          </button>
          {canWrite && (
            <button type="button" className="btn" onClick={() => onEdit(supplier)}>
              <Edit3 size={15} /> Edit Profile
            </button>
          )}
          {canArchive && (
            <button
              type="button"
              className="btn"
              onClick={() => onArchiveToggle(supplier.id, !supplier.active)}
            >
              {supplier.active ? (
                <>
                  <Archive size={15} /> Archive Supplier
                </>
              ) : (
                <>
                  <RotateCcw size={15} /> Restore Supplier
                </>
              )}
            </button>
          )}
        </div>
      </div>

      <div className="alert alert-info">
        <strong>Manual Verification Policy:</strong> Document and GST/licence verification statuses are
        recorded manually by authorized compliance staff. No automated government registry check is claimed.
      </div>

      {summary.missingDocuments.length > 0 && (
        <div className="alert alert-warning">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700 }}>
            <ShieldAlert size={16} /> Missing Required Documents ({summary.missingDocuments.length})
          </div>
          <ul style={{ margin: '0.4rem 0 0 1.2rem', padding: 0 }}>
            {summary.missingDocuments.map((doc) => (
              <li key={doc.id}>{doc.title}</li>
            ))}
          </ul>
        </div>
      )}

      {summary.flaggedDocuments.some((d) => d.status === 'Rejected' || d.status === 'Expired' || d.expiringSoon) && (
        <div className="alert alert-danger">
          <strong>Action Required on Flagged Documents:</strong>
          <ul style={{ margin: '0.4rem 0 0 1.2rem', padding: 0 }}>
            {summary.flaggedDocuments
              .filter((d) => d.status !== 'Missing')
              .map((d) => (
                <li key={d.id}>
                  {d.title} — <strong>{d.status}</strong>
                  {d.expiringSoon ? ` (Expiring on ${d.expiryDate})` : ''}
                  {d.remarks ? ` · Remarks: ${d.remarks}` : ''}
                </li>
              ))}
          </ul>
        </div>
      )}

      <div className="stat-grid">
        <div className="stat-box">
          <div className="stat-label">Verified</div>
          <div className="stat-value">{summary.verifiedCount}</div>
        </div>
        <div className="stat-box">
          <div className="stat-label">Submitted</div>
          <div className="stat-value">{summary.submittedCount}</div>
        </div>
        <div className="stat-box">
          <div className="stat-label">Missing</div>
          <div className="stat-value">{summary.missingCount}</div>
        </div>
        <div className="stat-box">
          <div className="stat-label">Rejected / Expired</div>
          <div className="stat-value">{summary.rejectedCount + summary.expiredCount}</div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Contact &amp; Business Details</h3>
          <table>
            <tbody>
              <tr>
                <th>Contact Person</th>
                <td>{supplier.contactName}</td>
              </tr>
              <tr>
                <th>Email</th>
                <td>{supplier.email}</td>
              </tr>
              <tr>
                <th>Phone</th>
                <td>{supplier.phone}</td>
              </tr>
              <tr>
                <th>Location</th>
                <td>{supplier.location}</td>
              </tr>
              <tr>
                <th>Address</th>
                <td>{supplier.address || '—'}</td>
              </tr>
              <tr>
                <th>Last Updated</th>
                <td>{new Date(supplier.updatedAt).toLocaleString()}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Document Summary</h3>
          <table>
            <thead>
              <tr>
                <th>Document</th>
                <th>Required</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {supplier.documents.map((doc) => (
                <tr key={doc.id}>
                  <td>{doc.title}</td>
                  <td>{doc.mandatory ? 'Required' : 'Optional'}</td>
                  <td>
                    <StatusBadge status={doc.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
