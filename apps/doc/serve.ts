/** Shows the built site, at the same address as online: `bun run site:serve` */
const DIST = new URL('./dist/', import.meta.url).pathname;

const server = Bun.serve({
  port: 4000,
  async fetch(request) {
    const {pathname} = new URL(request.url);
    if (!pathname.startsWith('/postier/')) return Response.redirect('/postier/');
    const file = Bun.file(DIST + pathname.slice('/postier/'.length) + (pathname.endsWith('/') ? 'index.html' : ''));
    return (await file.exists()) ? new Response(file) : new Response('Not found', {status: 404});
  },
});
console.log(`${server.url}postier/`);
