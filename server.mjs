import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';

const host = '127.0.0.1';
const port = 8000;
const contentTypes = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
};

const server = createServer(async (request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, { Allow: 'GET, HEAD' }).end();
        return;
    }

    const [path] = request.url.split('?', 1);
    const file = path === '/' ? 'index.html' : /^\/([\w-]+\.(?:html|css|js))$/.exec(path)?.[1];
    if (!file) {
        response.writeHead(404).end();
        return;
    }

    let content;
    try {
        content = await readFile(new URL(file, import.meta.url));
    } catch (error) {
        response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
        return;
    }

    response.writeHead(200, {
        'Content-Type': contentTypes[extname(file)],
        'Content-Length': content.length,
    });
    response.end(content);
});

server.listen(port, host, () => {
    console.log(`Игра доступна по адресу http://localhost:${port}`);
});
