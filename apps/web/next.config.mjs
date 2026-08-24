/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Workspace packages ship TypeScript sources.
  transpilePackages: [
    "@genesis/shared",
    "@genesis/database",
    "@genesis/blockchain",
    "@genesis/wallet",
    "@genesis/policy",
    "@genesis/ai",
    "@genesis/tools",
    "@genesis/runtime",
  ],
  webpack(config) {
    // Workspace sources use ESM-style ".js" specifiers that resolve to ".ts".
    config.resolve.extensionAlias = {
      ...config.resolve.extensionAlias,
      ".js": [".ts", ".tsx", ".js"],
    };
    return config;
  },
};

export default nextConfig;
