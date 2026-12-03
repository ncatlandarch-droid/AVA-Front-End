// Netlify Function: gemini-image-key
// Returns API key for client-side image generation calls that exceed serverless timeout limits.
// Image generation models (Nano Banana) take 30-60s, which exceeds the 26s Netlify function limit.
// The client calls Gemini directly for these long-running image generation requests.

export default async (request) => {
  // Only allow POST to prevent casual key exposure via browser URL bar
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405, headers: { 'Content-Type': 'application/json' }
    });
  }

  // Verify origin to prevent unauthorized key access.
  // Require an allowed Origin (or Referer) — a request carrying neither is refused,
  // and hosts are compared exactly so look-alikes such as thinkava.app.evil.com fail.
  const origin = request.headers.get('origin') || '';
  const referer = request.headers.get('referer') || '';
  const allowedHosts = ['thinkava.app', 'see-platform.netlify.app'];
  const localHosts = ['localhost', '127.0.0.1'];
  const isAllowedUrl = (value) => {
    try {
      const u = new URL(value);
      if (u.protocol === 'https:' && allowedHosts.includes(u.hostname)) return true;
      return u.protocol === 'http:' && localHosts.includes(u.hostname);
    } catch { return false; }
  };
  const isAllowed = isAllowedUrl(origin) || isAllowedUrl(referer);

  if (!isAllowed) {
    return new Response(JSON.stringify({ error: 'Unauthorized origin' }), {
      status: 403, headers: { 'Content-Type': 'application/json' }
    });
  }

  const key = Netlify.env.get('GEMINI_API_KEY');
  if (!key) {
    return new Response(JSON.stringify({ error: 'No API key configured' }), {
      status: 500, headers: { 'Content-Type': 'application/json' }
    });
  }

  return new Response(JSON.stringify({ key }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'Access-Control-Allow-Origin': isAllowedUrl(origin) ? origin : 'https://thinkava.app',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
  });
};
