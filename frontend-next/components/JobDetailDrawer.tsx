'use client';

import React, { useEffect, useRef, useState } from 'react';
import { JobDetail, JobSummary } from '../lib/mock-data';
import { formatSalary, readable, formatTimeAgo } from '@/lib/format';
import { creditUrl, sourceInfo } from '../lib/sources';

export interface JobDetailDrawerProps {
  job: (JobDetail | JobSummary) | null;
  isLoadingDetail?: boolean;
  detailError?: string | null;
  onRetryDetail?: () => void;
  onClose: () => void;
  isSaved: boolean;
  onToggleSave: (e: React.MouseEvent, job: JobDetail | JobSummary) => void;
  onTrackApplication: (job: JobDetail | JobSummary) => void;
  isAlreadyTracked: boolean;
  onReportListing: (job: JobDetail | JobSummary) => void;
  onCheckResume?: (job: JobDetail) => void;
  isDemoMode?: boolean;
}

export default function JobDetailDrawer({
  job,
  isLoadingDetail = false,
  detailError = null,
  onRetryDetail,
  onClose,
  isSaved,
  onToggleSave,
  onTrackApplication,
  isAlreadyTracked,
  onReportListing,
  onCheckResume,
  isDemoMode = false,
}: JobDetailDrawerProps) {
  const drawerRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const [copy, setCopy] = useState<{ id: string; ok: boolean } | null>(null);

  // Focus trap & Escape key dismiss
  useEffect(() => {
    if (!job) return;

    // Focus close button on mount
    closeBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [job, onClose]);

  if (!job) return null;

  const jobStatus = 'status' in job && job.status ? job.status : 'ACTIVE';
  const isExpired = Boolean(job.is_expired || jobStatus === 'EXPIRED');
  const isFlagged = jobStatus === 'FLAGGED';
  const isAvailable = jobStatus === 'ACTIVE' && !isExpired && !isFlagged;

  const remoteLabel = {
    FULLY_REMOTE: 'Remote',
    HYBRID: 'Hybrid',
    ON_SITE: 'On-site',
    UNSPECIFIED: 'Not stated',
  }[job.remote_eligibility];

  const fullJob = job as Partial<JobDetail>;
  const source = sourceInfo(job.source);
  const credit = creditUrl(fullJob as JobDetail);
  const copied = copy?.id === job.id ? copy : null;

  const copyLink = () => {
    const done = (ok: boolean) => setCopy({ id: job.id, ok });
    // Browsers offer the clipboard on HTTPS pages only
    if (!navigator.clipboard) return done(false);
    navigator.clipboard.writeText(`${window.location.origin}/jobs/${job.id}`).then(() => done(true), () => done(false));
  };

  return (
    <div
      className="drawer-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-job-title"
    >
      <div className="drawer-panel" ref={drawerRef} tabIndex={-1}>
        {/* Drawer Header Controls */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '1rem 1.5rem',
            borderBottom: '1px solid var(--seekers-border-subtle)',
            backgroundColor: 'var(--seekers-bg-elevated)',
            position: 'sticky',
            top: 0,
            zIndex: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span
              className={`badge ${
                isExpired ? 'badge-danger' : isFlagged ? 'badge-warning' : 'badge-success'
              }`}
            >
              {isExpired ? 'Closed' : isFlagged ? 'Under review' : 'Open'}
            </span>
            {job.is_synthetic && (
              <span className="badge badge-accent" title="Simulated listing for testing">
                DEMO
              </span>
            )}
            <span style={{ fontSize: '0.8rem', color: 'var(--seekers-text-muted)' }}>
              Posted {formatTimeAgo(job.published_at)}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              className={`btn-save-bookmark ${isSaved ? 'saved' : ''}`}
              onClick={(e) => onToggleSave(e, job)}
              aria-label={isSaved ? 'Unsave role' : 'Save role'}
              title={isSaved ? 'Saved in workspace' : 'Save role'}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill={isSaved ? 'currentColor' : 'none'}
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
              </svg>
            </button>

            <button
              ref={closeBtnRef}
              type="button"
              className="btn-ghost"
              onClick={onClose}
              aria-label="Close job details"
              style={{ minHeight: '36px', width: '36px', padding: 0 }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Drawer Body */}
        <div style={{ padding: '1.5rem', overflowY: 'auto', flex: 1 }}>
          {/* Banner for Synthetic listing */}
          {job.is_synthetic && (
            <div
              style={{
                padding: '0.75rem 1rem',
                marginBottom: '1rem',
                backgroundColor: 'var(--seekers-info-dim)',
                border: '1px solid var(--seekers-brand-border)',
                borderRadius: 'var(--radius-sm)',
                fontSize: '0.8125rem',
                color: 'var(--seekers-text-primary)',
              }}
            >
              This is a sample job, not a real one.
            </div>
          )}

          {/* Banner for Flagged listing */}
          {isFlagged && (
            <div
              style={{
                padding: '0.75rem 1rem',
                marginBottom: '1rem',
                backgroundColor: 'var(--seekers-warning-dim)',
                border: '1px solid var(--seekers-warning-border)',
                borderRadius: 'var(--radius-sm)',
                fontSize: '0.8125rem',
                color: 'var(--seekers-brand-strong)',
              }}
            >
              We are checking this listing, so you cannot apply from here right now.
            </div>
          )}

          {/* Banner for Expired listing */}
          {isExpired && (
            <div
              style={{
                padding: '0.75rem 1rem',
                marginBottom: '1rem',
                backgroundColor: 'var(--seekers-danger-dim)',
                border: '1px solid var(--seekers-danger-border)',
                borderRadius: 'var(--radius-sm)',
                fontSize: '0.8125rem',
                color: 'var(--seekers-danger)',
              }}
            >
              This job has closed.
            </div>
          )}

          <h1
            id="drawer-job-title"
            style={{
              fontFamily: 'var(--font-heading)',
              fontSize: '1.35rem',
              fontWeight: 700,
              color: 'var(--seekers-text-primary)',
              marginBottom: '0.5rem',
            }}
          >
            {job.title}
          </h1>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.5rem 1rem',
              fontSize: '0.9375rem',
              color: 'var(--seekers-text-secondary)',
              marginBottom: '1.25rem',
            }}
          >
            <span style={{ fontWeight: 600, color: 'var(--seekers-text-primary)' }}>
              {job.company}
            </span>
            <span>•</span>
            <span>{job.location}</span>
            <span>•</span>
            <span style={{ color: 'var(--seekers-brand-strong)', fontWeight: 600 }}>
              {formatSalary(job.salary)}
            </span>
          </div>

          {/* Quick Info Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
              gap: '0.75rem',
              padding: '1rem',
              backgroundColor: 'var(--seekers-bg-surface)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--seekers-border-subtle)',
              marginBottom: '1.5rem',
            }}
          >
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--seekers-text-muted)', marginBottom: '0.2rem' }}>
                Workplace
              </div>
              <div style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--seekers-text-primary)' }}>
                {remoteLabel}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--seekers-text-muted)', marginBottom: '0.2rem' }}>
                Job type
              </div>
              <div style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--seekers-text-primary)' }}>
                {job.job_type === 'UNSPECIFIED' ? 'Not stated' : readable(job.job_type)}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--seekers-text-muted)', marginBottom: '0.2rem' }}>
                Experience
              </div>
              <div style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--seekers-text-primary)' }}>
                {job.seniority === 'UNSPECIFIED' ? 'Not stated' : readable(job.seniority)}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--seekers-text-muted)', marginBottom: '0.2rem' }}>
                Source
              </div>
              <div
                style={{
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  color: 'var(--seekers-brand-strong)',
                }}
              >
                {credit ? (
                  <a href={credit} target="_blank" rel="noopener">{source.name}</a>
                ) : (
                  source.name
                )}
              </div>
            </div>
          </div>

          {/* Outbound Application Action Bar */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem',
              marginBottom: '1.5rem',
              backgroundColor: 'var(--seekers-bg-surface)',
              border: '1px solid var(--seekers-brand-border)',
              borderRadius: 'var(--radius-md)',
              padding: '1rem',
            }}
          >
            <div style={{ display: 'grid', gap: '0.6rem' }}>
              {!isAvailable ? (
                <button
                  type="button"
                  disabled
                  className="btn-primary"
                  style={{ width: '100%', opacity: 0.5, cursor: 'not-allowed' }}
                >
                  {isExpired ? 'This job has closed' : isFlagged ? 'Under review' : 'Unavailable'}
                </button>
              ) : isDemoMode ? (
                <a
                  href={fullJob.canonical_url || '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary"
                  style={{ width: '100%', minHeight: '50px', fontSize: '1rem' }}
                  id="outbound-apply-btn"
                >
                  Apply (demo)
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                    <polyline points="15 3 21 3 21 9"></polyline>
                    <line x1="10" y1="14" x2="21" y2="3"></line>
                  </svg>
                </a>
              ) : (
                <a
                  href={`/api/v1/jobs/${job.id}/outbound`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary"
                  style={{ width: '100%', minHeight: '50px', fontSize: '1rem' }}
                  id="outbound-apply-btn"
                >
                  Apply now
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                    <polyline points="15 3 21 3 21 9"></polyline>
                    <line x1="10" y1="14" x2="21" y2="3"></line>
                  </svg>
                </a>
              )}

              <div className="action-row">
                <button
                  type="button"
                  className={`btn-secondary ${isAlreadyTracked ? 'badge-success' : ''}`}
                  onClick={() => onTrackApplication(job)}
                  id="track-application-btn"
                >
                  {isAlreadyTracked ? 'Tracked' : 'Track application'}
                </button>
                {onCheckResume && fullJob.description && (
                  <button type="button" className="btn-secondary" onClick={() => onCheckResume(job as JobDetail)} id="check-resume-btn">
                    Check my resume
                  </button>
                )}
                {!isDemoMode && (
                  <a href={`/jobs/${job.id}`} target="_blank" rel="noopener noreferrer" className="btn-secondary" id="shareable-page-btn">
                    Open full page
                  </a>
                )}
                {!isDemoMode && (
                  <button type="button" className="btn-secondary" onClick={copyLink} id="copy-link-btn">
                    <span aria-live="polite">{!copied ? 'Copy link' : copied.ok ? 'Link copied' : 'Could not copy'}</span>
                  </button>
                )}
              </div>
            </div>

            <p style={{ fontSize: '0.75rem', color: 'var(--seekers-text-muted)', lineHeight: 1.4, margin: 0 }}>
              You apply on the original site, found through {source.name}. Seekers is not connected with the employer.
            </p>
          </div>

          {/* Required Skills */}
          {job.skills && job.skills.length > 0 && (
            <div style={{ marginBottom: '1.5rem' }}>
              <h3
                style={{
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  color: 'var(--seekers-text-secondary)',
                  marginBottom: '0.5rem',
                }}
              >
                Skills
              </h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                {job.skills.map((skill, i) => (
                  <span key={i} className="skill-tag" style={{ padding: '0.25rem 0.6rem', fontSize: '0.8125rem' }}>
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* About the job */}
          <div style={{ marginBottom: '1.5rem' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--seekers-text-primary)', marginBottom: '0.5rem' }}>
              About the job
            </h3>

            {isLoadingDetail ? (
              <div style={{ padding: '1rem', color: 'var(--seekers-text-muted)', fontStyle: 'italic' }}>
                Loading the description…
              </div>
            ) : detailError ? (
              <div
                style={{
                  padding: '1rem',
                  backgroundColor: 'var(--seekers-danger-dim)',
                  border: '1px solid var(--seekers-danger-border)',
                  borderRadius: 'var(--radius-sm)',
                  color: 'var(--seekers-danger)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '1rem',
                }}
              >
                <span>{detailError}</span>
                {onRetryDetail && (
                  <button
                    type="button"
                    onClick={onRetryDetail}
                    className="btn-secondary"
                    style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem', minHeight: '30px' }}
                  >
                    Retry
                  </button>
                )}
              </div>
            ) : fullJob.description ? (
              <p style={{ color: 'var(--seekers-text-secondary)', lineHeight: 1.6, fontSize: '0.9375rem', whiteSpace: 'pre-line' }}>
                {fullJob.description}
              </p>
            ) : (
              <p style={{ color: 'var(--seekers-text-muted)', fontStyle: 'italic', fontSize: '0.875rem' }}>
                No description available.
              </p>
            )}
          </div>

          {/* Responsibilities */}
          {fullJob.responsibilities && fullJob.responsibilities.length > 0 && (
            <div style={{ marginBottom: '1.5rem' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--seekers-text-primary)', marginBottom: '0.5rem' }}>
                What you will do
              </h3>
              <ul style={{ paddingLeft: '1.25rem', color: 'var(--seekers-text-secondary)', lineHeight: 1.6 }}>
                {fullJob.responsibilities.map((item, i) => (
                  <li key={i} style={{ marginBottom: '0.35rem' }}>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Qualifications */}
          {fullJob.qualifications && fullJob.qualifications.length > 0 && (
            <div style={{ marginBottom: '1.5rem' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--seekers-text-primary)', marginBottom: '0.5rem' }}>
                What they look for
              </h3>
              <ul style={{ paddingLeft: '1.25rem', color: 'var(--seekers-text-secondary)', lineHeight: 1.6 }}>
                {fullJob.qualifications.map((item, i) => (
                  <li key={i} style={{ marginBottom: '0.35rem' }}>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Footer report issue trigger */}
          <div
            style={{
              marginTop: '2rem',
              paddingTop: '1rem',
              borderTop: '1px solid var(--seekers-border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '0.8125rem',
              color: 'var(--seekers-text-muted)',
            }}
          >
            <span>
              Listing ID: <code style={{ fontFamily: 'var(--font-mono)' }}>{job.id.substring(0, 8)}</code>
            </span>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => onReportListing(job)}
              style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem', minHeight: '30px' }}
            >
              Report this job
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
