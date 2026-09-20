import type {
  DecisionReport,
  DecisionVerdict,
  EditorState,
  Health,
  ItemInput,
  Job,
  JobSummary,
  MatchingReport,
  ProductSpecification,
  ProductSummary,
} from '../types'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init)

  if (!response.ok) {
    const detail = await response
      .json()
      .then((body) => body?.detail)
      .catch(() => null)

    throw new Error(detail ?? `Request failed (${response.status})`)
  }

  return response.json() as Promise<T>
}

export const api = {
  health: () => request<Health>('/api/health'),

  list: () => request<JobSummary[]>('/api/extractions'),

  get: (id: string) => request<Job>(`/api/extractions/${id}`),

  sample: () => request<Job>('/api/extractions/sample'),

  upload: (file: File) => {
    const body = new FormData()
    body.append('file', file)
    return request<JobSummary>('/api/extractions', { method: 'POST', body })
  },

  products: () => request<ProductSummary[]>('/api/products'),

  matching: (id: string) =>
    request<MatchingReport>(`/api/extractions/${id}/matching`),

  /** productKey null means the owner decided no catalog product fits. */
  chooseProduct: (id: string, index: number, productKey: string | null) =>
    request<MatchingReport>(`/api/extractions/${id}/matching/${index}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_key: productKey }),
    }),

  resetMatch: (id: string, index: number) =>
    request<MatchingReport>(`/api/extractions/${id}/matching/${index}`, {
      method: 'DELETE',
    }),

  confirmMatch: (id: string, index: number) =>
    request<MatchingReport>(
      `/api/extractions/${id}/matching/${index}/confirmation`,
      { method: 'PUT' },
    ),

  unconfirmMatch: (id: string, index: number) =>
    request<MatchingReport>(
      `/api/extractions/${id}/matching/${index}/confirmation`,
      { method: 'DELETE' },
    ),

  /** Saved to the product itself, so future tenders reuse it. */
  saveSpecification: (productKey: string, specification: ProductSpecification) =>
    request<unknown>(`/api/products/${productKey}/specifications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(specification),
    }),

  report: (id: string) => request<DecisionReport>(`/api/extractions/${id}/report`),

  /** verdict null keeps the verdict decided by the rules. */
  saveDecision: (id: string, verdict: DecisionVerdict | null, note: string) =>
    request<DecisionReport>(`/api/extractions/${id}/report/decision`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ verdict, note }),
    }),

  editor: (id: string) => request<EditorState>(`/api/extractions/${id}/editor`),

  pdfUrl: (id: string) => `/api/extractions/${id}/pdf`,

  saveItem: (id: string, index: number, item: ItemInput) =>
    request<EditorState>(`/api/extractions/${id}/items/${index}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item),
    }),

  addItem: (id: string, item: ItemInput) =>
    request<EditorState>(`/api/extractions/${id}/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item),
    }),

  undoItem: (id: string, index: number) =>
    request<EditorState>(`/api/extractions/${id}/items/${index}/changes`, {
      method: 'DELETE',
    }),

  setExcluded: (id: string, index: number, value: boolean) =>
    request<EditorState>(`/api/extractions/${id}/items/${index}/excluded`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value }),
    }),

  setReviewed: (id: string, index: number, value: boolean) =>
    request<EditorState>(`/api/extractions/${id}/items/${index}/reviewed`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value }),
    }),
}
