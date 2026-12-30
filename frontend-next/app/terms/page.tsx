import type { Metadata } from 'next';
import Link from 'next/link';
import TextPage from '@/components/TextPage';

// The contact details come from the server's settings
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Terms | Seekers',
  description: 'The rules for using Seekers, and what you can and cannot expect from it.',
  alternates: { canonical: '/terms' },
};

export default function TermsPage() {
  return (
    <TextPage title="Terms of use" updated="30 December 2026">
      <p>By using Seekers you agree to these terms.</p>

      <h2>What Seekers is</h2>
      <p>
        Seekers is a search engine for jobs that other sites publish. It is not an employer or a recruiter, and it is
        not connected with the companies listed. Every application happens on the original site.
      </p>

      <h2>About the listings</h2>
      <ul>
        <li>Listings are collected automatically. They can be out of date, incomplete or wrong, so check the original page.</li>
        <li>Labels such as experience level, workplace and skills are partly worked out by software.</li>
        <li>
          Never pay to apply for a job, and be careful with requests for bank details or identity documents. Use{' '}
          <strong>Report this job</strong> if something looks wrong.
        </li>
        <li>Listings, company names and logos belong to their owners. If you own one and want it changed or removed, contact us.</li>
      </ul>

      <h2>Resume tools and suggestions</h2>
      <p>
        The resume check, resume maker and job suggestions are there to help. They cannot promise that an employer or
        its hiring software will accept your resume.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>Give correct details and keep your password to yourself.</li>
        <li>Upload only your own resume, or one you are allowed to use.</li>
        <li>You can delete your account at any time. The <Link href="/privacy">privacy page</Link> explains what happens then.</li>
      </ul>

      <h2>Fair use</h2>
      <p>
        Do not copy the listings in bulk, overload the site, try to get into other people&apos;s accounts, or use
        Seekers for anything illegal. We may limit or close accounts that do.
      </p>

      <h2>No guarantee</h2>
      <p>
        Seekers is free and provided as it is. We do our best, but cannot promise that it is always available or free
        of mistakes. Nothing here limits rights that the law gives you.
      </p>

      <h2>Changes</h2>
      <p>If these terms change, the new version and its date appear on this page.</p>
    </TextPage>
  );
}
