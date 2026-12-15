// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.jsx';

describe('SupplierGuard Member 2 UI', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders supplier list, missing document flags, and switches roles', async () => {
    const mockSuppliers = [
      {
        id: 'sup-1',
        name: 'Apex Precision Metals',
        registrationNumber: 'REG-IN-88421',
        category: 'Raw Materials',
        contactName: 'Rohan Sharma',
        email: 'rohan@apex.example',
        phone: '+91-98200-11223',
        location: 'Pune, India',
        active: true,
        complianceSummary: {
          complianceStatus: 'NON_COMPLIANT',
          totalDocuments: 3,
          verifiedCount: 1,
          submittedCount: 0,
          missingCount: 2,
          rejectedCount: 0,
          expiredCount: 0,
          expiringSoonCount: 0,
          missingDocuments: [
            { id: 'd2', type: 'BUSINESS_LICENSE', title: 'Business Licence' },
            { id: 'd3', type: 'REQUIRED_CERTIFICATION', title: 'Required Industry Certification' },
          ],
          flaggedDocuments: [],
        },
      },
    ];

    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).includes('/meta/document-types')) {
        return new Response(JSON.stringify({ documentTypes: [], maxUploadBytes: 5242880 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (String(url).includes('/suppliers')) {
        return new Response(JSON.stringify({ suppliers: mockSuppliers, total: 1 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Apex Precision Metals')).toBeInTheDocument();
    });

    expect(screen.getByText('2 Missing')).toBeInTheDocument();
    expect(screen.getByText('Register Supplier')).toBeInTheDocument();

    // Switch role to Read-Only Auditor -> Register Supplier button disappears
    fireEvent.change(screen.getByLabelText('Role:'), {
      target: { value: 'u-auditor-1' },
    });

    await waitFor(() => {
      expect(screen.queryByText('Register Supplier')).not.toBeInTheDocument();
    });
  });
});
