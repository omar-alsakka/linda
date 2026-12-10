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
  const timeout = setTimeout(() => controller.abort(), 50_000);
  try {
    const result = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite-image:generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `Create a high-quality, visually striking image asset for this Arabic social media design. Generate only the artwork/photograph, no text, letters, logos, borders, or poster layout. Subject and mood: ${prompt.trim()}` }] }],
        generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
      }),
      signal: controller.signal
    });
    if (!result.ok) {
      const details = await result.json().catch(() => null);
      const providerMessage = details?.error?.message;
      const message = typeof providerMessage === 'string'
        ? providerMessage.replace(/AIza[\w-]{30,}/g, '[redacted]').slice(0, 400)
        : 'Gemini image request failed';
      return response.status(result.status === 429 ? 429 : 502).json({ error: message });
    }

    const data = await result.json();
    const image = data.candidates?.[0]?.content?.parts?.find(part => part.inlineData?.mimeType?.startsWith('image/'))?.inlineData;
    if (!image?.data) return response.status(502).json({ error: 'Gemini returned no image' });
    if (image.data.length > 12 * 1024 * 1024) return response.status(502).json({ error: 'Generated image was too large' });
    return response.status(200).json({ mimeType: image.mimeType, data: image.data });
  } catch (error) {
    if (error?.name === 'AbortError' || error?.name === 'TimeoutError') {
      return response.status(504).json({ error: 'Gemini image request timed out' });
    }
    return response.status(502).json({ error: 'Gemini image request failed' });
  } finally {
    clearTimeout(timeout);
  }
};
