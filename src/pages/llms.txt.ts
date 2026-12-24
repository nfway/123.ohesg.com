import type { APIRoute } from 'astro';
import { DIRECTORY_CATEGORIES, TOTAL_SITES } from '../data/directory';
import { institutions } from '../lib/institutions';
import { SITE_DESCRIPTION, SITE_TITLE, absUrl } from '../lib/site';

export const GET: APIRoute = () => {
  const lines: string[] = [
    `# ${SITE_TITLE}`,
    '',
    `> ${SITE_DESCRIPTION}`,
    '',
    `- 规范主地址：${absUrl('/')}`,
    `- 常用官网入口：${TOTAL_SITES} 个（覆盖中国本土监管、交易所、评级查询、碳市场、欧盟出海合规与 ohESG 站内工具）`,
    `- 国际机构百科：${absUrl('/institutions/')}（${institutions.length} 家国际 ESG 机构档案）`,
    '',
  ];

  for (const cat of DIRECTORY_CATEGORIES) {
    lines.push(`## ${cat.name}`);
    lines.push('');
    for (const site of cat.sites) {
      lines.push(`- [${site.name}](${site.url}): ${site.shortDesc}`);
    }
    lines.push('');
  }

  return new Response(lines.join('\n'), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  });
};
