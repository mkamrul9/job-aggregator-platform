import type { Metadata } from 'next';
import TextPage from '@/components/TextPage';

// The contact details come from the server's settings
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Privacy | Seekers',
  description: 'What Seekers stores about you, why, for how long, and how to download or delete it.',
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage() {
  return (
    <TextPage title="Privacy" updated="30 December 2026">
      <p>
        You can search and apply for jobs without an account. Seekers does not sell your data, show ads, or use
        advertising or analytics trackers.
      </p>

      <h2>Without an account</h2>
      <ul>
        <li>
          <strong>Visits.</strong> The server writes a short log with your IP address, the time and the page you
          opened. It is used to keep the site working and safe, and is overwritten as it fills up.
        </li>
        <li>
          <strong>Resume check and resume maker.</strong> A resume you check, or a file you make, is worked on in the
          server&apos;s memory and is not saved there. The resume you are writing is kept in your own browser.
        </li>
        <li>
          <strong>Apply buttons.</strong> We count how often each job is opened. The count is not linked to you. The
          site you apply on has its own privacy rules.
        </li>
        <li>
          <strong>Feedback and reports.</strong> We keep your message, your email address if you give one, and a
          scrambled form of your IP address that helps us stop misuse.
        </li>
      </ul>

      <h2>With an account</h2>
      <ul>
        <li>
          <strong>Sign-in.</strong> Google Firebase Authentication handles your email address and password. Your
          password goes to Google and never reaches our server. Your browser stores a token that keeps you signed in.
        </li>
        <li>
          <strong>Your profile.</strong> Name, email address, job title, skills, and the places, pay and workplace you
          prefer.
        </li>
        <li>
          <strong>Your job search.</strong> Saved jobs and searches, applications with your notes, alerts, and the
          suggestions you hide.
        </li>
        <li>
          <strong>Your resume.</strong> The PDF you upload, the skills found in it, and the resume you write in the
          resume maker. It is read by software on our own server and is not sent to an AI company.
        </li>
        <li>
          <strong>Alert emails.</strong> We send them only if you create an alert, and each one has a link to
          unsubscribe. We keep a record of recent emails and of people who unsubscribed, so nobody gets an email
          twice or against their wish.
        </li>
      </ul>
      <p>
        We use this to give you the features you ask for, and to keep the service safe.
      </p>

      <h2>Who else handles your data</h2>
      <p>
        Google, for sign-in. The company that hosts our server. The email service that delivers alerts. Employers and
        job boards get nothing from us: you give them your details yourself when you apply.
      </p>

      <h2>Download, correct or delete your data</h2>
      <ul>
        <li>
          <strong>Download.</strong> Open the account menu and choose <strong>Privacy &amp; Data Rights</strong>.
        </li>
        <li><strong>Correct.</strong> Change your details on your profile page at any time.</li>
        <li>
          <strong>Delete.</strong> You can remove your resume at any time. If you delete your account, you have 30
          days to change your mind. After that your sign-in, profile, resume, saved jobs, applications and alerts are
          erased. We keep only an internal number showing that the account was erased, and reports you sent without
          your contact details. Copies in backups go when the backups are replaced.
        </li>
      </ul>
      <p>You can also ask us to do any of this, or complain to the data protection authority where you live.</p>
    </TextPage>
  );
}
