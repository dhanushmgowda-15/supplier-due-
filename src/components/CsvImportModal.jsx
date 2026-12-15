import React, { useState } from 'react';
import { Upload, X } from 'lucide-react';

const SAMPLE_CSV = `name,registrationNumber,category,contactName,email,phone,location,address
Nordic Steel Works,REG-SE-55102,Raw Materials,Erik Lind,erik@nordicsteel.example,+46-8-555-0192,Stockholm,12 Harbor Way
Pacific BioPack,REG-US-22910,Packaging,Maya Chen,maya@pacificbiopack.example,+1-415-555-0133,San Francisco,450 Pier Ave`;

export function CsvImportModal({ onClose, onPreview, onCommit }) {
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleFileLoad(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setPreview(null);
  }

  async function handlePreview() {
    setError('');
    setBusy(true);
    try {
      const res = await onPreview(csvText);
      setPreview(res);
    } catch (err) {
      setError(err.message || 'CSV preview failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleCommit() {
    setError('');
    setBusy(true);
    try {
      const res = await onCommit(csvText);
      setPreview(res);
      onClose();
    } catch (err) {
      setError(err.message || 'CSV import failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="CSV Bulk Import">
      <div className="modal">
        <div className="modal-header">
          <h2 className="modal-title">Bulk Import Suppliers (CSV)</h2>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close modal">
            <X size={16} />
          </button>
        </div>

        <p className="muted" style={{ marginTop: 0 }}>
          Required headers: <code>name, registrationNumber, category, contactName, email, phone, location</code>
          . Duplicates are automatically detected before import.
        </p>

        {error && <div className="alert alert-danger">{error}</div>}

        <div className="form-field" style={{ marginBottom: '0.75rem' }}>
          <label htmlFor="csv-file">Upload CSV File</label>
          <input id="csv-file" type="file" accept=".csv,text/csv" className="input" onChange={handleFileLoad} />
        </div>

        <div className="form-field">
          <label htmlFor="csv-text">Or Paste CSV Rows</label>
          <textarea
            id="csv-text"
            className="textarea"
            rows={5}
            value={csvText}
            onChange={(e) => {
              setCsvText(e.target.value);
              setPreview(null);
            }}
          />
        </div>

        {preview && (
          <div style={{ marginTop: '1rem' }}>
            <div className="alert alert-info">
              Preview: <strong>{preview.validCount}</strong> valid ·{' '}
              <strong>{preview.duplicateCount}</strong> duplicate(s) ·{' '}
              <strong>{preview.invalidCount}</strong> invalid
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Row</th>
                    <th>Supplier</th>
                    <th>Reg. No</th>
                    <th>Validation</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((r) => (
                    <tr key={r.rowNumber}>
                      <td>#{r.rowNumber}</td>
                      <td>{r.name || '—'}</td>
                      <td>{r.registrationNumber || '—'}</td>
                      <td>
                        {r.status === 'valid' ? (
                          <span className="badge badge-verified">Valid</span>
                        ) : (
                          <span className="badge badge-rejected">
                            {r.status}: {r.errors.join('; ')}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="actions-row" style={{ justifyContent: 'flex-end', marginTop: '1rem' }}>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn" disabled={busy} onClick={handlePreview}>
            Validate &amp; Preview
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || !preview || preview.validCount === 0}
            onClick={handleCommit}
          >
            <Upload size={15} /> Import {preview ? preview.validCount : ''} Valid Row(s)
          </button>
        </div>
      </div>
    </div>
  );
}
