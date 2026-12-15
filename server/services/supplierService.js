import crypto from 'node:crypto';
import {
  normalizeRegistrationNumber,
  parseCsvText,
  validateSupplierPayload,
} from '../utils/validation.js';

export function createSupplierService({ db, documentService, eventBus }) {
  function serializeSupplier(row, complianceSummary = null) {
    const base = {
      id: row.id,
      name: row.name,
      registrationNumber: row.registrationNumber,
      category: row.category,
      contactName: row.contactName,
      email: row.email,
      phone: row.phone,
      address: row.address || '',
      location: row.location,
      active: Boolean(row.active),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
    if (complianceSummary) {
      base.complianceSummary = complianceSummary;
    }
    return base;
  }

  function findDuplicateByReg(regNormalized, excludeId = null) {
    if (excludeId) {
      return db
        .prepare(
          `SELECT id, name, registrationNumber, active FROM suppliers WHERE registrationNumberNormalized = ? AND id != ?`
        )
        .get(regNormalized, excludeId);
    }
    return db
      .prepare(
        `SELECT id, name, registrationNumber, active FROM suppliers WHERE registrationNumberNormalized = ?`
      )
      .get(regNormalized);
  }

  function listSuppliers(filters = {}) {
    documentService.syncExpiredDocuments();

    const where = [];
    const params = [];

    if (filters.active === 'true' || filters.active === true) {
      where.push('active = 1');
    } else if (filters.active === 'false' || filters.active === false) {
      where.push('active = 0');
    }

    if (filters.category && filters.category !== 'ALL') {
      where.push('LOWER(category) = LOWER(?)');
      params.push(String(filters.category).trim());
    }

    if (filters.location && filters.location !== 'ALL') {
      where.push('LOWER(location) LIKE LOWER(?)');
      params.push(`%${String(filters.location).trim()}%`);
    }

    if (filters.q) {
      const q = `%${String(filters.q).trim()}%`;
      where.push(
        '(LOWER(name) LIKE LOWER(?) OR LOWER(registrationNumber) LIKE LOWER(?) OR LOWER(email) LIKE LOWER(?) OR LOWER(contactName) LIKE LOWER(?))'
      );
      params.push(q, q, q, q);
    }

    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const rows = db
      .prepare(`SELECT * FROM suppliers ${whereClause} ORDER BY updatedAt DESC`)
      .all(...params);

    let items = rows.map((row) => {
      const docData = documentService.listSupplierDocuments(row.id);
      return serializeSupplier(row, docData.summary);
    });

    if (filters.complianceStatus && filters.complianceStatus !== 'ALL') {
      items = items.filter(
        (s) => s.complianceSummary.complianceStatus === filters.complianceStatus
      );
    }

    if (filters.hasMissingDocs === 'true' || filters.hasMissingDocs === true) {
      items = items.filter((s) => s.complianceSummary.missingCount > 0);
    }

    return items;
  }

  function getSupplierById(id) {
    const row = db.prepare(`SELECT * FROM suppliers WHERE id = ?`).get(id);
    if (!row) return null;
    const docData = documentService.listSupplierDocuments(row.id);
    return {
      ...serializeSupplier(row, docData.summary),
      documents: docData.documents,
    };
  }

  function createSupplier(payload, user) {
    const validation = validateSupplierPayload(payload, { partial: false });
    if (!validation.valid) {
      return {
        error: {
          status: 400,
          message: 'Validation failed',
          details: validation.errors,
        },
      };
    }

    const existing = findDuplicateByReg(validation.data.registrationNumberNormalized);
    if (existing) {
      return {
        error: {
          status: 409,
          message: `Duplicate supplier detected for registration number '${validation.data.registrationNumber}'.`,
          duplicate: {
            id: existing.id,
            name: existing.name,
            registrationNumber: existing.registrationNumber,
            active: Boolean(existing.active),
          },
        },
      };
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO suppliers (
        id, name, registrationNumber, registrationNumberNormalized,
        category, contactName, email, phone, address, location,
        active, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(
      id,
      validation.data.name,
      validation.data.registrationNumber,
      validation.data.registrationNumberNormalized,
      validation.data.category,
      validation.data.contactName,
      validation.data.email,
      validation.data.phone,
      validation.data.address,
      validation.data.location,
      now,
      now
    );

    documentService.seedMandatoryChecklist(id, now);

    eventBus.emit('supplier.created', {
      supplierId: id,
      data: {
        name: validation.data.name,
        registrationNumber: validation.data.registrationNumber,
        category: validation.data.category,
        createdBy: user.id,
      },
    });

    return { supplier: getSupplierById(id) };
  }

  function updateSupplier(id, payload, user) {
    const existing = db.prepare(`SELECT * FROM suppliers WHERE id = ?`).get(id);
    if (!existing) {
      return { error: { status: 404, message: 'Supplier not found' } };
    }

    const validation = validateSupplierPayload(payload, { partial: true });
    if (!validation.valid) {
      return {
        error: {
          status: 400,
          message: 'Validation failed',
          details: validation.errors,
        },
      };
    }

    if (validation.data.registrationNumberNormalized) {
      const dup = findDuplicateByReg(validation.data.registrationNumberNormalized, id);
      if (dup) {
        return {
          error: {
            status: 409,
            message: `Another supplier already uses registration number '${validation.data.registrationNumber}'.`,
            duplicate: {
              id: dup.id,
              name: dup.name,
              registrationNumber: dup.registrationNumber,
              active: Boolean(dup.active),
            },
          },
        };
      }
    }

    const now = new Date().toISOString();
    const merged = {
      name: validation.data.name ?? existing.name,
      registrationNumber: validation.data.registrationNumber ?? existing.registrationNumber,
      registrationNumberNormalized:
        validation.data.registrationNumberNormalized ?? existing.registrationNumberNormalized,
      category: validation.data.category ?? existing.category,
      contactName: validation.data.contactName ?? existing.contactName,
      email: validation.data.email ?? existing.email,
      phone: validation.data.phone ?? existing.phone,
      address: validation.data.address ?? existing.address,
      location: validation.data.location ?? existing.location,
    };

    db.prepare(`
      UPDATE suppliers
      SET name = ?,
          registrationNumber = ?,
          registrationNumberNormalized = ?,
          category = ?,
          contactName = ?,
          email = ?,
          phone = ?,
          address = ?,
          location = ?,
          updatedAt = ?
      WHERE id = ?
    `).run(
      merged.name,
      merged.registrationNumber,
      merged.registrationNumberNormalized,
      merged.category,
      merged.contactName,
      merged.email,
      merged.phone,
      merged.address,
      merged.location,
      now,
      id
    );

    eventBus.emit('supplier.updated', {
      supplierId: id,
      data: {
        updatedBy: user.id,
        fields: Object.keys(validation.data),
      },
    });

    return { supplier: getSupplierById(id) };
  }

  function archiveSupplier(id, user, { active = false } = {}) {
    const existing = db.prepare(`SELECT * FROM suppliers WHERE id = ?`).get(id);
    if (!existing) {
      return { error: { status: 404, message: 'Supplier not found' } };
    }

    const now = new Date().toISOString();
    db.prepare(`UPDATE suppliers SET active = ?, updatedAt = ? WHERE id = ?`).run(
      active ? 1 : 0,
      now,
      id
    );

    eventBus.emit(active ? 'supplier.restored' : 'supplier.archived', {
      supplierId: id,
      data: {
        active: Boolean(active),
        updatedBy: user.id,
      },
    });

    return { supplier: getSupplierById(id) };
  }

  function getComplianceProfile(id) {
    const supplier = getSupplierById(id);
    if (!supplier) return null;
    return {
      supplierId: supplier.id,
      name: supplier.name,
      registrationNumber: supplier.registrationNumber,
      category: supplier.category,
      location: supplier.location,
      active: supplier.active,
      ...supplier.complianceSummary,
      documents: supplier.documents.map((d) => ({
        id: d.id,
        type: d.type,
        title: d.title,
        mandatory: d.mandatory,
        status: d.status,
        issueDate: d.issueDate,
        expiryDate: d.expiryDate,
        expiringSoon: d.expiringSoon,
        reviewedBy: d.reviewedBy,
        reviewedAt: d.reviewedAt,
        remarks: d.remarks,
      })),
    };
  }

  function bulkImportCsv(csvText, user, { dryRun = true } = {}) {
    const { headers, records } = parseCsvText(csvText);
    if (records.length === 0) {
      return {
        error: {
          status: 400,
          message: 'CSV must include a header row and at least one supplier row.',
        },
      };
    }

    const seenInCsv = new Map();
    const previewRows = [];
    const created = [];

    for (const item of records) {
      const validation = validateSupplierPayload(item.raw, { partial: false });
      const rowResult = {
        rowNumber: item.rowNumber,
        name: item.raw.name || '',
        registrationNumber: item.raw.registrationNumber || '',
        status: 'valid',
        errors: [],
        duplicateSource: null,
      };

      if (!validation.valid) {
        rowResult.status = 'invalid';
        rowResult.errors = validation.errors.map((e) => e.message);
      } else {
        const regNorm = validation.data.registrationNumberNormalized;
        const dbDup = findDuplicateByReg(regNorm);
        if (dbDup) {
          rowResult.status = 'duplicate';
          rowResult.duplicateSource = `Existing supplier: ${dbDup.name} (${dbDup.registrationNumber})`;
          rowResult.errors.push(rowResult.duplicateSource);
        } else if (seenInCsv.has(regNorm)) {
          rowResult.status = 'duplicate';
          rowResult.duplicateSource = `Duplicate of CSV row ${seenInCsv.get(regNorm)}`;
          rowResult.errors.push(rowResult.duplicateSource);
        } else {
          seenInCsv.set(regNorm, item.rowNumber);
          if (!dryRun) {
            const res = createSupplier(validation.data, user);
            if (res.supplier) {
              rowResult.createdId = res.supplier.id;
              created.push(res.supplier);
            } else {
              rowResult.status = 'invalid';
              rowResult.errors.push(res.error.message);
            }
          }
        }
      }

      previewRows.push(rowResult);
    }

    return {
      headers,
      dryRun,
      totalRows: records.length,
      validCount: previewRows.filter((r) => r.status === 'valid').length,
      duplicateCount: previewRows.filter((r) => r.status === 'duplicate').length,
      invalidCount: previewRows.filter((r) => r.status === 'invalid').length,
      rows: previewRows,
      created,
    };
  }

  return {
    listSuppliers,
    getSupplierById,
    createSupplier,
    updateSupplier,
    archiveSupplier,
    getComplianceProfile,
    bulkImportCsv,
    normalizeRegistrationNumber,
  };
}
