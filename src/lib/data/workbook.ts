/** Workbook (xlsx/csv) bytes → SheetMap. Dates are kept as raw Excel serials (IST wall clock). */
import * as XLSX from "xlsx";
import type { SheetMap, Row } from "./parse";

export function readWorkbook(data: ArrayBuffer | Uint8Array, fileName = "upload.xlsx"): SheetMap {
  const wb = XLSX.read(data, { type: "array", cellDates: false, raw: false });
  const out: SheetMap = {};
  for (const name of wb.SheetNames) {
    out[name] = XLSX.utils.sheet_to_json<Row>(wb.Sheets[name], { raw: true, defval: null });
  }
  // A single CSV arrives as "Sheet1": name it after the file stem (e.g. people.csv → people).
  if (wb.SheetNames.length === 1 && /\.csv$/i.test(fileName)) {
    out[fileName.replace(/\.csv$/i, "")] = out[wb.SheetNames[0]];
  }
  return out;
}
