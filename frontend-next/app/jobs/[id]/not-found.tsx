import { SearchX } from 'lucide-react';
import React from 'react';
import Link from 'next/link';

export default function JobNotFound() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      style={{
        minHeight: '100vh',
        backgroundColor: 'var(--seekers-bg-base)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '2rem 1rem',
      }}
    >
      <div
        style={{
          maxWidth: '500px',
          width: '100%',
          backgroundColor: 'var(--seekers-bg-surface)',
          border: '1px solid var(--seekers-border-subtle)',
          borderRadius: 'var(--radius-lg)',
          padding: '2.5rem',
          textAlign: 'center',
          boxShadow: 'var(--shadow-md)',
        }}
      >
        <div className="empty-icon"><SearchX size={26} aria-hidden="true" /></div>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--seekers-text-primary)', marginBottom: '0.75rem' }}>
          Job not found
        </h1>
        <p style={{ color: 'var(--seekers-text-secondary)', fontSize: '0.9375rem', lineHeight: 1.6, marginBottom: '1.5rem' }}>
          This job has closed or the link is wrong. There are many more open jobs to look at.
        </p>
        <Link
          href="/"
          className="btn-primary"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            textDecoration: 'none',
            fontWeight: 600,
          }}
        >
          Back to jobs
        </Link>
      </div>
    </main>
  );
}
