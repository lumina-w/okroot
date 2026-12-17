import {
  SHOPPING_CATEGORIES,
  type ShoppingCategory,
  type ShoppingCsvParseResult,
  type ShoppingCsvRow,
} from "@/features/shopping/types/shopping";

const REQUIRED_COLUMNS = ["name", "quantity", "unit", "category"] as const;

/** Downloadable example showing how to fill the shopping-list CSV. */
export const SHOPPING_CSV_TEMPLATE = `name, quantity, unit, category
"arroz blanco", 2, kg, granos
"huevo", 12, unidad, proteinas
"manzana", 6, unidad, frutas
"leche sin lactosa", 1, litro, lacteos
`;

/** Trigger a browser download of the CSV template. */
export function downloadShoppingTemplate(): void {
  if (typeof document === "undefined") return;
  const blob = new Blob([SHOPPING_CSV_TEMPLATE], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "plantilla-lista-root.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const VALID_CATEGORIES = new Set<string>(SHOPPING_CATEGORIES);

/** Lowercase + strip accents so "Proteínas" → "proteinas". */
function normalize(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, ""); // strip combining diacritics
}

/**
 * Split a single CSV line into fields, honoring double-quoted values
 * (which may contain commas). Minimal RFC-4180-ish parser — enough for
 * the simple shopping-list format.
 */
function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      out.push(field);
      field = "";
    } else {
      field += ch;
    }
  }
  out.push(field);
  return out.map((f) => f.trim());
}

/**
 * Parse + validate shopping-list CSV text. Expected header:
 *   name, quantity, unit, category
 * Returns the valid rows and a list of human-readable errors (duplicates,
 * non-numeric quantities, unknown categories, missing fields, bad header).
 */
export function parseShoppingCsv(text: string): ShoppingCsvParseResult {
  const errors: string[] = [];
  const rows: ShoppingCsvRow[] = [];

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { rows, errors: ["El archivo está vacío."] };
  }

  // Header validation.
  const header = splitCsvLine(lines[0]).map((h) => normalize(h));
  const headerOk =
    header.length >= REQUIRED_COLUMNS.length &&
    REQUIRED_COLUMNS.every((col, i) => header[i] === col);
  if (!headerOk) {
    return {
      rows,
      errors: [
        `Encabezado inválido. Se espera: ${REQUIRED_COLUMNS.join(", ")}.`,
      ],
    };
  }

  if (lines.length === 1) {
    return { rows, errors: ["El archivo no tiene filas de datos."] };
  }

  const seen = new Set<string>();

  for (let i = 1; i < lines.length; i++) {
    const lineNo = i + 1; // 1-based, header is line 1
    const cols = splitCsvLine(lines[i]);

    if (cols.length < REQUIRED_COLUMNS.length) {
      errors.push(`Fila ${lineNo}: faltan columnas (se esperan 4).`);
      continue;
    }

    const [name, quantityRaw, unit, categoryRaw] = cols;

    if (!name) {
      errors.push(`Fila ${lineNo}: el nombre está vacío.`);
      continue;
    }

    const quantity = Number(quantityRaw);
    if (!quantityRaw || Number.isNaN(quantity) || quantity <= 0) {
      errors.push(`Fila ${lineNo}: cantidad inválida ("${quantityRaw}").`);
      continue;
    }

    if (!unit) {
      errors.push(`Fila ${lineNo}: la unidad está vacía.`);
      continue;
    }

    const category = normalize(categoryRaw);
    if (!VALID_CATEGORIES.has(category)) {
      errors.push(`Fila ${lineNo}: categoría inválida ("${categoryRaw}").`);
      continue;
    }

    const dupKey = normalize(name);
    if (seen.has(dupKey)) {
      errors.push(`Fila ${lineNo}: "${name}" está duplicado.`);
      continue;
    }
    seen.add(dupKey);

    rows.push({
      name,
      quantity,
      unit,
      category: category as ShoppingCategory,
    });
  }

  return { rows, errors };
}
