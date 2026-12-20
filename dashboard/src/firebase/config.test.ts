import { describe, expect, it } from 'vitest';
import { readFirebaseConfig } from './config.js';

const env = {
  VITE_FIREBASE_API_KEY: 'key',
  VITE_FIREBASE_AUTH_DOMAIN: 'project.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID: 'project',
  VITE_FIREBASE_APP_ID: '1:2:web:3'
};

describe('readFirebaseConfig', () => {
  it('maps env vars to the config', () => {
    expect(readFirebaseConfig(env)).toEqual({
      apiKey: 'key',
      authDomain: 'project.firebaseapp.com',
      projectId: 'project',
      appId: '1:2:web:3'
    });
  });

  it('names every missing or blank variable', () => {
    expect(() => readFirebaseConfig({ ...env, VITE_FIREBASE_API_KEY: ' ', VITE_FIREBASE_APP_ID: undefined })).toThrow(
      'VITE_FIREBASE_API_KEY, VITE_FIREBASE_APP_ID'
    );
  });
});
