// 全站核心参数统一维护在这里。修改后运行 npm run build 即可生效。

export const SITE_ORIGIN = 'https://ohesg.com';
export const BASE_PATH = '/123';

export const SITE_BRAND = 'ohESG/123';
export const TITLE_SUFFIX = ' | ohESG/123';
export const SITE_TITLE = `ESG网址导航与国际机构百科${TITLE_SUFFIX}`;
export const SITE_SHORT_TITLE = 'ohESG/123';
export const SITE_SUBTITLE = 'ESG 中文网址导航与国际机构百科';
export const SITE_ORG_ID = 'https://ohesg.com/#organization';
export const SITE_PUBLISHER_NAME = 'ohESG 团队';
export const DEFAULT_OG_IMAGE = absUrl('/og-default.png');
export const SITE_DESCRIPTION =
  'ESG 从业者常用中文网址导航：覆盖中国监管与交易所披露、ESG 评级查询入口、碳市场与排放因子库、欧盟出海合规官方入口、104 家国际 ESG 机构百科与 ohESG 实操工具。';

export const ANALYTICS = {
  ga4Id: 'G-2F0JESN87X',
  umamiWebsiteId: '288fc024-4f9d-4ba8-bd5d-f06191fd34d5',
  umamiScript: 'https://umami.ohesg.com/script.js',
};

/**
 * 为站内路径补齐 /123 前缀；外部 http(s) 链接原样返回。
 */
export function u(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `${BASE_PATH}${clean}`;
}

export function absUrl(path: string): string {
  return `${SITE_ORIGIN}${u(path)}`;
}
