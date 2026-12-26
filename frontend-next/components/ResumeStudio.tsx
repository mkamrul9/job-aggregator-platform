'use client';

import React, { useEffect, useRef, useState } from 'react';
import ResumeBuilder from './ResumeBuilder';
import { analyzeResume, AtsReport } from '../lib/resume-api';
import { isEmptyDraft, toDraft, useResumeDraft } from '../lib/resume-draft';

export interface StudioJob {
  id: string;
  title: string;
  company: string;
  description: string;
  skills: string[];
}

interface Props {
  job: StudioJob | null;
  onClearJob: () => void;
  onFindJobs: (query: string) => void;
}

const STATUS = {
  pass: { mark: '✓', text: 'Good' },
  warn: { mark: '!', text: 'Could be better' },
  fail: { mark: '✕', text: 'Needs work' },
};

export default function ResumeStudio({ job, onClearJob, onFindJobs }: Props) {
  const { draft, setDraft, saveState, retrySave, savedToAccount } = useResumeDraft();
  const [view, setView] = useState<'check' | 'make'>('check');
  const [file, setFile] = useState<{ blob: Blob; name: string } | null>(null);
  const [usePaste, setUsePaste] = useState(false);
  const [pasted, setPasted] = useState('');
  const [jobText, setJobText] = useState('');
  const [report, setReport] = useState<AtsReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  // Move to the report once it is on the page, because it appears below the form
  useEffect(() => {
    if (!report) return;
    resultRef.current?.focus({ preventScroll: true });
    resultRef.current?.scrollIntoView({ block: 'start' });
  }, [report]);

  const check = async (source: { blob: Blob; name: string } | null) => {
    setError(null);
    if (!source && pasted.trim().length < 30) {
      setError(usePaste ? 'Paste the full text of your resume.' : 'Choose your resume file first.');
      return;
    }
    setBusy(true);
    setReport(null);
    try {
      setReport(await analyzeResume({
        file: source?.blob,
        fileName: source?.name,
        text: pasted,
        jobTitle: job?.title,
        jobDescription: job ? `${job.description}\n${job.skills.join(', ')}` : jobText,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The check failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const chooseFile = (chosen?: File) => {
    setError(null);
    if (!chosen) return;
    if (!/\.(pdf|docx|txt)$/i.test(chosen.name)) {
      setError('Choose a PDF, Word (.docx) or text file.');
    } else if (chosen.size > 10 * 1024 * 1024) {
      setError('The file is larger than 10 MB.');
    } else {
      setFile({ blob: chosen, name: chosen.name });
      setReport(null);
    }
  };

  const editResult = () => {
    if (!report) return;
    if (!isEmptyDraft(draft) && !window.confirm('Replace the resume you have in the maker with this one?')) return;
    setDraft(toDraft(report.draft));
    setNotice('We filled this in from your resume. Software misreads some layouts, so please check every field.');
    setView('make');
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="studio">
      <h1 className="studio-title">Resume tools</h1>
      <p className="studio-note">Check how hiring software reads your resume, or make a clean one it can read. Free, no account needed.</p>

      <div className="studio-switch" role="group" aria-label="Resume tools">
        <button type="button" aria-pressed={view === 'check'} onClick={() => setView('check')} id="studio-check-tab">ATS check</button>
        <button type="button" aria-pressed={view === 'make'} onClick={() => setView('make')} id="studio-make-tab">Resume maker</button>
      </div>

      {view === 'make' ? (
        <>
          {notice && <p className="studio-info" role="status">{notice}</p>}
          <ResumeBuilder draft={draft} onChange={setDraft} saveState={saveState} onRetrySave={retrySave} savedToAccount={savedToAccount}
            onCheck={(blob, name) => {
              setFile({ blob, name });
              setUsePaste(false);
              setView('check');
              void check({ blob, name });
            }} />
        </>
      ) : (
        <>
          <section className="studio-card">
            <h2>Your resume</h2>
            {usePaste ? (
              <div className="form-group">
                <label className="form-label" htmlFor="ats-text">Resume text</label>
                <textarea id="ats-text" className="input-text" rows={8} maxLength={100_000} value={pasted} onChange={(e) => setPasted(e.target.value)} />
              </div>
            ) : (
              <div className="file-picker"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); chooseFile(e.dataTransfer.files[0]); }}>
                <label className="btn-secondary" htmlFor="ats-file">{file ? 'Choose another file' : 'Choose file'}</label>
                <input id="ats-file" type="file" className="sr-only" accept=".pdf,.docx,.txt" onChange={(e) => { chooseFile(e.target.files?.[0]); e.target.value = ''; }} />
                <span>{file ? file.name : 'PDF, Word or text, up to 10 MB. You can also drop it here.'}</span>
              </div>
            )}
            <button type="button" className="btn-ghost" onClick={() => { setUsePaste(!usePaste); setError(null); }}>
              {usePaste ? 'Upload a file instead' : 'Paste text instead'}
            </button>
          </section>

          <section className="studio-card">
            <h2>The job (optional)</h2>
            {job ? (
              <div className="studio-job">
                <span>Comparing with <strong>{job.title}</strong> at {job.company}</span>
                <button type="button" className="btn-ghost" onClick={onClearJob}>Use another job</button>
              </div>
            ) : (
              <div className="form-group">
                <label className="form-label" htmlFor="ats-job">Paste the job description to see which keywords are missing</label>
                <textarea id="ats-job" className="input-text" rows={5} maxLength={30_000} value={jobText} onChange={(e) => setJobText(e.target.value)} />
              </div>
            )}
          </section>

          {error && <p className="studio-error" role="alert">{error}</p>}
          <button type="button" className="btn-primary" onClick={() => check(usePaste ? null : file)} disabled={busy} id="ats-check-btn">
            {busy ? 'Checking...' : 'Check my resume'}
          </button>
          <p className="studio-note" style={{ marginTop: '0.75rem' }}>Your file is read once to make this report and is not kept.</p>

          {report && (
            <div ref={resultRef} tabIndex={-1} id="ats-result" className="studio-result">
              <section className="studio-card">
                <h2>Result: {report.score} out of 100</h2>
                <div className="score-bar" aria-hidden="true"><span style={{ width: `${report.score}%` }} /></div>
                <p className="studio-note">This is our own score, adding up the checks below. Employers use many different systems, and none of them publish an official score.</p>
                <div className="builder-actions">
                  <button type="button" className="btn-primary" onClick={editResult} id="ats-edit-btn">Fix it in the resume maker</button>
                  {report.found.skills.length > 0 && (
                    <button type="button" className="btn-secondary" onClick={() => onFindJobs(report.found.skills[0])}>
                      Find {report.found.skills[0]} jobs
                    </button>
                  )}
                </div>
              </section>

              {report.keywords && (
                <section className="studio-card">
                  <h2>Keywords from the job</h2>
                  {report.keywords.match_rate === null ? (
                    <p className="studio-note">We could not find clear keywords in this job description.</p>
                  ) : (
                    <>
                      <h3>Missing from your resume ({report.keywords.missing.length})</h3>
                      <div className="chips">
                        {report.keywords.missing.map((k) => <span key={k} className="badge badge-danger">{k}</span>)}
                        {report.keywords.missing.length === 0 && <span className="studio-note">None. Well done.</span>}
                      </div>
                      <h3>Already there ({report.keywords.matched.length})</h3>
                      <div className="chips">
                        {report.keywords.matched.map((k) => <span key={k} className="badge badge-success">{k}</span>)}
                        {report.keywords.matched.length === 0 && <span className="studio-note">None yet.</span>}
                      </div>
                    </>
                  )}
                </section>
              )}

              <section className="studio-card">
                <h2>Checks</h2>
                <ul className="check-list">
                  {report.checks.map((c) => (
                    <li key={c.id} className={c.status}>
                      <span className="check-mark" aria-hidden="true">{STATUS[c.status].mark}</span>
                      <div>
                        <strong>{c.label}</strong> <span className="sr-only">{STATUS[c.status].text}</span>
                        <span className="check-points">{c.points}/{c.max_points}</span>
                        <p>{c.message}</p>
                        {c.fix && <p className="check-fix">{c.fix}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
