'use client';

import React, { useState } from 'react';
import {
  Bell, Bookmark, ChevronDown, ClipboardList, FileText, FlaskConical, Menu, MessageSquare, Search, ShieldCheck, Sparkles, UserRound, X,
} from 'lucide-react';
import { useAuth } from '../lib/auth-context';

export type ActiveTab =
  | 'discover'
  | 'resume'
  | 'recommendations'
  | 'saved'
  | 'applications'
  | 'alerts'
  | 'profile';

interface NavbarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  savedCount: number;
  applicationsCount: number;
  alertsCount: number;
  recommendationsCount?: number;
  onOpenAuth: () => void;
  onOpenFeedback: () => void;
  onOpenDemoInfo: () => void;
  onOpenDataControl: () => void;
}

export default function Navbar({
  activeTab,
  onSelectTab,
  savedCount,
  applicationsCount,
  alertsCount,
  recommendationsCount,
  onOpenAuth,
  onOpenFeedback,
  onOpenDemoInfo,
  onOpenDataControl,
}: NavbarProps) {
  const { status, user, profile, isDemo, signOut, retrySync, exitDemoMode } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);

  const handleTabClick = (tab: ActiveTab) => {
    onSelectTab(tab);
    setMobileMenuOpen(false);
    setUserDropdownOpen(false);
  };

  const tabs = [
    { id: 'discover', label: 'Jobs', short: 'Jobs', Icon: Search, count: 0 },
    { id: 'resume', label: 'Resume tools', short: 'Resume', Icon: FileText, count: 0 },
    { id: 'recommendations', label: 'For you', short: 'For you', Icon: Sparkles, count: recommendationsCount || 0 },
    { id: 'saved', label: 'Saved', short: 'Saved', Icon: Bookmark, count: savedCount },
    { id: 'applications', label: 'Applications', short: 'Applied', Icon: ClipboardList, count: applicationsCount },
    { id: 'alerts', label: 'Alerts', short: 'Alerts', Icon: Bell, count: alertsCount },
  ] as const;

  const displayName = profile?.name || user?.displayName || user?.email || (isDemo ? 'Farhan Ahmed' : null);

  return (
    <>
      {isDemo && (
        <div className="demo-ribbon">
          <span>Demo mode: you are signed in as a made-up candidate.</span>
          <button type="button" className="btn-ghost" onClick={onOpenDemoInfo}>About the demo</button>
        </div>
      )}

      {/* Main Navbar */}
      <header className="site-nav">
        <div className="seekers-container">
          <div className="nav-content">
            {/* Brand */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
              <button type="button" className="brand-link" onClick={() => handleTabClick('discover')} aria-label="Seekers, go to jobs">
                <span className="brand-mark" aria-hidden="true"><Search size={16} strokeWidth={3} /></span>
                <span className="brand-text">Seekers</span>
              </button>

              {/* Desktop Workspace Tabs */}
              <nav
                className="workspace-tabs"
                aria-label="Candidate Navigation"
              >
                {tabs.map(({ id, label, count }) => (
                  <button key={id} type="button" id={`nav-tab-${id}`} className={`tab-item ${activeTab === id ? 'active' : ''}`}
                    aria-current={activeTab === id ? 'page' : undefined} onClick={() => handleTabClick(id)}>
                    {label}
                    {count > 0 && <span className="tab-count">{count}</span>}
                  </button>
                ))}
              </nav>
            </div>

            {/* Right Side Actions */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', position: 'relative' }}>
              <button
                type="button"
                className="btn-ghost nav-feedback"
                onClick={onOpenFeedback}
                id="nav-report-btn"
              >
                Feedback
              </button>

              {/* Auth / Sync Status indicators */}
              {status === 'SYNCING' && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    padding: '0.35rem 0.65rem',
                    borderRadius: 'var(--radius-sm)',
                    backgroundColor: 'var(--seekers-success-dim)',
                    color: 'var(--seekers-success)',
                    fontSize: '0.75rem',
                  }}
                >
                  <span className="live-pulse" style={{ width: '6px', height: '6px' }} />
                  <span>Signing in...</span>
                </div>
              )}

              {status === 'SYNC_ERROR' && (
                <button
                  type="button"
                  onClick={() => retrySync()}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    padding: '0.35rem 0.65rem',
                    borderRadius: 'var(--radius-sm)',
                    backgroundColor: 'var(--seekers-danger-dim)',
                    color: 'var(--seekers-danger)',
                    border: '1px solid var(--seekers-danger-border)',
                    fontSize: '0.75rem',
                    cursor: 'pointer',
                  }}
                  title="Try loading your account again"
                >
                  <span>Account did not load. Try again</span>
                </button>
              )}

              {/* Logged in or Demo Persona */}
              {displayName ? (
                <div style={{ position: 'relative' }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                    style={{
                      minHeight: '38px',
                      padding: '0.35rem 0.85rem',
                      fontSize: '0.8125rem',
                      borderColor: isDemo ? 'var(--seekers-brand-border)' : undefined,
                    }}
                    id="candidate-account-btn"
                  >
                    {isDemo ? <FlaskConical size={16} aria-hidden /> : <UserRound size={16} aria-hidden />}
                    <span style={{ maxWidth: '140px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {displayName}
                    </span>
                    {user?.emailVerified && (
                      <span style={{ color: 'var(--seekers-success)', fontSize: '0.75rem' }} title="Verified Candidate">
                        ✓
                      </span>
                    )}
                    <ChevronDown size={14} aria-hidden />
                  </button>

                  {/* Account Dropdown */}
                  {userDropdownOpen && (
                    <div
                      style={{
                        position: 'absolute',
                        right: 0,
                        top: '110%',
                        width: '220px',
                        backgroundColor: 'var(--seekers-bg-elevated)',
                        border: '1px solid var(--seekers-border-subtle)',
                        borderRadius: 'var(--radius-sm)',
                        boxShadow: 'var(--shadow-lg)',
                        zIndex: 100,
                        padding: '0.5rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.25rem',
                      }}
                    >
                      <div
                        style={{
                          padding: '0.5rem',
                          borderBottom: '1px solid var(--seekers-border-subtle)',
                          marginBottom: '0.25rem',
                        }}
                      >
                        <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--seekers-text-primary)' }}>
                          {displayName}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--seekers-text-muted)' }}>
                          {isDemo ? 'Portfolio Demo Persona' : user?.email}
                        </div>
                      </div>

                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => handleTabClick('profile')}
                        style={{ width: '100%', justifyContent: 'flex-start', fontSize: '0.8125rem' }}
                      >
                        Profile & Preferences
                      </button>

                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          onOpenDataControl();
                        }}
                        style={{ width: '100%', justifyContent: 'flex-start', fontSize: '0.8125rem' }}
                      >
                        Privacy & Data Rights
                      </button>

                      <div style={{ borderTop: '1px solid var(--seekers-border-subtle)', margin: '0.25rem 0' }} />

                      {isDemo ? (
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => {
                            exitDemoMode();
                            setUserDropdownOpen(false);
                          }}
                          style={{
                            width: '100%',
                            justifyContent: 'flex-start',
                            fontSize: '0.8125rem',
                            color: 'var(--seekers-brand-strong)',
                          }}
                        >
                          Exit Demo Mode
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={async () => {
                            await signOut();
                            setUserDropdownOpen(false);
                          }}
                          style={{
                            width: '100%',
                            justifyContent: 'flex-start',
                            fontSize: '0.8125rem',
                            color: 'var(--seekers-danger)',
                          }}
                        >
                          Sign Out
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={onOpenAuth}
                  style={{ minHeight: '38px', padding: '0.35rem 0.85rem', fontSize: '0.8125rem' }}
                  id="nav-signin-btn"
                >
                  Sign in
                </button>
              )}

              {/* Menu button when the tabs do not fit */}
              <button
                type="button"
                className="btn-ghost mobile-nav-toggle"
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                style={{ width: '40px', height: '40px', minHeight: '40px', padding: 0 }}
                id="mobile-nav-toggle"
                aria-label="Toggle navigation menu"
              >
                {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
              </button>
            </div>
          </div>
        </div>

        {/* Menu when the tabs do not fit */}
        {mobileMenuOpen && (
          <div
            className="mobile-nav-menu"
            style={{
              backgroundColor: 'var(--seekers-bg-elevated)',
              borderTop: '1px solid var(--seekers-border-subtle)',
              padding: '1rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.4rem',
            }}
          >
            {[...tabs, { id: 'profile', label: 'Profile and skills', Icon: UserRound, count: 0 } as const].map(({ id, label, Icon, count }) => (
              <button key={id} type="button" className={`menu-item ${activeTab === id ? 'active' : ''}`} onClick={() => handleTabClick(id)}>
                <Icon size={18} aria-hidden /> {label}
                {count > 0 && <span className="tab-count">{count}</span>}
              </button>
            ))}
            <button type="button" className="menu-item" onClick={() => { onOpenDataControl(); setMobileMenuOpen(false); }}>
              <ShieldCheck size={18} aria-hidden /> Privacy and your data
            </button>
            <button type="button" className="menu-item" onClick={() => { onOpenFeedback(); setMobileMenuOpen(false); }}>
              <MessageSquare size={18} aria-hidden /> Send feedback
            </button>
          </div>
        )}
      </header>

      {/* Phones: the main places stay within reach of a thumb */}
      <nav className="bottom-nav" aria-label="Main">
        {tabs.slice(0, 5).map(({ id, short, Icon }) => (
          <button key={id} type="button" className={activeTab === id ? 'active' : ''} aria-current={activeTab === id ? 'page' : undefined}
            onClick={() => handleTabClick(id)}>
            <Icon size={20} aria-hidden />
            {short}
          </button>
        ))}
      </nav>
    </>
  );
}
