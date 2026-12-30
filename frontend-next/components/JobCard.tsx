'use client';

import React from 'react';
import { Bookmark } from 'lucide-react';
import { JobDetail, JobSummary } from '../lib/mock-data';
import { formatSalary, formatTimeAgo, readable } from '../lib/format';
import { sourceInfo } from '../lib/sources';

interface JobCardProps {
  job: JobDetail | JobSummary;
  isSelected?: boolean;
  isSaved: boolean;
  canApply?: boolean;
  onSelect: (job: JobDetail | JobSummary) => void;
  onToggleSave: (e: React.MouseEvent, job: JobDetail | JobSummary) => void;
}

const REMOTE = { FULLY_REMOTE: 'Remote', HYBRID: 'Hybrid', ON_SITE: 'On-site', UNSPECIFIED: '' } as const;

/** A plain click opens the panel (through the card). Ctrl, Cmd, Shift and middle clicks open the job's own page. */
function openInPanel(e: React.MouseEvent) {
  if (e.ctrlKey || e.metaKey || e.shiftKey) e.stopPropagation();
  else e.preventDefault();
}

export default function JobCard({ job, isSelected = false, isSaved, canApply = true, onSelect, onToggleSave }: JobCardProps) {
  const remote = REMOTE[job.remote_eligibility];
  return (
    <article
      className={`job-card ${isSelected ? 'selected' : ''}`}
      onClick={() => onSelect(job)}
      aria-label={`${job.title} at ${job.company}, ${job.location}`}
    >
      <span className="company-mark" aria-hidden="true">{job.company.trim().charAt(0).toUpperCase() || '?'}</span>

      <div className="job-card-body">
        <h2 className="job-card-title">
          {canApply ? (
            <a href={`/jobs/${job.id}`} onClick={openInPanel}>{job.title}</a>
          ) : (
            <button type="button">{job.title}</button>
          )}
        </h2>
        <p className="job-card-company"><strong>{job.company}</strong> · {job.location}</p>

        <div className="job-card-facts">
          {job.salary && <span className="badge badge-salary">{formatSalary(job.salary)}</span>}
          {remote && <span className="badge badge-remote">{remote}</span>}
          {job.job_type !== 'UNSPECIFIED' && <span className="badge badge-seniority">{readable(job.job_type)}</span>}
          {job.seniority !== 'UNSPECIFIED' && <span className="badge badge-seniority">{readable(job.seniority)}</span>}
        </div>

        <p className="job-card-foot">
          {job.skills.length > 0 && <span className="job-card-skills">{job.skills.slice(0, 5).join(', ')}{job.skills.length > 5 ? ` +${job.skills.length - 5}` : ''}</span>}
          <span>{formatTimeAgo(job.published_at)} via {sourceInfo(job.source).name}</span>
        </p>
      </div>

      <div className="job-card-side">
        <button
          type="button"
          className={`btn-save-bookmark ${isSaved ? 'saved' : ''}`}
          onClick={(e) => onToggleSave(e, job)}
          aria-label={isSaved ? `Unsave ${job.title}` : `Save ${job.title}`}
          title={isSaved ? 'Saved' : 'Save job'}
        >
          <Bookmark size={18} fill={isSaved ? 'currentColor' : 'none'} />
        </button>
        {canApply && (
          <a href={`/api/v1/jobs/${job.id}/outbound`} target="_blank" rel="noopener noreferrer" className="btn-primary card-apply"
            onClick={(e) => e.stopPropagation()} aria-label={`Apply for ${job.title} at ${job.company}`}>
            Apply
          </a>
        )}
      </div>
    </article>
  );
}
