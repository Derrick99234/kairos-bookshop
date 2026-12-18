import type { NextConfig } from "next";

/**
 * The shop is exported as plain files (`npm run build` → out/) and served by Apache on the
 * InterServer DirectAdmin server, with the PHP API in out/api. public/.htaccess handles what a
 * Node server used to: per-item pages, /files and /sitemap.xml, and the /about redirect.
 */
const nextConfig: NextConfig = {
  output: "export",
  // Every page becomes <path>/index.html, which Apache serves for "<path>/" without extra rules.
  trailingSlash: true,
  // No Next.js image server in a static export (the site uses plain <img> tags anyway).
  images: { unoptimized: true },
};

export default nextConfig;
