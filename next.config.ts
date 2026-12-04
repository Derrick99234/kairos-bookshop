import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    // The About page became About the Author; keep old links working.
    return [{ source: "/about", destination: "/about-the-author", permanent: true }];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "kairosbookshop.org",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
        pathname: "/**",
      },
    ],
  },
};

export default nextConfig;
