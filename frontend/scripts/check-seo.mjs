import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');
const errors = [];
const expect = (condition, message) => {
  if (!condition) errors.push(message);
};

const index = read('index.html');
const robots = read('public/robots.txt');
const sitemap = read('public/sitemap.xml');
const manifest = JSON.parse(read('public/site.webmanifest'));
const canonical = 'https://miiooai.com/';

for (const brandVariant of ['miioo AI', 'miioo', 'miiooai']) {
  expect(index.toLowerCase().includes(brandVariant.toLowerCase()), `首页缺少品牌写法：${brandVariant}`);
}
expect(index.includes(`<link rel="canonical" href="${canonical}"`), '首页 canonical 不是唯一正式域名');
expect(index.includes('<h1 id="miioo-app-title"'), '首页初始 HTML 缺少可直接抓取的品牌 H1');
expect(index.includes('name="robots" content="index,follow'), '首页缺少 index,follow 指令');
expect(index.includes('noindex,nofollow,noarchive'), '应用私有路由缺少 noindex 策略');
expect(index.includes('"@type": "SoftwareApplication"'), '首页缺少 SoftwareApplication 结构化数据');
expect(index.includes('"@type": "WebSite"'), '首页缺少 WebSite 结构化数据');

const jsonLdBlocks = index
  .split('<script type="application/ld+json">')
  .slice(1)
  .map((part) => part.split('</script>')[0]);
for (const [position, block] of jsonLdBlocks.entries()) {
  try { JSON.parse(block); }
  catch (error) { errors.push(`第 ${position + 1} 段 JSON-LD 无效：${error.message}`); }
}
expect(jsonLdBlocks.length >= 2, '首页结构化数据不完整');
expect(robots.includes(`Sitemap: ${canonical}sitemap.xml`), 'robots.txt 未指向正式 sitemap');
expect(!robots.includes('Disallow: /workspace/'), '工作区需要允许抓取后读取 noindex，不能同时在 robots.txt 中屏蔽');
expect(sitemap.includes(`<loc>${canonical}</loc>`), 'sitemap.xml 缺少品牌首页');
const sitemapLocations = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
expect(sitemapLocations.length === 1 && sitemapLocations[0] === canonical, 'sitemap.xml 只能包含品牌首页');
for (const publicPage of ['about', 'project', 'create', 'assets']) {
  const page = read(`public/${publicPage}/index.html`);
  expect(page.includes('name="robots" content="noindex,follow,noarchive"'), `${publicPage} 页面缺少 noindex,follow`);
  expect(!sitemapLocations.includes(`${canonical}${publicPage}`), `${publicPage} 页面不应出现在 sitemap.xml`);
}
expect(manifest.name === 'miioo AI - AI 漫剧创作应用', 'Web App Manifest 品牌名不一致');
expect(manifest.short_name === 'miioo AI', 'Web App Manifest 短名称不一致');

if (errors.length) {
  console.error('SEO 检查失败：');
  for (const error of errors) console.error(`  ✗ ${error}`);
  process.exitCode = 1;
} else {
  console.log('SEO 检查通过：首页品牌、结构化数据、canonical、抓取策略、sitemap 与 manifest 一致。');
}
