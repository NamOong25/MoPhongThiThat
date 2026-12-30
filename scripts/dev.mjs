import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import access from '../api/access.js';
import solution from '../api/solution.js';

try {
  loadEnvFile(fileURLToPath(new URL('../.env.local', import.meta.url)));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const args = process.argv.slice(2);
const preview = args.includes('--preview');
const portOption = args.indexOf('--port');
const host = '127.0.0.1';
let port = portOption < 0 ? (preview ? 4173 : 5173) : Number(args[portOption + 1]);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error('Cổng không hợp lệ. Ví dụ: npm run dev -- --port 5174');
  process.exit(1);
}
const root = fileURLToPath(new URL(preview ? '../dist/' : '../', import.meta.url));
const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const localFilesConfig = new URL('../.local-exam-files.json', import.meta.url);

async function localMediaFile(name) {
  try {
    const files = JSON.parse(await readFile(localFilesConfig, 'utf8'));
    return files[name];
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}
const mime = {
  '.woff2': 'font/woff2',
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.pdf': 'application/pdf',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
};

const server = createServer(async (request, response) => {
  try {
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (path === '/api/access') return await access(request, response);
    if (path === '/api/solution') return await solution(request, response);
    if (!['GET', 'HEAD'].includes(request.method)) return response.writeHead(405).end();
    const isSource = !preview && path.startsWith('/src/');
    const folder = resolve(root, preview || path === '/' ? '.' : isSource ? 'src' : 'public');
    const media = /^\/local-exam\/(test-[1-9]\d*\.(?:pdf|mp3))$/.exec(path);
    const asset = /^\/local-exam\/test-([1-9]\d*)-assets\/(content\.json|[a-z0-9-]+\.jpg)$/.exec(path);
    let localFile;
    if (!preview && media) localFile = await localMediaFile(media[1]);
    if (!preview && asset) {
      const directory = asset[1] === '1' ? '.local-exam-content' : `.local-exam-content-test-${asset[1]}`;
      localFile = resolve(projectRoot, directory, asset[2]);
    }
    // A moved source folder should not hide a packaged exam.
    if (localFile && !await stat(localFile).then(info => info.isFile(), () => false)) localFile = undefined;
    const relative = isSource ? path.slice(4) : path === '/' ? '/index.html' : path;
    const file = localFile || resolve(folder, `.${relative}`);
    if (!localFile && !file.startsWith(`${folder}${sep}`)) return response.writeHead(404).end();
    const details = await stat(file);
    if (!details.isFile() || !mime[extname(file)]) return response.writeHead(404).end();
    const headers = { 'Content-Type': mime[extname(file)], 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' };
    let start = 0;
    let end = details.size - 1;
    const range = request.headers.range;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (match && (match[1] || match[2])) {
        start = match[1] ? Number(match[1]) : Math.max(0, details.size - Number(match[2]));
        end = match[1] && match[2] ? Math.min(Number(match[2]), end) : end;
      }
      if (!match || end < start || (!match[1] && !match[2])) {
        return response.writeHead(416, { 'Content-Range': `bytes */${details.size}` }).end();
      }
      headers['Content-Range'] = `bytes ${start}-${end}/${details.size}`;
    }
    headers['Content-Length'] = Math.max(0, end - start + 1);
    response.writeHead(range ? 206 : 200, headers);
    if (request.method === 'HEAD' || details.size === 0) return response.end();
    createReadStream(file, { start, end }).on('error', () => response.destroy()).pipe(response);
  } catch (error) {
    response.writeHead(error instanceof URIError ? 400 : 404).end();
  }
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE' && portOption < 0 && port < 65535) {
    const occupied = port++;
    console.log(`Cổng ${occupied} đang được dùng. Thử cổng ${port}.`);
    server.listen(port, host);
    return;
  }
  console.error(error.code === 'EADDRINUSE'
    ? `Cổng ${port} đang được dùng. Chạy lại với --port và một cổng khác.`
    : `Không mở được máy chủ: ${error.message}`);
  process.exitCode = 1;
});

server.on('listening', () => {
  console.log(`TOEIC Phòng thi: http://localhost:${server.address().port}`);
});
server.listen(port, host);
