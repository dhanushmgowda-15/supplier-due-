import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.js';

const OFFICER_HEADERS = {
  'x-user-id': 'officer-1',
  'x-user-role': 'COMPLIANCE_OFFICER',
  'x-user-name': 'Priya Officer',
};

const STAFF_HEADERS = {
  'x-user-id': 'staff-1',
  'x-user-role': 'PROCUREMENT_STAFF',
  'x-user-name': 'Alex Staff',
};

const VALID_PDF = Buffer.from('%PDF-1.4\n%Valid test PDF\n', 'utf8');
const VALID_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);

function addDaysIso(days) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

describe('Documents & Verification API', () => {
  let tmpDir;
  let ctx;
  let supplierId;
  let checklistDocs;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-doc-test-'));
    ctx = createApp({ dbPath: ':memory:', storageDir: tmpDir });

    const supRes = await request(ctx.app)
      .post('/api/suppliers')
      .set(STAFF_HEADERS)
      .send({
        name: 'GreenLeaf Packaging',
        registrationNumber: 'REG-IN-44109',
        category: 'Packaging',
        contactName: 'Ananya Nair',
        email: 'ananya@greenleaf.example',
        phone: '+91-98450-33445',
        location: 'Bengaluru, India',
      });
    supplierId = supRes.body.supplier.id;

    const docsRes = await request(ctx.app)
      .get(`/api/suppliers/${supplierId}/documents`)
      .set(STAFF_HEADERS);
    checklistDocs = docsRes.body.documents;
  });

  afterEach(() => {
    ctx.db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('seeds required documents as Missing and exposes missing list', async () => {
    expect(checklistDocs).toHaveLength(3);
    expect(checklistDocs.every((d) => d.mandatory && d.status === 'Missing')).toBe(true);

    const compRes = await request(ctx.app)
      .get(`/api/suppliers/${supplierId}/compliance`)
      .set(STAFF_HEADERS);

    expect(compRes.status).toBe(200);
    expect(compRes.body.complianceStatus).toBe('NON_COMPLIANT');
    expect(compRes.body.missingDocuments).toHaveLength(3);
    expect(compRes.body.verificationMode).toBe('MANUAL_VERIFICATION');
  });

  it('blocks unsupported, spoofed, and oversized uploads', async () => {
    const gstDoc = checklistDocs.find((d) => d.type === 'GST_REGISTRATION');

    // Unsupported MIME/ext
    const txtRes = await request(ctx.app)
      .post(`/api/suppliers/${supplierId}/documents`)
      .set(STAFF_HEADERS)
      .field('documentId', gstDoc.id)
      .field('type', gstDoc.type)
      .attach('file', Buffer.from('hello world'), {
        filename: 'notes.txt',
        contentType: 'text/plain',
      });
    expect(txtRes.status).toBe(400);

    // Spoofed PDF content (exe/text claiming application/pdf)
    const spoofRes = await request(ctx.app)
      .post(`/api/suppliers/${supplierId}/documents`)
      .set(STAFF_HEADERS)
      .field('documentId', gstDoc.id)
      .field('type', gstDoc.type)
      .attach('file', Buffer.from('MZ-not-a-pdf'), {
        filename: 'fake.pdf',
        contentType: 'application/pdf',
      });
    expect(spoofRes.status).toBe(400);

    // Oversized (> 5 MB)
    const bigBuffer = Buffer.concat([VALID_PDF, Buffer.alloc(5 * 1024 * 1024 + 64)]);
    const bigRes = await request(ctx.app)
      .post(`/api/suppliers/${supplierId}/documents`)
      .set(STAFF_HEADERS)
      .field('documentId', gstDoc.id)
      .field('type', gstDoc.type)
      .attach('file', bigBuffer, {
        filename: 'huge.pdf',
        contentType: 'application/pdf',
      });
    expect(bigRes.status).toBe(413);
  });

  it('stores uploaded files privately, never exposes public URLs, and supports authorized download & review', async () => {
    const gstDoc = checklistDocs.find((d) => d.type === 'GST_REGISTRATION');
    const emittedEvents = [];
    ctx.eventBus.on('*', (ev) => emittedEvents.push(ev));

    const uploadRes = await request(ctx.app)
      .post(`/api/suppliers/${supplierId}/documents`)
      .set(STAFF_HEADERS)
      .field('documentId', gstDoc.id)
      .field('type', 'GST_REGISTRATION')
      .field('referenceNumber', '29AABCG5678M1Z2')
      .field('issueDate', addDaysIso(-30))
      .field('expiryDate', addDaysIso(15))
      .attach('file', VALID_PNG, {
        filename: 'gst-cert.png',
        contentType: 'image/png',
      });

    expect(uploadRes.status).toBe(201);
    const uploaded = uploadRes.body.document;
    expect(uploaded.status).toBe('Submitted');
    expect(uploaded.expiringSoon).toBe(true);
    expect(uploaded.storageKey).toBeTruthy();
    expect(uploaded.publicUrl).toBeUndefined();
    expect(fs.existsSync(path.join(tmpDir, uploaded.storageKey))).toBe(true);

    // Authorized download returns private file with nosniff
    const dlRes = await request(ctx.app)
      .get(`/api/documents/${uploaded.id}/download`)
      .set(OFFICER_HEADERS);
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.compare(dlRes.body, VALID_PNG)).toBe(0);

    // Reject without remarks fails
    const rejectNoRemarks = await request(ctx.app)
      .patch(`/api/documents/${uploaded.id}`)
      .set(OFFICER_HEADERS)
      .send({ status: 'Rejected', remarks: '' });
    expect(rejectNoRemarks.status).toBe(400);

    // Verify with remarks
    const verifyRes = await request(ctx.app)
      .patch(`/api/documents/${uploaded.id}`)
      .set(OFFICER_HEADERS)
      .send({ status: 'Verified', remarks: 'GSTIN manually verified against certificate.' });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.document.status).toBe('Verified');
    expect(verifyRes.body.document.reviewedBy).toBe('Priya Officer');
    expect(verifyRes.body.document.reviewedAt).toBeTruthy();
    expect(verifyRes.body.document.remarks).toBe('GSTIN manually verified against certificate.');

    expect(emittedEvents.map((e) => e.eventType)).toEqual(
      expect.arrayContaining(['document.submitted', 'document.reviewed'])
    );
  });

  it('automatically marks past-expiry documents as Expired and prevents verifying expired docs', async () => {
    const licDoc = checklistDocs.find((d) => d.type === 'BUSINESS_LICENSE');

    const uploadExpiredRes = await request(ctx.app)
      .post(`/api/suppliers/${supplierId}/documents`)
      .set(STAFF_HEADERS)
      .field('documentId', licDoc.id)
      .field('type', 'BUSINESS_LICENSE')
      .field('referenceNumber', 'BL-OLD-01')
      .field('issueDate', addDaysIso(-400))
      .field('expiryDate', addDaysIso(-5))
      .attach('file', VALID_PDF, {
        filename: 'expired-lic.pdf',
        contentType: 'application/pdf',
      });

    expect(uploadExpiredRes.status).toBe(201);
    expect(uploadExpiredRes.body.document.status).toBe('Expired');
    expect(uploadExpiredRes.body.document.isExpired).toBe(true);

    const verifyExpiredRes = await request(ctx.app)
      .patch(`/api/documents/${licDoc.id}`)
      .set(OFFICER_HEADERS)
      .send({ status: 'Verified', remarks: 'Trying to verify expired' });
    expect(verifyExpiredRes.status).toBe(400);
  });
});
