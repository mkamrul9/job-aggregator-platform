import { Search } from 'lucide-react';
import SiteFooter from './SiteFooter';

/** The first thing the server sends, also to search engines: the heading, and grey blocks until the page is ready. */
export default function PageOutline() {
  return (
    <div className="page-outline">
      <header className="site-nav">
        <div className="seekers-container">
          <div className="nav-content">
            <span className="brand-link">
              <span className="brand-mark" aria-hidden="true"><Search size={16} strokeWidth={3} /></span>
              <span className="brand-text">Seekers</span>
            </span>
          </div>
        </div>
      </header>
      <div className="outline-body" role="status" aria-label="Loading jobs">
        <div className="hero">
          <h1>Find your next tech job</h1>
          <p>Jobs from company career pages and remote job boards, in one place. You apply on the original site.</p>
        </div>
        <span style={{ height: '68px', marginBottom: '1.5rem' }} />
        <span style={{ height: '142px' }} />
        <span style={{ height: '142px' }} />
        <span style={{ height: '142px' }} />
      </div>
      <SiteFooter />
    </div>
  );
}
