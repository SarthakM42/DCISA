// next.config.js
// ─────────────────────────────────────────────────────────────────────────────
// CRITICAL: Puppeteer must be treated as an external server-only package.
// Without this, Next.js will try to bundle puppeteer for the browser, which
// will fail because it uses Node.js APIs (fs, child_process, etc.)
// ─────────────────────────────────────────────────────────────────────────────

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Tell webpack NOT to bundle these — they are used only on the server
  serverExternalPackages: ["puppeteer", "puppeteer-core"],

  webpack: (config, { isServer }) => {
    if (!isServer) {
      // Prevent client bundle from trying to resolve Node-only modules
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
        child_process: false,
      };
    }
    return config;
  },
};

export default nextConfig;
