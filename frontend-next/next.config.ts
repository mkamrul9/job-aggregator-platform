import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'standalone',
  experimental: {
    cpus: 1,
    workerThreads: false,
  },
  async rewrites() {
    const userServiceUrl =
      process.env.USER_SERVICE_URL ||
      process.env.NEXT_PUBLIC_USER_SERVICE_URL ||
      'http://localhost:3000';
    const resumeServiceUrl = process.env.RESUME_SERVICE_URL || 'http://localhost:8000';
    // Used when there is no gateway in front. The gateway handles these paths in production.
    return [
      {
        source: '/api/v1/resume/:path*',
        destination: `${resumeServiceUrl}/:path*`,
      },
      {
        source: '/api/v1/users/:path*',
        destination: `${userServiceUrl}/users/:path*`,
      },
      {
        source: '/api/v1/reports/:path*',
        destination: `${userServiceUrl}/reports/:path*`,
      },
      {
        source: '/api/v1/reports',
        destination: `${userServiceUrl}/reports`,
      },
      {
        source: '/reports/:path*',
        destination: `${userServiceUrl}/reports/:path*`,
      },
      {
        source: '/reports',
        destination: `${userServiceUrl}/reports`,
      },
    ];
  },
};

export default nextConfig;
