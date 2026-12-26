import type { ResumeDraft } from './resume-draft';

export interface AtsCheck {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  points: number;
  max_points: number;
  message: string;
  fix: string | null;
}

export interface AtsReport {
  score: number;
  checks: AtsCheck[];
  keywords: { matched: string[]; missing: string[]; match_rate: number | null } | null;
  found: { skills: string[]; sections: string[]; word_count: number; page_count: number | null };
  draft: unknown;
}

const BASE = '/api/v1/resume';

async function errorMessage(res: Response): Promise<string> {
  if (res.status === 429) return 'Too many requests. Please wait a moment and try again.';
  if (res.status === 413) return 'The file is larger than 10 MB.';
  const body = await res.json().catch(() => null);
  if (typeof body?.detail === 'string') return body.detail.replace(/^[A-Z_]+: /, '');
  if (Array.isArray(body?.detail) && body.detail[0]) {
    const where = (body.detail[0].loc || []).slice(1).filter((p: unknown) => typeof p === 'string').join(' ');
    return `Please check ${where || 'your details'}: ${body.detail[0].msg}.`;
  }
  return 'The resume service is not available right now. Please try again shortly.';
}

export async function analyzeResume(input: {
  file?: Blob | null;
  fileName?: string;
  text?: string;
  jobTitle?: string;
  jobDescription?: string;
}): Promise<AtsReport> {
  const form = new FormData();
  if (input.file) form.set('file', input.file, input.fileName || 'resume.pdf');
  else form.set('resume_text', input.text || '');
  form.set('job_title', (input.jobTitle || '').slice(0, 300));
  form.set('job_description', (input.jobDescription || '').slice(0, 30_000));
  const res = await fetch(`${BASE}/ats/analyze`, { method: 'POST', body: form });
  if (!res.ok) throw new Error(await errorMessage(res));
  return res.json();
}

export async function renderResume(draft: ResumeDraft, format: 'pdf' | 'docx'): Promise<{ blob: Blob; fileName: string }> {
  const res = await fetch(`${BASE}/render/${format}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(draft),
  });
  if (!res.ok) throw new Error(await errorMessage(res));
  const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '');
  return { blob: await res.blob(), fileName: name?.[1] || `Resume.${format}` };
}
