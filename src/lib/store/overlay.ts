/**
 * The source dataset is immutable. Team edits live in an overlay that is persisted and applied on top,
 * so analytics always reflect: original (or uploaded) source + logged changes.
 */
import type { Campaign, Dataset, DailyRow, TargetVersion } from "@/lib/data/types";

export interface Overlay {
  extraCampaigns: Campaign[];
  dailyAdds: DailyRow[];
  dailyEdits: Record<string, Partial<DailyRow>>;
  dailyDeletes: string[];
  extraTargets: TargetVersion[];
}

export const EMPTY_OVERLAY: Overlay = { extraCampaigns: [], dailyAdds: [], dailyEdits: {}, dailyDeletes: [], extraTargets: [] };

export function applyOverlay(base: Dataset, o: Overlay): Dataset {
  const deletes = new Set(o.dailyDeletes);
  const daily = base.daily
    .filter((d) => !deletes.has(d.id))
    .map((d) => (o.dailyEdits[d.id] ? { ...d, ...o.dailyEdits[d.id] } : d))
    .concat(o.dailyAdds.filter((d) => !deletes.has(d.id)).map((d) => (o.dailyEdits[d.id] ? { ...d, ...o.dailyEdits[d.id] } : d)))
    .sort((a, b) => a.date.localeCompare(b.date));
  return {
    ...base,
    campaigns: [...base.campaigns, ...o.extraCampaigns],
    daily,
    targets: [...base.targets, ...o.extraTargets].sort((a, b) => a.effectiveAt - b.effectiveAt),
  };
}

export function overlayIsEmpty(o: Overlay) {
  return !o.extraCampaigns.length && !o.dailyAdds.length && !Object.keys(o.dailyEdits).length && !o.dailyDeletes.length && !o.extraTargets.length;
}
