import type { ReactNode } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import SiteFooter from './SiteFooter';
import { CONTACT_EMAIL, OPERATOR_NAME } from '@/lib/site';

/** Layout of the privacy and terms pages. */
export default function TextPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <div className="page-column">
      <header className="site-nav">
        <div className="seekers-container">
          <div className="nav-content">
            <Link href="/" className="brand-link" aria-label="Seekers, go to jobs">
              <span className="brand-mark" aria-hidden="true"><Search size={16} strokeWidth={3} /></span>
              <span className="brand-text">Seekers</span>
            </Link>
          </div>
        </div>
      </header>
      <main id="main-content" className="text-page" tabIndex={-1}>
        <h1>{title}</h1>
        <p className="text-page-date">Last updated {updated}</p>
        {children}
        <h2 id="contact">Contact</h2>
        <p>
          {OPERATOR_NAME ? `Seekers is run by ${OPERATOR_NAME}. ` : ''}
          {CONTACT_EMAIL ? (
            <>Write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> with any question or request.</>
          ) : (
            <>Use <strong>Feedback</strong> on the <Link href="/">jobs page</Link> for any question or request.</>
          )}
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
