// Pure: turns Vite env vars into a Firebase config. The web config is not a secret
// (it only identifies the project); access is enforced by Auth and security rules.

/** The four values the Firebase web SDK needs to find the project. */
export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

const ENV_KEYS: Record<keyof FirebaseWebConfig, string> = {
  apiKey: 'VITE_FIREBASE_API_KEY',
  authDomain: 'VITE_FIREBASE_AUTH_DOMAIN',
  projectId: 'VITE_FIREBASE_PROJECT_ID',
  appId: 'VITE_FIREBASE_APP_ID'
};

/** Builds the config from VITE_FIREBASE_* variables. Fails at startup with the missing names, instead of an obscure Auth error later. */
export function readFirebaseConfig(env: Record<string, string | undefined>): FirebaseWebConfig {
  const entries = Object.entries(ENV_KEYS).map(([key, name]) => [key, env[name]?.trim() ?? ''] as const);
  const missing = entries.filter(([, value]) => value === '').map(([key]) => ENV_KEYS[key as keyof FirebaseWebConfig]);
  if (missing.length > 0) {
    throw new Error(`Missing Firebase config in dashboard/.env: ${missing.join(', ')}`);
  }
  return Object.fromEntries(entries) as unknown as FirebaseWebConfig;
}
