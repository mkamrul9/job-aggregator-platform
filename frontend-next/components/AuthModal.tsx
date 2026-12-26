'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useAuth, BackendSyncError } from '../lib/auth-context';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function AuthModal({ isOpen, onClose }: AuthModalProps) {
  const { signIn, signUp, sendPasswordReset, activateDemoMode, isEmulator, status, retrySync } = useAuth();

  const [tab, setTab] = useState<'signin' | 'register' | 'forgot'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const emailInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    emailInputRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, tab]);

  if (!isOpen) return null;

  const handleQuickFill = () => {
    setEmail('farhan.ahmed@example.com');
    setPassword('CandidatePass2026!');
    setName('Farhan Ahmed');
    setLocalError('');
  };

  const handleDemoModeClick = () => {
    activateDemoMode();
    onClose();
  };

  const handleRetrySync = async () => {
    setLoading(true);
    setLocalError('');
    try {
      await retrySync();
      setSuccessMsg('Your account is ready.');
      setTimeout(() => {
        onClose();
      }, 700);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setLocalError(`Synchronization retry failed: ${msg}. Please check backend connection.`);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    setSuccessMsg('');

    if (!email.includes('@') || !email.includes('.')) {
      setLocalError('Please provide a valid candidate email address.');
      return;
    }

    if (tab === 'forgot') {
      setLoading(true);
      try {
        await sendPasswordReset(email);
        setSuccessMsg(
          'If an account is associated with this email address, a password reset link has been dispatched.',
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        setLocalError(msg);
      } finally {
        setLoading(false);
      }
      return;
    }

    if (password.length < 6) {
      setLocalError('Password must contain at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      if (tab === 'signin') {
        await signIn(email, password);
        setSuccessMsg('You are signed in.');
      } else {
        const res = await signUp(email, password, name || 'New Candidate');
        if (res.emailVerificationSent) {
          setSuccessMsg('Your account is ready. Check your email to verify your address.');
        } else {
          setSuccessMsg('Your account is ready. We could not send the verification email yet; you can send it again from your profile.');
        }
      }
      setTimeout(() => {
        onClose();
      }, 700);
    } catch (err: unknown) {
      if (err instanceof BackendSyncError || (err as { name?: string })?.name === 'BackendSyncError') {
        setLocalError(
          `You are signed in, but your account could not be loaded: ${(err as Error).message}. Try again below; you do not need to type your password again.`
        );
      } else {
        const msg = err instanceof Error ? err.message : String(err);
        setLocalError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="modal-dialog">
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '1rem',
            paddingBottom: '0.75rem',
            borderBottom: '1px solid var(--seekers-border-subtle)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <div
              className="brand-mark"
              style={{ width: '24px', height: '24px', fontSize: '12px' }}
            >
              S
            </div>
            <h2
              id="auth-modal-title"
              style={{
                fontFamily: 'var(--font-heading)',
                fontSize: '1.15rem',
                fontWeight: 700,
                color: 'var(--seekers-text-primary)',
              }}
            >
              {tab === 'signin'
                ? 'Sign in'
                : tab === 'register'
                  ? 'Create your account'
                  : 'Reset Password'}
            </h2>
          </div>

          <button
            type="button"
            className="btn-ghost"
            onClick={onClose}
            style={{ width: '32px', height: '32px', minHeight: '32px', padding: 0 }}
            aria-label="Close modal"
          >
            ✕
          </button>
        </div>

        {/* Real Auth Status Pill */}
        <div
          style={{
            backgroundColor: isEmulator ? 'var(--seekers-success-dim)' : 'var(--seekers-bg-surface)',
            border: isEmulator
              ? '1px solid var(--seekers-success-border)'
              : '1px solid var(--seekers-border-subtle)',
            borderRadius: 'var(--radius-sm)',
            padding: '0.65rem 0.85rem',
            marginBottom: '1rem',
            fontSize: '0.75rem',
            color: 'var(--seekers-text-secondary)',
            lineHeight: 1.4,
          }}
        >
          {isEmulator ? (
            <span>
              <strong style={{ color: 'var(--seekers-success)' }}>Test sign-in:</strong> local development accounts only.
            </span>
          ) : (
            <span>
              An account lets you save jobs, track applications and get alerts.
            </span>
          )}
        </div>

        {/* Tab Toggle */}
        <div
          style={{
            display: 'flex',
            backgroundColor: 'var(--seekers-bg-surface)',
            padding: '0.25rem',
            borderRadius: 'var(--radius-sm)',
            marginBottom: '1.25rem',
          }}
        >
          <button
            type="button"
            style={{
              flex: 1,
              minHeight: '36px',
              border: 'none',
              borderRadius: 'var(--radius-xs)',
              background: tab === 'signin' ? 'var(--seekers-bg-elevated)' : 'transparent',
              color: tab === 'signin' ? 'var(--seekers-text-primary)' : 'var(--seekers-text-secondary)',
              fontWeight: tab === 'signin' ? 600 : 500,
              cursor: 'pointer',
              fontSize: '0.8125rem',
            }}
            onClick={() => {
              setTab('signin');
              setLocalError('');
              setSuccessMsg('');
            }}
          >
            Sign in
          </button>
          <button
            type="button"
            style={{
              flex: 1,
              minHeight: '36px',
              border: 'none',
              borderRadius: 'var(--radius-xs)',
              background: tab === 'register' ? 'var(--seekers-bg-elevated)' : 'transparent',
              color: tab === 'register' ? 'var(--seekers-text-primary)' : 'var(--seekers-text-secondary)',
              fontWeight: tab === 'register' ? 600 : 500,
              cursor: 'pointer',
              fontSize: '0.8125rem',
            }}
            onClick={() => {
              setTab('register');
              setLocalError('');
              setSuccessMsg('');
            }}
          >
            Create account
          </button>
          <button
            type="button"
            style={{
              flex: 1,
              minHeight: '36px',
              border: 'none',
              borderRadius: 'var(--radius-xs)',
              background: tab === 'forgot' ? 'var(--seekers-bg-elevated)' : 'transparent',
              color: tab === 'forgot' ? 'var(--seekers-text-primary)' : 'var(--seekers-text-secondary)',
              fontWeight: tab === 'forgot' ? 600 : 500,
              cursor: 'pointer',
              fontSize: '0.8125rem',
            }}
            onClick={() => {
              setTab('forgot');
              setLocalError('');
              setSuccessMsg('');
            }}
          >
            Reset
          </button>
        </div>

        {isEmulator && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '1rem',
          }}
        >
          <span style={{ fontSize: '0.75rem', color: 'var(--seekers-text-muted)' }}>
            Need a test account?
          </span>
          <button
            type="button"
            onClick={handleQuickFill}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--seekers-success)',
              fontSize: '0.75rem',
              cursor: 'pointer',
              textDecoration: 'underline',
              padding: 0,
            }}
          >
            Fill one in
          </button>
        </div>
        )}

        {/* Error / Success Banners */}
        {localError && (
          <div
            style={{
              backgroundColor: 'var(--seekers-danger-dim)',
              border: '1px solid var(--seekers-danger-border)',
              color: 'var(--seekers-danger)',
              padding: '0.65rem 0.85rem',
              borderRadius: 'var(--radius-sm)',
              fontSize: '0.8125rem',
              marginBottom: '1rem',
              lineHeight: 1.4,
            }}
          >
            <div>{localError}</div>
            {status === 'SYNC_ERROR' && (
              <div style={{ marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={handleRetrySync}
                  disabled={loading}
                  style={{
                    backgroundColor: 'var(--seekers-success)',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: 'var(--radius-xs)',
                    padding: '0.35rem 0.65rem',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    cursor: loading ? 'not-allowed' : 'pointer',
                    opacity: loading ? 0.7 : 1,
                  }}
                >
                  {loading ? 'Trying again…' : 'Try again'}
                </button>
              </div>
            )}
          </div>
        )}

        {successMsg && (
          <div
            style={{
              backgroundColor: 'var(--seekers-success-dim)',
              border: '1px solid var(--seekers-brand-border)',
              color: 'var(--seekers-success)',
              padding: '0.65rem 0.85rem',
              borderRadius: 'var(--radius-sm)',
              fontSize: '0.8125rem',
              marginBottom: '1rem',
              lineHeight: 1.4,
            }}
          >
            {successMsg}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {tab === 'register' && (
            <div>
              <label
                htmlFor="auth-name-input"
                style={{
                  display: 'block',
                  fontSize: '0.8125rem',
                  fontWeight: 500,
                  color: 'var(--seekers-text-secondary)',
                  marginBottom: '0.35rem',
                }}
              >
                Full name
              </label>
              <input
                id="auth-name-input"
                type="text"
                className="filter-select"
                style={{ width: '100%', boxSizing: 'border-box' }}
                placeholder="e.g. Farhan Ahmed"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required={tab === 'register'}
                disabled={loading}
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email-input"
              style={{
                display: 'block',
                fontSize: '0.8125rem',
                fontWeight: 500,
                color: 'var(--seekers-text-secondary)',
                marginBottom: '0.35rem',
              }}
            >
              Email
            </label>
            <input
              ref={emailInputRef}
              id="auth-email-input"
              type="email"
              className="filter-select"
              style={{ width: '100%', boxSizing: 'border-box' }}
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={loading}
              autoComplete="email"
            />
          </div>

          {tab !== 'forgot' && (
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '0.35rem',
                }}
              >
                <label
                  htmlFor="auth-password-input"
                  style={{
                    fontSize: '0.8125rem',
                    fontWeight: 500,
                    color: 'var(--seekers-text-secondary)',
                  }}
                >
                  Password
                </label>
                {tab === 'signin' && (
                  <button
                    type="button"
                    onClick={() => setTab('forgot')}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--seekers-text-muted)',
                      fontSize: '0.75rem',
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <input
                id="auth-password-input"
                type="password"
                className="filter-select"
                style={{ width: '100%', boxSizing: 'border-box' }}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={loading}
                autoComplete={tab === 'signin' ? 'current-password' : 'new-password'}
              />
            </div>
          )}

          <button
            type="submit"
            className="btn-primary"
            style={{ width: '100%', marginTop: '0.5rem', justifyContent: 'center' }}
            disabled={loading}
          >
            {loading ? (
              <span>One moment…</span>
            ) : tab === 'signin' ? (
              'Sign in'
            ) : tab === 'register' ? (
              'Create account'
            ) : (
              'Send reset link'
            )}
          </button>
        </form>

        {/* Distinct Demo Mode Boundary */}
        <div
          style={{
            marginTop: '1.5rem',
            paddingTop: '1rem',
            borderTop: '1px solid var(--seekers-border-subtle)',
            textAlign: 'center',
          }}
        >
          <p
            style={{
              fontSize: '0.75rem',
              color: 'var(--seekers-text-muted)',
              marginBottom: '0.65rem',
            }}
          >
            Just looking around?
          </p>
          <button
            type="button"
            className="btn-secondary"
            onClick={handleDemoModeClick}
            style={{
              width: '100%',
              justifyContent: 'center',
              fontSize: '0.8125rem',
              borderColor: 'var(--seekers-brand-border)',
              color: 'var(--seekers-brand-strong)',
            }}
          >
            Try the demo with sample data
          </button>
        </div>
      </div>
    </div>
  );
}
