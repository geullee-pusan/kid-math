import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig } from 'vite';

/**
 * 개발 서버에서만(apply: 'serve'): 이 저장소 밖의 로컬 문제은행(C:\Math\data\bank)을 /__bank/로 읽게 한다.
 * 앱에서 주소에 ?bank=local을 붙이면 쓴다(src/ui/bank-store.js). 빌드에는 들어가지 않는다.
 * 문항 글은 이 저장소에 넣지 않는다(비공개 저장소에만 있다).
 */
function localBank() {
  const dir = resolve(import.meta.dirname, '../data/bank');
  return {
    name: 'local-bank',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__bank', (req, res, next) => {
        const name = decodeURIComponent(String(req.url ?? '').split('?')[0]).replace(/^\/+/, '');
        if (!existsSync(dir)) {
          res.statusCode = 404;
          return res.end();
        }
        if (name === 'index.json') {
          res.setHeader('Content-Type', 'application/json');
          return res.end(JSON.stringify({ files: readdirSync(dir).filter((f) => f.endsWith('.json')).sort() }));
        }
        if (!/^[\w./-]+$/.test(name) || name.split('/').includes('..')) return next();
        const file = join(dir, name);
        if (!existsSync(file) || !statSync(file).isFile()) {
          res.statusCode = 404;
          return res.end();
        }
        res.setHeader('Content-Type', name.endsWith('.json') ? 'application/json' : name.endsWith('.png') ? 'image/png' : 'image/jpeg');
        createReadStream(file).pipe(res);
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [localBank()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        check: resolve(import.meta.dirname, 'check.html'),
      },
    },
  },
});
