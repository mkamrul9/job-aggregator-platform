'use client';

import React, { useEffect, useRef } from 'react';
import LocationInput from './LocationInput';
import { PAY_OPTIONS, POSTED_OPTIONS } from '../lib/filters';

export interface FilterState {
  q: string;
  location: string;
  remote: string;
  seniority: string;
  jobType: string;
  /** US dollars a year, 0 for any */
  minSalary: number;
  /** Days since posting, 0 for any */
  postedDays: number;
  sort: 'recent' | 'relevance' | 'salary';
}

interface MobileFilterSheetProps {
  isOpen: boolean;
  onClose: () => void;
  filters: FilterState;
  onFilterChange: (newFilters: FilterState) => void;
  onReset: () => void;
  totalFilteredCount: number;
}

export default function MobileFilterSheet({
  isOpen,
  onClose,
  filters,
  onFilterChange,
  onReset,
  totalFilteredCount
}: MobileFilterSheetProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    closeBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="bottom-sheet-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Filter Jobs"
    >
      <div className="bottom-sheet-content">
        
        {/* Header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '1.25rem',
          paddingBottom: '0.75rem',
          borderBottom: '1px solid var(--seekers-border-subtle)'
        }}>
          <h2 style={{
            fontFamily: 'var(--font-heading)',
            fontSize: '1.15rem',
            fontWeight: 700,
            color: 'var(--seekers-text-primary)'
          }}>
            Filters
          </h2>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              className="btn-ghost"
              onClick={onReset}
              style={{ fontSize: '0.8125rem', padding: '0.25rem 0.5rem', minHeight: '36px' }}
            >
              Clear all
            </button>
            <button
              ref={closeBtnRef}
              type="button"
              className="btn-ghost"
              onClick={onClose}
              aria-label="Close filters"
              style={{ width: '36px', height: '36px', minHeight: '36px', padding: 0 }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Filter Controls */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          
          {/* Location */}
          <div className="form-group">
            <label className="form-label" htmlFor="m-filter-location">Location</label>
            <LocationInput
              id="m-filter-location"
              className="input-text"
              value={filters.location}
              onCommit={(location) => onFilterChange({ ...filters, location })}
            />
          </div>

          {/* Remote Policy */}
          <div className="form-group">
            <label className="form-label" htmlFor="m-filter-remote">Workplace</label>
            <select
              id="m-filter-remote"
              className="select-input"
              value={filters.remote}
              onChange={(e) => onFilterChange({ ...filters, remote: e.target.value })}
            >
              <option value="">Any workplace</option>
              <option value="FULLY_REMOTE">Remote</option>
              <option value="HYBRID">Hybrid</option>
              <option value="ON_SITE">On-site</option>
            </select>
          </div>

          {/* Seniority */}
          <div className="form-group">
            <label className="form-label" htmlFor="m-filter-seniority">Experience level</label>
            <select
              id="m-filter-seniority"
              className="select-input"
              value={filters.seniority}
              onChange={(e) => onFilterChange({ ...filters, seniority: e.target.value })}
            >
              <option value="">Any level</option>
              <option value="ENTRY">Entry level</option>
              <option value="MID">Mid level</option>
              <option value="SENIOR">Senior</option>
              <option value="LEAD">Lead</option>
            </select>
          </div>

          {/* Job Type */}
          <div className="form-group">
            <label className="form-label" htmlFor="m-filter-type">Job type</label>
            <select
              id="m-filter-type"
              className="select-input"
              value={filters.jobType}
              onChange={(e) => onFilterChange({ ...filters, jobType: e.target.value })}
            >
              <option value="">Any job type</option>
              <option value="FULL_TIME">Full time</option>
              <option value="CONTRACT">Contract</option>
              <option value="PART_TIME">Part time</option>
              <option value="INTERNSHIP">Internship</option>
            </select>
          </div>

          {/* Date posted */}
          <div className="form-group">
            <label className="form-label" htmlFor="m-filter-posted">Date posted</label>
            <select
              id="m-filter-posted"
              className="select-input"
              value={filters.postedDays}
              onChange={(e) => onFilterChange({ ...filters, postedDays: Number(e.target.value) })}
            >
              <option value={0}>Any time</option>
              {POSTED_OPTIONS.map(({ days, label }) => <option key={days} value={days}>{label}</option>)}
            </select>
          </div>

          {/* Pay */}
          <div className="form-group">
            <label className="form-label" htmlFor="m-filter-pay">Pay</label>
            <select
              id="m-filter-pay"
              className="select-input"
              value={filters.minSalary}
              onChange={(e) => onFilterChange({ ...filters, minSalary: Number(e.target.value) })}
            >
              <option value={0}>Any pay</option>
              {PAY_OPTIONS.map(({ amount, label }) => <option key={amount} value={amount}>{label}</option>)}
            </select>
          </div>

          {/* Sort By */}
          <div className="form-group">
            <label className="form-label" htmlFor="m-filter-sort">Sort by</label>
            <select
              id="m-filter-sort"
              className="select-input"
              value={filters.sort}
              onChange={(e) => onFilterChange({ ...filters, sort: e.target.value as 'recent' | 'relevance' | 'salary' })}
            >
              <option value="recent">Newest first</option>
              <option value="salary">Highest salary</option>
              <option value="relevance">Best match</option>
            </select>
          </div>

        </div>

        {/* Footer Apply Button */}
        <div style={{ marginTop: '1.5rem', paddingTop: '1rem', borderTop: '1px solid var(--seekers-border-subtle)' }}>
          <button
            type="button"
            className="btn-primary"
            onClick={onClose}
            style={{ width: '100%', minHeight: '48px', fontSize: '1rem' }}
          >
            Show {totalFilteredCount.toLocaleString()} job{totalFilteredCount !== 1 ? 's' : ''}
          </button>
        </div>

      </div>
    </div>
  );
}
