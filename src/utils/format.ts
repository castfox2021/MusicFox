export function formatTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function parsePlayCount(plays: string): number {
  const cleaned = plays.replace(/,/g, '').trim();
  const match = cleaned.match(/(\d+(?:\.\d+)?)\s*(억|만|천|[MmKk])?/);
  if (!match) return 0;
  const num = Number(match[1]);
  if (!Number.isFinite(num)) return 0;
  const unit = match[2] ?? '';
  if (unit === '억') return num * 100_000_000;
  if (unit === 'M' || unit === 'm') return num * 1_000_000;
  if (unit === '만') return num * 10_000;
  if (unit === '천' || unit === 'K' || unit === 'k') return num * 1_000;
  return num;
}
