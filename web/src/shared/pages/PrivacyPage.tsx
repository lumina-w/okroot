import { BackButton, StickyBar } from "@/shared/ui";
import { usePageTitle } from "@/shared/lib/usePageTitle";

export default function PrivacyPage() {
  usePageTitle("Política de privacidad");
  return (
    <div className="screen min-h-dvh bg-canvas banner-pt pb-[120px]">
      <StickyBar
        className="banner-top px-4 py-2.5"
        left={
          <>
            <BackButton label="Volver" />
            <h1 className="font-display font-semibold text-heading-sm text-fg m-0">
              Política de privacidad
            </h1>
          </>
        }
      />

      <article
        className="px-6 py-6 flex flex-col gap-5 font-body text-body-md text-fg leading-[1.65]"
        aria-labelledby="privacy-title"
      >
        <p id="privacy-title" className="okroot-text--eyebrow text-fg-muted m-0">
          Última actualización: enero 2025
        </p>

        <section aria-labelledby="privacy-s1">
          <h2
            id="privacy-s1"
            className="font-display font-semibold text-heading-sm text-fg m-0 mb-2"
          >
            1. Información que recopilamos
          </h2>
          <p className="m-0">
            Recopilamos datos que nos proporcionas directamente: email, nombre,
            condiciones alimentarias, objetivo nutricional y datos físicos
            (edad, peso, altura, nivel de actividad). También recopilamos datos
            de uso generados al interactuar con la app.
          </p>
        </section>

        <section aria-labelledby="privacy-s2">
          <h2
            id="privacy-s2"
            className="font-display font-semibold text-heading-sm text-fg m-0 mb-2"
          >
            2. Cómo usamos tu información
          </h2>
          <p className="m-0">Usamos tu información exclusivamente para:</p>
          <ul className="m-0 mt-2 pl-5 flex flex-col gap-1">
            <li>Personalizar las recomendaciones de alimentos y recetas.</li>
            <li>Calcular tus metas calóricas y de macronutrientes.</li>
            <li>Mejorar la precisión del análisis de IA.</li>
            <li>Enviarte comunicaciones relacionadas con el servicio.</li>
          </ul>
        </section>

        <section aria-labelledby="privacy-s3">
          <h2
            id="privacy-s3"
            className="font-display font-semibold text-heading-sm text-fg m-0 mb-2"
          >
            3. Almacenamiento y seguridad
          </h2>
          <p className="m-0">
            Tus datos se almacenan en servidores seguros con cifrado en reposo y
            en tránsito. Implementamos medidas técnicas y organizativas para
            proteger tu información contra acceso no autorizado, pérdida o
            alteración.
          </p>
        </section>

        <section aria-labelledby="privacy-s4">
          <h2
            id="privacy-s4"
            className="font-display font-semibold text-heading-sm text-fg m-0 mb-2"
          >
            4. Compartir información con terceros
          </h2>
          <p className="m-0">
            No vendemos ni alquilamos tu información personal. Podemos compartir
            datos con proveedores de servicios que nos ayudan a operar la app
            (infraestructura, analítica), siempre bajo acuerdos de
            confidencialidad y con acceso mínimo necesario.
          </p>
        </section>

        <section aria-labelledby="privacy-s5">
          <h2
            id="privacy-s5"
            className="font-display font-semibold text-heading-sm text-fg m-0 mb-2"
          >
            5. Tus derechos
          </h2>
          <p className="m-0">
            Tienes derecho a acceder, rectificar o eliminar tus datos personales
            en cualquier momento. Para ejercer estos derechos, escríbenos a{" "}
            <a
              href="mailto:privacidad@luminaw.app"
              className="text-action underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
            >
              privacidad@luminaw.app
            </a>
            .
          </p>
        </section>

        <section aria-labelledby="privacy-s6">
          <h2
            id="privacy-s6"
            className="font-display font-semibold text-heading-sm text-fg m-0 mb-2"
          >
            6. Cookies y almacenamiento local
          </h2>
          <p className="m-0">
            OKroot usa almacenamiento local (IndexedDB/localStorage) en tu
            dispositivo para guardar tu diario y preferencias. No usamos cookies
            de seguimiento de terceros.
          </p>
        </section>

        <section aria-labelledby="privacy-s7">
          <h2
            id="privacy-s7"
            className="font-display font-semibold text-heading-sm text-fg m-0 mb-2"
          >
            7. Menores de edad
          </h2>
          <p className="m-0">
            OKroot no está dirigido a personas menores de 13 años. Si eres menor
            de esa edad, por favor no uses la aplicación.
          </p>
        </section>

        <section aria-labelledby="privacy-s8">
          <h2
            id="privacy-s8"
            className="font-display font-semibold text-heading-sm text-fg m-0 mb-2"
          >
            8. Cambios a esta política
          </h2>
          <p className="m-0">
            Podemos actualizar esta política periódicamente. Te notificaremos
            por email ante cambios significativos. La fecha de actualización al
            inicio del documento refleja la versión vigente.
          </p>
        </section>

        <section aria-labelledby="privacy-s9">
          <h2
            id="privacy-s9"
            className="font-display font-semibold text-heading-sm text-fg m-0 mb-2"
          >
            9. Contacto
          </h2>
          <p className="m-0">
            Consultas sobre privacidad:{" "}
            <a
              href="mailto:privacidad@luminaw.app"
              className="text-action underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
            >
              privacidad@luminaw.app
            </a>
          </p>
        </section>
      </article>
    </div>
  );
}
