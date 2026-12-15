import express from 'express';
import { requirePermission } from '../middleware/auth.js';

/**
 * Integration endpoints for Member 3 (Risk), Member 4 (Approvals), Member 5 (Dashboard).
 */
export function createIntegrationRouter({ eventBus, supplierService }) {
  const router = express.Router();

  router.get('/events', requirePermission('suppliers:read'), (req, res) => {
    const events = eventBus.listEvents({
      supplierId: req.query.supplierId,
      limit: req.query.limit,
    });
    res.json({ events });
  });

  router.get('/compliance-overview', requirePermission('suppliers:read'), (req, res) => {
    const suppliers = supplierService.listSuppliers({ active: 'true' });
    const overview = {
      totalActiveSuppliers: suppliers.length,
      compliantCount: suppliers.filter((s) => s.complianceSummary.complianceStatus === 'COMPLIANT')
        .length,
      pendingReviewCount: suppliers.filter(
        (s) => s.complianceSummary.complianceStatus === 'PENDING_REVIEW'
      ).length,
      nonCompliantCount: suppliers.filter(
        (s) => s.complianceSummary.complianceStatus === 'NON_COMPLIANT'
      ).length,
      suppliersWithMissingDocs: suppliers
        .filter((s) => s.complianceSummary.missingCount > 0)
        .map((s) => ({
          id: s.id,
          name: s.name,
          registrationNumber: s.registrationNumber,
          missingDocuments: s.complianceSummary.missingDocuments,
        })),
    };
    res.json(overview);
  });

  return router;
}
