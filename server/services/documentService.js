import crypto from 'node:crypto';
import {
  DOCUMENT_TYPES,
  EXPIRING_SOON_DAYS,
  MANDATORY_CHECKLIST,
} from '../config.js';
import {
  validateDocumentMetadata,
  validateReviewPayload,
  validateUploadedFile,
} from '../utils/validation.js';

function getTodayIso() {
  return new Date().toISOString().slice(0, 10);
}

function diffDays(fromIso, toIso) {
  const from = new Date(`${fromIso}T00:00:00.000Z`);
  const to = new Date(`${toIso}T00:00:00.000Z`);
  return Math.round((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24));
}

export function createDocumentService({ db, storage, eventBus }) {
  function serializeDocument(row, todayIso = getTodayIso()) {
    const expiryDate = row.expiryDate || null;
    let daysUntilExpiry = null;
    let isExpired = row.status === 'Expired';
    let expiringSoon = false;

    if (expiryDate) {
      daysUntilExpiry = diffDays(todayIso, expiryDate);
      if (daysUntilExpiry < 0) {
        isExpired = true;
      } else if (daysUntilExpiry <= EXPIRING_SOON_DAYS && row.status !== 'Missing' && row.status !== 'Rejected') {
        expiringSoon = true;
      }
    }

    return {
      id: row.id,
      supplierId: row.supplierId,
      type: row.type,
      title: row.title,
      mandatory: Boolean(row.mandatory),
      status: row.status,
      storageKey: row.storageKey || null,
      hasFile: Boolean(row.storageKey),
      originalFilename: row.originalFilename || null,
      mimeType: row.mimeType || null,
      fileSize: row.fileSize ?? null,
      referenceNumber: row.referenceNumber || null,
      issueDate: row.issueDate || null,
      expiryDate,
      daysUntilExpiry,
      isExpired,
      expiringSoon,
      reviewedBy: row.reviewedBy || null,
      reviewedAt: row.reviewedAt || null,
      remarks: row.remarks || null,
      verificationMode: 'MANUAL_VERIFICATION',
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  function seedMandatoryChecklist(supplierId, now = new Date().toISOString()) {
    const insert = db.prepare(`
      INSERT INTO documents (
        id, supplierId, type, title, mandatory, status,
        createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, 'Missing', ?, ?)
    `);

    for (const item of MANDATORY_CHECKLIST) {
      insert.run(
        crypto.randomUUID(),
        supplierId,
        item.type,
        item.title,
        item.mandatory ? 1 : 0,
        now,
        now
      );
    }
  }

  function syncExpiredDocuments(supplierId = null, todayIso = getTodayIso()) {
    const query = supplierId
      ? `SELECT * FROM documents WHERE supplierId = ? AND expiryDate IS NOT NULL AND expiryDate < ? AND status IN ('Verified', 'Submitted')`
      : `SELECT * FROM documents WHERE expiryDate IS NOT NULL AND expiryDate < ? AND status IN ('Verified', 'Submitted')`;

    const expiredRows = supplierId
      ? db.prepare(query).all(supplierId, todayIso)
      : db.prepare(query).all(todayIso);

    if (expiredRows.length === 0) return;

    const now = new Date().toISOString();
    const updateStmt = db.prepare(`
      UPDATE documents SET status = 'Expired', updatedAt = ? WHERE id = ?
    `);

    for (const row of expiredRows) {
      updateStmt.run(now, row.id);
      eventBus.emit('document.expired', {
        supplierId: row.supplierId,
        documentId: row.id,
        data: {
          type: row.type,
          expiryDate: row.expiryDate,
          previousStatus: row.status,
        },
      });
    }
  }

  function computeComplianceSummary(serializedDocs) {
    const mandatoryDocs = serializedDocs.filter((d) => d.mandatory);
    const missingDocuments = mandatoryDocs.filter((d) => d.status === 'Missing');
    const rejectedDocuments = serializedDocs.filter((d) => d.status === 'Rejected');
    const expiredDocuments = serializedDocs.filter((d) => d.status === 'Expired');
    const expiringSoonDocuments = serializedDocs.filter((d) => d.expiringSoon);
    const verifiedMandatory = mandatoryDocs.filter((d) => d.status === 'Verified');
    const submittedMandatory = mandatoryDocs.filter((d) => d.status === 'Submitted');

    let complianceStatus = 'COMPLIANT';
    if (
      missingDocuments.length > 0 ||
      rejectedDocuments.length > 0 ||
      expiredDocuments.length > 0
    ) {
      complianceStatus = 'NON_COMPLIANT';
    } else if (submittedMandatory.length > 0 || verifiedMandatory.length < mandatoryDocs.length) {
      complianceStatus = 'PENDING_REVIEW';
    }

    return {
      complianceStatus,
      verificationMode: 'MANUAL_VERIFICATION',
      totalDocuments: serializedDocs.length,
      mandatoryTotal: mandatoryDocs.length,
      verifiedCount: serializedDocs.filter((d) => d.status === 'Verified').length,
      submittedCount: serializedDocs.filter((d) => d.status === 'Submitted').length,
      missingCount: serializedDocs.filter((d) => d.status === 'Missing').length,
      rejectedCount: rejectedDocuments.length,
      expiredCount: expiredDocuments.length,
      expiringSoonCount: expiringSoonDocuments.length,
      missingDocuments: missingDocuments.map((d) => ({
        id: d.id,
        type: d.type,
        title: d.title,
      })),
      flaggedDocuments: serializedDocs
        .filter((d) => ['Missing', 'Rejected', 'Expired'].includes(d.status) || d.expiringSoon)
        .map((d) => ({
          id: d.id,
          type: d.type,
          title: d.title,
          status: d.status,
          expiringSoon: d.expiringSoon,
          expiryDate: d.expiryDate,
          remarks: d.remarks,
        })),
    };
  }

  function listSupplierDocuments(supplierId, todayIso = getTodayIso()) {
    const supplier = db.prepare(`SELECT id FROM suppliers WHERE id = ?`).get(supplierId);
    if (!supplier) return null;

    syncExpiredDocuments(supplierId, todayIso);

    const rows = db
      .prepare(`SELECT * FROM documents WHERE supplierId = ? ORDER BY mandatory DESC, createdAt ASC`)
      .all(supplierId);

    const documents = rows.map((r) => serializeDocument(r, todayIso));
    const summary = computeComplianceSummary(documents);

    return { documents, summary };
  }

  function getDocumentById(documentId, todayIso = getTodayIso()) {
    const row = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(documentId);
    if (!row) return null;
    syncExpiredDocuments(row.supplierId, todayIso);
    const refreshed = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(documentId);
    return serializeDocument(refreshed, todayIso);
  }

  function addOrUploadDocument(supplierId, payload, file, user) {
    const supplier = db.prepare(`SELECT * FROM suppliers WHERE id = ?`).get(supplierId);
    if (!supplier) {
      return { error: { status: 404, message: 'Supplier not found' } };
    }
    if (!supplier.active) {
      return { error: { status: 400, message: 'Cannot upload documents for an archived supplier' } };
    }

    const typeMeta = DOCUMENT_TYPES.find((t) => t.type === payload.type);
    const resolvedType = (payload.type || '').trim();
    const resolvedTitle = (payload.title || typeMeta?.label || resolvedType).trim();

    const metaValidation = validateDocumentMetadata({
      type: resolvedType,
      title: resolvedTitle,
      issueDate: payload.issueDate,
      expiryDate: payload.expiryDate,
    });
    if (!metaValidation.valid) {
      return {
        error: {
          status: 400,
          message: 'Validation failed',
          details: metaValidation.errors,
        },
      };
    }

    let uploadedStorageKey = null;
    let fileMeta = null;

    if (file) {
      const fileCheck = validateUploadedFile(file);
      if (!fileCheck.valid) {
        return {
          error: {
            status: fileCheck.status || 400,
            message: fileCheck.error,
          },
        };
      }
      uploadedStorageKey = storage.saveFile(file.buffer, fileCheck.ext);
      fileMeta = {
        storageKey: uploadedStorageKey,
        originalFilename: file.originalname,
        mimeType: file.mimetype,
        fileSize: file.size,
      };
    }

    const now = new Date().toISOString();
    const todayIso = getTodayIso();
    const isExpiredOnUpload =
      metaValidation.expiryDate && metaValidation.expiryDate < todayIso;

    // Determine if updating an existing checklist item (by documentId or mandatory type)
    let existing = null;
    if (payload.documentId) {
      existing = db
        .prepare(`SELECT * FROM documents WHERE id = ? AND supplierId = ?`)
        .get(payload.documentId, supplierId);
      if (!existing) {
        if (uploadedStorageKey) storage.deleteFile(uploadedStorageKey);
        return { error: { status: 404, message: 'Target checklist document not found' } };
      }
    } else if (typeMeta?.mandatory) {
      existing = db
        .prepare(`SELECT * FROM documents WHERE supplierId = ? AND type = ?`)
        .get(supplierId, resolvedType);
    }

    const nextStatus = isExpiredOnUpload
      ? 'Expired'
      : fileMeta || payload.referenceNumber
        ? 'Submitted'
        : 'Missing';

    let savedId;
    if (existing) {
      if (fileMeta && existing.storageKey) {
        storage.deleteFile(existing.storageKey);
      }

      db.prepare(`
        UPDATE documents
        SET title = ?,
            status = ?,
            storageKey = COALESCE(?, storageKey),
            originalFilename = COALESCE(?, originalFilename),
            mimeType = COALESCE(?, mimeType),
            fileSize = COALESCE(?, fileSize),
            referenceNumber = ?,
            issueDate = ?,
            expiryDate = ?,
            reviewedBy = NULL,
            reviewedAt = NULL,
            remarks = NULL,
            updatedAt = ?
        WHERE id = ?
      `).run(
        resolvedTitle,
        nextStatus,
        fileMeta?.storageKey ?? null,
        fileMeta?.originalFilename ?? null,
        fileMeta?.mimeType ?? null,
        fileMeta?.fileSize ?? null,
        payload.referenceNumber ? String(payload.referenceNumber).trim() : existing.referenceNumber,
        metaValidation.issueDate ?? existing.issueDate,
        metaValidation.expiryDate ?? existing.expiryDate,
        now,
        existing.id
      );
      savedId = existing.id;
    } else {
      savedId = crypto.randomUUID();
      const mandatoryFlag =
        payload.mandatory === true ||
        payload.mandatory === 'true' ||
        Boolean(typeMeta?.mandatory);

      db.prepare(`
        INSERT INTO documents (
          id, supplierId, type, title, mandatory, status,
          storageKey, originalFilename, mimeType, fileSize,
          referenceNumber, issueDate, expiryDate, createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        savedId,
        supplierId,
        resolvedType,
        resolvedTitle,
        mandatoryFlag ? 1 : 0,
        nextStatus,
        fileMeta?.storageKey ?? null,
        fileMeta?.originalFilename ?? null,
        fileMeta?.mimeType ?? null,
        fileMeta?.fileSize ?? null,
        payload.referenceNumber ? String(payload.referenceNumber).trim() : null,
        metaValidation.issueDate,
        metaValidation.expiryDate,
        now,
        now
      );
    }

    const saved = getDocumentById(savedId, todayIso);

    eventBus.emit('document.submitted', {
      supplierId,
      documentId: saved.id,
      data: {
        type: saved.type,
        status: saved.status,
        mandatory: saved.mandatory,
        submittedBy: user.id,
      },
    });

    return { document: saved };
  }

  function reviewDocument(documentId, payload, reviewer) {
    const existing = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(documentId);
    if (!existing) {
      return { error: { status: 404, message: 'Document not found' } };
    }

    const validation = validateReviewPayload(payload);
    if (!validation.valid) {
      return {
        error: {
          status: 400,
          message: 'Validation failed',
          details: validation.errors,
        },
      };
    }

    if (
      validation.status === 'Verified' &&
      !existing.storageKey &&
      !existing.referenceNumber
    ) {
      return {
        error: {
          status: 400,
          message: 'Cannot verify a document with no uploaded file or reference number',
        },
      };
    }

    const todayIso = getTodayIso();
    if (
      validation.status === 'Verified' &&
      existing.expiryDate &&
      existing.expiryDate < todayIso
    ) {
      return {
        error: {
          status: 400,
          message: 'Cannot verify an already expired document; mark as Expired or upload a renewed certificate.',
        },
      };
    }

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE documents
      SET status = ?,
          remarks = ?,
          reviewedBy = ?,
          reviewedAt = ?,
          updatedAt = ?
      WHERE id = ?
    `).run(
      validation.status,
      validation.remarks || null,
      reviewer.name || reviewer.id,
      now,
      now,
      documentId
    );

    const updated = getDocumentById(documentId, todayIso);

    eventBus.emit('document.reviewed', {
      supplierId: updated.supplierId,
      documentId: updated.id,
      data: {
        type: updated.type,
        previousStatus: existing.status,
        status: updated.status,
        reviewedBy: updated.reviewedBy,
        remarks: updated.remarks,
      },
    });

    return { document: updated };
  }

  function listReviewQueue({ status } = {}) {
    syncExpiredDocuments();
    const allowedFilter = ['Submitted', 'Rejected', 'Expired', 'Verified'];
    const statuses = status && allowedFilter.includes(status)
      ? [status]
      : ['Submitted', 'Expired', 'Rejected'];

    const placeholders = statuses.map(() => '?').join(', ');
    const rows = db
      .prepare(`
        SELECT d.*, s.name AS supplierName, s.registrationNumber AS supplierRegistrationNumber, s.active AS supplierActive
        FROM documents d
        JOIN suppliers s ON s.id = d.supplierId
        WHERE d.status IN (${placeholders}) AND s.active = 1
        ORDER BY d.updatedAt DESC
      `)
      .all(...statuses);

    const todayIso = getTodayIso();
    return rows.map((row) => ({
      ...serializeDocument(row, todayIso),
      supplierName: row.supplierName,
      supplierRegistrationNumber: row.supplierRegistrationNumber,
    }));
  }

  function getDownloadableFile(documentId) {
    const row = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(documentId);
    if (!row) {
      return { error: { status: 404, message: 'Document not found' } };
    }
    if (!row.storageKey) {
      return { error: { status: 404, message: 'No uploaded file attached to this document' } };
    }
    const buffer = storage.readFile(row.storageKey);
    if (!buffer) {
      return { error: { status: 404, message: 'Stored file could not be located' } };
    }
    return {
      buffer,
      mimeType: row.mimeType || 'application/octet-stream',
      originalFilename: row.originalFilename || `${row.type.toLowerCase()}.bin`,
    };
  }

  return {
    seedMandatoryChecklist,
    syncExpiredDocuments,
    computeComplianceSummary,
    listSupplierDocuments,
    getDocumentById,
    addOrUploadDocument,
    reviewDocument,
    listReviewQueue,
    getDownloadableFile,
  };
}
