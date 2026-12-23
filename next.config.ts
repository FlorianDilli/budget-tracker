import type { NextConfig } from "next";

/**
 * STATIC_EXPORT=true builds a folder of plain files (out/) for GitHub Pages.
 * The app needs no server: the only route file, /api/health, is a check used by
 * hosted previews. It is a .ts file, so limiting pages to .tsx leaves it out.
 */
const isStatic = process.env.STATIC_EXPORT === "true";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || undefined;

const nextConfig: NextConfig = isStatic
  ? { output: "export", basePath, pageExtensions: ["tsx"], images: { unoptimized: true } }
  : {};

export default nextConfig;
