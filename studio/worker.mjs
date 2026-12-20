import { page, policyPages, logo, willow, studio, meals, road, fonts } from './page.mjs';

function json(value, status = 200, headers = {}) {
  return Response.json(value, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

export default { async fetch(request, env) {
  const url = new URL(request.url);
  const fontName = url.pathname.match(/^\/brand\/(display|body|body-bold)\.woff$/)?.[1];
  const asset = url.pathname === '/brand/mark.png' ? { content: logo, type: 'image/png' }
    : url.pathname === '/brand/willow.webp' ? { content: willow, type: 'image/webp' }
    : url.pathname === '/brand/studio.webp' ? { content: studio, type: 'image/webp' }
    : url.pathname === '/brand/meals.webp' ? { content: meals, type: 'image/webp' }
    : url.pathname === '/brand/road.webp' ? { content: road, type: 'image/webp' }
    : fontName ? { content: fonts[fontName], type: 'font/woff' } : null;
  if (asset && ['GET', 'HEAD'].includes(request.method)) {
    return new Response(request.method === 'HEAD' ? null : asset.content, {
      headers: {'Content-Type': asset.type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=3600'}
    });
  }
  const html = url.pathname === '/' ? page : Object.hasOwn(policyPages, url.pathname) ? policyPages[url.pathname] : null;
  if (html && request.method === 'GET') {
    return new Response(html, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"
      }
    });
  }
  if (url.pathname !== '/api/leads') return json({ error: 'Not found' }, 404);
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405, { Allow: 'POST' });
  if (request.headers.get('Origin') !== url.origin) return json({ error: 'Invalid origin' }, 403);
  if (!request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded')) {
    return json({ error: 'Unsupported format' }, 415);
  }
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let raw = '';
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.length;
    if (bytes > 14000) {
      await reader.cancel();
      return json({ error: 'Request too large' }, 413);
    }
    raw += decoder.decode(value, { stream: true });
  }
  const fields = new URLSearchParams(raw + decoder.decode());
  const name = fields.get('name')?.trim() ?? '';
  const email = fields.get('email')?.trim() ?? '';
  const company = fields.get('company')?.trim() ?? '';
  const brief = fields.get('brief')?.trim() ?? '';
  const selectedPackage = fields.get('package') ?? '';
  const knownPackages = ['Agency Build', 'Custom Launch', 'Business Website'];
  const projectDetails = knownPackages.includes(selectedPackage) ? `Package: ${selectedPackage}\n\n${brief}` : brief;
  if (fields.get('nickname') || !name || name.length > 100 || !company || company.length > 140 ||
      !brief || brief.length > 1500 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ error: 'Invalid enquiry' }, 400);
  }
  const id = crypto.randomUUID();
  try {
    await env.DB.prepare('INSERT INTO leads (id, created_at, name, email, company, brief) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, new Date().toISOString(), name, email, company, projectDetails).run();
  } catch {
    return json({ error: 'Enquiry service unavailable' }, 503);
  }
  return json({ id }, 201);
} };
