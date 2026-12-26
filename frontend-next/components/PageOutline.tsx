import { Search } from 'lucide-react';

/** The first thing the server sends: the header and grey blocks, until the page is ready to use. */
export default function PageOutline() {
  return (
    <div className="page-outline" role="status" aria-label="Loading Seekers">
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
      <div className="outline-body" aria-hidden="true">
        <span style={{ width: '45%', height: '40px' }} />
        <span style={{ width: '65%', height: '20px' }} />
        <span style={{ height: '68px', marginBottom: '1.5rem' }} />
        <span style={{ height: '142px' }} />
        <span style={{ height: '142px' }} />
        <span style={{ height: '142px' }} />
      </div>
    </div>
  );
}
