# A/B Test App

Split 50/50 de tráfego entre duas landing pages estáticas, decidido no
middleware (edge), fixado por cookie 30 dias, URL única via rewrite.

## Como funciona

- `middleware.js` roda em todo request de página (matcher exclui
  `_next/`, `api/`, `variant-a/`, `variant-b/` e qualquer arquivo com
  extensão).
- Sem cookie `ab-variant` → sorteia `a` ou `b` (50/50), grava cookie
  (30 dias, `path=/`).
- Com cookie → reusa a mesma variante.
- Reescreve (rewrite, não redirect) a URL pedida pra
  `/variant-a/...` ou `/variant-b/...`, mantendo query string intacta
  (UTMs preservados).
- Header `x-ab-variant: a|b` na resposta pra conferir no DevTools →
  Network.

## Colar suas páginas

- Página A → cole HTML/CSS/JS/imagens dentro de `public/variant-a/`,
  arquivo principal `public/variant-a/index.html`.
- Página B → mesma coisa em `public/variant-b/`.

**Regra crítica de asset:** cada `index.html` deve referenciar seus
próprios assets com caminho **absoluto prefixado**, ex:

```html
<link rel="stylesheet" href="/variant-a/style.css" />
<script src="/variant-a/script.js"></script>
<img src="/variant-a/img/logo.png" />
```

Nunca use caminho relativo (`style.css`, `./img/logo.png`). Motivo: a
URL na barra do navegador continua `/` pras duas variantes (é o
rewrite), então um caminho relativo resolveria sempre contra `/`,
misturando ou quebrando assets entre A e B. Caminho absoluto
`/variant-a/...` / `/variant-b/...` garante isolamento total e nem
passa pelo middleware (matcher já exclui arquivo com extensão — vai
direto pro static file).

Se sua página só tem uma pasta única (ex: exportada de um builder),
troque todas as referências de asset pra esse prefixo antes de colar.

## Rodar local

```bash
npm install
npm run dev
```

Abra `http://localhost:3000`, dê refresh várias vezes — variante deve
ficar fixa (cookie). Pra forçar nova variante, apague o cookie
`ab-variant`.

## Deploy Vercel

```bash
npm install -g vercel   # se ainda não tiver
vercel
```

Ou conecte o repo Git direto no dashboard da Vercel — detecta Next.js
automaticamente, sem config extra. Middleware roda no Edge Runtime por
padrão.

## Contagem de A vs B (n8n → Supabase)

Toda vez que um visitante **novo** ganha uma variante (cookie ainda não
existia), o proxy dispara um `POST` assíncrono (não bloqueia a
página, via `event.waitUntil`) pra um webhook n8n, que grava no
Supabase. Refresh/revisita com cookie já setado não dispara de novo —
conta gente, não pageview.

1. Copie `.env.local.example` pra `.env.local` e coloque a URL do seu
   webhook n8n:
   ```
   AB_TRACKING_WEBHOOK_URL=https://seu-n8n.exemplo.com/webhook/ab-test
   ```
2. No dashboard da Vercel, adicione a mesma env var em
   Settings → Environment Variables.
3. Payload enviado pro n8n:
   ```json
   {
     "variant": "a",
     "path": "/",
     "query": "?utm_source=meta&utm_campaign=x",
     "referrer": "https://...",
     "userAgent": "...",
     "timestamp": "2026-08-14T01:56:03.694Z"
   }
   ```
   No n8n: nó Webhook (POST) → nó Supabase (insert numa tabela tipo
   `ab_assignments`). Pra contar total por variante, `SELECT variant,
   count(*) FROM ab_assignments GROUP BY variant` no Supabase.

Sem a env var setada, o tracking vira no-op — app funciona normal, só
não conta nada.

## Conferir no DevTools

Network → clique na requisição do documento (`/`) → aba Headers →
Response Headers → `x-ab-variant: a` ou `b`.
