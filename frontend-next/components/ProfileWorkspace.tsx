'use client';

import { User } from 'lucide-react';
import React, { useState } from 'react';
import { useAuth } from '../lib/auth-context';
import ResumeUpload from './ResumeUpload';

interface ProfileWorkspaceProps {
  onOpenDataControl: () => void;
  onOpenAuth: () => void;
}

export default function ProfileWorkspace({
  onOpenDataControl,
  onOpenAuth,
}: ProfileWorkspaceProps) {
  const {
    status,
    user,
    profile,
    isDemo,
    updateProfile,
    sendVerificationEmail,
  } = useAuth();

  const [newSkill, setNewSkill] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [verificationSent, setVerificationSent] = useState(false);

  const [formData, setFormData] = useState({
    name: profile?.name || '',
    title: profile?.title || '',
    minSalary: profile?.preferences?.min_salary || 0,
    remote: profile?.preferences?.remote_preference || 'UNSPECIFIED',
    locations: profile?.preferences?.locations || [],
  });

  const handleToggleEdit = () => {
    if (!isEditing) {
      setFormData({
        name: profile?.name || '',
        title: profile?.title || '',
        minSalary: profile?.preferences?.min_salary || 0,
        remote: profile?.preferences?.remote_preference || 'UNSPECIFIED',
        locations: profile?.preferences?.locations || [],
      });
      setIsEditing(true);
    } else {
      setIsEditing(false);
    }
    setErrorMsg('');
  };

  if (status === 'SIGNED_OUT' && !isDemo) {
    return (
      <div
        style={{
          padding: '3rem 1.5rem',
          textAlign: 'center',
          backgroundColor: 'var(--seekers-bg-surface)',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--seekers-border-subtle)',
          maxWidth: '540px',
          margin: '2rem auto',
        }}
      >
        <div className="empty-icon"><User size={26} aria-hidden="true" /></div>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--seekers-text-primary)', marginBottom: '0.5rem' }}>
          Your profile
        </h2>
        <p style={{ fontSize: '0.875rem', color: 'var(--seekers-text-secondary)', marginBottom: '1.5rem', lineHeight: 1.5 }}>
          Sign in to add your skills and job preferences. We use them to find jobs that fit you.
        </p>
        <button
          type="button"
          className="btn-primary"
          onClick={onOpenAuth}
          style={{ minHeight: '44px', padding: '0.5rem 1.5rem', justifyContent: 'center' }}
        >
          Sign in or create an account
        </button>
      </div>
    );
  }

  const activeProfile = profile || {
    id: 'guest',
    name: user?.displayName || '',
    email: user?.email || '',
    title: '',
    skills: [],
    preferences: {
      locations: [],
      remote_preference: 'UNSPECIFIED',
      min_salary: 0,
      currency: 'BDT',
    },
  };

  const handleAddSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSkill.trim()) return;
    const formatted = newSkill.trim();
    if (!activeProfile.skills.includes(formatted)) {
      const updatedSkills = [...activeProfile.skills, formatted];
      try {
        setSaving(true);
        await updateProfile({ skills: updatedSkills });
        setNewSkill('');
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        setErrorMsg(msg);
      } finally {
        setSaving(false);
      }
    } else {
      setNewSkill('');
    }
  };

  const handleRemoveSkill = async (skillToRemove: string) => {
    const updatedSkills = activeProfile.skills.filter((s) => s !== skillToRemove);
    try {
      setSaving(true);
      await updateProfile({ skills: updatedSkills });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setSaving(true);

    try {
      await updateProfile({
        name: formData.name,
        title: formData.title,
        preferences: {
          ...activeProfile.preferences,
          min_salary: Number(formData.minSalary) || 0,
          remote_preference: formData.remote,
          locations: formData.locations,
        },
      });
      setIsEditing(false);
      setSuccessMsg(
        isDemo
          ? 'Demo profile updated in local memory.'
          : 'Your profile was saved.',
      );
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleRequestVerification = async () => {
    try {
      await sendVerificationEmail();
      setVerificationSent(true);
      setSuccessMsg('Verification email sent to ' + (user?.email || ''));
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
    }
  };

  return (
    <div>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '1.25rem',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.2rem' }}>
            <h1
              style={{
                fontFamily: 'var(--font-heading)',
                fontSize: '1.35rem',
                fontWeight: 700,
                color: 'var(--seekers-text-primary)',
              }}
            >
              Your profile
            </h1>
            {isDemo && (
              <span className="demo-tag" style={{ fontSize: '0.7rem' }}>
                Demo
              </span>
            )}
          </div>
          <p style={{ fontSize: '0.875rem', color: 'var(--seekers-text-secondary)' }}>
            {isDemo
              ? 'This is sample data. Nothing you change is saved.'
              : 'We use this to find jobs that fit you.'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            type="button"
            className="btn-secondary"
            onClick={handleToggleEdit}
            disabled={saving}
          >
            {isEditing ? 'Cancel' : 'Edit profile'}
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={onOpenDataControl}
            style={{ fontSize: '0.8125rem' }}
          >
            Privacy and data
          </button>
        </div>
      </div>

      {/* Notifications */}
      {errorMsg && (
        <div
          style={{
            backgroundColor: 'var(--seekers-danger-dim)',
            border: '1px solid var(--seekers-danger-border)',
            color: 'var(--seekers-danger)',
            padding: '0.75rem 1rem',
            borderRadius: 'var(--radius-sm)',
            marginBottom: '1.25rem',
            fontSize: '0.8125rem',
          }}
        >
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div
          style={{
            backgroundColor: 'var(--seekers-success-dim)',
            border: '1px solid var(--seekers-brand-border)',
            color: 'var(--seekers-success)',
            padding: '0.75rem 1rem',
            borderRadius: 'var(--radius-sm)',
            marginBottom: '1.25rem',
            fontSize: '0.8125rem',
          }}
        >
          {successMsg}
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: '1.25rem',
        }}
      >
        {/* Left Column: Persona Details */}
        <div
          className="panel"
        >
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
            <h2 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--seekers-text-primary)' }}>
              About you
            </h2>
            {user?.emailVerified ? (
              <span
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                  fontSize: '0.75rem',
                  color: 'var(--seekers-success)',
                  backgroundColor: 'var(--seekers-success-dim)',
                  padding: '0.2rem 0.5rem',
                  borderRadius: 'var(--radius-xs)',
                }}
              >
                Email verified
              </span>
            ) : !isDemo ? (
              <button
                type="button"
                onClick={handleRequestVerification}
                disabled={verificationSent}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--seekers-brand-strong)',
                  fontSize: '0.75rem',
                  textDecoration: 'underline',
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                {verificationSent ? 'Verification Sent' : 'Verify my email'}
              </button>
            ) : null}
          </div>

          {isEditing ? (
            <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8125rem', color: 'var(--seekers-text-secondary)', marginBottom: '0.35rem' }}>
                  Full name
                </label>
                <input
                  type="text"
                  className="filter-select"
                  style={{ width: '100%', boxSizing: 'border-box' }}
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Farhan Ahmed"
                  required
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8125rem', color: 'var(--seekers-text-secondary)', marginBottom: '0.35rem' }}>
                  Job title
                </label>
                <input
                  type="text"
                  className="filter-select"
                  style={{ width: '100%', boxSizing: 'border-box' }}
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="e.g. Full-Stack Software Engineer"
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8125rem', color: 'var(--seekers-text-secondary)', marginBottom: '0.35rem' }}>
                  Preferred workplace
                </label>
                <select
                  className="filter-select"
                  style={{ width: '100%' }}
                  value={formData.remote}
                  onChange={(e) => setFormData({ ...formData, remote: e.target.value as 'UNSPECIFIED' | 'FULLY_REMOTE' | 'HYBRID' | 'ON_SITE' })}
                >
                  <option value="UNSPECIFIED">No preference</option>
                  <option value="FULLY_REMOTE">Remote</option>
                  <option value="HYBRID">Hybrid</option>
                  <option value="ON_SITE">On-site</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8125rem', color: 'var(--seekers-text-secondary)', marginBottom: '0.35rem' }}>
                  Lowest monthly salary ({activeProfile.preferences?.currency || 'BDT'})
                </label>
                <input
                  type="number"
                  className="filter-select"
                  style={{ width: '100%', boxSizing: 'border-box' }}
                  value={formData.minSalary}
                  onChange={(e) => setFormData({ ...formData, minSalary: Number(e.target.value) })}
                  min={0}
                  step={5000}
                />
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving ? 'Saving…' : 'Save changes'}
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setIsEditing(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--seekers-text-muted)' }}>Name</span>
                <div style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--seekers-text-primary)' }}>
                  {activeProfile.name || user?.displayName || 'Not set'}
                </div>
              </div>

              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--seekers-text-muted)' }}>Email</span>
                <div style={{ fontSize: '0.875rem', color: 'var(--seekers-text-secondary)' }}>
                  {activeProfile.email || user?.email || 'Not set'}
                </div>
              </div>

              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--seekers-text-muted)' }}>Title</span>
                <div style={{ fontSize: '0.875rem', color: 'var(--seekers-text-secondary)' }}>
                  {activeProfile.title || 'Not set'}
                </div>
              </div>

              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--seekers-text-muted)' }}>Preferred workplace</span>
                <div style={{ fontSize: '0.875rem', color: 'var(--seekers-text-secondary)' }}>
                  {activeProfile.preferences?.remote_preference === 'FULLY_REMOTE'
                    ? 'Remote'
                    : activeProfile.preferences?.remote_preference === 'HYBRID'
                      ? 'Hybrid'
                      : activeProfile.preferences?.remote_preference === 'ON_SITE'
                        ? 'On-site'
                        : 'No preference'}
                </div>
              </div>

              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--seekers-text-muted)' }}>Salary you want</span>
                <div style={{ fontSize: '0.875rem', color: 'var(--seekers-text-secondary)' }}>
                  {activeProfile.preferences?.min_salary
                    ? `৳${activeProfile.preferences.min_salary.toLocaleString()} / month`
                    : 'Not set'}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Candidate-Managed Skills */}
        <div
          className="panel"
        >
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
            <div>
              <h2 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--seekers-text-primary)' }}>
                Skills
              </h2>
              <p style={{ fontSize: '0.75rem', color: 'var(--seekers-text-muted)' }}>
                We match these with the skills each job asks for.
              </p>
            </div>
            <span style={{ fontSize: '0.75rem', color: 'var(--seekers-text-muted)' }}>
              {activeProfile.skills?.length || 0} skills
            </span>
          </div>

          {/* Add skill input */}
          <form onSubmit={handleAddSkill} style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}>
            <input
              type="text"
              className="filter-select"
              style={{ flex: 1 }}
              placeholder="Add a skill, for example Docker"
              value={newSkill}
              onChange={(e) => setNewSkill(e.target.value)}
              disabled={saving}
            />
            <button
              type="submit"
              className="btn-secondary"
              style={{ minHeight: '38px', padding: '0 0.85rem' }}
              disabled={saving}
            >
              Add
            </button>
          </form>

          {/* Skill Tag Cloud */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', minHeight: '44px' }}>
            {activeProfile.skills && activeProfile.skills.length > 0 ? (
              activeProfile.skills.map((skill) => (
                <span
                  key={skill}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    backgroundColor: 'var(--seekers-bg-elevated)',
                    border: '1px solid var(--seekers-border-subtle)',
                    borderRadius: 'var(--radius-xs)',
                    padding: '0.3rem 0.6rem',
                    fontSize: '0.8125rem',
                    color: 'var(--seekers-text-primary)',
                  }}
                >
                  {skill}
                  <button
                    type="button"
                    onClick={() => handleRemoveSkill(skill)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--seekers-text-muted)',
                      cursor: 'pointer',
                      padding: 0,
                      fontSize: '0.75rem',
                    }}
                    title={`Remove ${skill}`}
                    disabled={saving}
                  >
                    ✕
                  </button>
                </span>
              ))
            ) : (
              <p style={{ fontSize: '0.8125rem', color: 'var(--seekers-text-muted)' }}>
                No skills yet. Add the languages, tools and databases you know, or upload your resume.
              </p>
            )}
          </div>

          {/* P08 Candidate Resume & Extraction Review */}
          <ResumeUpload key={user?.uid || 'guest'} />
        </div>
      </div>
    </div>
  );
}
