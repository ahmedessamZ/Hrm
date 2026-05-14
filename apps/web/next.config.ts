import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./i18n/request.ts');

const nextConfig: NextConfig = {
  transpilePackages: ['@hrm/types', '@hrm/dto'],
  // Tree-shake barrel imports from these libs so dev compiles only the icons /
  // components actually used on a page (instead of the full package). Biggest
  // win is `lucide-react` — every page imports a handful of icons and Webpack
  // was previously pulling the whole catalog into the dev bundle.
  experimental: {
    optimizePackageImports: [
      'lucide-react',
      '@tanstack/react-table',
      'date-fns',
      'recharts',
      '@dnd-kit/core',
      '@dnd-kit/sortable',
      '@dnd-kit/utilities',
    ],
  },
};

export default withNextIntl(nextConfig);
