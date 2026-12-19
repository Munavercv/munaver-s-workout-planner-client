import { renderAppIcon } from '@/lib/app-icon';

const VARIANTS = {
  '192': { size: 192 },
  '512': { size: 512 },
  'maskable-512': { size: 512, maskable: true },
};

export const dynamic = 'force-static';

export function generateStaticParams() {
  return Object.keys(VARIANTS).map((variant) => ({ variant }));
}

/** PNG icons referenced by the web app manifest. */
export async function GET(req, { params }) {
  const { variant } = await params;
  const v = VARIANTS[variant];
  if (!v) return new Response('Not found', { status: 404 });
  return renderAppIcon(v.size, { maskable: v.maskable });
}
