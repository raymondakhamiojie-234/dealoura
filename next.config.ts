import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      { source: '/orders', destination: '/dashboard/transactions', permanent: false },
      { source: '/dashboard/orders', destination: '/dashboard/transactions', permanent: false },
      { source: '/dashboard/escrow', destination: '/dashboard/transactions', permanent: false },
      { source: '/contact', destination: 'mailto:support@dealoura.com', permanent: false },
    ]
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb',
    },
  },
};

export default nextConfig;
