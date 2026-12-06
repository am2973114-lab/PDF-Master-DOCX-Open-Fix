/**
 * Parses a human page-range expression like "1-3, 5, 8-10" into a sorted unique
 * array of 1-based page numbers bounded by [1, maxPages].
 */
export function parsePageRange(input: string, maxPages: number): number[] {
  if (maxPages < 1) return [];
  const trimmed = input.trim();
  if (!trimmed) {
    return Array.from({ length: maxPages }, (_, i) => i + 1);
  }

  const result = new Set<number>();
  const parts = trimmed.split(/[,،\s]+/).filter(Boolean);

  for (const part of parts) {
    const rangeMatch = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const start = Math.max(1, Math.min(Number(rangeMatch[1]), Number(rangeMatch[2])));
      const end = Math.min(maxPages, Math.max(Number(rangeMatch[1]), Number(rangeMatch[2])));
      for (let p = start; p <= end; p++) {
        result.add(p);
      }
      continue;
    }

    const single = Number(part);
    if (Number.isInteger(single) && single >= 1 && single <= maxPages) {
      result.add(single);
    }
  }

  return Array.from(result).sort((a, b) => a - b);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
