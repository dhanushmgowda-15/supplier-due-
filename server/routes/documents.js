import express from 'express';
import { requirePermission } from '../middleware/auth.js';

export function createDocumentsRouter({ documentService }) {
  const router = express.Router();

  router.get('/queue', requirePermission('documents:read'), (req, res) => {
    const documents = documentService.listReviewQueue({ status: req.query.status });
    res.json({ documents, total: documents.length });
  });

  router.get('/:id', requirePermission('documents:read'), (req, res) => {
    const doc = documentService.getDocumentById(req.params.id);
    if (!doc) {
      return res.status(404).json({ error: 'Not Found', message: 'Document not found' });
    }
    res.json({ document: doc });
  });

  router.get('/:id/download', requirePermission('documents:download'), (req, res) => {
    const result = documentService.getDownloadableFile(req.params.id);
    if (result.error) {
      return res.status(result.error.status).json(result.error);
    }

    const safeFilename = result.originalFilename.replace(/["\\/\r\n]/g, '_');
    res.setHeader('Content-Type', result.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${safeFilename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.send(result.buffer);
  });

  router.patch('/:id', requirePermission('documents:review'), (req, res) => {
    const result = documentService.reviewDocument(req.params.id, req.body || {}, req.user);
    if (result.error) {
      return res.status(result.error.status).json(result.error);
    }
    res.json({ document: result.document });
  });

  return router;
}
