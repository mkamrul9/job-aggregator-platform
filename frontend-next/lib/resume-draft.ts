'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from './auth-context';

export interface ExperienceEntry { title: string; company: string; location: string; start: string; end: string; bullets: string[] }
export interface ProjectEntry { name: string; link: string; bullets: string[] }
export interface EducationEntry { degree: string; school: string; location: string; start: string; end: string; details: string }
export interface ResumeDraft {
  name: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  links: string[];
  summary: string;
  experience: ExperienceEntry[];
  projects: ProjectEntry[];
  education: EducationEntry[];
  skills: string[];
  certifications: string[];
  languages: string[];
}

export const emptyExperience = (): ExperienceEntry => ({ title: '', company: '', location: '', start: '', end: '', bullets: [] });
export const emptyProject = (): ProjectEntry => ({ name: '', link: '', bullets: [] });
export const emptyEducation = (): EducationEntry => ({ degree: '', school: '', location: '', start: '', end: '', details: '' });
export const emptyDraft = (): ResumeDraft => ({
  name: '', headline: '', email: '', phone: '', location: '', links: [], summary: '',
  experience: [], projects: [], education: [], skills: [], certifications: [], languages: [],
});

const STORAGE_KEY = 'seekers_resume_draft';
const SAVE_DELAY_MS = 1200;

const text = (v: unknown) => (typeof v === 'string' ? v : '');
const texts = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const records = (v: unknown) =>
  Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object') : [];

/** Fills in anything missing, so stored or parsed content of any age can be edited safely. */
export function toDraft(value: unknown): ResumeDraft {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  return {
    name: text(v.name), headline: text(v.headline), email: text(v.email), phone: text(v.phone),
    location: text(v.location), links: texts(v.links), summary: text(v.summary),
    experience: records(v.experience).map((e) => ({
      title: text(e.title), company: text(e.company), location: text(e.location),
      start: text(e.start), end: text(e.end), bullets: texts(e.bullets),
    })),
    projects: records(v.projects).map((p) => ({ name: text(p.name), link: text(p.link), bullets: texts(p.bullets) })),
    education: records(v.education).map((e) => ({
      degree: text(e.degree), school: text(e.school), location: text(e.location),
      start: text(e.start), end: text(e.end), details: text(e.details),
    })),
    skills: texts(v.skills), certifications: texts(v.certifications), languages: texts(v.languages),
  };
}

export function isEmptyDraft(d: ResumeDraft): boolean {
  return JSON.stringify(d) === JSON.stringify(emptyDraft());
}

export type SaveState = 'loading' | 'idle' | 'saving' | 'saved' | 'error';

function readLocal(): ResumeDraft | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? toDraft(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/**
 * The resume being edited. Guests keep it in this browser only. Signed-in candidates keep it in their
 * account, and work begun as a guest moves there when the account has no resume yet.
 */
export function useResumeDraft() {
  const { user, isDemo } = useAuth();
  const account = isDemo ? null : user;
  const [draft, setDraftState] = useState<ResumeDraft>(emptyDraft);
  const [saveState, setSaveState] = useState<SaveState>('loading');
  const pending = useRef<ResumeDraft | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    let current = true;

    const save = async (content: ResumeDraft) => {
      if (!account) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(content));
        return;
      }
      const res = await fetch('/api/v1/users/resume/draft', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${await account.getIdToken()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
        keepalive: JSON.stringify(content).length < 60_000,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    };

    const flush = async () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      const content = pending.current;
      if (!content) return;
      pending.current = null;
      if (current) setSaveState('saving');
      try {
        await save(content);
        if (current && !pending.current) setSaveState('saved');
      } catch {
        pending.current ??= content;
        if (current) setSaveState('error');
      }
    };
    flushRef.current = flush;

    const load = async () => {
      await Promise.resolve();
      if (!current) return;
      setSaveState('loading');
      const local = readLocal();
      if (!account) {
        setDraftState(local ?? emptyDraft());
        setSaveState('idle');
        return;
      }
      try {
        const res = await fetch('/api/v1/users/resume/draft', {
          headers: { Authorization: `Bearer ${await account.getIdToken()}` },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const { content } = await res.json();
        if (!current) return;
        if (!content && local && !isEmptyDraft(local)) {
          setDraftState(local);
          await save(local);
          window.localStorage.removeItem(STORAGE_KEY);
        } else {
          setDraftState(toDraft(content));
        }
        if (current) setSaveState('idle');
      } catch {
        if (current) setSaveState('error');
      }
    };
    load();

    const onHide = () => { void flush(); };
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      void flush();
      current = false;
    };
  }, [account]);

  const setDraft = useCallback((next: ResumeDraft) => {
    setDraftState(next);
    pending.current = next;
    setSaveState('saving');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flushRef.current(), SAVE_DELAY_MS);
  }, []);

  const retrySave = useCallback(() => void flushRef.current(), []);

  return { draft, setDraft, saveState, retrySave, savedToAccount: Boolean(account) };
}
