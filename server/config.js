export const DOCUMENT_STATUSES = Object.freeze([
  'Missing',
  'Submitted',
  'Verified',
  'Rejected',
  'Expired',
]);

export const REVIEWABLE_STATUSES = Object.freeze([
  'Verified',
  'Rejected',
  'Expired',
  'Submitted',
]);

export const MANDATORY_CHECKLIST = Object.freeze([
  {
    type: 'GST_REGISTRATION',
    title: 'GST Registration Certificate',
    mandatory: true,
  },
  {
    type: 'BUSINESS_LICENSE',
    title: 'Business Licence',
    mandatory: true,
  },
  {
    type: 'REQUIRED_CERTIFICATION',
    title: 'Required Industry Certification',
    mandatory: true,
  },
]);

export const DOCUMENT_TYPES = Object.freeze([
  ...MANDATORY_CHECKLIST.map((d) => ({ type: d.type, label: d.title, mandatory: true })),
  { type: 'TAX_COMPLIANCE', label: 'Tax Compliance Certificate', mandatory: false },
  { type: 'INSURANCE_CERTIFICATE', label: 'Liability Insurance Certificate', mandatory: false },
  { type: 'ISO_CERTIFICATION', label: 'ISO Quality / Safety Certification', mandatory: false },
  { type: 'OTHER_CERTIFICATION', label: 'Other Certification / Licence', mandatory: false },
]);

export const ALLOWED_UPLOAD_MIME_TYPES = Object.freeze({
  'application/pdf': ['.pdf'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
});

export const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const EXPIRING_SOON_DAYS = 30;

export const ROLES = Object.freeze({
  ADMIN: 'ADMIN',
  COMPLIANCE_OFFICER: 'COMPLIANCE_OFFICER',
  PROCUREMENT_STAFF: 'PROCUREMENT_STAFF',
  AUDITOR: 'AUDITOR',
  SUPPLIER: 'SUPPLIER',
});

export const ROLE_PERMISSIONS = Object.freeze({
  ADMIN: new Set([
    'suppliers:read',
    'suppliers:write',
    'suppliers:archive',
    'documents:read',
    'documents:upload',
    'documents:download',
    'documents:review',
  ]),
  COMPLIANCE_OFFICER: new Set([
    'suppliers:read',
    'suppliers:write',
    'suppliers:archive',
    'documents:read',
    'documents:upload',
    'documents:download',
    'documents:review',
  ]),
  PROCUREMENT_STAFF: new Set([
    'suppliers:read',
    'suppliers:write',
    'suppliers:archive',
    'documents:read',
    'documents:upload',
    'documents:download',
  ]),
  SUPPLIER: new Set([
    'suppliers:read',
    'documents:read',
    'documents:upload',
    'documents:download',
  ]),
  AUDITOR: new Set([
    'suppliers:read',
    'documents:read',
    'documents:download',
  ]),
});
