import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Initialize a SQLite database connection and ensure tables exist.
 * Uses Node.js built-in node:sqlite (DatabaseSync).
 * @param {string} dbPath - File path or ':memory:'
 * @returns {DatabaseSync}
 */
export function createDatabase(dbPath = path.resolve('data', 'supplierguard.db')) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS suppliers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      registrationNumber TEXT NOT NULL,
      registrationNumberNormalized TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      contactName TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_suppliers_active ON suppliers(active);
    CREATE INDEX IF NOT EXISTS idx_suppliers_category ON suppliers(category);
    CREATE INDEX IF NOT EXISTS idx_suppliers_location ON suppliers(location);

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      supplierId TEXT NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      mandatory INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Missing',
      storageKey TEXT,
      originalFilename TEXT,
      mimeType TEXT,
      fileSize INTEGER,
      referenceNumber TEXT,
      issueDate TEXT,
      expiryDate TEXT,
      reviewedBy TEXT,
      reviewedAt TEXT,
      remarks TEXT,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      FOREIGN KEY (supplierId) REFERENCES suppliers(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_documents_supplier ON documents(supplierId);
    CREATE INDEX IF NOT EXISTS idx_documents_status ON documents(status);

    CREATE TABLE IF NOT EXISTS compliance_events (
      id TEXT PRIMARY KEY,
      eventType TEXT NOT NULL,
      supplierId TEXT NOT NULL,
      documentId TEXT,
      payload TEXT NOT NULL,
      createdAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_events_supplier ON compliance_events(supplierId);
  `);

  return db;
}
