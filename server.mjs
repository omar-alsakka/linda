import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), 'dist', 'la-luna-editor', 'browser');
const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2'
};
const requests = new Map();

function send(response, status, body, contentType = 'application/json; charset=utf-8') {
  response.writeHead(status, { 'Content-Type': contentType, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  response.end(body);
}

async function gemini(request, response) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return send(response, 503, JSON.stringify({ error: 'Gemini is not configured' }));

  const ip = request.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const recent = (requests.get(ip) || []).filter(time => now - time < 60_000);
  if (recent.length >= 10) return send(response, 429, JSON.stringify({ error: 'Rate limit exceeded' }));
  recent.push(now);
  requests.set(ip, recent);

  let raw = '';
  for await (const chunk of request) {
    raw += chunk;
    if (raw.length > 4096) return send(response, 413, JSON.stringify({ error: 'Request too large' }));
  }

  let prompt;
  try {
    prompt = JSON.parse(raw).prompt;
  } catch {
    return send(response, 400, JSON.stringify({ error: 'Invalid JSON body' }));
  }
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 1000) {
    return send(response, 400, JSON.stringify({ error: 'Prompt must be 1-1000 characters' }));
  }

  const controller = new AbortController();
  try {
    response.on('close', () => { if (!response.writableEnded) controller.abort(); });
    const result = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: 'Create a polished social media graphic concept for an Arabic-speaking small business. Reply only with valid JSON, no markdown, with keys title (Arabic, concise, may contain newline), subtitle (Arabic, concise), background, foreground, accent (hex colors). Ensure strong contrast and tasteful harmonious colors.' }] },
        contents: [{ parts: [{ text: prompt.trim() }] }],
        generationConfig: { thinkingConfig: { thinkingBudget: 0 }, responseMimeType: 'application/json', responseSchema: { type: 'OBJECT', properties: { title: { type: 'STRING' }, subtitle: { type: 'STRING' }, background: { type: 'STRING' }, foreground: { type: 'STRING' }, accent: { type: 'STRING' } }, required: ['title', 'subtitle', 'background', 'foreground', 'accent'] } }
      }),
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(25_000)])
    });
    if (!result.ok) {
      const status = result.status === 429 ? 429 : result.status === 400 || result.status === 401 || result.status === 403 ? 502 : 502;
      return send(response, status, JSON.stringify({ error: 'Gemini request failed' }));
    }
    const data = await result.json();
    const text = data.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('');
    if (!text) return send(response, 502, JSON.stringify({ error: 'Gemini returned no result' }));
    return send(response, 200, JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }));
  } catch (error) {
    if (error?.name === 'TimeoutError') return send(response, 504, JSON.stringify({ error: 'Gemini request timed out' }));
    if (controller.signal.aborted) return;
    return send(response, 502, JSON.stringify({ error: 'Gemini request failed' }));
  }
}

createServer(async (request, response) => {
  const url = new URL(request.url || '/', 'http://localhost');
  if (url.pathname === '/api/gemini' && request.method === 'POST') return gemini(request, response);
  if (url.pathname.startsWith('/api/')) return send(response, 404, JSON.stringify({ error: 'Not found' }));
  if (request.method !== 'GET' && request.method !== 'HEAD') return send(response, 405, 'Method not allowed', 'text/plain; charset=utf-8');

  let path = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\]|\.\.(?:[/\\]|$))+/, '');
  let file = join(root, path || 'index.html');
  try {
    if (!(await stat(file)).isFile()) file = join(root, 'index.html');
    const content = await readFile(file);
    response.writeHead(200, { 'Content-Type': mimeTypes[extname(file)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
    response.end(request.method === 'HEAD' ? undefined : content);
  } catch {
    send(response, 503, 'Build the application first with npm run build', 'text/plain; charset=utf-8');
  }
}).listen(Number(process.env.PORT) || 3000);
