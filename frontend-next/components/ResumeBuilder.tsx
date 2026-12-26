'use client';

import React, { useState } from 'react';
import {
  emptyEducation,
  emptyExperience,
  emptyProject,
  isEmptyDraft,
  ResumeDraft,
  SaveState,
} from '../lib/resume-draft';
import { renderResume } from '../lib/resume-api';

interface Props {
  draft: ResumeDraft;
  onChange: (draft: ResumeDraft) => void;
  saveState: SaveState;
  onRetrySave: () => void;
  savedToAccount: boolean;
  onCheck: (file: Blob, fileName: string) => void;
}

function Field({ id, label, value, onChange, placeholder, type = 'text', maxLength = 150 }: {
  id: string; label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string; maxLength?: number;
}) {
  return (
    <div className="form-group">
      <label className="form-label" htmlFor={id}>{label}</label>
      <input id={id} type={type} className="input-text" value={value} maxLength={maxLength} placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function Area({ id, label, value, onChange, placeholder, rows = 4, hint, maxLength }: {
  id: string; label: string; value: string; onChange: (v: string) => void; placeholder?: string; rows?: number; hint?: string; maxLength?: number;
}) {
  return (
    <div className="form-group">
      <label className="form-label" htmlFor={id}>{label}</label>
      <textarea id={id} className="input-text" rows={rows} value={value} maxLength={maxLength} placeholder={placeholder}
        aria-describedby={hint ? `${id}-hint` : undefined} onChange={(e) => onChange(e.target.value)} />
      {hint && <span id={`${id}-hint`} className="form-hint">{hint}</span>}
    </div>
  );
}

const lines = (v: string) => v.split('\n');

/** Edits a list as comma-separated text without rewriting what is being typed. */
function CommaList({ id, label, items, onChange, placeholder }: {
  id: string; label: string; items: string[]; onChange: (v: string[]) => void; placeholder?: string;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const parse = (v: string) => v.split(',').map((s) => s.trim()).filter(Boolean);
  const shown = typed !== null && parse(typed).join() === items.join() ? typed : items.join(', ');
  return (
    <Area id={id} label={label} rows={2} value={shown} placeholder={placeholder} hint="Separate with commas."
      onChange={(v) => { setTyped(v); onChange(parse(v)); }} />
  );
}

export default function ResumeBuilder({ draft, onChange, saveState, onRetrySave, savedToAccount, onCheck }: Props) {
  const [busy, setBusy] = useState<'pdf' | 'docx' | 'check' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const set = (part: Partial<ResumeDraft>) => onChange({ ...draft, ...part });

  type ListKey = 'experience' | 'projects' | 'education';
  const update = <K extends ListKey>(key: K, i: number, part: Partial<ResumeDraft[K][number]>) =>
    set({ [key]: draft[key].map((e, n) => (n === i ? { ...e, ...part } : e)) } as Partial<ResumeDraft>);
  const remove = (key: ListKey, i: number) =>
    set({ [key]: draft[key].filter((_, n) => n !== i) } as Partial<ResumeDraft>);
  const moveUp = (key: ListKey, i: number) => {
    const list = [...draft[key]] as unknown[];
    [list[i - 1], list[i]] = [list[i], list[i - 1]];
    set({ [key]: list } as Partial<ResumeDraft>);
  };

  const run = async (action: 'pdf' | 'docx' | 'check') => {
    setError(null);
    if (!draft.name.trim()) {
      setError('Add your name first.');
      document.getElementById('rb-name')?.focus();
      return;
    }
    setBusy(action);
    try {
      const { blob, fileName } = await renderResume(draft, action === 'docx' ? 'docx' : 'pdf');
      if (action === 'check') {
        onCheck(blob, fileName);
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The resume could not be created.');
    } finally {
      setBusy(null);
    }
  };

  const entryTools = (key: ListKey, i: number, name: string) => (
    <div className="entry-tools">
      {i > 0 && <button type="button" className="btn-ghost" onClick={() => moveUp(key, i)}>Move up</button>}
      <button type="button" className="btn-ghost" onClick={() => remove(key, i)} aria-label={`Remove ${name}`}>Remove</button>
    </div>
  );

  const where = savedToAccount ? 'your account' : 'this browser only';
  const saveText = {
    loading: 'Loading your resume...',
    idle: `Changes save automatically to ${where}.`,
    saving: 'Saving...',
    saved: `Saved to ${where}.`,
    error: 'Your resume could not be saved or loaded.',
  }[saveState];

  if (saveState === 'loading') return <p className="studio-note" role="status">{saveText}</p>;

  return (
    <div>
      <div className="builder-bar">
        <span className="studio-note" role="status">
          {saveText}{' '}
          {saveState === 'error' && <button type="button" className="btn-ghost" onClick={onRetrySave}>Try again</button>}
        </span>
        <div className="builder-actions">
          <button type="button" className="btn-secondary" onClick={() => run('check')} disabled={busy !== null}>
            {busy === 'check' ? 'Checking...' : 'Check this resume'}
          </button>
          <button type="button" className="btn-secondary" onClick={() => run('docx')} disabled={busy !== null}>
            {busy === 'docx' ? 'Creating...' : 'Download Word'}
          </button>
          <button type="button" className="btn-primary" onClick={() => run('pdf')} disabled={busy !== null}>
            {busy === 'pdf' ? 'Creating...' : 'Download PDF'}
          </button>
        </div>
      </div>
      {error && <p className="studio-error" role="alert">{error}</p>}

      <section className="studio-card">
        <h2>Contact details</h2>
        <div className="form-grid">
          <Field id="rb-name" label="Full name" value={draft.name} maxLength={100} onChange={(name) => set({ name })} />
          <Field id="rb-headline" label="Job title" value={draft.headline} placeholder="Backend Engineer" onChange={(headline) => set({ headline })} />
          <Field id="rb-email" label="Email" type="email" value={draft.email} onChange={(email) => set({ email })} />
          <Field id="rb-phone" label="Phone" type="tel" maxLength={50} value={draft.phone} placeholder="+880 1..." onChange={(phone) => set({ phone })} />
          <Field id="rb-location" label="Location" value={draft.location} placeholder="Dhaka, Bangladesh" onChange={(location) => set({ location })} />
          <CommaList id="rb-links" label="Links" items={draft.links} placeholder="linkedin.com/in/you, github.com/you" onChange={(links) => set({ links: links.slice(0, 8) })} />
        </div>
      </section>

      <section className="studio-card">
        <h2>Summary</h2>
        <Area id="rb-summary" label="Two or three sentences about your experience and what you are good at" value={draft.summary} maxLength={2000} onChange={(summary) => set({ summary })} />
      </section>

      <section className="studio-card">
        <h2>Experience</h2>
        {draft.experience.map((e, i) => (
          <div className="studio-entry" key={i}>
            <div className="form-grid">
              <Field id={`rb-x${i}-title`} label="Job title" value={e.title} onChange={(title) => update('experience', i, { title })} />
              <Field id={`rb-x${i}-company`} label="Company" value={e.company} onChange={(company) => update('experience', i, { company })} />
              <Field id={`rb-x${i}-start`} label="Start" maxLength={30} value={e.start} placeholder="Jan 2022" onChange={(start) => update('experience', i, { start })} />
              <Field id={`rb-x${i}-end`} label="End" maxLength={30} value={e.end} placeholder="Present" onChange={(end) => update('experience', i, { end })} />
            </div>
            <Area id={`rb-x${i}-bullets`} label="What you did" rows={5} value={e.bullets.join('\n')}
              placeholder={'Built a payments API used by 300 merchants\nReduced page load time by 40%'}
              hint="One point per line. Start with a verb and add numbers where you can."
              onChange={(v) => update('experience', i, { bullets: lines(v).slice(0, 20) })} />
            {entryTools('experience', i, e.title || 'this job')}
          </div>
        ))}
        <button type="button" className="btn-secondary" disabled={draft.experience.length >= 20}
          onClick={() => set({ experience: [...draft.experience, emptyExperience()] })}>+ Add a job</button>
      </section>

      <section className="studio-card">
        <h2>Projects</h2>
        {draft.projects.map((p, i) => (
          <div className="studio-entry" key={i}>
            <div className="form-grid">
              <Field id={`rb-p${i}-name`} label="Project" value={p.name} onChange={(name) => update('projects', i, { name })} />
              <Field id={`rb-p${i}-link`} label="Link" maxLength={300} value={p.link} onChange={(link) => update('projects', i, { link })} />
            </div>
            <Area id={`rb-p${i}-bullets`} label="What you did" rows={3} value={p.bullets.join('\n')} hint="One point per line."
              onChange={(v) => update('projects', i, { bullets: lines(v).slice(0, 12) })} />
            {entryTools('projects', i, p.name || 'this project')}
          </div>
        ))}
        <button type="button" className="btn-secondary" disabled={draft.projects.length >= 15}
          onClick={() => set({ projects: [...draft.projects, emptyProject()] })}>+ Add a project</button>
      </section>

      <section className="studio-card">
        <h2>Education</h2>
        {draft.education.map((e, i) => (
          <div className="studio-entry" key={i}>
            <div className="form-grid">
              <Field id={`rb-e${i}-degree`} label="Degree" value={e.degree} onChange={(degree) => update('education', i, { degree })} />
              <Field id={`rb-e${i}-school`} label="School" value={e.school} onChange={(school) => update('education', i, { school })} />
              <Field id={`rb-e${i}-start`} label="Start" maxLength={30} value={e.start} onChange={(start) => update('education', i, { start })} />
              <Field id={`rb-e${i}-end`} label="End" maxLength={30} value={e.end} onChange={(end) => update('education', i, { end })} />
            </div>
            <Field id={`rb-e${i}-details`} label="Details" maxLength={500} value={e.details} placeholder="CGPA, honours or relevant courses" onChange={(details) => update('education', i, { details })} />
            {entryTools('education', i, e.degree || 'this entry')}
          </div>
        ))}
        <button type="button" className="btn-secondary" disabled={draft.education.length >= 10}
          onClick={() => set({ education: [...draft.education, emptyEducation()] })}>+ Add education</button>
      </section>

      <section className="studio-card">
        <h2>Skills and more</h2>
        <CommaList id="rb-skills" label="Skills" items={draft.skills} placeholder="Python, PostgreSQL, Docker" onChange={(skills) => set({ skills: skills.slice(0, 100) })} />
        <Area id="rb-certs" label="Certifications" rows={2} value={draft.certifications.join('\n')} hint="One per line." onChange={(v) => set({ certifications: lines(v).slice(0, 25) })} />
        <CommaList id="rb-languages" label="Languages" items={draft.languages} placeholder="Bengali, English" onChange={(languages) => set({ languages: languages.slice(0, 20) })} />
      </section>

      {!isEmptyDraft(draft) && (
        <button type="button" className="btn-ghost" onClick={() => {
          if (window.confirm('Clear everything in the resume maker? This cannot be undone.')) onChange({
            name: '', headline: '', email: '', phone: '', location: '', links: [], summary: '',
            experience: [], projects: [], education: [], skills: [], certifications: [], languages: [],
          });
        }}>Clear resume</button>
      )}
    </div>
  );
}
