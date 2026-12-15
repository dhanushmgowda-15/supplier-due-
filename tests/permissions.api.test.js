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

const AUDITOR_HEADERS = {
  'x-user-id': 'auditor-1',
  'x-user-role': 'AUDITOR',
  'x-user-name': 'Samira Auditor',
};

describe('Authentication & Role Permissions (Member 1 Integration)', () => {
  let tmpDir;
  let ctx;
  let supplierId;
  let docId;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-perm-test-'));
    ctx = createApp({ dbPath: ':memory:', storageDir: tmpDir });

    const supRes = await request(ctx.app)
      .post('/api/suppliers')
      .set(OFFICER_HEADERS)
      .send({
        name: 'Secure Supplies Ltd',
        registrationNumber: 'REG-PERM-01',
        category: 'Logistics',
        contactName: 'Lee',
        email: 'lee@secure.example',
        phone: '+1-555-0190',
        location: 'Singapore',
      });
    supplierId = supRes.body.supplier.id;
    docId = supRes.body.supplier.documents[0].id;
  });

  afterEach(() => {
    ctx.db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res1 = await request(ctx.app).get('/api/suppliers');
    expect(res1.status).toBe(401);

    const res2 = await request(ctx.app).get(`/api/documents/${docId}/download`);
    expect(res2.status).toBe(401);
  });

  it('blocks read-only AUDITOR from creating suppliers, uploading, or reviewing documents', async () => {
    const readRes = await request(ctx.app).get('/api/suppliers').set(AUDITOR_HEADERS);
    expect(readRes.status).toBe(200);

    const createRes = await request(ctx.app)
      .post('/api/suppliers')
      .set(AUDITOR_HEADERS)
      .send({ name: 'Blocked' });
    expect(createRes.status).toBe(403);

    const uploadRes = await request(ctx.app)
      .post(`/api/suppliers/${supplierId}/documents`)
      .set(AUDITOR_HEADERS)
      .field('documentId', docId)
      .field('type', 'GST_REGISTRATION')
      .field('referenceNumber', 'GST-123');
    expect(uploadRes.status).toBe(403);

    const reviewRes = await request(ctx.app)
      .patch(`/api/documents/${docId}`)
      .set(AUDITOR_HEADERS)
      .send({ status: 'Verified', remarks: 'Unauthorized' });
    expect(reviewRes.status).toBe(403);
  });

  it('allows PROCUREMENT_STAFF to upload documents but forbids verifying/rejecting them', async () => {
    const uploadRes = await request(ctx.app)
      .post(`/api/suppliers/${supplierId}/documents`)
      .set(STAFF_HEADERS)
      .field('documentId', docId)
      .field('type', 'GST_REGISTRATION')
      .field('referenceNumber', 'GST-STAFF-01');
    expect(uploadRes.status).toBe(201);

    const staffReviewRes = await request(ctx.app)
      .patch(`/api/documents/${docId}`)
      .set(STAFF_HEADERS)
      .send({ status: 'Verified', remarks: 'Staff cannot self-approve' });
    expect(staffReviewRes.status).toBe(403);

    const officerReviewRes = await request(ctx.app)
      .patch(`/api/documents/${docId}`)
      .set(OFFICER_HEADERS)
      .send({ status: 'Verified', remarks: 'Approved by Compliance Officer' });
    expect(officerReviewRes.status).toBe(200);
    expect(officerReviewRes.body.document.status).toBe('Verified');
  });

  it('supports pluggable Member 1 Bearer/custom auth verifier', async () => {
    const customCtx = createApp({
      dbPath: ':memory:',
      storageDir: tmpDir,
      authVerifier: (req) => {
        if (req.get('authorization') === 'Bearer member1-token') {
          return { id: 'm1-user', role: 'ADMIN', name: 'Member 1 Admin' };
        }
        return null;
      },
    });

    const denied = await request(customCtx.app).get('/api/suppliers').set(OFFICER_HEADERS);
    expect(denied.status).toBe(401);

    const allowed = await request(customCtx.app)
      .get('/api/suppliers')
      .set('Authorization', 'Bearer member1-token');
    expect(allowed.status).toBe(200);

    customCtx.db.close();
  });
});
