import type { Health, Job, JobSummary } from '../types'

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
}
