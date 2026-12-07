export interface ParsedLyricLine {
  timeSec: number;
  text: string;
  hasTimestamp: boolean;
}

const LRC_LINE_RE = /^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$/;

export function parseLyricsWithTimestamps(
  lines: string[],
  durationSec: number
): ParsedLyricLine[] {
  const hasAnyLrc = lines.some((l) => LRC_LINE_RE.test(l.trim()));
  if (hasAnyLrc) {
    let lastTime = 0;
    return lines.map((raw) => {
      const m = LRC_LINE_RE.exec(raw.trim());
      if (m) {
        const min = Number(m[1]);
        const sec = Number(m[2]);
        const msStr = m[3] ? m[3].padEnd(3, '0').slice(0, 3) : '0';
        lastTime = min * 60 + sec + Number(msStr) / 1000;
        return {
          timeSec: Math.floor(lastTime),
          text: m[4],
          hasTimestamp: true,
        };
      }
      return {
        timeSec: Math.floor(lastTime),
        text: raw,
        hasTimestamp: false,
      };
    });
  }

  const total = Math.max(1, lines.length);
  return lines.map((raw, idx) => ({
    timeSec: Math.floor((idx / total) * durationSec),
    text: raw,
    hasTimestamp: false,
  }));
}
