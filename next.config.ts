import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pdfkit reads its font metrics from disk at runtime; keep it outside the bundle and ship the files.
  serverExternalPackages: ["pdfkit", "mammoth"],
  outputFileTracingIncludes: {
    "/api/export": ["./node_modules/pdfkit/js/data/**", "./lib/fonts/**", "./lib/brand/**"],
  },
};

export default nextConfig;
