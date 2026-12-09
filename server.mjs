import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';

const host = '127.0.0.1';
const port = Number(process.env.ARKANOID_PORT ?? 8000);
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

if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error('Укажите в ARKANOID_PORT целое число от 1 до 65535.');
    process.exitCode = 1;
} else {
    const url = `http://${host}:${port}`;
    server.once('error', (error) => {
        if (error.code === 'EADDRINUSE') {
            console.error(`Порт ${port} занят. Укажите свободный порт в ARKANOID_PORT и запустите сервер снова.`);
        } else {
            console.error(`Не удалось запустить сервер по адресу ${url}. ${error.message}`);
        }
        process.exitCode = 1;
    });
    server.listen(port, host, () => {
        console.log(`Игра доступна по адресу ${url}`);
    });
}
