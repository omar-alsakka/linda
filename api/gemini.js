const requests = new Map();

module.exports = async function handler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return response.status(405).json({ error: 'Method not allowed' });
  }

  const key = process.env.GEMINI_API_KEY;
  if (!key) return response.status(503).json({ error: 'Gemini is not configured' });

  const ip = request.headers['x-forwarded-for']?.split(',')[0]?.trim() || 'unknown';
  const now = Date.now();
  const recent = (requests.get(ip) || []).filter(time => now - time < 60_000);
  if (recent.length >= 10) return response.status(429).json({ error: 'Rate limit exceeded' });
  recent.push(now);
  requests.set(ip, recent);

  const prompt = request.body?.prompt;
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 1000) {
    return response.status(400).json({ error: 'Prompt must be 1-1000 characters' });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25_000);
  try {
    const result = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: 'Create a polished social media graphic concept for an Arabic-speaking small business. Reply only with valid JSON, no markdown, with keys title (Arabic, concise, may contain newline), subtitle (Arabic, concise), background, foreground, accent (hex colors). Ensure strong contrast and tasteful harmonious colors.' }] },
        contents: [{ parts: [{ text: prompt.trim() }] }],
        generationConfig: { thinkingConfig: { thinkingBudget: 0 }, responseMimeType: 'application/json', responseSchema: { type: 'OBJECT', properties: { title: { type: 'STRING' }, subtitle: { type: 'STRING' }, background: { type: 'STRING' }, foreground: { type: 'STRING' }, accent: { type: 'STRING' } }, required: ['title', 'subtitle', 'background', 'foreground', 'accent'] } }
      }),
      signal: controller.signal
    });
    if (!result.ok) {
      const details = await result.json().catch(() => null);
      const providerMessage = details?.error?.message;
      const message = typeof providerMessage === 'string'
        ? providerMessage.replace(/AIza[\w-]{30,}/g, '[redacted]').slice(0, 400)
        : 'Gemini request failed';
      const status = result.status === 429 ? 429 : result.status === 400 ? 400 : 502;
      return response.status(status).json({ error: message });
    }

    const data = await result.json();
    const text = data.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('');
    if (!text) return response.status(502).json({ error: 'Gemini returned no result' });
    return response.status(200).json({ candidates: [{ content: { parts: [{ text }] } }] });
  } catch (error) {
    if (error?.name === 'AbortError' || error?.name === 'TimeoutError') {
      return response.status(504).json({ error: 'Gemini request timed out' });
    }
    return response.status(502).json({ error: 'Gemini request failed' });
  } finally {
    clearTimeout(timeout);
  }
};
