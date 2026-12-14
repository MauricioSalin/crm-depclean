import { networkInterfaces } from 'node:os'

const localNetworkAddresses = Object.values(networkInterfaces())
  .flatMap((addresses) => addresses ?? [])
  .filter((address) => address.family === 'IPv4' && !address.internal)
  .map((address) => address.address)

/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ['127.0.0.1', ...localNetworkAddresses],
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  async headers() {
    return [{ source: '/frotas/sw.js', headers: [{ key: 'Service-Worker-Allowed', value: '/frotas' }, { key: 'Cache-Control', value: 'no-cache' }] }, { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }]
  },
}

export default nextConfig
