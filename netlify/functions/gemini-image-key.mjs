// Netlify Function: gemini-image-key (RETIRED — 410 Gone)
// Never expose server API keys to browser clients. All Gemini image & vision requests now
// stream securely server-side through /.netlify/functions/gemini-image-proxy and gemini-proxy.

export default async () => {
  return new Response(
    JSON.stringify({ error: 'Retired: Gemini API keys are no longer served to browsers. Use gemini-image-proxy.' }),
    {
      status: 410,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store'
      }
    }
  );
};
