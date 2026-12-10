/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**" },
    ],
  },
  experimental: {
    serverActions: { bodySizeLimit: "10mb" },
  },
  // Mobile clients hit /api/v1/* so we can evolve mobile and web on different
  // schedules. For now /v1 is an alias of the current handlers; when we ship
  // a breaking change we'll fork under /api/v2.
  async rewrites() {
    return [
      { source: "/api/v1/:path*", destination: "/api/:path*" },
    ];
  },
};

module.exports = nextConfig;
