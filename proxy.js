import { NextResponse } from 'next/server';

const COOKIE_NAME = 'ab-variant';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 dias

// Webhook n8n (env var AB_TRACKING_WEBHOOK_URL). Sem ela, tracking é no-op.
function trackAssignment(event, variant, request) {
  const webhookUrl = process.env.AB_TRACKING_WEBHOOK_URL;
  if (!webhookUrl) {
    console.warn('[ab-tracking] AB_TRACKING_WEBHOOK_URL não setada, pulando tracking');
    return;
  }

  const payload = {
    variant,
    path: request.nextUrl.pathname,
    query: request.nextUrl.search,
    referrer: request.headers.get('referer') || '',
    userAgent: request.headers.get('user-agent') || '',
    timestamp: new Date().toISOString(),
  };

  const send = fetch(webhookUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(3000),
  })
    .then((res) => {
      if (!res.ok) {
        console.error(`[ab-tracking] webhook respondeu ${res.status} ${res.statusText}`);
      } else {
        console.log(`[ab-tracking] enviado (variant=${variant})`);
      }
    })
    .catch((err) => {
      // nunca deixa falha de tracking derrubar a página, mas loga pra dar pra debugar
      console.error('[ab-tracking] falha ao enviar webhook:', err?.name, err?.message);
    });

  event.waitUntil(send);
}

export function proxy(request, event) {
  const { nextUrl, cookies } = request;

  let variant = cookies.get(COOKIE_NAME)?.value;
  const isNewVisitor = variant !== 'a' && variant !== 'b';
  if (isNewVisitor) {
    variant = Math.random() < 0.5 ? 'a' : 'b';
  }

  const url = nextUrl.clone();
  const suffix = url.pathname === '/' ? '/index.html' : url.pathname;
  url.pathname = `/variant-${variant}${suffix}`;

  const response = NextResponse.rewrite(url);

  response.headers.set('x-ab-variant', variant);
  response.cookies.set(COOKIE_NAME, variant, {
    maxAge: COOKIE_MAX_AGE,
    path: '/',
    sameSite: 'lax',
  });

  // Só conta visitante novo (primeira vez que ganha a variante), não todo refresh.
  if (isNewVisitor) {
    trackAssignment(event, variant, request);
  }

  return response;
}

export const config = {
  // Ignora assets internos do Next (_next), API routes, as próprias pastas
  // de variante (acesso direto) e qualquer arquivo com extensão (css/js/img/etc).
  // Só intercepta rotas de página (ex: "/", "/obrigado").
  matcher: ['/((?!_next/|api/|variant-a/|variant-b/|.*\\..*).*)'],
};
