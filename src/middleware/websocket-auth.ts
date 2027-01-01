import type { FirebaseIdTokenClaims } from '../lib/firebase-id-token.ts';

type TokenVerifier = (token: string) => Promise<FirebaseIdTokenClaims>;
type OrganizationMemberLookup = (uid: string, orgId: string) => Promise<unknown>;

export async function isAuthorizedWebSocketSubscription(
  token: string,
  orgId: string,
  verifyToken: TokenVerifier,
  getMemberForOrg: OrganizationMemberLookup
): Promise<boolean> {
  const decoded = await verifyToken(token);
  return Boolean(await getMemberForOrg(decoded.uid, orgId));
}
