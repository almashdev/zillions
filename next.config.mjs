/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  experimental: {
    serverComponentsExternalPackages: ["sharp", "@anthropic-ai/sdk"],
  },

  images: {
    remotePatterns: [
      // SanMar product images
      { protocol: "https", hostname: "**.sanmar.com" },
      { protocol: "https", hostname: "**.sanmarcanada.com" },
      // Supabase storage
      { protocol: "https", hostname: "**.supabase.co" },
      { protocol: "https", hostname: "**.supabase.in" },
      // Placeholder images (dev only)
      { protocol: "https", hostname: "placehold.co" },
      // Stock photography for hero backgrounds
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "images.pexels.com" },
    ],
  },

  // Allow all subdomains of zillions.ca and localhost variants
  async headers() {
    return [
      {
        source: "/api/:path*",
        headers: [
          { key: "Access-Control-Allow-Credentials", value: "true" },
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Access-Control-Allow-Methods", value: "GET,POST,PUT,DELETE,OPTIONS" },
          { key: "Access-Control-Allow-Headers", value: "Content-Type, Authorization" },
        ],
      },
    ];
  },

  // Webpack: handle Fabric.js (needs browser env, lazy load)
  webpack: (config, { isServer }) => {
    if (isServer) {
      // Fabric.js is client-only — ensure it doesn't get bundled server-side
      config.externals = [...(config.externals ?? []), "fabric"];
    }
    return config;
  },
};

export default nextConfig;
