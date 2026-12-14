import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, type Firestore } from 'firebase/firestore';

export interface FirebaseRuntimeConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  firestoreDatabaseId?: string;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

const STORAGE_KEY = 'avi_ride_firebase_config';

export function getSavedFirebaseConfig(): FirebaseRuntimeConfig | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FirebaseRuntimeConfig>;
    if (!parsed.apiKey || !parsed.projectId || !parsed.appId) return null;
    return parsed as FirebaseRuntimeConfig;
  } catch {
    return null;
  }
}

export function saveFirebaseConfig(config: FirebaseRuntimeConfig) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}

export function clearFirebaseConfig() {
  localStorage.removeItem(STORAGE_KEY);
}

export interface FirebaseClients {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  config: FirebaseRuntimeConfig;
}

let cachedClients: FirebaseClients | null = null;

export async function initFirebaseClients(
  serverConfig: FirebaseRuntimeConfig | null
): Promise<FirebaseClients | null> {
  const effectiveConfig = serverConfig || getSavedFirebaseConfig();
  if (!effectiveConfig?.apiKey || !effectiveConfig?.projectId || !effectiveConfig?.appId) {
    return null;
  }

  if (cachedClients && cachedClients.config.projectId === effectiveConfig.projectId) {
    return cachedClients;
  }

  const app = getApps().length > 0 ? getApps()[0] : initializeApp(effectiveConfig);
  const auth = getAuth(app);
  const db = effectiveConfig.firestoreDatabaseId
    ? getFirestore(app, effectiveConfig.firestoreDatabaseId)
    : getFirestore(app);

  // Startup Firestore connectivity check
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (err) {
    if (err instanceof Error && err.message.includes('the client is offline')) {
      console.error('Firestore offline check: verify Firebase configuration.');
    }
  }

  cachedClients = { app, auth, db, config: effectiveConfig };
  return cachedClients;
}

export function handleFirestoreError(
  auth: Auth | null,
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) ?? [],
    },
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
