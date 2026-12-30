import type { APIRoute } from 'astro';
import { getInstitutionProfile, institutions } from '../lib/institutions';
import { absUrl } from '../lib/site';

const escXml = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

export const GET: APIRoute = () => {
  const buildDate = new Date().toISOString().slice(0, 10);
  const entries: Array<{ loc: string; lastmod: string }> = [
    { loc: absUrl('/'), lastmod: buildDate },
    { loc: absUrl('/institutions/'), lastmod: buildDate },
    { loc: absUrl('/about/'), lastmod: buildDate },
    { loc: absUrl('/tools/typeset/'), lastmod: buildDate },
    { loc: absUrl('/tools/wechat/'), lastmod: buildDate },
    ...institutions.map((item) => ({
      loc: absUrl(`/institutions/${item.slug}/`),
      lastmod: getInstitutionProfile(item.slug)?.lastVerified || buildDate,
    })),
  ];

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.map((e) => `  <url><loc>${escXml(e.loc)}</loc><lastmod>${escXml(e.lastmod)}</lastmod></url>`).join('\n')}
</urlset>
`;

  return new Response(body, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
};
