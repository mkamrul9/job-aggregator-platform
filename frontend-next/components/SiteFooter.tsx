import Link from 'next/link';

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="seekers-container">
        <p>Seekers collects job listings from company career pages and job boards. You apply on the original site.</p>
        <nav aria-label="About this site">
          <Link href="/">Jobs</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/privacy#contact">Contact</Link>
        </nav>
      </div>
    </footer>
  );
}
