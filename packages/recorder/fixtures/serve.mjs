// Serves demo.html on http://127.0.0.1:4173 so the recorder can be tried without a real app.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const html = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'demo.html'));
createServer((_req, res) => res.writeHead(200, { 'content-type': 'text/html' }).end(html)).listen(4173, '127.0.0.1', () =>
  console.log('demo app on http://127.0.0.1:4173'),
);
