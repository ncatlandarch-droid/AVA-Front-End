// Netlify Function: Dedicated proxy for cost analysis
// Uses GEMINI_COST_API_KEY to avoid rate-limit competition with image generation
export default async (request) => {
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405, headers: { 'Content-Type': 'application/json' }
    });
  }

  // Use dedicated cost key, fall back to main key
  const COST_KEY = Netlify.env.get('GEMINI_COST_API_KEY') || Netlify.env.get('GEMINI_API_KEY');
  if (!COST_KEY) {
    return new Response(JSON.stringify({ error: 'API key not configured' }), {
      status: 500, headers: { 'Content-Type': 'application/json' }
    });
  }

  try {
    const body = await request.json();
    // Cost analysis only uses lightweight flash models
    const model = body.model || 'gemini-2.0-flash';
    
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${COST_KEY}`;
    
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body.payload)
    });

    const data = await resp.json();
    
    return new Response(JSON.stringify(data), {
      status: resp.status,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { 'Content-Type': 'application/json' }
    });
  }
};
