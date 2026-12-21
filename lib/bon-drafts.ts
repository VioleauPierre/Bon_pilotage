import { z } from "zod";
import { MAX_ITINERARY_ROWS } from "./constants";
import type { SubmissionDraft } from "./types";

const field = z.string().max(8000);
const itinerary = z.object({
  date: field, departureCity: field, departureTime: field,
  arrivalCity: field, arrivalTime: field, km: field,
});

// Drafts deliberately permit empty and unfinished fields. Final submission has its own schema.
export const bonDraftSchema = z.object({
  id: z.uuid(),
  updatedAt: z.iso.datetime(),
  step: z.number().int().min(0).max(5),
  draft: z.object({
    bonNumber: field, pilotNames: z.array(field).max(8), pilotName: field,
    transporter: field, vehicleRegistration: field, convoyCategory: field,
    decreeNumber: field, driverName: field, driverSignature: field,
    pickupDate: field, pickupTime: field, endDate: field, endTime: field,
    departureCity: field, arrivalCity: field, observations: field, website: field,
    itinerary: z.array(itinerary).max(MAX_ITINERARY_ROWS),
  }),
});
export type BonDraft = z.infer<typeof bonDraftSchema>;
export type DraftStorage = { records: BonDraft[]; removed: string[] };

export function draftStorageKey(scope: string) {
  return `bon-pilotage:drafts:v1:${scope}`;
}
export function draftSnapshot(draft: SubmissionDraft, step: number) {
  return JSON.stringify({ draft, step });
}

export function mergeDrafts(local: BonDraft[], remote: BonDraft[], removed: string[] = []) {
  const merged = new Map<string, BonDraft>();
  const deleted = new Set(removed);
  for (const draft of [...remote, ...local]) {
    if (deleted.has(draft.id)) continue;
    const existing = merged.get(draft.id);
    if (!existing || Date.parse(draft.updatedAt) >= Date.parse(existing.updatedAt)) merged.set(draft.id, draft);
  }
  return [...merged.values()].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export function parseDraftStorage(raw: string | null): DraftStorage {
  if (!raw) return { records: [], removed: [] };
  try {
    const data = JSON.parse(raw);
    const records: BonDraft[] = (Array.isArray(data.records) ? data.records : []).flatMap((record: unknown) => {
      const parsed = bonDraftSchema.safeParse(record);
      return parsed.success ? [parsed.data] : [];
    });
    const removed = (Array.isArray(data.removed) ? data.removed : []).filter((id: unknown): id is string => z.uuid().safeParse(id).success);
    return { records: mergeDrafts(records, [], removed), removed };
  } catch {
    return { records: [], removed: [] };
  }
}
