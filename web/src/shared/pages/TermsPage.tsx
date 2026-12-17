import { BackButton, StickyBar } from "@/shared/ui";
import { usePageTitle } from "@/shared/lib/usePageTitle";

export default function TermsPage() {
  usePageTitle("Términos y condiciones");
  return (
    <div className="screen min-h-dvh bg-canvas banner-pt pb-[120px]">
      <StickyBar
        className="banner-top px-4 py-2.5"
        left={
          <>
            <BackButton label="Volver" />
            <h1 className="font-display font-semibold text-heading-sm text-fg m-0">
              Términos y condiciones
            </h1>
          </>
        }
      />

      <article
        className="px-6 py-6 flex flex-col gap-5 font-body text-body-md text-fg leading-[1.65]"
        aria-labelledby="terms-title"
      >
        <p id="terms-title" className="okroot-text--eyebrow text-fg-muted m-0">
          Última actualización: enero 2025
        </p>

        <section aria-labelledby="terms-s1">
          <h2
            id="terms-s1"
            className="font-display font-semibold text-heading-sm text-fg m-0 mb-2"
          >
            1. Aceptación
          </h2>
          <p className="m-0">
            Al usar OKroot, aceptas estos términos en su totalidad. Si no estás
            de acuerdo con alguna parte, por favor no uses la aplicación.
          </p>
        </section>

        <section aria-labelledby="terms-s2">
          <h2
            id="terms-s2"
            className="font-display font-semibold text-heading-sm text-fg m-0 mb-2"
          >
            2. Descripción del servicio
          </h2>
          <p className="m-0">
            OKroot es una aplicación de nutrición personalizada que usa
            inteligencia artificial para analizar etiquetas de alimentos y
            brindar recomendaciones adaptadas a condiciones como celiaquía,
            diabetes tipo 2 e intolerancia a la lactosa.
          </p>
        </section>

        <section aria-labelledby="terms-s3">
          <h2
            id="terms-s3"
            className="font-display font-semibold text-heading-sm text-fg m-0 mb-2"
          >
            3. Uso permitido
          </h2>
          <p className="m-0">
            OKroot está pensado para uso personal, informativo y no clínico. Las
            recomendaciones no reemplazan el consejo de un profesional de la
            salud. Siempre consulta con tu médico o nutricionista ante dudas
            sobre tu dieta.
          </p>
        </section>

        <section aria-labelledby="terms-s4">
          <h2
            id="terms-s4"
            className="font-display font-semibold text-heading-sm text-fg m-0 mb-2"
          >
            4. Cuenta de usuario
          </h2>
          <p className="m-0">
            Eres responsable de mantener la confidencialidad de tus
            credenciales. Danos aviso inmediatamente si detectas acceso no
            autorizado a tu cuenta.
          </p>
        </section>

        <section aria-labelledby="terms-s5">
          <h2
            id="terms-s5"
            className="font-display font-semibold text-heading-sm text-fg m-0 mb-2"
          >
            5. Propiedad intelectual
          </h2>
          <p className="m-0">
            Todo el contenido de OKroot — incluyendo el diseño, el código y los
            textos — es propiedad de Lúmina W. No puedes reproducirlo ni
            distribuirlo sin autorización escrita.
          </p>
        </section>

        <section aria-labelledby="terms-s6">
          <h2
            id="terms-s6"
            className="font-display font-semibold text-heading-sm text-fg m-0 mb-2"
          >
            6. Limitación de responsabilidad
          </h2>
          <p className="m-0">
            OKroot no garantiza la exactitud de los análisis de IA. Lúmina W no
            se responsabiliza por daños derivados del uso de la información
            provista por la aplicación.
          </p>
        </section>

        <section aria-labelledby="terms-s7">
          <h2
            id="terms-s7"
            className="font-display font-semibold text-heading-sm text-fg m-0 mb-2"
          >
            7. Modificaciones
          </h2>
          <p className="m-0">
            Podemos modificar estos términos en cualquier momento. Te
            notificaremos por email ante cambios significativos. Continuar
            usando OKroot implica aceptar los nuevos términos.
          </p>
        </section>

        <section aria-labelledby="terms-s8">
          <h2
            id="terms-s8"
            className="font-display font-semibold text-heading-sm text-fg m-0 mb-2"
          >
            8. Contacto
          </h2>
          <p className="m-0">
            Consultas:{" "}
            <a
              href="mailto:hola@luminaw.app"
              className="text-action underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
            >
              hola@luminaw.app
            </a>
          </p>
        </section>
      </article>
    </div>
  );
}
