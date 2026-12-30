import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';
import { sourceInfo } from '@/lib/sources';

export const dynamic = 'force-dynamic';

interface SitemapJob {
  id: string;
  source: string;
  changed_at: string;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const api = process.env.INGESTION_API_URL || 'http://localhost:5000';
  const res = await fetch(`${api}/api/v1/jobs/sitemap`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
  // An error keeps the last good copy at the gateway. An empty list would tell Google that every job is gone.
  if (!res.ok) throw new Error(`Job list for the sitemap returned HTTP ${res.status}`);
  const { items }: { items: SitemapJob[] } = await res.json();

  return [
    { url: SITE_URL },
    { url: `${SITE_URL}/privacy` },
    { url: `${SITE_URL}/terms` },
    ...items
      .filter((job) => sourceInfo(job.source).googleJobs)
      .map((job) => ({ url: `${SITE_URL}/jobs/${job.id}`, lastModified: job.changed_at })),
  ];
}
