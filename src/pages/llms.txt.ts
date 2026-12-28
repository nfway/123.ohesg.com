import type { APIRoute } from 'astro';
import { DIRECTORY_CATEGORIES, TOTAL_SITES } from '../data/directory';
import { getEntityKindLabel, getEntityKind, getInstitutionStatusInfo, institutions } from '../lib/institutions';
import { SITE_BRAND, SITE_DESCRIPTION, absUrl } from '../lib/site';

export const GET: APIRoute = () => {
  const lines: string[] = [
    `# ${SITE_BRAND}：ESG网址导航与机构准则百科`,
    '',
    `> ${SITE_DESCRIPTION}`,
    '',
    `- 规范主地址：${absUrl('/')}`,
    `- 编制说明与纠错机制：${absUrl('/about/')}（ohESG 团队维护；披露一手信源核验与 AI 辅助复核流程）`,
    `- 常用官网入口：${TOTAL_SITES} 个（覆盖中国本土监管、交易所、评级查询、碳市场、欧盟出海合规与 ohESG 站内工具）`,
    `- 机构与准则百科索引：${absUrl('/institutions/')}（${institutions.length} 个国内外 ESG 机构、标准与法规档案）`,
    `- 中文一键排版：${absUrl('/tools/typeset/')}（智能标点保护、PDF 断行修复、排版体检、修改前后对比、词组级繁简与可视化流水线，纯本地运行）`,
    `- 微信公众号排版：${absUrl('/tools/wechat/')}（Markdown 转公众号纯内联样式 HTML，内置素墨、浅绿、湖蓝、山吹黄、墨绿五套配色与外链转脚注）`,
    '',
    '## 国际机构、标准与法规百科档案',
    '',
  ];

  for (const inst of institutions) {
    const st = getInstitutionStatusInfo(inst);
    const kindLabel = getEntityKindLabel(getEntityKind(inst));
    const meta = st.isChanged ? `${kindLabel} · ${st.label}` : kindLabel;
    lines.push(`- [${inst.name}（${inst.longNameZh || inst.longName || kindLabel}）](${absUrl(`/institutions/${inst.slug}/`)}): [${meta}] ${inst.aboutZh || ''}`);
  }

  lines.push('');
  for (const cat of DIRECTORY_CATEGORIES) {
    lines.push(`## 网址导航：${cat.name}`);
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
