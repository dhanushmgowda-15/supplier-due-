import cors from 'cors';
import express from 'express';
import multer from 'multer';
import { DOCUMENT_TYPES, MAX_UPLOAD_SIZE_BYTES } from './config.js';
import { createDatabase } from './db.js';
import { createComplianceEventBus } from './events.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { createDocumentsRouter } from './routes/documents.js';
import { createIntegrationRouter } from './routes/integration.js';
import { createSuppliersRouter } from './routes/suppliers.js';
import { createDocumentService } from './services/documentService.js';
import { createSupplierService } from './services/supplierService.js';
import { createPrivateStorage } from './storage.js';

export function createApp({
  dbPath,
  db: providedDb,
  storageDir,
  authVerifier,
} = {}) {
  const db = providedDb || createDatabase(dbPath);
  const storage = createPrivateStorage(storageDir);
  const eventBus = createComplianceEventBus(db);

  const documentService = createDocumentService({ db, storage, eventBus });
  const supplierService = createSupplierService({ db, documentService, eventBus });
  const authenticate = createAuthMiddleware(authVerifier);

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', module: 'member-2-supplier-management' });
  });

  app.get('/api/meta/document-types', authenticate, (_req, res) => {
    res.json({ documentTypes: DOCUMENT_TYPES, maxUploadBytes: MAX_UPLOAD_SIZE_BYTES });
  });

  app.use('/api/suppliers', authenticate, createSuppliersRouter({ supplierService, documentService }));
  app.use('/api/documents', authenticate, createDocumentsRouter({ documentService }));
  app.use('/api/integration', authenticate, createIntegrationRouter({ eventBus, supplierService }));

  // Error handler including Multer size limit -> 413 Payload Too Large
  app.use((err, _req, res, _next) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          error: 'Payload Too Large',
          message: `File exceeds maximum allowed size of ${MAX_UPLOAD_SIZE_BYTES / (1024 * 1024)} MB`,
        });
      }
      return res.status(400).json({ error: 'Upload Error', message: err.message });
    }
    return res.status(err.status || 500).json({
      error: 'Internal Server Error',
      message: err.message || 'Unexpected error',
    });
  });

  return {
    app,
    db,
    storage,
    eventBus,
    supplierService,
    documentService,
  };
}
