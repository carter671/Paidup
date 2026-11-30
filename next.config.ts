import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  serverExternalPackages: ["plaid", "pdf-lib", "xlsx", "better-auth"],
};

export default nextConfig;
