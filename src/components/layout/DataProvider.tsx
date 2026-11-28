"use client";
/**
 * Loads the source dataset (original JSON, or an uploaded workbook from IndexedDB), hydrates the
 * persisted management store, applies overlay edits, and exposes one live snapshot to every page.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { get as idbGet, set as idbSet, del as idbDel } from "idb-keyval";
import type { Dataset } from "@/lib/data/types";
import { useGrowthStore } from "@/lib/store/useGrowthStore";
import { applyOverlay } from "@/lib/store/overlay";
import { computeSnapshot, type Snapshot } from "@/lib/analytics/engine";
import { decide, type Decision } from "@/lib/analytics/decisions";

const UPLOAD_KEY = "campusfest-uploaded-dataset";

interface DataCtx {
  ready: boolean;
  error: string | null;
  base: Dataset | null;
  ds: Dataset | null;
  snapshot: Snapshot | null;
  decisions: Decision[];
  loadUploaded: (ds: Dataset, name: string) => Promise<void>;
  restoreOriginal: () => Promise<void>;
}

const Ctx = createContext<DataCtx | null>(null);

let originalPromise: Promise<Dataset> | null = null;
function loadOriginal(): Promise<Dataset> {
  originalPromise ??= fetch("/data/campusfest-2025.json").then((r) => {
    if (!r.ok) throw new Error(`Failed to load dataset (${r.status})`);
    return r.json();
  });
  return originalPromise;
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [base, setBase] = useState<Dataset | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const source = useGrowthStore((s) => s.datasetSource);
  const overlay = useGrowthStore((s) => s.overlay);
  const plans = useGrowthStore((s) => s.plans);
  const asOf = useGrowthStore((s) => s.asOf);
  const assumptions = useGrowthStore((s) => s.assumptions);

  useEffect(() => {
    Promise.resolve(useGrowthStore.persist.rehydrate()).then(() => setHydrated(true));
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    let alive = true;
    (async () => {
      try {
        let ds: Dataset | undefined;
        if (source === "uploaded") ds = await idbGet<Dataset>(UPLOAD_KEY);
        if (!ds) ds = await loadOriginal();
        if (alive) setBase(ds);
      } catch (e) {
        if (alive) setError((e as Error).message);
      }
    })();
    return () => { alive = false; };
  }, [hydrated, source]);

  const ds = useMemo(() => (base ? applyOverlay(base, overlay) : null), [base, overlay]);
  const snapshot = useMemo(() => (ds ? computeSnapshot({ ds, asOf, plans, assumptions }) : null), [ds, asOf, plans, assumptions]);
  const decisions = useMemo(() => (snapshot ? decide(snapshot) : []), [snapshot]);

  const loadUploaded = useCallback(async (next: Dataset, name: string) => {
    await idbSet(UPLOAD_KEY, next);
    setBase(next);
    useGrowthStore.getState().setDatasetSource("uploaded", name);
  }, []);
  const restoreOriginal = useCallback(async () => {
    await idbDel(UPLOAD_KEY);
    setBase(await loadOriginal());
    useGrowthStore.getState().setDatasetSource("original");
  }, []);

  const value = useMemo(
    () => ({ ready: Boolean(snapshot), error, base, ds, snapshot, decisions, loadUploaded, restoreOriginal }),
    [snapshot, error, base, ds, decisions, loadUploaded, restoreOriginal],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useData() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useData must be used inside DataProvider");
  return c;
}
