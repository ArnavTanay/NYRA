import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return { beforeFiles: [{ source: "/", destination: "/nyra.html" }], afterFiles: [], fallback: [] };
  },
  typescript: {
    ignoreBuildErrors: true,
  },
};

export default nextConfig;