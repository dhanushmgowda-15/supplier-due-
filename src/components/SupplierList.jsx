import React from 'react';
import { Archive, FileUp, Plus, Search, ShieldAlert } from 'lucide-react';
import { StatusBadge } from './StatusBadge.jsx';

export function SupplierList({
  suppliers,
  loading,
  filters,
  onFilterChange,
  onSelectSupplier,
  onOpenDocuments,
  onCreateSupplier,
  onEditSupplier,
  onOpenImport,
  canWrite,
}) {
  const categories = Array.from(new Set(suppliers.map((s) => s.category))).sort();

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Suppliers &amp; Compliance Directory</h1>
          <p className="page-subtitle">
            Register suppliers, monitor mandatory documentation, and flag missing or expired records.
          </p>
        </div>
        {canWrite && (
          <div className="actions-row">
            <button type="button" className="btn" onClick={onOpenImport}>
              <FileUp size={16} /> Import CSV
            </button>
            <button type="button" className="btn btn-primary" onClick={onCreateSupplier}>
              <Plus size={16} /> Register Supplier
            </button>
          </div>
        )}
      </div>

      <div className="card">
        <div className="filters-bar">
          <div>
            <div style={{ position: 'relative' }}>
              <input
                aria-label="Search suppliers"
                className="input"
                placeholder="Search name, reg. number, email..."
                value={filters.q}
                onChange={(e) => onFilterChange({ ...filters, q: e.target.value })}
              />
            </div>
          </div>

          <select
            aria-label="Filter by category"
            className="select"
            value={filters.category}
            onChange={(e) => onFilterChange({ ...filters, category: e.target.value })}
          >
            <option value="ALL">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <input
            aria-label="Filter by location"
            className="input"
            placeholder="Filter by location..."
            value={filters.location}
            onChange={(e) => onFilterChange({ ...filters, location: e.target.value })}
          />

          <select
            aria-label="Filter by compliance status"
            className="select"
            value={filters.complianceStatus}
            onChange={(e) => onFilterChange({ ...filters, complianceStatus: e.target.value })}
          >
            <option value="ALL">All Compliance States</option>
            <option value="COMPLIANT">Compliant</option>
            <option value="PENDING_REVIEW">Pending Review</option>
            <option value="NON_COMPLIANT">Non-Compliant</option>
          </select>

          <select
            aria-label="Filter by active status"
            className="select"
            value={filters.active}
            onChange={(e) => onFilterChange({ ...filters, active: e.target.value })}
          >
            <option value="true">Active Suppliers</option>
            <option value="false">Archived Only</option>
            <option value="ALL">Active &amp; Archived</option>
          </select>
        </div>

        {loading ? (
          <p className="muted">Loading suppliers...</p>
        ) : suppliers.length === 0 ? (
          <div className="alert alert-info" style={{ marginBottom: 0 }}>
            No suppliers match the current filters.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Supplier</th>
                  <th>Registration No.</th>
                  <th>Category &amp; Location</th>
                  <th>Compliance</th>
                  <th>Document Flags</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {suppliers.map((s) => {
                  const summary = s.complianceSummary;
                  return (
                    <tr key={s.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>
                          {s.name}{' '}
                          {!s.active && (
                            <span className="badge badge-archived">
                              <Archive size={11} /> Archived
                            </span>
                          )}
                        </div>
                        <div className="muted">
                          {s.contactName} · {s.email}
                        </div>
                      </td>
                      <td>
                        <code>{s.registrationNumber}</code>
                      </td>
                      <td>
                        <div>{s.category}</div>
                        <div className="muted">{s.location}</div>
                      </td>
                      <td>
                        <StatusBadge status={summary.complianceStatus} />
                        <div className="muted" style={{ marginTop: 4 }}>
                          {summary.verifiedCount}/{summary.totalDocuments} verified
                        </div>
                      </td>
                      <td>
                        <div className="actions-row" style={{ gap: '0.35rem' }}>
                          {summary.missingCount > 0 && (
                            <span className="badge badge-missing">
                              <ShieldAlert size={11} /> {summary.missingCount} Missing
                            </span>
                          )}
                          {summary.rejectedCount > 0 && (
                            <span className="badge badge-rejected">
                              {summary.rejectedCount} Rejected
                            </span>
                          )}
                          {summary.expiredCount > 0 && (
                            <span className="badge badge-expired">
                              {summary.expiredCount} Expired
                            </span>
                          )}
                          {summary.expiringSoonCount > 0 && (
                            <span className="badge badge-expiring">
                              {summary.expiringSoonCount} Expiring Soon
                            </span>
                          )}
                          {summary.missingCount === 0 &&
                            summary.rejectedCount === 0 &&
                            summary.expiredCount === 0 &&
                            summary.expiringSoonCount === 0 && (
                              <span className="muted">No issues</span>
                            )}
                        </div>
                      </td>
                      <td>
                        <div className="actions-row">
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => onSelectSupplier(s.id)}
                          >
                            <Search size={13} /> Profile
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => onOpenDocuments(s.id)}
                          >
                            Documents
                          </button>
                          {canWrite && (
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => onEditSupplier(s)}
                            >
                              Edit
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
