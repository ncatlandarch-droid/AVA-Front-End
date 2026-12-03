// Netlify Function: Proxy Gemini API calls with server-side API key
function isAllowedOrigin(request) {
  const origin = request.headers.get('origin') || '';
  const referer = request.headers.get('referer') || '';
  const allowedHosts = ['thinkava.app', 'see-platform.netlify.app'];
  const localHosts = ['localhost', '127.0.0.1'];
  const check = (val) => {
    try {
      const u = new URL(val);
      if (u.protocol === 'https:' && (allowedHosts.includes(u.hostname) || u.hostname.endsWith('--see-platform.netlify.app'))) {
        return true;
      }
      return u.protocol === 'http:' && localHosts.includes(u.hostname);
    } catch { return false; }
  };
  return check(origin) || check(referer);
}

export default async (request) => {
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405, headers: { 'Content-Type': 'application/json' }
    });
  }
  if (!isAllowedOrigin(request)) {
    return new Response(JSON.stringify({ error: 'Unauthorized origin' }), {
      status: 403, headers: { 'Content-Type': 'application/json' }
    });
  }

  try {
    const body = await request.json();
    const model = body.model || 'gemini-2.5-flash';
    const useCostKey = body.useCostKey === true;

    // Build list of keys to try
    const keys = [];
    if (useCostKey) {
      const costKey = Netlify.env.get('GEMINI_COST_API_KEY');
      if (costKey) keys.push(costKey);
    }
    const mainKey = Netlify.env.get('GEMINI_API_KEY');
    if (mainKey) keys.push(mainKey);

    if (!keys.length) {
      return new Response(JSON.stringify({ error: 'No API key configured' }), {
        status: 500, headers: { 'Content-Type': 'application/json' }
      });
    }

    // Try each key — if cost key fails, fallback to main key
    let lastError = null;
    for (const key of keys) {
      try {
        const isImagen = model.startsWith('imagen');
        const endpoint = isImagen ? ':predict' : ':generateContent';
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}${endpoint}?key=${key}`;
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body.payload)
        });

        if (resp.ok) {
          const data = await resp.json();
          return new Response(JSON.stringify(data), {
            status: 200, headers: { 'Content-Type': 'application/json' }
          });
        }
        
        // If rate-limited or error, try next key
        lastError = `${resp.status} ${resp.statusText}`;
        console.log(`[gemini-proxy] Key failed (${resp.status}), trying next...`);
      } catch (e) {
        lastError = e.message;
      }
    }

    return new Response(JSON.stringify({ error: `All keys failed: ${lastError}` }), {
      status: 502, headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { 'Content-Type': 'application/json' }
    });
  }
};
