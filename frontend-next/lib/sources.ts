/** Names of the sites listings come from. Several of them ask to be credited with a link. */
const SOURCES: Record<string, { name: string; url?: string }> = {
  greenhouse: { name: 'Greenhouse' },
  ashby: { name: 'Ashby' },
  lever: { name: 'Lever' },
  himalayas: { name: 'Himalayas', url: 'https://himalayas.app' },
  arbeitnow: { name: 'Arbeitnow', url: 'https://www.arbeitnow.com' },
  jobicy: { name: 'Jobicy', url: 'https://jobicy.com' },
  remoteok: { name: 'Remote OK', url: 'https://remoteok.com' },
  remotive: { name: 'Remotive', url: 'https://remotive.com' },
};

export function sourceInfo(id: string): { name: string; url?: string } {
  return SOURCES[id.toLowerCase().replace(/-feed$/, '')] || { name: id };
}
