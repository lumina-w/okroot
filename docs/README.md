# docs

Public documentation for OKroot customers: user guides and product help. This
is the `docs/` component of the okroot monorepo, imported from
`lumina-w/okroot-docs`.

It never holds internal Lúmina W or OKroot documentation (business model,
commercial, financial, product roadmap, status, data model, decisions or
operations). That lives in the Lúmina OS backend, `lumina-w/luminaw-os-back`,
under `docs/products/okroot/`.

The site is a static Astro project and the `docs` workspace package. It builds
its pages from `@okroot/ui` components rendered to HTML, with no JavaScript
shipped to the reader. It has no guide yet, only the home page, and is not
published: `docs.okroot.co` and its Vercel project are pending, see
[roadmap.md](roadmap.md).

| Command                           | What it does                                                    |
| --------------------------------- | --------------------------------------------------------------- |
| `pnpm --filter docs run dev`      | Local site on `http://docs.okroot.localhost:4403`               |
| `pnpm --filter docs run lint`     | `astro check` (also the typecheck)                              |
| `pnpm --filter docs run build`    | Static build in `dist/`, with the sitemap                       |
| `pnpm --filter docs run test:a11y`| WCAG 2.2 AA audit (axe) of every page in the sitemap, on a build |

Vercel deploys it with Root Directory `docs` and Ignored Build Step
`npx turbo-ignore`; `vercel.json` sets the security headers and a CSP with no
outside origin.
