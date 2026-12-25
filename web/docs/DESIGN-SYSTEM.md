# OKroot — Sistema de diseño oficial (v2.0)

> Fuente de verdad visual y de contenido para `okroot-front`. Reemplaza al sistema "Root v1.0" (`.claude/skills/root-design/`, `#7B4FD8`, voz rioplatense).
> Prototipo de referencia: `OKroot App.dc.html` (proyecto de diseño en Claude Design). Alineado con la landing **okroot.co**.

**Estado:** implementado en `okroot-front` (rama `feature/ui-design-system-v2`). Solo UI y diseño: la lógica, los hooks y las integraciones con el backend no cambiaron.
**Última actualización:** 2026-09-30

---

## 1. Principios

1. **Una foto, una respuesta clara.** El veredicto es el momento más fuerte de la app. Todo lo demás lo apoya.
2. **Restricciones compuestas.** Nunca se muestra una condición sola si el usuario tiene varias: el veredicto siempre cruza celiaquía + diabetes + lactosa, fila por fila.
3. **Herramienta, no app médica.** Se analiza, sugiere y alerta. No se diagnostica ni se prescribe.
4. **Misma marca que la landing.** Si algo se ve distinto a okroot.co, está mal.

---

## 2. Voz y contenido

- **Español de Colombia, tuteo:** `puedes`, `escanea`, `cuéntanos`. Nunca `vos`/`podés`.
- **Frases cortas, verbo primero:** `Escanear ahora`, `Agregar alimento`.
- **Sentence case** en botones, títulos y labels. MAYÚSCULAS solo en micro-labels (eyebrows de sección, 12px, tracking 0.08em).
- **Errores:** qué pasó + qué hacer. `Ese correo no parece válido.` · `No pudimos procesar el pago y no se te cobró nada. Prueba con otro medio.`
- **Estados vacíos:** invitan a actuar. `Todavía no escaneas nada` → `Escanear ahora`.
- **Disclaimer fijo en resultados:** `Es una ayuda para decidir, no reemplaza el criterio de tu médico.`
- **Marca:** siempre `OKroot` (OK en violeta 800 + root en tinta 500).
- **Unidades:** `28 g`, `420 kcal`, `98 mg/dl` (espacio + minúscula). Decimales con coma: `12,4`. Pesos: `$59.900 COP`.
- **Emoji:** solo en el acordeón de comidas del Diario (☀️ 🌤️ 🌙 🍎). En ningún otro lugar.
- **El contenido es fiel al backend.** Cifras, límites y planes salen de la API o de `constants.ts`; el diseño solo fija el copy alrededor (por ejemplo, la cuota del plan es mensual y se muestra con el límite real).

### Copy de veredictos

| Estado | Eyebrow | Número grande | Pill / historial | Marca |
|---|---|---|---|---|
| ok | Seguro para ti | **Sí** | Apto | ✓ |
| caution | Con cuidado | **Ojo** | Cuidado | ! |
| no | No apto para ti | **No** | No apto | ✕ |

`needs_complement` usa el estilo de `caution`. `unknown` usa un estilo neutro (`cream-deep` + `muted`, marca `?`, pill "Sin datos"). El diseño no define ninguno de los dos.

---

## 3. Color

Los tokens viven en la librería `@okroot/ui` (`ui/src/tokens/tokens.json`, guía en
`ui/docs/tokens.md`). Los componentes solo usan los roles de esta tabla: la paleta por defecto
de Tailwind está desactivada, así que un color fuera de los tokens no compila a nada.

### Marca y acción

| Clase Tailwind | Variable | Hex | Uso |
|---|---|---|---|
| `action` | `--okroot-color-action-primary` | `#9433EA` | CTA primario, estados activos, links, progreso |
| `action-hover` | `--okroot-color-action-primary-hover` | `#581C87` | Hover y presionado del CTA |
| `focus` | `--okroot-color-focus-ring` | `#9433EA` | Anillo de foco (`ring-focus`) |
| `accent` | `--okroot-color-accent` | `#581C87` | Texto sobre `accent-subtle`, datos, fin de gradientes |
| `accent-emphasis` | `--okroot-color-accent-emphasis` | `#7A1FD9` | Texto de eyebrow pill, seleccionado fuerte |
| `accent-subtle` | `--okroot-color-accent-subtle` | `#F3EDFF` | Icon tiles, chips, card seleccionada, card Pro |
| `accent-muted` | `--okroot-color-accent-muted` | `#ECE1FF` | Tab activo en nav, pistas de progreso, brillo del fondo |
| `on-accent` | `--okroot-color-text-on-accent` | `#E9D4FF` | Texto secundario sobre gradiente violeta |
| `border-accent` | `--okroot-color-border-accent` | `#C9B3F2` | Borde punteado de captura/carga, línea de meta |

### Superficies, texto y bordes

| Clase Tailwind | Variable | Hex | Uso |
|---|---|---|---|
| `canvas` | `--okroot-color-bg-canvas` | `#FAF8F5` | Fondo base de toda pantalla |
| `surface` | `--okroot-color-bg-surface` | `#FFFFFF` | Cards, inputs, sheets |
| `subtle` | `--okroot-color-bg-subtle` | `#F4F0EA` | Divisores internos, pistas neutras, fondo fuera del marco |
| `inverse` | `--okroot-color-bg-inverse` | `#000000` | Solo el botón de Apple |
| `fg` | `--okroot-color-text-primary` | `#141414` | Texto principal, chip activo, toasts, banner Pro |
| `fg-soft` | `--okroot-color-text-soft` | `#2A2A2A` | Labels de formulario, texto largo |
| `fg-muted` | `--okroot-color-text-muted` | `#646464` | Texto secundario |
| `fg-subtle` | `--okroot-color-text-subtle` | `#6B665E` | Microcopy, disclaimers |
| `fg-inverse` | `--okroot-color-text-inverse` | `#F2F2F2` | Texto sobre banners oscuros |
| `on-action` | `--okroot-color-text-on-action` | `#FFFFFF` | Texto e iconos sobre `action` |
| `border` | `--okroot-color-border-default` | `#E6E1D8` | Borde de cards y botones secundarios (1px) |
| `border-strong` | `--okroot-color-border-strong` | `#8C8780` | Borde de inputs (2px), iconos inactivos |

### Estados (veredicto)

| Estado | Fondo | Texto / icono | Relleno sin texto |
|---|---|---|---|
| seguro | `success-subtle` `#EAF6EF` | `success` `#047857` | |
| precaución | `warning-subtle` `#F7EFE2` | `warning` `#8A6326` | `warning-fill` `#B8863A` |
| no / error | `danger-subtle` `#FBEDED` | `danger` `#B23B3B` | |

> Nota: la landing no define verde ni ámbar. **Pendiente de confirmar con marca.**

### Gradientes (los únicos permitidos)

- **Fondo:** `radial-gradient(120% 520px at 0% 0%, accent-muted 0%, canvas 55%)`, en `body`, `.screen` y `.bg-gradient-canvas`.
- **Card destacada:** `linear-gradient(155deg, action, accent)` (`.bg-gradient-featured`), en el resumen de calorías del Diario, el perfil combinado del onboarding, el avatar, la barra de progreso del onboarding y los círculos de éxito.
- **Texto destacado:** `linear-gradient(135deg, action, accent)` con `background-clip:text` (`.text-gradient-action`). Una sola palabra por pantalla como máximo.

---

## 4. Tipografía

- **Display:** Bricolage Grotesque. Títulos, números de macros, marca y veredicto.
- **Texto/UI:** Plus Jakarta Sans. Cuerpo, botones, labels y formularios.
- Las fuentes vienen de la librería (`@okroot/ui/fonts.css`, archivos en `ui/src/assets/fonts/`); web las precarga desde el build.
- Familias: `font-display` y `font-body`. Cada estilo tiene la clase Tailwind `text-<estilo>` (tamaño, interlineado y tracking) y la clase completa `.okroot-text--<estilo>` (además familia, peso y mayúsculas).

| Rol | Estilo | Tamaño / tracking / lh |
|---|---|---|
| Veredicto (Sí/No/Ojo) | `display-xl` | 64 / -0.06em / 0.85 |
| Título auth | `display-lg` | 42 / -0.045em / 1 |
| Título de pantalla (tab) | `display-md` | 40 / -0.045em / 1 |
| Título de detalle / onboarding | `display-sm` | 36 / -0.04em / 1.02 |
| Título de sección | `heading-lg` | 22 / -0.03em |
| Título de card, macro en grilla | `heading-md` | 18 / -0.02em |
| Encabezado pequeño | `heading-sm` | 16 / lh 1.15 |
| Cuerpo destacado | `body-lg` | 16 / lh 1.55 |
| Cuerpo | `body-md` | 15 / lh 1.55 |
| Cuerpo denso | `body-sm` | 14 / lh 1.5 |
| Label de input | `label-md` | 13 |
| Nav label | `label-sm` | 11 |
| Ayuda bajo campos | `caption` | 12 / lh 1.5 |
| Micro-label (MAYÚSCULAS, `fg-muted`) | `eyebrow` | 12 / 0.08em / lh 1 |

---

## 5. Espaciado, radios y elevación

- **Escala:** base 4px. Valores más usados: 4 · 6 · 8 · 10 · 12 · 14 · 16 · 18 · 20 · 24 · 28 · 32.
- **Padding lateral de pantalla:** 20px (auth: 24px).
- **Zona segura superior:** 54px en pantallas con top bar y 56–60px en pantallas de detalle.
- **Zona segura inferior:** 120px en pantallas con nav.
- **Gap entre bloques:** 16–20px. Dentro de un card: 10–14px.

| Radio | Clase | Uso |
|---|---|---|
| 9999px | `rounded-full` | Botones, chips, pills, segmented, avatar, stepper |
| 8px | `rounded-sm` (y `rounded`) | Checkbox, skeletons, anillos de foco de links |
| 12px | `rounded-md` | Barras de gráficos |
| 16px | `rounded-control` | Inputs, selects, botones, avisos inline |
| 16px | `rounded-surface` | Cards, card de veredicto, card Pro, bottom sheet, modal |

**Sombras:** `shadow-action` (CTA primario), `shadow-featured` (card destacada, veredicto, Pro, modal), `shadow-navigation` (nav flotante), `shadow-raised` (card elevada) y `shadow-overlay` (menús).

**Bordes:** card `1px border` · input `2px border-strong` (foco `action`) · seleccionado `2px action`.

---

## 6. Movimiento

- **Easing:** `cubic-bezier(0.22, 1, 0.36, 1)` (`ease-standard`, `--okroot-easing-standard`).
- **Botones:** 200ms. Al presionar: `scale(0.98)` en botones y `scale(0.99)` en cards.
- **Cambios de color / estado:** 150ms.
- **Entrada del veredicto:** `translateY(18px) → 0` + fade, en 600ms (`animate-verdict-in`).
- **Bottom sheet y modal:** 320ms (`animate-sheet-in`). Overlay: fade de 200ms (`animate-fade-in`).
- **Carga del escáner:** línea violeta de barrido (1,8s, loop, `animate-scan-line`) + spinner. Es el único loop infinito junto al de "Procesando tu pago".
- **`prefers-reduced-motion`:** reduce todas las animaciones a 0.01ms.

---

## 7. Iconografía

Se usa **Lucide** con stroke `1.8`, `linecap/linejoin: round` y sin relleno. Solo el corazón de favorito, el vaso de agua y el check activo llevan relleno.

| Tamaño | Uso |
|---|---|
| 14–16 | Inline, dentro de chips y steppers |
| 18 | Botones, back pill |
| 22 | Bottom nav, icon tiles |
| 26–28 | Captura, racha |

Iconos por superficie: Escáner `ScanLine` · Diario `BookOpen` · Recetas `ChefHat` · Insights `BarChart3` · Pro `Crown` · Mercado `ShoppingBag` · Cámara `Camera` · Subir `ImagePlus`/`Upload` · Favorito `Heart` · Borrar `Trash2` · Buscar `Search` · Regenerar `RefreshCw` · Condiciones `Wheat` / `Droplet` / `Milk`.

---

## 8. Componentes

Cada entrada indica el componente que lo implementa. Los componentes viven en el paquete `@okroot/ui` (`ui/src/` en la raíz del monorepo), salvo `BackButton`, `BottomNav`, `AddToDiary` y `MealAccordion`, que siguen en `web/src/shared/ui` porque dependen del router, del estado o de tipos de la app; las pantallas importan todos desde `@/shared/ui`.

### Button (`shared/ui/Button.tsx`)
- **Tamaños:** `md` = alto 52 (acciones en línea), `lg` = alto 56 (CTA de pantalla).
- **primary:** píldora, `#9433EA`, texto blanco 15–16/600, sombra CTA. Hover `#581C87`.
- **secondary (antes "ghost"):** fondo blanco, borde `1px border`, texto `#9433EA`. Hover: borde y texto violeta oscuro.
- **soft:** fondo `accent-subtle`, texto `#9433EA`, sin borde. Acciones terciarias dentro de cards.
- **dark:** fondo `fg`, texto blanco. Acción destacada no primaria.
- **danger-outline:** fondo blanco, texto `#B23B3B`. Cerrar sesión y eliminar.
- **Disabled:** opacidad 0.4.
- Icono opcional al inicio o al final (`iconPosition="end"`, por ejemplo la flecha de "Continuar").
- Alias deprecados: `ghost` = `secondary`, `accent` = `dark`, `destructive` = `danger-outline`.

### Back pill (`shared/ui/BackButton.tsx`)
Alto 40, píldora blanca, borde `border`, chevron 18 + texto 14/600. Va arriba a la izquierda en toda pantalla de detalle. Acepta `to`, `onClick` o navega hacia atrás.

### Input (`shared/ui/Input.tsx`, `PasswordInput.tsx`)
Alto 52, radio 16, borde `2px #8C8780` y focus `#9433EA`. Label arriba (13/600 `fg-soft`) y error debajo (13/500 `#B23B3B`). En error, el borde también pasa a rojo. Variante `compact` (alto 46, label 12) para grillas densas. El buscador de Recetas es una excepción: píldora con borde `1px border` e icono de lupa.

### Card (`shared/ui/Card.tsx`)
Fondo blanco, `1px border`, radio 24, padding 20. Las variantes son **destacada** (`.bg-feature`, texto blanco y `on-accent` para lo secundario) y **soft** (`accent-subtle` con borde `accent-muted`).

### SelectableCard (`shared/ui/SelectableCard.tsx`)
Radio 20, padding 16, borde `2px`. Sin seleccionar: blanco con `border`. Seleccionada: `accent-subtle` con `#9433EA`. Lleva un icon tile de 44 a la izquierda y un check circular de 26 a la derecha (multi) o un radio de 22 (single).

### Chip / Pill (`shared/ui/Pill.tsx`)
- **Filtro:** alto 38, activo `fg` sobre blanco (`filter` / `filterActive`).
- **Etiqueta de condición:** `accent-subtle` + `#581C87`, 12/600.
- **Pill de estado:** usa los colores de estado.
- **Eyebrow pill:** blanco, borde `border`, texto `accent-emphasis` 12/600 (`eyebrow`). Va arriba del título de cada tab. Variante sólida violeta en superficies Pro (`Header eyebrowTone="primary"`).

### Segmented (`shared/ui/Segmented.tsx`)
Contenedor píldora blanco con borde. El segmento activo es `fg` con texto blanco. Se usa en las tabs historial/manual del sheet del Diario.

### Stepper (`shared/ui/Stepper.tsx`)
Píldora con borde `border`, alto 36: `−` · número (Bricolage 15/700) · `+`. Se usa para la cantidad en "Mi lista".

### Checkbox (`shared/ui/Checkbox.tsx`)
Caja de 24 con radio 8 sobre un `<input type="checkbox">` real (accesible). Sin marcar: borde `border-strong`. Marcado: relleno `#9433EA` + check blanco. Se usa en las listas de compras y en Perfil ("Prefiero recetas con ingredientes locales"). Mercado usa un botón propio de 26 con la misma apariencia.

### ScanResultCard (`scanner/components/ScanResultCard.tsx`)
Radio 28, sombra destacada, entra con la animación del veredicto. Estructura:
1. **Cabecera** con el fondo del estado: eyebrow (color del estado), nombre del producto (Bricolage 26/800), resumen y, a la derecha, el número grande (Sí/No/Ojo).
2. **Filas por condición activa del usuario:** marca circular de 30 (✓ ! ✕) + condición + detalle. La lógica vive en `scanner/lib/conditionRows.ts` y cruza `user.isCeliaca|isDiabetica|isLactosa` con `triggeredConditions` y `riskLevel`. El detalle es genérico porque el backend no entrega texto por condición.
3. "Lo que encontró la IA": chips con `hiddenIngredients`.
4. Grilla de 4 macros (tiles `canvas`, radio 16).
5. Acciones: "Agregar al diario" (`AddToDiary`, secondary, solo si hay macros) y "Nuevo escaneo" (primary).
6. Disclaimer (12, `fg-subtle`).

### AddToDiary (`shared/ui/organisms/AddToDiary.tsx`)
Botón `lg` "Agregar al diario" que abre un `Sheet` con las cuatro comidas como `Button` (la sugerida en primary). Con veredicto "no", "caution" o "unknown" pide confirmación antes con `ConfirmSheet`. Al guardar se reemplaza por un `Alert` success. Se usa en el detalle de receta, el resultado del escáner y el detalle de escaneo.

### Captura del escáner (`scanner/components/ScannerEmptyState.tsx`)
Zona de 220px con fondo `accent-subtle`, borde punteado `2px border-accent` y esquinas de visor en `#9433EA`. Al centro, un botón circular de cámara de 64 con sombra CTA. Debajo van "Tomar foto" (primary) y "Subir imagen" (secondary) en fila, la línea `.jpg, .png o .webp · máx. 5MB` y la barra de cuota del plan (valores del backend).

### Escaneos recientes (`scanner/components/RecentScans.tsx`)
Lista de la primera página del historial (`useScanHistory`, 10 por página del backend) en un card con divisores `subtle`. Cada fila: tile de estado de 40, nombre, fecha (`Hoy · 8:12`, `Ayer · 18:40`) y pill de estado.

### Estado de carga del escáner (`ScannerLoadingState.tsx`)
Placeholder de etiqueta rayada con la línea de barrido y el spinner. Debajo, tres pasos que se activan cada 500 ms: `Leyendo la etiqueta` → `Buscando nombres técnicos y trazas` → `Cruzando con tu perfil`.

### Bottom nav (`shared/ui/BottomNav.tsx`)
Flotante: inset 12px, bottom 22px, alto 70, radio 20, fondo `rgba(250,248,245,.88)` + blur 12, borde `border`, 5 columnas. En el tab activo, el icono va dentro de una píldora `accent-muted` de 48×30 y icono + label se pintan de `#9433EA`; inactivo `fg-muted`. El quinto tab es **Pro** para usuarios gratis y **Mercado** para Pro. En la app nativa (iOS/Android) no hay tab Pro: los usuarios gratis ven 4 columnas. La renderiza el shell (`shared/layout/PhoneFrame.tsx`), no cada pantalla: se ve en toda pantalla con sesión iniciada salvo Perfil y el flujo de auth/onboarding (`shared/layout/bottomNavVisibility.ts`). Toda pantalla que la muestra deja `pb-[120px]` para que el contenido no quede debajo.

### Top bar (`shared/components/AppHeader.tsx`) y Header (`shared/ui/Header.tsx`)
Logo OKroot 22px a la izquierda y avatar de iniciales de 44 (blanco, borde `border`) a la derecha, en el flujo de la página (padding superior 54). El título vive en el contenido: `Header` pinta eyebrow pill + título 40/800.

### ProBanner (`shared/components/ProBanner.tsx`)
Barra `fg` de 44 con radio 16, bajo el top bar. Contiene el texto, una píldora "Ver" violeta y una ✕ para cerrar. Se oculta para usuarios Pro, en /upgrade y /payments, tras cerrarla en la sesión y siempre en la app nativa.

### Offline / SyncStatusBadge (`shared/components/SyncStatusBadge.tsx`)
Banner `fg` con punto `warning-fill` y el texto "Sin conexión. Todo se guarda aquí y se sincroniza solo.", más una píldora con el número de pendientes. Los estados de sincronizando, fallidos y sincronizado usan el mismo contenedor. Con cambios rechazados por el servidor dice "Un cambio no se pudo guardar." y la píldora de fallidos abre un `Sheet` ("Cambios sin guardar") con la lista y dos acciones: "Descartar" (secondary) y "Reintentar" (primary). Sin conexión, el Diario avisa con un `Alert` info cuando el día elegido no está guardado en el dispositivo.

### MealAccordion (`shared/ui/MealAccordion.tsx`)
Card de radio 24. La cabecera lleva emoji, nombre (Bricolage 18/700), `kcal/meta` (solo las kcal si no hay meta) y un chevron que rota 200ms. Cada ítem muestra un punto de estado, nombre, línea de macros (`P 8 g · C 41 g`), lápiz de editar (44) y papelera (44). Termina con "Agregar alimento" (soft).

### Sheet (`shared/ui/Sheet.tsx`) y DatePickerModal (`shared/ui/organisms/DatePickerModal.tsx`)
Fondo `canvas`, radio superior 16 (`rounded-t-control`), handle de 40×5, overlay `rgba(20,20,20,.35)`. Padding 12/20/34 y gap 16 entre bloques. El título es Bricolage 24/800 y el botón de cerrar un cuadrado redondeado de 40 (`rounded-control`). `DatePickerModal` construye sobre `Sheet` el selector reusable de fechas (con trigger estilo `Input` + icono de calendario en tile `accent-subtle`, navegación de mes/año, grilla de calendario con día activo en `action` y acciones "Hoy" / "Limpiar" / "Aplicar fecha") y reemplaza los `<input type="date">` nativos en Perfil y Diario.

### Modal (`shared/components/UpgradePrompt.tsx`)
Card flotante blanca, radio 28, a 16px de los lados y sobre la nav. Contiene icon tile, título, texto, CTA primary y "Ahora no" como texto. En la app nativa solo informa: texto "Tu cupo se renueva el próximo mes." y un único CTA primary "Entendido".

### Botones de inicio de sesión social (`auth/components/GoogleSignInButton.tsx`, `AppleSignInButton.tsx`)
Botones de ancho completo con el mismo diseño base que `Button size="lg"` (`h-14`, `rounded-control`, `text-body-lg font-semibold`). **Google:** renderiza `Button variant="secondary" size="lg"` con el logo "G" de 18 y "Continuar con Google" tanto en web (con el iframe oficial de Google Identity Services superpuesto de forma transparente para conservar el flujo de credencial ID token) como en la app nativa. **Apple:** solo en la app iOS, encima del de Google; botón negro `#000` con texto blanco, logo de Apple de 16×18 y "Continuar con Apple" (estilo negro de las Human Interface Guidelines de Apple).

### Toast (`shared/ui/Toast.tsx`)
Píldora `fg`, texto 14/500, centrada sobre la nav. Dura 2,2 s, salvo el aviso de cuenta reactivada (8 s). Un solo estilo (la prop `variant` se conserva por compatibilidad).

### Listas con checkbox (Mercado, Lista de compras, Mi lista)
Filas dentro de un card, divididas con `subtle`. Marcado: relleno `#9433EA` + check blanco, y el texto tachado en `border-strong`. En la lista de compras de recetas marcar es solo una selección para "Agregar a mi lista": no se guarda ni tacha el texto.

### EmailConfirmationNotice (`auth/components/EmailConfirmationNotice.tsx`)
Aviso en Perfil, bajo el card de cabecera y sobre los tabs. Solo aparece cuando el correo está sin confirmar y no bloquea el uso de la app. `Alert` info + `Button` secondary "Reenviar correo" (icono `MailCheck`). Estados: enviando, enviado y ya confirmado (`Alert` success), y error (`Alert` destructive, con el botón disponible para reintentar).

### AccountReactivatedToast (`auth/components/AccountReactivatedToast.tsx`)
`Toast` success de 8 s, montado en `App.tsx` para que sobreviva a las redirecciones tras iniciar sesión. Aparece cuando el inicio de sesión cancela una eliminación pendiente: "Cancelamos la eliminación de tu cuenta. Si tenías Pro, la renovación sigue cancelada."

### RecommendedRecipes (`recipes/components/RecommendedRecipes.tsx`)
Bloque "Para ti" en Recetas, sobre el contador. Scroll horizontal de `Card` de 224 de ancho con nombre, "min · kcal · g prot" y `Button` secondary "Ver receta". Solo en la primera página y sin búsqueda ni filtros. Se oculta mientras carga, si falla o si no hay resultados.

### Sugerencias de alimentos (`market/components/AddMarketItemForm.tsx`)
Mientras se escribe en Mercado, hasta 5 `Button` secondary bajo el campo (grupo "Sugerencias"), sin los alimentos que ya están en la lista. Elegir uno completa el nombre; la unidad del catálogo se agrega al enviar. También se puede escribir un alimento libre. Sin conexión, el campo y "Agregar al mercado" quedan deshabilitados. Si agregar falla, se conserva el nombre escrito.

### Avisos sin conexión (Recetas y Mercado)
`Alert` info dentro de la pantalla. Recetas: "Sin conexión. Ves las recetas guardadas en este dispositivo." Mercado: "Sin conexión. Puedes marcar y eliminar productos. Para agregar o regenerar el mercado necesitas internet.", con "Regenerar" deshabilitado. Si no hay un mercado guardado, se pide conexión en vez de mostrar el mercado vacío. Cuando el servidor rechaza un cambio guardado sin conexión, la pantalla vuelve al valor anterior y muestra un `Alert` destructive flotante que se cierra a mano.

### Gráficos (Insights)
Barras de radio 10: en meta `#9433EA`, sobre la meta `#B8863A`, hoy `accent-muted` con borde violeta. La línea de meta es punteada, `1.5px border-accent`. En carga glucémica: baja `#047857`, media `#B8863A`, alta `#B23B3B`.

---

## 9. Patrones de pantalla

| Tipo | Estructura |
|---|---|
| **Tab principal** (Escáner, Diario, Recetas, Insights, Pro/Mercado, Historial, Pagos) | Top bar → (offline) → (ProBanner) → eyebrow pill + título 40 → contenido → nav flotante |
| **Detalle** (Receta, Detalle de escaneo, Lista de compras, Mi lista, Subir CSV) | Back pill → título 34–36 → contenido → nav flotante |
| **Perfil** | Back pill → título 34–36 → contenido. Sin nav |
| **Auth** (Login, Registro, Recuperar, Confirmar correo) | Logo o back pill → título 42 + subtítulo → formulario → CTA 56 → footer microcopy |
| **Onboarding** | Back pill + "Paso N de 4" → barra de progreso con gradiente → pregunta 36 → opciones → CTA fijo abajo |
| **Resultado de sistema** (Pago OK/Error, Correo enviado, Correo confirmado, 404) | Círculo de estado de 72–80 → título 40 → texto de 30ch → 1 CTA primary + 1 secondary |

---

## 10. Mapa de pantallas → código

| Pantalla | Ruta | Archivo |
|---|---|---|
| Login | `/login` | `features/auth/pages/LoginPage.tsx` |
| Registro | `/register` | `features/auth/pages/RegisterPage.tsx` |
| Recuperar contraseña | `/reset-password` | `features/auth/pages/ResetPasswordPage.tsx` |
| Confirmar correo | `/confirm-email` | `features/auth/pages/ConfirmEmailPage.tsx` |
| Crear contraseña (obligatoria para cuentas Google/Apple sin contraseña) | `/set-password` | `features/auth/pages/SetPasswordPage.tsx` |
| Onboarding (4 pasos) | `/onboarding` | `features/auth/pages/OnboardingPage.tsx` |
| Perfil (+ sheet "Eliminar cuenta") | `/profile` | `features/auth/pages/ProfilePage.tsx`, `components/DeleteAccountSection.tsx`, `components/EmailConfirmationNotice.tsx` |
| Escáner (idle / carga / resultado / límite) | `/scanner` | `features/scanner/pages/ScannerPage.tsx` + `components/*` |
| Historial | `/scanner/history` | `features/scanner/pages/ScanHistoryPage.tsx` |
| Detalle de escaneo | `/scanner/history/:id` | `features/scanner/pages/ScanDetailPage.tsx` |
| Diario + sheet (historial/manual) | `/diary` | `features/diary/pages/DiarioPage.tsx`, `components/AddFoodSheet.tsx` |
| Recetas | `/recipes` | `features/recipes/pages/RecetasPage.tsx`, `components/RecommendedRecipes.tsx` |
| Detalle de receta | `/recipes/:id` | `features/recipes/pages/RecetaDetailPage.tsx` |
| Lista de compras (favoritas) | `/recipes/shopping-list` | `features/shopping/pages/ShoppingListPage.tsx` |
| Mi lista | `/shopping-list` | `features/shopping/pages/ShoppingList.tsx` |
| Subir CSV | `/shopping-list/upload` | `features/shopping/pages/ShoppingListUpload.tsx` |
| Insights | `/insights` | `features/insights/pages/InsightsPage.tsx` + widgets |
| Mercado (Pro) | `/market` | `features/market/pages/MercadoPage.tsx`, `components/AddMarketItemForm.tsx` |
| Pro / Upgrade | `/upgrade` | `features/payments/pages/Upgrade.tsx`, `components/PricingCards.tsx` |
| Pago exitoso | `/payments/success` | `features/payments/pages/PaymentSuccess.tsx`; muestra la navegación inferior con sesión iniciada |
| Pago fallido | `/payments/error` | `features/payments/pages/PaymentError.tsx` |
| 404 | `*` | `shared/pages/NotFoundPage.tsx` |

Fuera del alcance del rediseño: `/terms` y `/privacy`. Solo heredan tokens y tipografía.

---

## 11. Migración desde Root v1.0

1. Bloque `@theme` de `src/styles/globals.css` reemplazado por los tokens de `docs/design-system/theme.css` (con alias legados, ver §3). Estado: **hecho**.
2. Fuentes autoalojadas (Bricolage `400..800`, Jakarta `400..800`). Estado: **hecho**.
3. Find & replace de tokens: `--color-violet` → `--color-primary`, `--color-deep` → `--color-ink`/`--color-accent`, `--color-lavender` → `--color-violet-soft`, `border-hairline` → `border` 1px `--color-line`. Estado: **hecho**.
4. `Header.tsx` oscuro eliminado a favor del top bar + `Header` de contenido. Estado: **hecho**.
5. Copy de `vos` a `tú` y `Root` → `OKroot`. Estado: **hecho en las pantallas migradas**. Revisar `Terms`/`Privacy`.
6. Marcar `.claude/skills/root-design/` como obsoleto. Estado: **hecho**.
7. Quitar los alias legados de `globals.css`. Estado: **hecho**.

---

## 12. Cómo mantener este documento

- Todo cambio visual en la app se refleja aquí **en el mismo PR**.
- Todo componente nuevo se agrega a §8 con su archivo y variantes.
- Toda pantalla nueva se agrega a §10.
- El historial de cambios va en §13 y las desviaciones frente al prototipo en §14.

## 13. Historial

| Versión | Fecha | Cambio |
|---|---|---|
| 2.0 | 2026-12-25 | Offline en Recetas y Mercado: favoritas, marcar y eliminar sin conexión, avisos de datos guardados y de cambios rechazados. Agregar y regenerar el mercado piden conexión |
| 2.0 | 2026-12-25 | Offline: hoja "Cambios sin guardar" con reintentar y descartar desde `SyncStatusBadge`, y aviso en el Diario cuando el día no está en el dispositivo |
| 2.0 | 2026-12-25 | Perfil: aviso para confirmar el correo con "Reenviar correo", preferencia de ingredientes locales y altura en metros con dos decimales. Toast de cuenta reactivada. Recetas: bloque "Para ti". Mercado: sugerencias de alimentos al agregar |
| 2.0 | 2026-12-25 | `AddToDiary` reemplaza a `VerdictCard` (eliminado, no se usaba). Editar comidas en el Diario, metas del usuario en vez de valores fijos y selección en la lista de compras de recetas |
| 2.0 | 2026-11-27 | Reorganización de `src/shared/ui/` en `atoms/`, `molecules/` y `organisms/` (manteniendo el barrel `index.ts`), organismo `BarChart` compartido para `WeeklyChart` y `GlycemicWidget`, unificación de estilos de veredicto en `shared/lib/verdictTheme.ts`, migración de `UpgradePrompt` sobre `Sheet` y eliminación de alias/tokens legados de Root v1.0 |
| 2.0 | 2026-11-17 | Pantalla "Crea tu contraseña." (layout de login: BrandMark, título auth, dos `PasswordInput`, CTA lg con flecha, "Cerrar sesión" ghost). Perfil: botón `danger-outline` "Eliminar cuenta" bajo "Cerrar sesión", que abre un `Sheet` con lo que se borra, los 30 días de gracia, la renovación de Pro, contraseña y CTA `danger-outline`. Login: `Alert` info con la fecha de eliminación |
| 2.0 | 2026-11-17 | App nativa (Capacitor): botón "Continuar con Apple" en iOS, botón propio de Google en la app, sin tab Pro, sin ProBanner, modal de límite sin CTA de compra y footer de login sin "Sin App Store" |
| 2.0 | 2026-09-30 | Bottom nav siempre visible con sesión iniciada (también en detalles, Términos, Privacidad y 404), salvo Perfil y auth/onboarding. Se mueve de `MainLayout` a `PhoneFrame` (#60) |
| 2.0 | 2026-09-30 | Implementación en código: tokens, átomos, moléculas, layout y todas las pantallas. Se agregan `Checkbox`, `Segmented`, `Stepper`, `Input compact`, `Button size`, `Header eyebrowTone`, `RecentScans` y `conditionRows` |
| 2.0 | 2026-09-29 | Rediseño con la marca de okroot.co: violeta `#9433EA`, tuteo, nav flotante, veredicto por condición, todas las rutas de `okroot-front@dev` |
| 1.0 | 2026-05 | Root Design System (violeta `#7B4FD8`, voz rioplatense) |

## 14. Desviaciones respecto al prototipo

Por regla, la migración es solo de UI: no cambia lógica, hooks ni integraciones. Estas diferencias con `OKroot App.dc.html` existen por eso o porque el backend no respalda el dato.

- **Planes y pagos:** sin selector Mensual/Anual (solo hay plan mensual), sin "7 días gratis · sin tarjeta" ni "Probar Pro 7 días" (no hay prueba). Un solo botón de pago, directo a Stripe (MercadoPago se retiró).
- **Cuota del escáner:** muestra el límite mensual del backend, no "N de 10 hoy".
- **Filas por condición:** el detalle es genérico ("Contiene ingredientes que no te convienen", "Sin problemas detectados"); el backend no entrega texto por condición.
- **Insights:** el gráfico usa solo calorías (sin línea de proteína) y se mantienen las 6 tarjetas de datos del backend; no hay tarjeta de escaneos.
- **Diario:** se conservan el selector de fecha ("Otra fecha"), los campos de piel y notas, y los resúmenes semanales de glucosa, aunque el diseño no los muestra. El card de calorías ya no cambia de color al superar la meta.
- **Recetas:** "Bajo IG" y "Favoritos" pasaron a chips; se conservan Dificultad, Tiempo, Proteína y "Solo locales" en "Más filtros". Sin botón "Ver receta completa" (se abre desde la imagen o el título).
- **Mercado:** sin chips de categoría al agregar (la API no recibe la categoría). En su lugar hay sugerencias del catálogo mientras se escribe.
- **Mi lista:** la cantidad usa `Stepper` de ±1 (antes admitía decimales).
- **Auth:** sin "Reenviar enlace" en "Revisa tu correo." (implicaría una llamada nueva a la API).
- **Perfil:** se conservan Objetivo, Datos físicos (con toggles de unidad), Nivel de actividad y "Guardar cambios". Se agregan el aviso de correo sin confirmar y la preferencia de ingredientes locales.
- **Historial:** el contador de "Escáner · N" es el de escaneos cargados.
- **App nativa:** Pro se vende solo en la web. En iOS/Android no se muestran precios, checkout ni llamados a mejorar (tab Pro, ProBanner, botón "Mejorar a Pro" del escáner y CTA del modal de límite); `/upgrade` y `/payments/*` redirigen a `/scanner`.
