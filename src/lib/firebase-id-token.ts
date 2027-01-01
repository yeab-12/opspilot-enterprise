import { decodeProtectedHeader, importX509, jwtVerify, type JWTPayload } from 'jose';

export const FIREBASE_PROJECT_ID = 'even-keep-zlvvl';
export const FIREBASE_CERTIFICATES_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export interface FirebaseIdTokenClaims extends JWTPayload {
  uid: string;
  sub: string;
  exp: number;
  iat: number;
  auth_time: number;
  email?: string;
  name?: string;
  picture?: string;
}

type CertificateMap = Record<string, string>;
type CertificateImporter = (certificate: string, algorithm: 'RS256') => Promise<CryptoKey>;

interface VerifierOptions {
  fetcher?: typeof fetch;
  certificateImporter?: CertificateImporter;
}

export function createFirebaseIdTokenVerifier({
  fetcher = fetch,
  certificateImporter = (certificate, algorithm) => importX509(certificate, algorithm),
}: VerifierOptions = {}) {
  let certificateCache: { certificates: CertificateMap; expiresAt: number } | undefined;
  let certificateFetch: Promise<CertificateMap> | undefined;

  async function loadCertificates(forceRefresh = false): Promise<CertificateMap> {
    if (!forceRefresh && certificateCache && Date.now() < certificateCache.expiresAt) {
      return certificateCache.certificates;
    }
    if (certificateFetch) {
      return certificateFetch;
    }

    const pendingFetch = (async () => {
      const response = await fetcher(FIREBASE_CERTIFICATES_URL, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(5_000),
      });
      if (!response.ok) {
        throw new Error(`Firebase signing certificates request failed (${response.status}).`);
      }

      const value: unknown = await response.json();
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new Error('Firebase signing certificates response is invalid.');
      }

      const certificates = Object.create(null) as CertificateMap;
      for (const [kid, certificate] of Object.entries(value)) {
        if (!kid || typeof certificate !== 'string' || !certificate) {
          throw new Error('Firebase signing certificates response is invalid.');
        }
        certificates[kid] = certificate;
      }
      if (Object.keys(certificates).length === 0) {
        throw new Error('Firebase signing certificates response is empty.');
      }

      const maxAge = response.headers
        .get('cache-control')
        ?.match(/\bmax-age\s*=\s*(\d+)\b/i)?.[1];
      certificateCache = {
        certificates,
        expiresAt: Date.now() + (maxAge ? Number(maxAge) * 1_000 : 0),
      };
      return certificates;
    })();

    certificateFetch = pendingFetch;
    try {
      return await pendingFetch;
    } finally {
      if (certificateFetch === pendingFetch) {
        certificateFetch = undefined;
      }
    }
  }

  return async function verifyFirebaseIdToken(token: string): Promise<FirebaseIdTokenClaims> {
    if (typeof token !== 'string' || !token) {
      throw new Error('Firebase ID token is missing.');
    }

    const protectedHeader = decodeProtectedHeader(token);
    if (
      protectedHeader.alg !== 'RS256' ||
      typeof protectedHeader.kid !== 'string' ||
      !protectedHeader.kid
    ) {
      throw new Error('Firebase ID token header is invalid.');
    }

    let certificates = await loadCertificates();
    if (!certificates[protectedHeader.kid]) {
      certificates = await loadCertificates(true);
    }
    const certificate = Object.hasOwn(certificates, protectedHeader.kid)
      ? certificates[protectedHeader.kid]
      : undefined;
    if (!certificate) {
      throw new Error('Firebase ID token signing key is unknown.');
    }

    const publicKey = await certificateImporter(certificate, 'RS256');
    const { payload } = await jwtVerify(token, publicKey, {
      algorithms: ['RS256'],
      audience: FIREBASE_PROJECT_ID,
      issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
      requiredClaims: ['exp', 'iat', 'auth_time', 'sub'],
    });

    const now = Date.now() / 1_000;
    if (
      typeof payload.exp !== 'number' ||
      !Number.isFinite(payload.exp) ||
      payload.exp <= now ||
      typeof payload.iat !== 'number' ||
      !Number.isFinite(payload.iat) ||
      payload.iat >= now ||
      typeof payload.auth_time !== 'number' ||
      !Number.isFinite(payload.auth_time) ||
      payload.auth_time >= now ||
      typeof payload.sub !== 'string' ||
      payload.sub.trim().length === 0
    ) {
      throw new Error('Firebase ID token claims are invalid.');
    }

    return {
      ...payload,
      uid: payload.sub,
      sub: payload.sub,
      exp: payload.exp,
      iat: payload.iat,
      auth_time: payload.auth_time,
      ...(typeof payload.email === 'string' ? { email: payload.email } : {}),
      ...(typeof payload.name === 'string' ? { name: payload.name } : {}),
      ...(typeof payload.picture === 'string' ? { picture: payload.picture } : {}),
    };
  };
}

export const verifyFirebaseIdToken = createFirebaseIdTokenVerifier();
