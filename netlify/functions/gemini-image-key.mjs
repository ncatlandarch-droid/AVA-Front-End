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

  // Verify origin to prevent unauthorized key access
  const origin = request.headers.get('origin') || '';
  const referer = request.headers.get('referer') || '';
  const allowedOrigins = ['https://thinkava.app', 'https://see-platform.netlify.app', 'http://localhost', 'http://127.0.0.1'];
  const isAllowed = allowedOrigins.some(o => origin.startsWith(o) || referer.startsWith(o));

  if (!isAllowed && origin && referer) {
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
      'Access-Control-Allow-Origin': origin || '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
  });
};
