/**
 * ETL: data/raw/attendee-dataset.xlsx → data/processed/campusfest-2025.json (+ public copy).
 * Run: npm run data:build
 */
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from "node:fs";
import { readWorkbook } from "../src/lib/data/workbook";
import { parseSheets } from "../src/lib/data/parse";

const RAW = "data/raw/attendee-dataset.xlsx";
const OUT = "data/processed/campusfest-2025.json";

const ds = parseSheets(readWorkbook(readFileSync(RAW), RAW), "Original source: Attendee Dataset.xlsx (CampusFest 2025, synthetic)");
ds.report.importedAt = "build";
mkdirSync("data/processed", { recursive: true });
mkdirSync("public/data", { recursive: true });
writeFileSync(OUT, JSON.stringify(ds));
writeFileSync("public/data/campusfest-2025.json", JSON.stringify(ds));
copyFileSync(RAW, "public/data/attendee-dataset.xlsx");

console.log("rows read:", ds.report.rowsRead);
console.log("duplicates removed:", ds.report.duplicatesRemoved);
console.log("warnings:", ds.report.warnings);
console.log(`wrote ${OUT} (${(JSON.stringify(ds).length / 1024).toFixed(0)} KB)`);
