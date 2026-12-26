'use client';

import React, { useState } from 'react';
import { Bookmark } from 'lucide-react';
import { RecommendedJob, JobSummary } from '../lib/mock-data';
import { formatSalary, formatTimeAgo, readable } from '@/lib/format';

interface RecommendationsWorkspaceProps {
  recommendations: RecommendedJob[];
  isColdStart: boolean;
  isLoading: boolean;
  error: string | null;
  savedJobIds: Set<string>;
  trackedJobIds: Set<string>;
  onToggleSave: (e: React.MouseEvent, job: JobSummary) => void;
  onTrackApplication: (job: JobSummary) => void;
  onSelectJob: (job: JobSummary) => void;
  onDismiss: (jobId: string, reason?: string) => void;
  undoDismissJob: { id: string; title: string } | null;
  onUndoDismiss: (jobId: string) => void;
  onGoToProfile: () => void;
  onOpenAuth: () => void;
  isAuthenticated: boolean;
  isDemoMode: boolean;
  onRetry?: () => void;
}

export default function RecommendationsWorkspace({
  recommendations,
  isColdStart,
  isLoading,
  error,
  savedJobIds,
  trackedJobIds,
  onToggleSave,
  onTrackApplication,
  onSelectJob,
  onDismiss,
  undoDismissJob,
  onUndoDismiss,
  onGoToProfile,
  onOpenAuth,
  isAuthenticated,
  isDemoMode,
  onRetry,
}: RecommendationsWorkspaceProps) {
  const [expandedReasons, setExpandedReasons] = useState<Set<string>>(
    new Set(),
  );
  const [dismissModalJob, setDismissModalJob] = useState<RecommendedJob | null>(
    null,
  );
  const [selectedDismissReason, setSelectedDismissReason] =
    useState<string>('NOT_INTERESTED');

  const toggleReason = (id: string) => {
    setExpandedReasons((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleConfirmDismiss = () => {
    if (dismissModalJob) {
      onDismiss(dismissModalJob.id, selectedDismissReason);
      setDismissModalJob(null);
      setSelectedDismissReason('NOT_INTERESTED');
    }
  };

  return (
    <div className="recommendations-workspace">
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: '1.25rem',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <h1
              style={{
                fontFamily: 'var(--font-heading)',
                fontSize: '1.35rem',
                fontWeight: 700,
                color: 'var(--seekers-text-primary)',
              }}
            >
              Jobs for you
            </h1>
          </div>
          <p
            style={{
              fontSize: '0.875rem',
              color: 'var(--seekers-text-secondary)',
              marginTop: '0.2rem',
            }}
          >
            Open jobs that fit the skills and preferences in your profile.
          </p>
        </div>
      </div>

      {/* Undo Dismissal Banner */}
      {undoDismissJob && (
        <div
          role="status"
          aria-live="polite"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0.75rem 1rem',
            marginBottom: '1.25rem',
            backgroundColor: 'var(--seekers-bg-surface)',
            border: '1px solid var(--seekers-border)',
            borderRadius: 'var(--radius-md)',
            boxShadow: 'var(--shadow-md)',
          }}
        >
          <div style={{ fontSize: '0.875rem', color: 'var(--seekers-text-primary)' }}>
            Dismissed <strong>{undoDismissJob.title}</strong>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onUndoDismiss(undoDismissJob.id)}
            style={{
              padding: '0.35rem 0.8rem',
              fontSize: '0.8125rem',
              fontWeight: 600,
            }}
          >
            Undo
          </button>
        </div>
      )}

      {/* Unauthenticated in Live Mode */}
      {!isAuthenticated && !isDemoMode && (
        <div
          className="empty-state-card"
          style={{
            padding: '2.5rem 1.5rem',
            textAlign: 'center',
            backgroundColor: 'var(--seekers-surface)',
            borderRadius: 'var(--radius-lg)',
            border: '1px solid var(--seekers-border)',
          }}
        >
          <h2
            style={{
              fontSize: '1.2rem',
              fontWeight: 700,
              color: 'var(--seekers-text-primary)',
              marginBottom: '0.5rem',
            }}
          >
            See jobs that fit you
          </h2>
          <p
            style={{
              color: 'var(--seekers-text-secondary)',
              fontSize: '0.875rem',
              maxWidth: '520px',
              margin: '0 auto 1.5rem',
              lineHeight: 1.5,
            }}
          >
            Sign in and add your skills. We will show jobs that match, and say why each one was picked.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onOpenAuth}
            style={{ minHeight: '44px', padding: '0 1.5rem' }}
          >
            Sign in
          </button>
        </div>
      )}

      {/* Cold Start Banner */}
      {(isAuthenticated || isDemoMode) && isColdStart && (
        <div
          style={{
            padding: '1rem 1.25rem',
            marginBottom: '1.5rem',
            backgroundColor: 'var(--seekers-brand-soft)',
            border: '1px solid var(--seekers-brand-border)',
            borderRadius: 'var(--radius-md)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          <div style={{ flex: 1, minWidth: '260px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                fontWeight: 600,
                color: 'var(--seekers-brand-strong)',
                fontSize: '0.9rem',
                marginBottom: '0.25rem',
              }}
            >
              Tell us about your skills
            </div>
            <p
              style={{
                fontSize: '0.8125rem',
                color: 'var(--seekers-text-secondary)',
                margin: 0,
                lineHeight: 1.4,
              }}
            >
              Add your skills and the job titles you want to your profile to get better matches. Until then, here are some open jobs.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onGoToProfile}
            style={{
              padding: '0.45rem 1rem',
              fontSize: '0.8125rem',
              fontWeight: 600,
              minHeight: '40px',
            }}
          >
            Add my skills
          </button>
        </div>
      )}

      {/* Loading state */}
      {isLoading && (
        <div
          style={{
            textAlign: 'center',
            padding: '3rem 0',
            color: 'var(--seekers-text-secondary)',
          }}
        >
          <div
            className="spinner"
            style={{ margin: '0 auto 1rem', width: '28px', height: '28px' }}
          />
          <p style={{ fontSize: '0.875rem' }}>
            Finding jobs that fit you…
          </p>
        </div>
      )}

      {/* Error state */}
      {error && !isLoading && (
        <div
          role="alert"
          style={{
            padding: '1rem 1.25rem',
            backgroundColor: 'var(--seekers-danger-dim)',
            border: '1px solid var(--seekers-danger-border)',
            borderRadius: 'var(--radius-md)',
            color: 'var(--seekers-danger)',
            fontSize: '0.875rem',
            marginBottom: '1rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div>{error}</div>
          {onRetry && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onRetry}
              style={{
                padding: '0.35rem 0.8rem',
                fontSize: '0.8125rem',
                fontWeight: 600,
              }}
            >
              Try again
            </button>
          )}
        </div>
      )}

      {/* Empty State */}
      {!isLoading &&
        !error &&
        recommendations.length === 0 &&
        (isAuthenticated || isDemoMode) && (
          <div
            className="empty-state-card"
            style={{
              padding: '2.5rem 1.5rem',
              textAlign: 'center',
              backgroundColor: 'var(--seekers-surface)',
              borderRadius: 'var(--radius-lg)',
              border: '1px solid var(--seekers-border)',
            }}
          >
            <h2
              style={{
                fontSize: '1.2rem',
                fontWeight: 700,
                color: 'var(--seekers-text-primary)',
                marginBottom: '0.5rem',
              }}
            >
              No matching jobs right now
            </h2>
            <p
              style={{
                color: 'var(--seekers-text-secondary)',
                fontSize: '0.875rem',
                maxWidth: '480px',
                margin: '0 auto 1.5rem',
              }}
            >
              No open job meets your minimum salary, location and workplace choices. Loosen one of them to see more.
            </p>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onGoToProfile}
              style={{ minHeight: '44px', padding: '0 1.5rem' }}
            >
              Change my preferences
            </button>
          </div>
        )}

      {/* Recommendations List */}
      {!isLoading && recommendations.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {recommendations.map((job) => {
            const isSaved = savedJobIds.has(job.id);
            const isReasonExpanded = expandedReasons.has(job.id);
            const reasons = job.match_reasons;

            return (
              <article key={job.id} className="job-card match-card">
                <span className="company-mark" aria-hidden="true">{job.company.trim().charAt(0).toUpperCase() || '?'}</span>

                <div className="job-card-body">
                  <h2 className="job-card-title">
                    <button type="button" onClick={() => onSelectJob(job)}>{job.title}</button>
                  </h2>
                  <p className="job-card-company"><strong>{job.company}</strong>{job.location ? ` · ${job.location}` : ''}</p>

                  <div className="job-card-facts">
                    {!isColdStart && <span className={`badge ${job.score >= 75 ? 'badge-success' : 'badge-accent'}`}>{job.score}% match</span>}
                    {job.salary && <span className="badge badge-salary">{formatSalary(job.salary)}</span>}
                    {job.remote_eligibility && job.remote_eligibility !== 'UNSPECIFIED' && (
                      <span className="badge badge-remote">{job.remote_eligibility === 'FULLY_REMOTE' ? 'Remote' : readable(job.remote_eligibility)}</span>
                    )}
                    {job.seniority && job.seniority !== 'UNSPECIFIED' && <span className="badge badge-seniority">{readable(job.seniority)}</span>}
                    {job.published_at && <span className="match-age">{formatTimeAgo(job.published_at)}</span>}
                  </div>

                  <div className="match-why">
                    {!isColdStart && <p>{reasons.matched_skills?.length ? reasons.overall_summary : 'This job does not list any of your skills.'}</p>}
                    <button type="button" className="link-btn" aria-expanded={isReasonExpanded} onClick={() => toggleReason(job.id)}>
                      {isReasonExpanded ? 'Hide details' : 'Why this job?'}
                    </button>
                    {isReasonExpanded && (
                      <dl>
                        <dt>Skills you have</dt>
                        <dd>{reasons.matched_skills?.length ? reasons.matched_skills.join(', ') : 'None of the listed skills yet'}</dd>
                        {reasons.missing_skills?.length > 0 && (<><dt>Also asked for</dt><dd>{reasons.missing_skills.join(', ')}</dd></>)}
                        {reasons.location_reason && (<><dt>Location</dt><dd>{reasons.location_reason}</dd></>)}
                        {reasons.seniority_reason && (<><dt>Level</dt><dd>{reasons.seniority_reason}</dd></>)}
                        {reasons.compensation_reason && (<><dt>Salary</dt><dd>{reasons.compensation_reason}</dd></>)}
                      </dl>
                    )}
                  </div>

                  <div className="match-actions">
                    <a href={`/api/v1/jobs/${job.id}/outbound`} target="_blank" rel="noopener noreferrer" className="btn btn-primary">Apply</a>
                    <button type="button" className="btn btn-secondary" disabled={trackedJobIds.has(job.id)} onClick={() => onTrackApplication(job)}>{trackedJobIds.has(job.id) ? 'Tracked' : 'Track application'}</button>
                    <button type="button" className="btn btn-ghost" onClick={() => setDismissModalJob(job)}>Not for me</button>
                  </div>
                </div>

                <button
                  type="button"
                  className={`btn-save-bookmark ${isSaved ? 'saved' : ''}`}
                  onClick={(e) => onToggleSave(e, job)}
                  aria-label={isSaved ? `Unsave ${job.title}` : `Save ${job.title}`}
                  title={isSaved ? 'Saved' : 'Save job'}
                >
                  <Bookmark size={18} fill={isSaved ? 'currentColor' : 'none'} />
                </button>
              </article>
            );
          })}
        </div>
      )}

      {/* Dismiss Reason Modal */}
      {dismissModalJob && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="dismiss-dialog-title"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(29, 28, 25, 0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '1rem',
          }}
        >
          <div
            style={{
              backgroundColor: 'var(--seekers-surface)',
              border: '1px solid var(--seekers-border)',
              borderRadius: 'var(--radius-lg)',
              maxWidth: '440px',
              width: '100%',
              padding: '1.5rem',
              boxShadow: 'var(--shadow-md)',
            }}
          >
            <h3
              id="dismiss-dialog-title"
              style={{
                fontSize: '1.1rem',
                fontWeight: 700,
                color: 'var(--seekers-text-primary)',
                marginBottom: '0.5rem',
              }}
            >
              Hide this job
            </h3>
            <p
              style={{
                fontSize: '0.85rem',
                color: 'var(--seekers-text-secondary)',
                marginBottom: '1rem',
              }}
            >
              What is wrong with <strong>{dismissModalJob.title}</strong>? Your answer improves what we show you and does not change your profile.
            </p>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
                marginBottom: '1.25rem',
              }}
            >
              {[
                { id: 'NOT_INTERESTED', label: 'Not interested in this role' },
                { id: 'WRONG_LOCATION', label: 'Wrong location / remote model' },
                { id: 'UNDERQUALIFIED', label: 'Skills or seniority too advanced' },
                { id: 'OVERQUALIFIED', label: 'Position too junior' },
                { id: 'OTHER', label: 'Other / Listing issue' },
              ].map((reason) => (
                <label
                  key={reason.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    fontSize: '0.85rem',
                    color: 'var(--seekers-text-primary)',
                    cursor: 'pointer',
                    padding: '0.4rem 0.6rem',
                    borderRadius: 'var(--radius-sm)',
                    backgroundColor:
                      selectedDismissReason === reason.id
                        ? 'var(--seekers-info-dim)'
                        : 'transparent',
                  }}
                >
                  <input
                    type="radio"
                    name="dismissReason"
                    value={reason.id}
                    checked={selectedDismissReason === reason.id}
                    onChange={(e) => setSelectedDismissReason(e.target.value)}
                  />
                  <span>{reason.label}</span>
                </label>
              ))}
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '0.5rem',
              }}
            >
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDismissModalJob(null)}
                style={{ padding: '0.4rem 0.9rem', fontSize: '0.85rem' }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleConfirmDismiss}
                style={{ padding: '0.4rem 0.9rem', fontSize: '0.85rem' }}
              >
                Hide job
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

