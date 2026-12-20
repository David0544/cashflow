// Shared runtime setup, imported first by every module that defines functions. ES module
// imports run before the importing module's own code, so calling setGlobalOptions in
// index.ts would come after the functions in imported modules were already defined, and
// they would deploy to the default region (us-central1).
import { initializeApp } from 'firebase-admin/app';
import { setGlobalOptions } from 'firebase-functions/v2';

// Next to Firestore (me-west1); the dashboard calls the same region.
setGlobalOptions({ region: 'me-west1' });
initializeApp();
