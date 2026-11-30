import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["plaid", "pdf-lib", "xlsx", "better-auth"],
};

export default nextConfig;
