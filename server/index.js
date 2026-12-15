import { createApp } from './app.js';

function addDaysIso(days) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function seedIfEmpty({ db, supplierService, documentService }) {
  const countRow = db.prepare(`SELECT COUNT(*) AS count FROM suppliers`).get();
  if (countRow.count > 0) return;

  const systemUser = { id: 'seed-admin', role: 'ADMIN', name: 'Compliance Admin' };

  const sampleSuppliers = [
    {
      name: 'Apex Precision Metals Pvt Ltd',
      registrationNumber: 'REG-IN-88421',
      category: 'Raw Materials',
      contactName: 'Rohan Sharma',
      email: 'rohan@apexmetals.example',
      phone: '+91-98200-11223',
      address: 'Plot 14, MIDC Industrial Area, Chakan',
      location: 'Pune, India',
    },
    {
      name: 'GreenLeaf Packaging Solutions',
      registrationNumber: 'REG-IN-44109',
      category: 'Packaging',
      contactName: 'Ananya Nair',
      email: 'ananya@greenleafpack.example',
      phone: '+91-98450-33445',
      address: '22 Eco Park Road, Peenya',
      location: 'Bengaluru, India',
    },
    {
      name: 'SwiftHaul Cold Logistics',
      registrationNumber: 'REG-SG-77310',
      category: 'Logistics',
      contactName: 'Marcus Tan',
      email: 'marcus@swifthaul.example',
      phone: '+65-6789-4411',
      address: '8 Jurong Port Way',
      location: 'Singapore',
    },
  ];

  const created = sampleSuppliers.map((s) => supplierService.createSupplier(s, systemUser).supplier);

  // Sample 1: All verified, one expiring soon
  const s1Docs = documentService.listSupplierDocuments(created[0].id).documents;
  const pdfBuffer = Buffer.from('%PDF-1.4\n%SupplierGuard sample document\n', 'utf8');

  documentService.addOrUploadDocument(
    created[0].id,
    {
      documentId: s1Docs[0].id,
      type: s1Docs[0].type,
      referenceNumber: '27AABCA1234F1Z5',
      issueDate: addDaysIso(-300),
      expiryDate: addDaysIso(365),
    },
    {
      originalname: 'gst-apex.pdf',
      mimetype: 'application/pdf',
      size: pdfBuffer.length,
      buffer: pdfBuffer,
    },
    systemUser
  );
  documentService.reviewDocument(
    s1Docs[0].id,
    { status: 'Verified', remarks: 'GST registration details matched manually.' },
    systemUser
  );

  documentService.addOrUploadDocument(
    created[0].id,
    {
      documentId: s1Docs[1].id,
      type: s1Docs[1].type,
      referenceNumber: 'BL-PUNE-9921',
      issueDate: addDaysIso(-340),
      expiryDate: addDaysIso(15), // expiring soon
    },
    {
      originalname: 'business-licence-apex.pdf',
      mimetype: 'application/pdf',
      size: pdfBuffer.length,
      buffer: pdfBuffer,
    },
    systemUser
  );
  documentService.reviewDocument(
    s1Docs[1].id,
    { status: 'Verified', remarks: 'Valid municipal trade licence; renewal due soon.' },
    systemUser
  );

  documentService.addOrUploadDocument(
    created[0].id,
    {
      documentId: s1Docs[2].id,
      type: s1Docs[2].type,
      title: 'ISO 9001:2015 Certificate',
      referenceNumber: 'ISO-9001-7781',
      issueDate: addDaysIso(-200),
      expiryDate: addDaysIso(500),
    },
    {
      originalname: 'iso-apex.pdf',
      mimetype: 'application/pdf',
      size: pdfBuffer.length,
      buffer: pdfBuffer,
    },
    systemUser
  );
  documentService.reviewDocument(
    s1Docs[2].id,
    { status: 'Verified', remarks: 'ISO certificate verified manually.' },
    systemUser
  );

  // Sample 2: 1 Submitted, 1 Rejected, 1 Missing
  const s2Docs = documentService.listSupplierDocuments(created[1].id).documents;
  documentService.addOrUploadDocument(
    created[1].id,
    {
      documentId: s2Docs[0].id,
      type: s2Docs[0].type,
      referenceNumber: '29AABCG5678M1Z2',
      issueDate: addDaysIso(-60),
      expiryDate: addDaysIso(300),
    },
    {
      originalname: 'gst-greenleaf.pdf',
      mimetype: 'application/pdf',
      size: pdfBuffer.length,
      buffer: pdfBuffer,
    },
    systemUser
  );

  documentService.addOrUploadDocument(
    created[1].id,
    {
      documentId: s2Docs[1].id,
      type: s2Docs[1].type,
      referenceNumber: 'BL-KA-1102',
      issueDate: addDaysIso(-120),
      expiryDate: addDaysIso(240),
    },
    {
      originalname: 'licence-blurry.pdf',
      mimetype: 'application/pdf',
      size: pdfBuffer.length,
      buffer: pdfBuffer,
    },
    systemUser
  );
  documentService.reviewDocument(
    s2Docs[1].id,
    { status: 'Rejected', remarks: 'Seal and registration number illegible. Re-upload clear scan.' },
    systemUser
  );

  // Sample 3: 1 Expired, 2 Missing
  const s3Docs = documentService.listSupplierDocuments(created[2].id).documents;
  documentService.addOrUploadDocument(
    created[2].id,
    {
      documentId: s3Docs[0].id,
      type: s3Docs[0].type,
      referenceNumber: 'GST-SG-4490',
      issueDate: addDaysIso(-400),
      expiryDate: addDaysIso(-10), // already expired
    },
    {
      originalname: 'gst-swifthaul-old.pdf',
      mimetype: 'application/pdf',
      size: pdfBuffer.length,
      buffer: pdfBuffer,
    },
    systemUser
  );
}

const PORT = Number(process.env.PORT || 4000);

const { app, db, supplierService, documentService } = createApp();
seedIfEmpty({ db, supplierService, documentService });

app.listen(PORT, () => {
  console.log(`SupplierGuard Member 2 API running on http://localhost:${PORT}`);
});
