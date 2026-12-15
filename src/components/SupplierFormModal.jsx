import React, { useState } from 'react';
import { X } from 'lucide-react';

const CATEGORIES = [
  'Raw Materials',
  'Manufacturing',
  'Packaging',
  'Logistics',
  'Chemicals',
  'IT Services',
  'Other',
];

export function SupplierFormModal({ initialSupplier, onClose, onSave }) {
  const isEdit = Boolean(initialSupplier);
  const [form, setForm] = useState({
    name: initialSupplier?.name || '',
    registrationNumber: initialSupplier?.registrationNumber || '',
    category: initialSupplier?.category || 'Raw Materials',
    contactName: initialSupplier?.contactName || '',
    email: initialSupplier?.email || '',
    phone: initialSupplier?.phone || '',
    address: initialSupplier?.address || '',
    location: initialSupplier?.location || '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [duplicateInfo, setDuplicateInfo] = useState(null);
  const [saving, setSaving] = useState(false);

  function validateLocal() {
    const errs = {};
    if (!form.name.trim()) errs.name = 'Supplier name is required';
    if (!form.registrationNumber.trim()) {
      errs.registrationNumber = 'Business registration number is required';
    }
    if (!form.category.trim()) errs.category = 'Category is required';
    if (!form.contactName.trim()) errs.contactName = 'Contact name is required';
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      errs.email = 'Valid email is required';
    }
    if (!form.phone.trim() || form.phone.replace(/[^0-9+]/g, '').length < 6) {
      errs.phone = 'Valid phone number is required';
    }
    if (!form.location.trim()) errs.location = 'Location is required';
    return errs;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setServerError('');
    setDuplicateInfo(null);

    const errs = validateLocal();
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      await onSave(form, initialSupplier?.id || null);
      onClose();
    } catch (err) {
      setServerError(err.message || 'Failed to save supplier');
      if (err.data?.duplicate) {
        setDuplicateInfo(err.data.duplicate);
      }
      if (Array.isArray(err.data?.details)) {
        const mapped = {};
        err.data.details.forEach((d) => {
          mapped[d.field] = d.message;
        });
        setFieldErrors(mapped);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={isEdit ? 'Edit Supplier' : 'Register Supplier'}>
      <div className="modal">
        <div className="modal-header">
          <h2 className="modal-title">{isEdit ? 'Update Supplier Profile' : 'Register New Supplier'}</h2>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close modal">
            <X size={16} />
          </button>
        </div>

        {serverError && (
          <div className="alert alert-danger">
            <strong>{serverError}</strong>
            {duplicateInfo && (
              <div style={{ marginTop: 4 }}>
                Existing record: {duplicateInfo.name} ({duplicateInfo.registrationNumber}) —{' '}
                {duplicateInfo.active ? 'Active' : 'Archived'}
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-grid">
            <div className="form-field">
              <label htmlFor="sup-name">Supplier Name *</label>
              <input
                id="sup-name"
                className="input"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
              {fieldErrors.name && <div className="field-error">{fieldErrors.name}</div>}
            </div>

            <div className="form-field">
              <label htmlFor="sup-reg">Business Registration Number *</label>
              <input
                id="sup-reg"
                className="input"
                value={form.registrationNumber}
                onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })}
                placeholder="e.g. REG-IN-88421"
              />
              {fieldErrors.registrationNumber && (
                <div className="field-error">{fieldErrors.registrationNumber}</div>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="sup-cat">Category *</label>
              <select
                id="sup-cat"
                className="select"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              {fieldErrors.category && <div className="field-error">{fieldErrors.category}</div>}
            </div>

            <div className="form-field">
              <label htmlFor="sup-loc">Location *</label>
              <input
                id="sup-loc"
                className="input"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="City, Country"
              />
              {fieldErrors.location && <div className="field-error">{fieldErrors.location}</div>}
            </div>

            <div className="form-field">
              <label htmlFor="sup-contact">Primary Contact Name *</label>
              <input
                id="sup-contact"
                className="input"
                value={form.contactName}
                onChange={(e) => setForm({ ...form, contactName: e.target.value })}
              />
              {fieldErrors.contactName && (
                <div className="field-error">{fieldErrors.contactName}</div>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="sup-email">Email Address *</label>
              <input
                id="sup-email"
                type="email"
                className="input"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
              {fieldErrors.email && <div className="field-error">{fieldErrors.email}</div>}
            </div>

            <div className="form-field">
              <label htmlFor="sup-phone">Phone Number *</label>
              <input
                id="sup-phone"
                className="input"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
              {fieldErrors.phone && <div className="field-error">{fieldErrors.phone}</div>}
            </div>

            <div className="form-field">
              <label htmlFor="sup-addr">Registered Address</label>
              <input
                id="sup-addr"
                className="input"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>
          </div>

          <div className="actions-row" style={{ justifyContent: 'flex-end', marginTop: '1.25rem' }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Register Supplier'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
