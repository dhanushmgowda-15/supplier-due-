import path from 'node:path';
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  DOCUMENT_STATUSES,
  MAX_UPLOAD_SIZE_BYTES,
  REVIEWABLE_STATUSES,
} from '../config.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function normalizeRegistrationNumber(value) {
  return String(value ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

export function validateSupplierPayload(payload, { partial = false } = {}) {
  const errors = [];
  const data = {};

  const requiredFields = [
    'name',
    'registrationNumber',
    'category',
    'contactName',
    'email',
    'phone',
    'location',
  ];

  for (const field of requiredFields) {
    if (payload[field] !== undefined) {
      const val = String(payload[field]).trim();
      if (!val) {
        errors.push({ field, message: `${field} cannot be empty` });
      } else {
        data[field] = val;
      }
    } else if (!partial) {
      errors.push({ field, message: `${field} is required` });
    }
  }

  if (payload.address !== undefined) {
    data.address = String(payload.address ?? '').trim();
  } else if (!partial) {
    data.address = '';
  }

  if (data.email && !EMAIL_REGEX.test(data.email)) {
    errors.push({ field: 'email', message: 'email must be a valid email address' });
  }

  if (data.phone && data.phone.replace(/[^0-9+]/g, '').length < 6) {
    errors.push({ field: 'phone', message: 'phone must contain at least 6 digits' });
  }

  if (data.registrationNumber !== undefined) {
    const normalized = normalizeRegistrationNumber(data.registrationNumber);
    if (normalized.length < 3) {
      errors.push({
        field: 'registrationNumber',
        message: 'registrationNumber must be at least 3 characters',
      });
    } else {
      data.registrationNumberNormalized = normalized;
    }
  }

  return { valid: errors.length === 0, errors, data };
}

export function isValidIsoDate(value) {
  if (!value) return false;
  if (!DATE_REGEX.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

export function validateDocumentMetadata({ issueDate, expiryDate, type, title }) {
  const errors = [];

  if (type !== undefined && !String(type).trim()) {
    errors.push({ field: 'type', message: 'Document type cannot be empty' });
  }
  if (title !== undefined && !String(title).trim()) {
    errors.push({ field: 'title', message: 'Document title cannot be empty' });
  }

  const cleanIssue = issueDate ? String(issueDate).trim() : null;
  const cleanExpiry = expiryDate ? String(expiryDate).trim() : null;

  if (cleanIssue && !isValidIsoDate(cleanIssue)) {
    errors.push({ field: 'issueDate', message: 'issueDate must be YYYY-MM-DD' });
  }
  if (cleanExpiry && !isValidIsoDate(cleanExpiry)) {
    errors.push({ field: 'expiryDate', message: 'expiryDate must be YYYY-MM-DD' });
  }

  if (cleanIssue && cleanExpiry && isValidIsoDate(cleanIssue) && isValidIsoDate(cleanExpiry)) {
    if (cleanExpiry < cleanIssue) {
      errors.push({
        field: 'expiryDate',
        message: 'expiryDate cannot be earlier than issueDate',
      });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    issueDate: cleanIssue,
    expiryDate: cleanExpiry,
  };
}

/**
 * Inspect magic bytes so renamed/spoofed files are rejected.
 */
export function detectMagicMimeType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return null;

  // PDF: %PDF-
  if (buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46) {
    return 'application/pdf';
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  return null;
}

export function validateUploadedFile(file) {
  if (!file) {
    return { valid: false, error: 'No file provided' };
  }

  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    return {
      valid: false,
      status: 413,
      error: `File exceeds maximum allowed size of ${MAX_UPLOAD_SIZE_BYTES / (1024 * 1024)} MB`,
    };
  }

  if (file.size === 0 || !file.buffer || file.buffer.length === 0) {
    return { valid: false, status: 400, error: 'Uploaded file is empty' };
  }

  const allowedExts = ALLOWED_UPLOAD_MIME_TYPES[file.mimetype];
  if (!allowedExts) {
    return {
      valid: false,
      status: 400,
      error: 'Unsupported file type. Only PDF, JPG, and PNG files are allowed.',
    };
  }

  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!allowedExts.includes(ext)) {
    return {
      valid: false,
      status: 400,
      error: `File extension '${ext || 'none'}' does not match MIME type '${file.mimetype}'.`,
    };
  }

  const magicMime = detectMagicMimeType(file.buffer);
  if (magicMime !== file.mimetype) {
    return {
      valid: false,
      status: 400,
      error: 'File content does not match declared PDF/JPG/PNG format.',
    };
  }

  return { valid: true, ext };
}

export function validateReviewPayload(payload) {
  const errors = [];
  const status = payload.status;

  if (!status || !REVIEWABLE_STATUSES.includes(status)) {
    errors.push({
      field: 'status',
      message: `status must be one of: ${REVIEWABLE_STATUSES.join(', ')}`,
    });
  }

  const remarks = payload.remarks !== undefined ? String(payload.remarks).trim() : '';
  if (status === 'Rejected' && !remarks) {
    errors.push({
      field: 'remarks',
      message: 'Verification remarks are required when rejecting a document',
    });
  }

  return { valid: errors.length === 0, errors, status, remarks };
}

export function validateDocumentStatus(status) {
  return DOCUMENT_STATUSES.includes(status);
}

/**
 * Simple RFC 4180-compatible CSV parser for optional supplier bulk import.
 */
export function parseCsvText(csvText) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  const text = String(csvText ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell !== '')) {
      rows.push(row);
    }
  }

  if (rows.length < 2) {
    return { headers: rows[0] || [], records: [] };
  }

  const headers = rows[0].map((h) => h.trim());
  const records = rows.slice(1).map((cells, idx) => {
    const obj = {};
    headers.forEach((header, colIdx) => {
      obj[header] = cells[colIdx] ?? '';
    });
    return { rowNumber: idx + 2, raw: obj };
  });

  return { headers, records };
}
