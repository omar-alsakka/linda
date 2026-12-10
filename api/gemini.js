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

  const mode = request.body?.mode === 'discuss' ? 'discuss' : 'design';
  const messages = request.body?.messages;
  if (!Array.isArray(messages) || !messages.length || messages.length > 20 || messages.some(message => !['user', 'model'].includes(message?.role) || typeof message.text !== 'string' || !message.text.trim() || message.text.length > 1000)) {
    return response.status(400).json({ error: 'Messages must contain 1-20 valid entries' });
  }
  if (messages[messages.length - 1].role !== 'user') {
    return response.status(400).json({ error: 'The latest message must be from the user' });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25_000);
  try {
    const result = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: mode === 'discuss'
          ? 'You are a thoughtful Arabic-speaking graphic design partner. Discuss the user\'s idea collaboratively, suggest 2 or 3 distinct visual directions with palette, layout, typography, and content advice, then ask one useful follow-up. Reply in concise natural Arabic text, not JSON. Do not claim that you edited the canvas.'
          : 'Create a polished, production-ready Arabic social media graphic plan for a small business. Reply only with valid JSON, no markdown, with keys title (concise Arabic headline, use newline only for a deliberate two-line title), subtitle (concise Arabic supporting text), kicker (short context label, e.g. اسم المناسبة), cta (short action label), layout (balanced or editorial), background, foreground, accent (hex colors). Use a clear visual hierarchy, short legible copy, strong contrast, and a tasteful harmonious palette. Avoid long paragraphs and generic filler.' }] },
        contents: messages.map(message => ({ role: message.role, parts: [{ text: message.text.trim() }] })),
        generationConfig: mode === 'discuss'
          ? { temperature: 0.8, maxOutputTokens: 700 }
          : { responseMimeType: 'application/json', responseSchema: { type: 'OBJECT', properties: { title: { type: 'STRING' }, subtitle: { type: 'STRING' }, kicker: { type: 'STRING' }, cta: { type: 'STRING' }, layout: { type: 'STRING', enum: ['balanced', 'editorial'] }, background: { type: 'STRING' }, foreground: { type: 'STRING' }, accent: { type: 'STRING' } }, required: ['title', 'subtitle', 'kicker', 'cta', 'layout', 'background', 'foreground', 'accent'] } }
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
