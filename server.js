const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const PORT = process.env.PORT || 8765;
const ROOT = __dirname;
const INBOX = process.env.DIALOGUE_INBOX || path.join(process.cwd(), 'data', 'inbox.jsonl');
const HTML = path.join(ROOT, 'reader.html');

function send(res, code, data, type = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*' });
  res.end(data);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const parsed = url.parse(req.url, true);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    return res.end();
  }

  if (req.method === 'GET' && (parsed.pathname === '/' || parsed.pathname === '/reader')) {
    return send(res, 200, fs.readFileSync(HTML), 'text/html; charset=utf-8');
  }

  if (req.method === 'POST' && parsed.pathname === '/api/messages') {
    try {
      const raw = await readBody(req);
      const payload = JSON.parse(raw || '{}');
      const text = String(payload.text || '').trim();
      if (!text) return send(res, 400, JSON.stringify({ ok: false, error: 'empty text' }));
      const item = {
        id: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
        time: new Date().toISOString(),
        role: payload.role || 'Jack',
        text
      };
      fs.appendFileSync(INBOX, JSON.stringify(item, null, 0) + '\n');
      return send(res, 200, JSON.stringify({ ok: true, item }, null, 2));
    } catch (e) {
      return send(res, 500, JSON.stringify({ ok: false, error: e.message }));
    }
  }

  if (req.method === 'GET' && parsed.pathname === '/api/messages') {
    const lines = fs.existsSync(INBOX) ? fs.readFileSync(INBOX, 'utf8').trim().split('\n').filter(Boolean) : [];
    const items = lines.map(line => { try { return JSON.parse(line); } catch { return null; } }).filter(Boolean);
    return send(res, 200, JSON.stringify({ ok: true, count: items.length, items }, null, 2));
  }

  send(res, 404, JSON.stringify({ ok: false, error: 'not found' }));
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Reader server running: http://127.0.0.1:${PORT}/reader`);
  console.log(`Inbox file: ${INBOX}`);
});
