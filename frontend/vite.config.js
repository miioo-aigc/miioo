/* global process */

import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const workspaceShortcuts = ['project', 'create', 'assets']

function serveAboutPage() {
  return {
    name: 'serve-public-pages',
    generateBundle() {
      // 静态服务器会优先返回目录首页，尤其是存放打包资源的 /assets/。
      for (const key of workspaceShortcuts) {
        this.emitFile({
          type: 'asset',
          fileName: `${key}/index.html`,
          source: `<!doctype html><meta charset="utf-8"><title>正在进入工作台</title>
<script>location.replace('/workspace/${key}' + location.search + location.hash)</script>
<a href="/workspace/${key}">进入工作台</a>`,
        })
      }
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = req.url?.split('?')[0]
        if (pathname === '/about' || pathname === '/about/') {
          const html = readFileSync(resolve(process.cwd(), 'about/index.html'), 'utf8')
          server.transformIndexHtml(req.url, html)
            .then((transformed) => {
              res.statusCode = 200
              res.setHeader('Content-Type', 'text/html; charset=UTF-8')
              res.end(transformed)
            })
            .catch(next)
          return
        }

        const key = workspaceShortcuts.find(name =>
          pathname === `/${name}` || pathname === `/${name}/` || pathname === `/${name}/index.html`
        )
        if (!key) {
          next()
          return
        }

        res.writeHead(302, { Location: `/workspace/${key}${req.url.slice(pathname.length)}` })
        res.end()
      })
    },
  }
}

// https://vite.dev/config/ — VITE_API_TARGET_DIRECT 可绕过 Cloudflare 直连后端 IP
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const target = env.VITE_API_TARGET || 'http://api.chengxvblog.top'
  const directTarget = env.VITE_API_TARGET_DIRECT
  const apiTarget = directTarget || target

  return {
    // 开发服务独占缓存，避免测试重建默认缓存后导致模块持续返回 504。
    cacheDir: 'node_modules/.vite/dev',
    plugins: [serveAboutPage(), react(), tailwindcss()],
    optimizeDeps: {
      // Prebuild lazy script-page dependencies before serving their module URLs.
      include: [
        // 关于页首次访问时直接使用启动阶段生成的依赖地址。
        'clsx',
        'tailwind-merge',
        // 剪辑页面的字幕解析依赖需提前构建，避免首次进入时旧版本地址返回 504。
        '@plussub/srt-vtt-parser',
        'ass-compiler',
        'mediabunny',
        'mammoth',
        'react-markdown',
        '@tiptap/react',
        '@tiptap/extension-document',
        '@tiptap/extension-paragraph',
        '@tiptap/extension-text',
        '@tiptap/extension-heading',
        '@tiptap/extension-bold',
        '@tiptap/extension-bullet-list',
        '@tiptap/extension-ordered-list',
        '@tiptap/extension-list-item',
        'tiptap-markdown',
      ],
    },
    resolve: {
      alias: {
        '@about': resolve(process.cwd(), 'src/about'),
      },
      dedupe: ['react', 'react-dom'],
    },
    build: {
      rollupOptions: {
        output: {
          // 部署环境将 .mjs 作为二进制返回，PDF 解析脚本需使用 .js 后缀。
          assetFileNames: ({ names }) => names.includes('pdf.worker.min.mjs')
            ? 'assets/[name]-[hash].js'
            : 'assets/[name]-[hash][extname]',
        },
        input: {
          main: resolve(process.cwd(), 'index.html'),
          about: resolve(process.cwd(), 'about/index.html'),
        },
      },
    },
    server: {
      proxy: {
        '^/__image-media/media/origin/': {
          target: 'https://www.chengxvblog.top',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/__image-media/, ''),
          timeout: 0,
          proxyTimeout: 300000,
        },
        '^/__dev-media/media/origin/': {
          target: 'https://www.chengxvblog.top',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/__dev-media/, ''),
          timeout: 0,
          proxyTimeout: 300000,
        },
        '/uploads': {
          target: apiTarget,
          changeOrigin: true,
          timeout: 0,
          proxyTimeout: 300000,
        },
        '/api': {
          target: apiTarget,
          changeOrigin: true,
          headers: directTarget ? { Host: new URL(target).host } : undefined,
          timeout: 0,
          proxyTimeout: 300000,
          configure(proxy) {
            proxy.on('proxyRes', (response) => {
              response.headers['x-miioo-dev-proxy'] = 'upstream-response'
              if (response.statusCode >= 500) {
                console.warn(`[开发代理] 上游返回 ${response.statusCode}，目标 ${new URL(apiTarget).origin}`)
              }
            })
            proxy.on('error', (error) => {
              // AggregateError 的顶层堆栈不会显示各次连接的实际地址。
              const failures = error.errors?.length ? error.errors : [error]
              console.error(`[开发代理] ${new Date().toISOString()} 连接失败，目标 ${new URL(apiTarget).origin}`)
              for (const failure of failures) {
                console.error('[开发代理] 连接详情', {
                  code: failure.code || error.code || 'UNKNOWN',
                  syscall: failure.syscall,
                  address: failure.address,
                  port: failure.port,
                })
              }
            })
          },
        },
      },
    },
  }
})
