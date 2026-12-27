import { cert, initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const projectId = process.env.FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_PRIVATE_KEY;

if (Boolean(clientEmail) !== Boolean(privateKey)) {
  throw new Error('FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY must be configured together.');
}

if (process.env.VERCEL && (!projectId || !clientEmail || !privateKey)) {
  throw new Error(
    'FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY are required on Vercel.'
  );
}

const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      ...(projectId ? { projectId } : {}),
      ...(clientEmail && privateKey
        ? {
            credential: cert({
              projectId,
              clientEmail,
              privateKey: privateKey.replace(/\\n/g, '\n'),
            }),
          }
        : {}),
    });

export const adminAuth = getAuth(adminApp);
