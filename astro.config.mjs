import { defineConfig } from 'astro/config';

// 独立部署后由主站 ohesg.com/123/* 透明反代。
// 不使用 @astrojs/sitemap，由 src/pages/sitemap.xml.ts 直接生成单文件 sitemap.xml。
export default defineConfig({
  site: 'https://ohesg.com',
  base: '/123',
  trailingSlash: 'always',
  output: 'static',
  build: {
    format: 'directory',
  },
  scopedStyleStrategy: 'class',
});
