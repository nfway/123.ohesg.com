import type { APIRoute } from 'astro';
import { institutions } from '../lib/institutions';
import { absUrl } from '../lib/site';

export const GET: APIRoute = () => {
  const urls = [
    absUrl('/'),
    absUrl('/institutions/'),
    absUrl('/tools/typeset/'),
    absUrl('/tools/wechat/'),
    ...institutions.map((item) => absUrl(`/institutions/${item.slug}/`)),
  ];

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((loc) => `  <url><loc>${loc}</loc></url>`).join('\n')}
</urlset>
`;

  return new Response(body, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
};
