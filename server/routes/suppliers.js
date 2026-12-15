import express from 'express';
import multer from 'multer';
import { MAX_UPLOAD_SIZE_BYTES } from '../config.js';
import { requirePermission } from '../middleware/auth.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_SIZE_BYTES },
});

export function createSuppliersRouter({ supplierService, documentService }) {
  const router = express.Router();

  router.get('/', requirePermission('suppliers:read'), (req, res) => {
    const suppliers = supplierService.listSuppliers({
      q: req.query.q,
      category: req.query.category,
      location: req.query.location,
      active: req.query.active,
      complianceStatus: req.query.complianceStatus,
      hasMissingDocs: req.query.hasMissingDocs,
    });
    res.json({ suppliers, total: suppliers.length });
  });

  router.post('/', requirePermission('suppliers:write'), (req, res) => {
    const result = supplierService.createSupplier(req.body || {}, req.user);
    if (result.error) {
      return res.status(result.error.status).json(result.error);
    }
    res.status(201).json({ supplier: result.supplier });
  });

  router.post('/import', requirePermission('suppliers:write'), (req, res) => {
    const dryRun = req.query.dryRun !== 'false' && req.body?.dryRun !== false;
    const csvText = req.body?.csv ?? '';
    const result = supplierService.bulkImportCsv(csvText, req.user, { dryRun });
    if (result.error) {
      return res.status(result.error.status).json(result.error);
    }
    res.status(dryRun ? 200 : 201).json(result);
  });

  router.get('/:id', requirePermission('suppliers:read'), (req, res) => {
    const supplier = supplierService.getSupplierById(req.params.id);
    if (!supplier) {
      return res.status(404).json({ error: 'Not Found', message: 'Supplier not found' });
    }
    res.json({ supplier });
  });

  router.patch('/:id', requirePermission('suppliers:write'), (req, res) => {
    const result = supplierService.updateSupplier(req.params.id, req.body || {}, req.user);
    if (result.error) {
      return res.status(result.error.status).json(result.error);
    }
    res.json({ supplier: result.supplier });
  });

  router.post('/:id/archive', requirePermission('suppliers:archive'), (req, res) => {
    const active = Boolean(req.body?.active === true);
    const result = supplierService.archiveSupplier(req.params.id, req.user, { active });
    if (result.error) {
      return res.status(result.error.status).json(result.error);
    }
    res.json({ supplier: result.supplier });
  });

  router.get('/:id/compliance', requirePermission('suppliers:read'), (req, res) => {
    const profile = supplierService.getComplianceProfile(req.params.id);
    if (!profile) {
      return res.status(404).json({ error: 'Not Found', message: 'Supplier not found' });
    }
    res.json(profile);
  });

  router.get('/:id/documents', requirePermission('documents:read'), (req, res) => {
    const data = documentService.listSupplierDocuments(req.params.id);
    if (!data) {
      return res.status(404).json({ error: 'Not Found', message: 'Supplier not found' });
    }
    res.json(data);
  });

  router.post(
    '/:id/documents',
    requirePermission('documents:upload'),
    upload.single('file'),
    (req, res) => {
      const result = documentService.addOrUploadDocument(
        req.params.id,
        req.body || {},
        req.file || null,
        req.user
      );
      if (result.error) {
        return res.status(result.error.status).json(result.error);
      }
      res.status(201).json({ document: result.document });
    }
  );

  return router;
}
