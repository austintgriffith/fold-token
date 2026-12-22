import type { NextConfig } from "next";


const nextConfig: NextConfig = {
  devIndicators: false,
  typescript: {
    ignoreBuildErrors: process.env.NEXT_PUBLIC_IGNORE_BUILD_ERROR === "true"
  },
  turbopack: {
    rules: {
      '*.css': {
        loaders: [
          '@tailwindcss/turbopack'
        ],
        as: '*.css'
      }
    }
  }
};

const isIpfs = process.env.NEXT_PUBLIC_IPFS_BUILD === "true";

if (isIpfs) {
  nextConfig.output = "export";
  nextConfig.trailingSlash = true;
  nextConfig.images = {
    unoptimized: true,
  };
}



export default nextConfig;