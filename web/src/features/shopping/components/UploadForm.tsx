import { useRef, useState } from "react";
import { Upload } from "lucide-react";

import { Button } from "@/shared/ui";
import { parseShoppingCsv } from "@/features/shopping/lib/shoppingCsv";
import type {
  ShoppingCsvParseResult,
  ShoppingCsvRow,
} from "@/features/shopping/types/shopping";

interface UploadFormProps {
  onSubmit: (rows: ShoppingCsvRow[]) => Promise<void>;
  submitting?: boolean;
}

export function UploadForm({ onSubmit, submitting = false }: UploadFormProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [result, setResult] = useState<ShoppingCsvParseResult | null>(null);
  const [reading, setReading] = useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setReading(true);
    try {
      const text = await file.text();
      setResult(parseShoppingCsv(text));
    } catch {
      setResult({ rows: [], errors: ["No se pudo leer el archivo."] });
    } finally {
      setReading(false);
    }
  };

  const canSubmit =
    !!result && result.rows.length > 0 && !submitting && !reading;

  return (
    <div className="flex flex-col gap-[18px]">
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        className="sr-only"
        aria-label="Elegir archivo CSV"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="flex flex-col items-center gap-2.5 rounded-surface border-2 border-dashed border-border-accent bg-accent-subtle px-5 py-8 transition-[background-color,border-color] duration-200 hover:border-action hover:bg-accent-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        <span
          className="grid h-[52px] w-[52px] place-items-center rounded-control bg-surface text-action"
          aria-hidden="true"
        >
          <Upload size={24} strokeWidth={1.8} />
        </span>
        <span className="font-display text-heading-md font-bold text-fg">
          {fileName ? "Elegir otro archivo" : "Subir archivo CSV"}
        </span>
        <span className="font-body text-label-md text-fg-muted">
          Columnas: name, quantity, unit, category
        </span>
      </button>

      {result && (
        <div className="flex animate-sheet-in flex-col gap-2.5">
          {fileName && (
            <span className="truncate font-body text-body-sm font-semibold text-fg">
              {fileName}
            </span>
          )}
          {result.rows.length > 0 && (
            <span className="font-body text-body-sm font-semibold text-success">
              {result.rows.length} ítem{result.rows.length !== 1 ? "s" : ""}{" "}
              válido{result.rows.length !== 1 ? "s" : ""} listo
              {result.rows.length !== 1 ? "s" : ""} para agregar.
            </span>
          )}

          {result.errors.length > 0 && (
            <div className="flex flex-col gap-1 rounded-control bg-warning-subtle px-4 py-3.5">
              <span className="font-body text-body-sm font-bold text-warning">
                {result.errors.length} problema
                {result.errors.length !== 1 ? "s" : ""}
              </span>
              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                {result.errors.map((err, i) => (
                  <li key={i} className="font-body text-label-md text-fg-subtle">
                    {err}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <Button
        size="lg"
        onClick={() => result && void onSubmit(result.rows)}
        disabled={!canSubmit}
        aria-busy={submitting}
        icon={<Upload size={18} strokeWidth={1.8} aria-hidden="true" />}
      >
        {submitting ? "Agregando…" : "Agregar a la lista"}
      </Button>
    </div>
  );
}
