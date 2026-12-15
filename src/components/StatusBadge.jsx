import React from 'react';

const STATUS_LABELS = {
  COMPLIANT: 'Compliant',
  PENDING_REVIEW: 'Pending Review',
  NON_COMPLIANT: 'Non-Compliant',
  Missing: 'Missing',
  Submitted: 'Submitted',
  Verified: 'Verified',
  Rejected: 'Rejected',
  Expired: 'Expired',
};

export function StatusBadge({ status }) {
  if (!status) return null;
  const cls = `badge badge-${String(status).toLowerCase()}`;
  return <span className={cls}>{STATUS_LABELS[status] || status}</span>;
}
