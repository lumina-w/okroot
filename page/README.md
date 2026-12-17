# OKRoot — Landing

Landing page de **Root** (marca OKRoot), la app de nutrición personalizada para
celíacos, diabéticos e intolerantes a la lactosa.

## Stack

- Astro 5 (sitio estático, routing por archivos en `src/pages/`)
- Navegación con View Transitions (`<ClientRouter />`), mejora progresiva sobre HTML real
- TypeScript
- Tailwind CSS v4 (config CSS-first con `@theme`, vía `@tailwindcss/vite`)
- Iconos inline en build con `astro-icon` + `@iconify-json/lucide`
- Sitemap auto-generado con `@astrojs/sitemap`
- Animaciones en CSS puro (sin dependencias de animación)
- Waitlist vía `/api/lead` (Vercel Function en `api/lead.ts`) que guarda en la
  tabla compartida `public.leads` de Supabase (producción) con la llave
  service_role, solo del lado del servidor
- Analítica GA4 con consentimiento (banner de cookies), nunca carga por defecto

## Desarrollo

Desde la raíz del monorepo (un solo lockfile para todo el workspace):

```bash
pnpm run setup
pnpm --filter page run dev      # http://page.okroot.localhost:4322
pnpm --filter page run build    # build estático a page/dist/
pnpm --filter page run preview  # sirve el build de producción
pnpm --filter page run lint     # astro check (type-check)
```

## Variables de entorno

Copia `.env.example` a `.env` y rellena:

```bash
SUPABASE_URL=https://TU-PROYECTO.supabase.co   # solo servidor, solo Production
SUPABASE_SERVICE_ROLE_KEY=sb_secret_xxx         # solo servidor, solo Production
PUBLIC_GA_ID=G-XXXXXXXXXX   # opcional: GA4. Sin esto no carga analítica.
```

Astro solo expone al cliente las variables con prefijo `PUBLIC_`. Las de
Supabase no lo llevan: las lee solo `api/lead.ts` en el servidor. El form de
waitlist pide nombre, correo y una casilla obligatoria de consentimiento; no
pide ni guarda datos de salud. La función guarda en `public.leads` (tabla
compartida con las landings de TerraCore y Lúmina W, `product = 'okroot'`,
email normalizado a minúsculas, un registro por email) y solo en producción
(`VERCEL_ENV=production`): en local y en stg responde 503 y no guarda nada. Sin
las variables de Supabase, producción responde 500 y el form muestra error.
`PUBLIC_GA_ID` es opcional: si no está, no se carga ningún script de analítica
(y aun con él, GA4 solo arranca tras aceptar el banner de cookies). La tabla se
crea ejecutando `supabase/leads.sql` (idéntico en los tres repos) en el
proyecto de Supabase de producción; tiene RLS sin políticas, así que nadie
puede leerla ni escribirla con la llave pública.

## Deploy (Vercel)

Vercel usa el preset de Astro y `vercel.json` ya está configurado:

- Build con `pnpm run build`, publicado desde `dist/`; el sitio vive en la raíz
  del dominio (`okroot.co`, `site` en `astro.config.mjs`). Node sale de
  `engines` en `package.json`.
- Sin SPA fallback: Astro genera un HTML real por ruta y Vercel sirve
  `404.html` para rutas desconocidas.
- Security headers (CSP, HSTS, X-Frame-Options, etc.). El navegador no
  habla con Supabase: el form solo llama a `/api/lead` (mismo origen).
- `api/lead.ts` se despliega como Vercel Function junto al build estático; no
  corre con `pnpm run dev` (usa `npx vercel dev`).

En Vercel, el proyecto apunta al monorepo con **Root Directory `page`** y
**Ignored Build Step `npx turbo-ignore`**, para no construir cuando el commit
no toca `page/`; Vercel instala desde el lockfile de la raíz. **Define `SUPABASE_URL` y
`SUPABASE_SERVICE_ROLE_KEY` en los env vars de Vercel, solo para Production**,
antes del deploy. No las definas en Preview: stg no tiene base de datos.

## Pendientes

Pending work lives in [docs/roadmap.md](docs/roadmap.md).
