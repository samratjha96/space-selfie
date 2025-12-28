import { Hono } from 'hono';

export const proxyRoute = new Hono();

const ALLOWED_DOMAINS = ['epic.gsfc.nasa.gov'];

proxyRoute.get('/proxy/image', async (c) => {
  const url = c.req.query('url');
  
  if (!url) {
    return c.json({ error: 'Missing url parameter' }, 400);
  }

  try {
    const parsed = new URL(url);
    if (!ALLOWED_DOMAINS.includes(parsed.hostname)) {
      return c.json({ error: 'Domain not allowed' }, 403);
    }

    const response = await fetch(url, {
      headers: {
        'User-Agent': 'SpaceSelfie/1.0 (https://spaceselfie.app)',
      },
    });

    if (!response.ok) {
      return c.json({ error: `Failed to fetch image: ${response.status}` }, 502);
    }

    const contentType = response.headers.get('Content-Type') || 'image/jpeg';
    const imageData = await response.arrayBuffer();

    return new Response(imageData, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=86400',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch (e) {
    console.error('Error proxying image:', e);
    return c.json({ error: String(e) }, 500);
  }
});
