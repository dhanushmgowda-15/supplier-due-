const API_BASE = '/api';

export class ApiError extends Error {
  constructor(status, data) {
    super(data?.message || `Request failed with status ${status}`);
    this.status = status;
    this.data = data;
  }
}

function buildAuthHeaders(user) {
  if (!user) return {};
  return {
    'x-user-id': user.id,
    'x-user-role': user.role,
    'x-user-name': user.name,
  };
}

async function request(path, { method = 'GET', body, user, isFormData = false } = {}) {
  const headers = {
    ...buildAuthHeaders(user),
  };
  if (!isFormData && body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    throw new ApiError(res.status, data || { message: res.statusText });
  }
  return data;
}

export const api = {
  listSuppliers(filters = {}, user) {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, val]) => {
      if (val !== undefined && val !== '' && val !== 'ALL') {
        params.set(key, String(val));
      }
    });
    const qs = params.toString();
    return request(`/suppliers${qs ? `?${qs}` : ''}`, { user });
  },

  getSupplier(id, user) {
    return request(`/suppliers/${id}`, { user });
  },

  createSupplier(payload, user) {
    return request('/suppliers', { method: 'POST', body: payload, user });
  },

  updateSupplier(id, payload, user) {
    return request(`/suppliers/${id}`, { method: 'PATCH', body: payload, user });
  },

  archiveSupplier(id, active, user) {
    return request(`/suppliers/${id}/archive`, {
      method: 'POST',
      body: { active },
      user,
    });
  },

  importSuppliersCsv(csv, dryRun, user) {
    return request(`/suppliers/import?dryRun=${dryRun ? 'true' : 'false'}`, {
      method: 'POST',
      body: { csv, dryRun },
      user,
    });
  },

  listSupplierDocuments(supplierId, user) {
    return request(`/suppliers/${supplierId}/documents`, { user });
  },

  uploadSupplierDocument(supplierId, formData, user) {
    return request(`/suppliers/${supplierId}/documents`, {
      method: 'POST',
      body: formData,
      isFormData: true,
      user,
    });
  },

  listReviewQueue(status, user) {
    const qs = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
    return request(`/documents/queue${qs}`, { user });
  },

  reviewDocument(documentId, payload, user) {
    return request(`/documents/${documentId}`, {
      method: 'PATCH',
      body: payload,
      user,
    });
  },

  async downloadPrivateDocument(documentId, user) {
    const res = await fetch(`${API_BASE}/documents/${documentId}/download`, {
      headers: buildAuthHeaders(user),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: res.statusText }));
      throw new ApiError(res.status, err);
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },

  getDocumentTypes(user) {
    return request('/meta/document-types', { user });
  },
};
