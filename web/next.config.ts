import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Local browser tests use the loopback IP while Next's dev host defaults to localhost.
  allowedDevOrigins: ["127.0.0.1"],
  // The API serves photos; the web app only renders them through <img>, so no remote image config is needed.
  async redirects() {
    return [
      { source: "/analyze", destination: "/start", permanent: false },
      { source: "/passport/:id", destination: "/p/:id", permanent: false },
      { source: "/sample", destination: "/report/sample", permanent: false },
    ];
  },
};

export default nextConfig;
