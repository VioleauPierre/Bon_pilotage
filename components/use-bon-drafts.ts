"use client";

import { useEffect, useState } from "react";
import { bonDraftSchema, draftStorageKey, mergeDrafts, parseDraftStorage, type BonDraft, type DraftStorage } from "@/lib/bon-drafts";

async function cloudRequest(employeeId: string, method: "GET" | "PUT" | "DELETE", body?: unknown) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 6500);
  try {
    return await fetch("/api/drafts", {
      method, headers: { "Content-Type": "application/json", "X-Pilotage-Employee": employeeId },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      cache: "no-store", signal: controller.signal,
    });
  } finally { window.clearTimeout(timeout); }
}

export function useBonDrafts(employeeId?: string) {
  const key = draftStorageKey(employeeId ?? "public");
  const [records, setRecords] = useState<BonDraft[]>([]);
  const [ready, setReady] = useState(false);

  function local() {
    try { return parseDraftStorage(localStorage.getItem(key)); }
    catch { return { records: [], removed: [] }; }
  }
  function persist(data: DraftStorage) {
    try { localStorage.setItem(key, JSON.stringify(data)); return true; }
    catch { return false; }
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      let cached: DraftStorage;
      try { cached = parseDraftStorage(localStorage.getItem(key)); }
      catch { cached = { records: [], removed: [] }; }
      if (!cancelled) {
        setRecords(cached.records);
        setReady(true);
      }
      let remote: BonDraft[] = [];
      if (employeeId) {
        try {
          const response = await cloudRequest(employeeId, "GET");
          if (response.ok) {
            const result = await response.json() as { records?: unknown[] };
            remote = (result.records ?? []).flatMap(value => {
              const parsed = bonDraftSchema.safeParse(value);
              return parsed.success ? [parsed.data] : [];
            });
            // Retry explicitly requested deletes that were made during an outage.
            for (const id of cached.removed.filter(id => remote.some(record => record.id === id))) {
              await cloudRequest(employeeId, "DELETE", { id }).catch(() => null);
            }
          }
        } catch { /* local drafts remain accessible */ }
      }
      if (!cancelled) {
        let latest = cached;
        try { latest = parseDraftStorage(localStorage.getItem(key)); } catch { /* use initial snapshot */ }
        setRecords(current => mergeDrafts(mergeDrafts(latest.records, current), remote, latest.removed));
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [employeeId, key]);

  async function save(record: BonDraft) {
    const cached = local();
    const next = { records: mergeDrafts([record], cached.records), removed: cached.removed.filter(id => id !== record.id) };
    const stored = persist(next);
    let synced = false;
    let latest = record;
    if (employeeId) {
      try {
        const response = await cloudRequest(employeeId, "PUT", record);
        if (response.ok) {
          const result = bonDraftSchema.safeParse((await response.json()).record);
          if (result.success) { latest = result.data; synced = true; }
        }
      } catch { /* local save is still valid */ }
    }
    if (stored || synced) {
      if (synced && stored) {
        const recent = local();
        persist({ records: mergeDrafts([latest], recent.records), removed: recent.removed.filter(id => id !== record.id) });
      }
      setRecords(current => mergeDrafts([latest], current));
    }
    return { ok: stored || synced, synced };
  }

  async function remove(id: string) {
    const cached = local();
    const stored = persist({ records: cached.records.filter(record => record.id !== id), removed: [...new Set([...cached.removed, id])] });
    let synced = false;
    if (employeeId) {
      try {
        const response = await cloudRequest(employeeId, "DELETE", { id });
        synced = response.ok;
      } catch { /* local tombstone prevents reappearance on this device */ }
    }
    if (stored || synced) setRecords(current => current.filter(record => record.id !== id));
    return { ok: stored || synced, synced };
  }

  return { records, ready, save, remove };
}
