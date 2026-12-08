const securityHeaders = [
    { key: "X-Frame-Options", value: "SAMEORIGIN" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    // La carte propose la géolocalisation ; le reste n'est utilisé nulle part.
    { key: "Permissions-Policy", value: "geolocation=(self), camera=(), microphone=(), payment=(), usb=()" },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
    poweredByHeader: false,
    output: "standalone",
    agentRules: false,
    allowedDevOrigins: ["carte-fh.localhost"],
    // geoip-lite lit ses bases à l'exécution : hors bundle (le Dockerfile retire celle des villes).
    serverExternalPackages: ["geoip-lite"],
    async headers() {
        return [{ source: "/:path*", headers: securityHeaders }];
    },
};

export default nextConfig;
