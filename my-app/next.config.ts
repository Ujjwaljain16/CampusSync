import type { NextConfig } from "next";
import path from "path";

const isDev = process.env.NODE_ENV !== 'production';

// connect-src allows only this app and the configured Supabase project
// (HTTP + realtime websocket), not wildcard hosting domains.
function supabaseConnectSources(): string[] {
  try {
    const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '');
    const wsProtocol = url.protocol === 'http:' ? 'ws:' : 'wss:';
    return [url.origin, `${wsProtocol}//${url.host}`];
  } catch {
    // NEXT_PUBLIC_SUPABASE_URL missing/invalid (setup not finished): fall back to hosted Supabase
    return ['https://*.supabase.co', 'wss://*.supabase.co'];
  }
}

const nextConfig: NextConfig = {
  // Ensure Next.js treats this app directory as the workspace root
  outputFileTracingRoot: path.join(__dirname),

  // =====================================================
  // PRODUCTION SECURITY HEADERS
  // =====================================================
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-XSS-Protection', value: '1; mode=block' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin'
          },
          // Cross-Origin-Embedder-Policy is intentionally NOT set: `require-corp`
          // breaks cross-origin images and the PDF preview iframe, and we do not
          // need cross-origin isolation.
          {
            key: 'Cross-Origin-Resource-Policy',
            value: 'same-origin'
          },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              // 'unsafe-eval' is only needed by the dev server (React refresh); never ship it to production.
              // Wildcard https://*.vercel.app is intentionally NOT allowed for scripts (any tenant could host code there).
              // KNOWN LIMITATION: 'unsafe-inline' remains in script-src because Next.js emits inline
              // bootstrap scripts; removing it requires nonce-based CSP (not implemented here).
              `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''} https://vercel.live https://va.vercel-scripts.com`,
              "style-src 'self' 'unsafe-inline'",
              ['img-src', "'self'", 'data:', 'https:', 'blob:', ...supabaseConnectSources().filter((s) => s.startsWith('http:'))].join(' '),
              "font-src 'self' data:",
              ['connect-src', "'self'", ...supabaseConnectSources()].join(' '),
              // certificate previews: a PDF just picked by the student (blob:) or a signed storage URL
              ['frame-src', "'self'", 'blob:', ...supabaseConnectSources().filter((s) => s.startsWith('http'))].join(' '),
              "media-src 'self' blob:",
              "object-src 'none'",
              "base-uri 'self'",
              "form-action 'self'",
              "frame-ancestors 'none'",
              "upgrade-insecure-requests",
              "block-all-mixed-content",
              "require-trusted-types-for 'script'",
              "trusted-types default next-js nextjs#bundler"
            ].join('; ')
          }
        ],
      },
    ];
  },

  // =====================================================
  // IMAGE OPTIMIZATION
  // =====================================================
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '*.supabase.co' },
    ],
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256],
    minimumCacheTTL: 60 * 60 * 24 * 7, // 7 days
  },

  // =====================================================
  // PRODUCTION OPTIMIZATIONS
  // =====================================================
  compress: true,
  poweredByHeader: false,
  reactStrictMode: true,
  productionBrowserSourceMaps: false,
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production' ? { exclude: ['error', 'warn'] } : false,
  },

  // =====================================================
  // MODERN JAVASCRIPT BUILD CONFIGURATION
  // =====================================================
  // Target modern browsers to reduce legacy polyfills

  modularizeImports: {
    'lucide-react': {
      transform: 'lucide-react/dist/esm/icons/{{kebabCase member}}',
    },
  },

  // =====================================================
  // EXPERIMENTAL FEATURES
  // =====================================================
  // Consolidate experimental flags in one object to avoid accidental overrides.
  // We explicitly disable Next's CSS optimizer (Critters) to avoid parsing errors
  // for modern color functions such as `oklch(...)`. This is a pragmatic
  // workaround; long-term fixes include upgrading Critters/csstree or emitting
  // legacy color formats.
  experimental: {
    optimizePackageImports: ['lucide-react', '@radix-ui/react-dialog', '@radix-ui/react-dropdown-menu'],
    optimizeCss: false,
  },
};

export default nextConfig;
