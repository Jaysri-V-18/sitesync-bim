import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    resolveAlias: {
      "potree-core": "./src/lib/stubs/empty-bim-peer.ts",
      "three/examples/jsm/loaders/TTFLoader.js":
        "./src/lib/stubs/empty-bim-peer.ts",
    },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
