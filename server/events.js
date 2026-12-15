import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';

/**
 * Compliance & Evidence Change Bus for Member 3 (Risk Assessment) and Member 4 (Approvals).
 * Emits in-process events AND persists an audit trail in compliance_events.
 */
export function createComplianceEventBus(db) {
  const emitter = new EventEmitter();

  const insertStmt = db.prepare(`
    INSERT INTO compliance_events (id, eventType, supplierId, documentId, payload, createdAt)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  function emit(eventType, { supplierId, documentId = null, data = {} }) {
    const event = {
      id: crypto.randomUUID(),
      eventType,
      supplierId,
      documentId,
      data,
      createdAt: new Date().toISOString(),
    };

    insertStmt.run(
      event.id,
      event.eventType,
      event.supplierId,
      event.documentId,
      JSON.stringify(event.data),
      event.createdAt
    );

    emitter.emit(eventType, event);
    emitter.emit('*', event);
    return event;
  }

  function listEvents({ supplierId, limit = 50 } = {}) {
    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
    const rows = supplierId
      ? db
          .prepare(
            `SELECT * FROM compliance_events WHERE supplierId = ? ORDER BY createdAt DESC LIMIT ?`
          )
          .all(supplierId, safeLimit)
      : db
          .prepare(`SELECT * FROM compliance_events ORDER BY createdAt DESC LIMIT ?`)
          .all(safeLimit);

    return rows.map((row) => ({
      id: row.id,
      eventType: row.eventType,
      supplierId: row.supplierId,
      documentId: row.documentId,
      data: JSON.parse(row.payload),
      createdAt: row.createdAt,
    }));
  }

  return {
    emit,
    listEvents,
    on: (eventType, listener) => emitter.on(eventType, listener),
    off: (eventType, listener) => emitter.off(eventType, listener),
  };
}
