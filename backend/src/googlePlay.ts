import crypto from 'node:crypto';

export interface GoogleServiceAccountCredentials {
  client_email: string;
  private_key: string;
}

export interface GooglePlayVerificationResult {
  active: boolean;
  externalSubId: string;
  expiryDate: Date;
  reason?: string;
}

export function getGoogleServiceAccountCredentials(): GoogleServiceAccountCredentials | null {
  const rawJson = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
  if (rawJson) {
    try {
      const decoded = rawJson.trim().startsWith('{')
        ? rawJson
        : Buffer.from(rawJson, 'base64').toString('utf8');
      const parsed = JSON.parse(decoded) as Partial<GoogleServiceAccountCredentials>;
      if (parsed.client_email && parsed.private_key) {
        return {
          client_email: parsed.client_email,
          private_key: parsed.private_key.replace(/\\n/g, '\n'),
        };
      }
    } catch {
      return null;
    }
  }

  const email = process.env.GOOGLE_PLAY_CLIENT_EMAIL;
  const key = process.env.GOOGLE_PLAY_PRIVATE_KEY;
  if (email && key) {
    return {
      client_email: email,
      private_key: key.replace(/\\n/g, '\n'),
    };
  }
  return null;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

export function createGoogleServiceAccountJwt(
  creds: GoogleServiceAccountCredentials,
  nowSec = Math.floor(Date.now() / 1000)
): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: creds.client_email,
      scope: 'https://www.googleapis.com/auth/androidpublisher',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );
  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = base64UrlEncode(signer.sign(creds.private_key));
  return `${signingInput}.${signature}`;
}

export function parseGooglePlaySubscriptionV2(
  data: {
    subscriptionState?: string;
    latestOrderId?: string;
    lineItems?: Array<{ expiryTime?: string; productId?: string }>;
  },
  purchaseToken: string,
  nowMs = Date.now(),
  expectedProductId = process.env.GOOGLE_PLAY_PRODUCT_ID || 'musicfox_premium_monthly'
): GooglePlayVerificationResult {
  const state = data.subscriptionState ?? '';
  // CANCELED stays active until expiryTime per Google Play Billing subscription lifecycle
  const allowedStates = new Set([
    'SUBSCRIPTION_STATE_ACTIVE',
    'SUBSCRIPTION_STATE_IN_GRACE_PERIOD',
    'SUBSCRIPTION_STATE_CANCELED',
  ]);
  const lineItems = data.lineItems ?? [];
  const matchingItem =
    lineItems.find((item) => item.productId === expectedProductId) ??
    (lineItems[0] && !lineItems[0].productId ? lineItems[0] : undefined);
  const expiryIso = matchingItem?.expiryTime;
  const expiryMs = expiryIso ? Date.parse(expiryIso) : 0;
  const tokenHash = crypto
    .createHash('sha256')
    .update(purchaseToken)
    .digest('hex')
    .slice(0, 32);
  const baseOrderId = data.latestOrderId?.split('..')[0] || tokenHash;

  if (!matchingItem) {
    return {
      active: false,
      externalSubId: `gp_${baseOrderId}`,
      expiryDate: new Date(0),
      reason: `Google Play product mismatch (expected ${expectedProductId})`,
    };
  }

  if (!allowedStates.has(state)) {
    return {
      active: false,
      externalSubId: `gp_${baseOrderId}`,
      expiryDate: new Date(expiryMs || 0),
      reason: `Google Play subscription is not active (${state || 'UNKNOWN'})`,
    };
  }
  if (!Number.isFinite(expiryMs) || expiryMs <= nowMs) {
    return {
      active: false,
      externalSubId: `gp_${baseOrderId}`,
      expiryDate: new Date(expiryMs || 0),
      reason: 'Google Play subscription is expired',
    };
  }

  return {
    active: true,
    externalSubId: `gp_${baseOrderId}`,
    expiryDate: new Date(expiryMs),
  };
}

export async function verifyGooglePlaySubscription(params: {
  purchaseToken: string;
  packageName?: string;
}): Promise<GooglePlayVerificationResult> {
  const creds = getGoogleServiceAccountCredentials();
  if (!creds) {
    throw new Error('Google Play credentials are not configured');
  }

  const jwtAssertion = createGoogleServiceAccountJwt(creds);
  const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwtAssertion,
    }),
  });
  const tokenJson = (await tokenResp.json()) as {
    access_token?: string;
    error_description?: string;
  };
  if (!tokenResp.ok || !tokenJson.access_token) {
    throw new Error(
      tokenJson.error_description || 'Failed to obtain Google Play access token'
    );
  }

  const pkg =
    params.packageName ||
    process.env.GOOGLE_PLAY_PACKAGE_NAME ||
    'com.castfox.musicfox';
  const subResp = await fetch(
    `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(pkg)}/purchases/subscriptionsv2/tokens/${encodeURIComponent(params.purchaseToken)}`,
    {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    }
  );
  if (!subResp.ok) {
    const errText = await subResp.text();
    throw new Error(`Google Play API error (${subResp.status}): ${errText}`);
  }
  const subData = (await subResp.json()) as {
    subscriptionState?: string;
    latestOrderId?: string;
    lineItems?: Array<{ expiryTime?: string; productId?: string }>;
  };
  return parseGooglePlaySubscriptionV2(subData, params.purchaseToken);
}
