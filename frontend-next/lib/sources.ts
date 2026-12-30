interface Source {
  name: string;
  /** Set for job boards, which ask to be credited with a link. */
  url?: string;
  /**
   * True where listings may be offered to Google's job search. Company boards only: the API terms of
   * Himalayas and Remotive forbid passing their listings on, and the other boards do not allow it in writing.
   */
  googleJobs?: boolean;
}

/** The sites listings come from. */
const SOURCES: Record<string, Source> = {
  greenhouse: { name: 'Greenhouse', googleJobs: true },
  ashby: { name: 'Ashby', googleJobs: true },
  lever: { name: 'Lever', googleJobs: true },
  himalayas: { name: 'Himalayas', url: 'https://himalayas.app' },
  arbeitnow: { name: 'Arbeitnow', url: 'https://www.arbeitnow.com' },
  jobicy: { name: 'Jobicy', url: 'https://jobicy.com' },
  remoteok: { name: 'Remote OK', url: 'https://remoteok.com' },
  remotive: { name: 'Remotive', url: 'https://remotive.com' },
};

export function sourceInfo(id: string): Source {
  return SOURCES[id.toLowerCase().replace(/-feed$/, '')] || { name: id };
}

/** Where a source's credit links to: the listing itself when known, because Remote OK and Remotive ask for that. */
export function creditUrl(job: { source: string; canonical_url?: string }): string | undefined {
  const { url } = sourceInfo(job.source);
  return url && (job.canonical_url || url);
}
