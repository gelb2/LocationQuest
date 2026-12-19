// 시연 거리용 vite 설정: 미리 묶은 .gz가 없는 개발 서버가 HTML을 대신 내주지 않게 .gz 요청에 404를 준다.
export default {
  root: new URL('../../../', import.meta.url).pathname,
  server: { fs: { strict: false } },
  plugins: [{ name: 'no-gz', configureServer(server) { server.middlewares.use((req, res, next) => { if (/\.(ktx|webp|json)\.gz(\?|$)/.test(req.url)) { res.statusCode = 404; res.end(); } else next(); }); } }],
};
