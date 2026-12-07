import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // A self-contained server in .next/standalone, for the Docker image.
  output: "standalone",
  // anvilui imports CSS (the Material Symbols icon font) from its JS, so it
  // must be bundled rather than loaded by Node on the server.
  transpilePackages: ["anvilui"],
  experimental: {
    // When the connection drops, navigations and server actions wait and are
    // retried once it's back, instead of failing. See OfflineBanner.
    useOffline: true,
  },
};

export default nextConfig;
