import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: process.env.DIGEST_PACKAGE === "1" ? "standalone" : undefined,
  outputFileTracingExcludes: {
    "/*": [
      "./data/**",
      "./data-e2e/**",
      "./data-verify/**",
      "./storage/papers/**",
      "./.env*",
      "./dist/**",
    ],
  },
  serverExternalPackages: ["better-sqlite3", "sqlite-vec", "@napi-rs/canvas", "unpdf"],
  webpack: (config) => {
    config.resolve.alias.canvas = false;
    return config;
  },
};

export default nextConfig;
