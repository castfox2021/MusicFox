import crypto from 'node:crypto';

export type AuthActionPurpose = 'verify_email' | 'reset_password';

function getTokenSecret(): string {
  return process.env.JWT_SECRET ?? 'musicfox-dev-jwt-secret-change-in-prod';
}

export function generateOneTimeCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOneTimeToken(
  email: string,
  purpose: AuthActionPurpose,
  code: string
): string {
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedCode = code.trim();
  return crypto
    .createHmac('sha256', getTokenSecret())
    .update(`${purpose}:${normalizedEmail}:${normalizedCode}`)
    .digest('hex');
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch {
    return false;
  }
}

export async function sendAuthActionEmail(params: {
  to: string;
  purpose: AuthActionPurpose;
  code: string;
}): Promise<{ delivered: boolean; channel: 'resend' | 'webhook' | 'none' }> {
  const subject =
    params.purpose === 'verify_email'
      ? '[MusicFox] 이메일 인증 코드 안내'
      : '[MusicFox] 비밀번호 재설정 코드 안내';
  const text =
    params.purpose === 'verify_email'
      ? `MusicFox 이메일 인증 코드: ${params.code}\n15분 이내에 입력해 주세요.`
      : `MusicFox 비밀번호 재설정 코드: ${params.code}\n15분 이내에 입력해 주세요. 본인이 요청하지 않았다면 이 메일을 무시해 주세요.`;

  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: process.env.MAIL_FROM ?? 'MusicFox <noreply@musicfox.live>',
          to: [params.to],
          subject,
          text,
        }),
      });
      return { delivered: res.ok, channel: 'resend' };
    } catch {
      return { delivered: false, channel: 'resend' };
    }
  }

  const webhookUrl = process.env.MAIL_WEBHOOK_URL;
  if (webhookUrl) {
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: params.to,
          subject,
          text,
          purpose: params.purpose,
        }),
      });
      return { delivered: res.ok, channel: 'webhook' };
    } catch {
      return { delivered: false, channel: 'webhook' };
    }
  }

  return { delivered: false, channel: 'none' };
}
