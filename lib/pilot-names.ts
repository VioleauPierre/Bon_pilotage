export function pilotKey(name: string) {
  return name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function pilotChoices(names: string[]) {
  const unique = new Map<string, string>();
  for (const name of names) {
    const key = pilotKey(name);
    if (key && !unique.has(key)) unique.set(key, name.trim());
  }
  return [...unique.values()];
}
