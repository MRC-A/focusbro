import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Revenir sur un onglet vu il y a moins de 30 s est instantané ; toute modification vide ce cache.
    staleTimes: { dynamic: 30 },
  },
};

export default nextConfig;
