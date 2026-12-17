import http from 'node:http';

/** A URL on a local port that nothing listens on (connection refused). */
export async function closedPortUrl() {
  const server = http.createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return `http://127.0.0.1:${port}/`;
}

/**
 * A tiny local website for tests to monitor, so tests never depend on the
 * internet. Routes: /ok (200), /down (503), /missing (404), /redirect (301),
 * /slow?ms=300 (waits before answering). Records the methods it received.
 */
export async function startTargetServer() {
  const requests = [];

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    requests.push({ method: req.method, path: url.pathname });

    switch (url.pathname) {
      case '/ok':
        res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok');
        break;
      case '/down':
        res.writeHead(503).end('unavailable');
        break;
      case '/missing':
        res.writeHead(404).end('not found');
        break;
      case '/redirect':
        res.writeHead(301, { Location: '/ok' }).end();
        break;
      case '/slow':
        setTimeout(() => res.writeHead(200).end('slow'), Number(url.searchParams.get('ms') ?? 300));
        break;
      default:
        res.writeHead(500).end();
    }
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  return {
    url: (path) => `http://127.0.0.1:${port}${path}`,
    requests,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(resolve);
      }),
  };
}
