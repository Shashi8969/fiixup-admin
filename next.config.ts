import type { NextConfig } from 'next'
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants'

const nextConfig = (phase: string): NextConfig => ({
  // A production build must not replace a running dev server's Webpack chunks.
  distDir: phase === PHASE_DEVELOPMENT_SERVER ? '.next-dev' : '.next',
  experimental: {
    cpus: 1,
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'vpnztzzsyzgesnpihxsu.supabase.co' },
      { protocol: 'https', hostname: 'fiixup.in' },
    ],
  },
})

export default nextConfig
