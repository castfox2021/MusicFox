export interface AudioInspectionResult {
  valid: boolean;
  sha256: string | null;
  durationSec: number | null;
  sampleRate: number | null;
  channels: number | null;
  isSilent: boolean;
  warnings: string[];
  error: string | null;
}

export async function computeBufferSha256Hex(buffer: ArrayBuffer): Promise<string | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function isPcmBufferSilent(samples: Float32Array, threshold = 0.0005): boolean {
  if (samples.length === 0) return true;
  let sumSq = 0;
  const step = Math.max(1, Math.floor(samples.length / 8000));
  let count = 0;
  for (let i = 0; i < samples.length; i += step) {
    const v = samples[i];
    sumSq += v * v;
    count++;
  }
  const rms = Math.sqrt(sumSq / Math.max(1, count));
  return rms < threshold;
}

export async function inspectAudioFile(file: File): Promise<AudioInspectionResult> {
  const warnings: string[] = [];
  let sha256: string | null = null;

  try {
    const buffer = await file.arrayBuffer();
    sha256 = await computeBufferSha256Hex(buffer.slice(0));

    const AudioCtx =
      typeof window !== 'undefined'
        ? window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;

    if (!AudioCtx) {
      return {
        valid: true,
        sha256,
        durationSec: null,
        sampleRate: null,
        channels: null,
        isSilent: false,
        warnings,
        error: null,
      };
    }

    const ctx = new AudioCtx();
    try {
      const decoded = await ctx.decodeAudioData(buffer);
      const durationSec = Math.round(decoded.duration);
      const isSilent = isPcmBufferSilent(decoded.getChannelData(0));

      if (decoded.duration < 3) {
        return {
          valid: false,
          sha256,
          durationSec,
          sampleRate: decoded.sampleRate,
          channels: decoded.numberOfChannels,
          isSilent,
          warnings,
          error: '음원 길이가 너무 짧습니다(최소 3초 이상 필요).',
        };
      }

      if (isSilent) {
        warnings.push('무음 구간만 감지되었습니다. 정상 음원 파일인지 확인해 주세요.');
      }
      if (decoded.sampleRate < 22050) {
        warnings.push(`샘플레이트가 낮습니다(${decoded.sampleRate}Hz). 음질이 저하될 수 있습니다.`);
      }

      return {
        valid: true,
        sha256,
        durationSec,
        sampleRate: decoded.sampleRate,
        channels: decoded.numberOfChannels,
        isSilent,
        warnings,
        error: null,
      };
    } catch {
      return {
        valid: false,
        sha256,
        durationSec: null,
        sampleRate: null,
        channels: null,
        isSilent: false,
        warnings,
        error: '오디오 디코딩에 실패했습니다. 손상된 파일이거나 지원되지 않는 코덱입니다.',
      };
    } finally {
      void ctx.close().catch(() => {});
    }
  } catch {
    return {
      valid: false,
      sha256,
      durationSec: null,
      sampleRate: null,
      channels: null,
      isSilent: false,
      warnings,
      error: '음원 파일을 읽는 중 오류가 발생했습니다.',
    };
  }
}
