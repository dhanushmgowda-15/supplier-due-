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

const VALID_SUPPLIER = {
  name: 'Apex Precision Metals',
  registrationNumber: 'REG-IN-88421',
  category: 'Raw Materials',
  contactName: 'Rohan Sharma',
  email: 'rohan@apex.example',
  phone: '+91-98200-11223',
  address: 'Plot 14 MIDC',
  location: 'Pune, India',
};

describe('Suppliers API', () => {
  let tmpDir;
  let ctx;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-sup-test-'));
    ctx = createApp({ dbPath: ':memory:', storageDir: tmpDir });
  });

  afterEach(() => {
    ctx.db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('validates required supplier fields, email format, and phone digits', async () => {
    const res = await request(ctx.app)
      .post('/api/suppliers')
      .set(OFFICER_HEADERS)
      .send({
        name: '',
        registrationNumber: '12',
        email: 'not-an-email',
        phone: '123',
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Validation failed');
    const fields = res.body.details.map((d) => d.field);
    expect(fields).toEqual(
      expect.arrayContaining([
        'name',
        'registrationNumber',
        'category',
        'contactName',
        'email',
        'phone',
        'location',
      ])
    );
  });

  it('creates, views, updates, filters, and archives suppliers safely', async () => {
    const createRes = await request(ctx.app)
      .post('/api/suppliers')
      .set(OFFICER_HEADERS)
      .send(VALID_SUPPLIER);

    expect(createRes.status).toBe(201);
    const created = createRes.body.supplier;
    expect(created.name).toBe('Apex Precision Metals');
    expect(created.active).toBe(true);
    expect(created.complianceSummary.missingCount).toBe(3);

    // View
    const getRes = await request(ctx.app)
      .get(`/api/suppliers/${created.id}`)
      .set(OFFICER_HEADERS);
    expect(getRes.status).toBe(200);
    expect(getRes.body.supplier.registrationNumber).toBe('REG-IN-88421');

    // Update
    const patchRes = await request(ctx.app)
      .patch(`/api/suppliers/${created.id}`)
      .set(OFFICER_HEADERS)
      .send({ location: 'Mumbai, India', phone: '+91-98200-99999' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.supplier.location).toBe('Mumbai, India');

    // Filter by query and missing docs
    const listRes = await request(ctx.app)
      .get('/api/suppliers?q=Apex&hasMissingDocs=true')
      .set(OFFICER_HEADERS);
    expect(listRes.status).toBe(200);
    expect(listRes.body.suppliers).toHaveLength(1);

    // Archive instead of deleting
    const archiveRes = await request(ctx.app)
      .post(`/api/suppliers/${created.id}/archive`)
      .set(OFFICER_HEADERS)
      .send({ active: false });
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.body.supplier.active).toBe(false);

    const activeOnlyRes = await request(ctx.app)
      .get('/api/suppliers?active=true')
      .set(OFFICER_HEADERS);
    expect(activeOnlyRes.body.suppliers).toHaveLength(0);

    const archivedRes = await request(ctx.app)
      .get('/api/suppliers?active=false')
      .set(OFFICER_HEADERS);
    expect(archivedRes.body.suppliers).toHaveLength(1);
  });

  it('detects duplicate registration numbers (case/space insensitive) on create and update', async () => {
    await request(ctx.app).post('/api/suppliers').set(OFFICER_HEADERS).send(VALID_SUPPLIER);

    const dupRes = await request(ctx.app)
      .post('/api/suppliers')
      .set(OFFICER_HEADERS)
      .send({
        ...VALID_SUPPLIER,
        name: 'Different Name',
        registrationNumber: ' reg-in-88421 ',
      });

    expect(dupRes.status).toBe(409);
    expect(dupRes.body.duplicate.registrationNumber).toBe('REG-IN-88421');

    const secondRes = await request(ctx.app)
      .post('/api/suppliers')
      .set(OFFICER_HEADERS)
      .send({
        ...VALID_SUPPLIER,
        name: 'Second Supplier',
        registrationNumber: 'REG-IN-99999',
      });
    expect(secondRes.status).toBe(201);

    const updateDupRes = await request(ctx.app)
      .patch(`/api/suppliers/${secondRes.body.supplier.id}`)
      .set(OFFICER_HEADERS)
      .send({ registrationNumber: 'REG-IN-88421' });
    expect(updateDupRes.status).toBe(409);
  });

  it('supports CSV bulk import with dry-run validation and duplicate preview', async () => {
    await request(ctx.app).post('/api/suppliers').set(OFFICER_HEADERS).send(VALID_SUPPLIER);

    const csv = [
      'name,registrationNumber,category,contactName,email,phone,location,address',
      'New Valid Co,REG-US-101,Logistics,Jane Doe,jane@new.example,+1-555-0199,Austin,100 Main St',
      'Duplicate Existing,reg-in-88421,Packaging,Bob,bob@dup.example,+1-555-0100,Delhi,1 Rd',
      'Bad Email Co,REG-US-102,Packaging,Sam,bad-email,+1-555-0111,Chicago,2 Rd',
    ].join('\n');

    const previewRes = await request(ctx.app)
      .post('/api/suppliers/import?dryRun=true')
      .set(OFFICER_HEADERS)
      .send({ csv, dryRun: true });

    expect(previewRes.status).toBe(200);
    expect(previewRes.body.validCount).toBe(1);
    expect(previewRes.body.duplicateCount).toBe(1);
    expect(previewRes.body.invalidCount).toBe(1);

    const commitRes = await request(ctx.app)
      .post('/api/suppliers/import?dryRun=false')
      .set(OFFICER_HEADERS)
      .send({ csv, dryRun: false });

    expect(commitRes.status).toBe(201);
    expect(commitRes.body.created).toHaveLength(1);
    expect(commitRes.body.created[0].name).toBe('New Valid Co');
  });
});
