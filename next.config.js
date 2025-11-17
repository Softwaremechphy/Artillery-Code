const path = require('path');
const { WS_CONFIG } = require('./config');

const nextConfig = {
  reactStrictMode: true,
  webpack: (config, { isServer }) => {
    // Enable WebAssembly support
    config.experiments = {
      ...config.experiments,
      asyncWebAssembly: true,
      layers: true, // Support for webpack 5 layer modules
    };

    return config;
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: `
              default-src 'self';
              script-src 'self' 'unsafe-eval' 'unsafe-inline';
              style-src 'self' 'unsafe-inline';
              img-src 'self' data: blob: http://localhost:3000;
              font-src 'self';
              connect-src 'self' http://localhost:3000 ${WS_CONFIG.getSoldierWsUrl()} ${WS_CONFIG.getKillFeedWsUrl()} ${WS_CONFIG.getStatsWsUrl()};
              worker-src 'self' blob:;
            `.replace(/\s{2,}/g, ' ').trim()
          }
        ]
      }
    ];
  }
};

module.exports = nextConfig;