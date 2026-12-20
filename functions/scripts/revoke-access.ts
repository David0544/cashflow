// Ends a user's access now instead of at their next sign-in.
// Usage (repo root): npm run revoke-access -w functions -- <email>
// Delete the email's allowed_users document first, or the next sign-in restores the role.
// The current ID token stays valid until it expires (at most an hour); after that the
// session cannot refresh and the user is signed out.
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const email = process.argv[2];
if (!email) {
  console.error('Usage: npm run revoke-access -w functions -- <email>');
  process.exit(1);
}

initializeApp();
const auth = getAuth();
const user = await auth.getUserByEmail(email.trim());
await auth.setCustomUserClaims(user.uid, null);
await auth.revokeRefreshTokens(user.uid);
console.log(`Revoked: ${user.email} (${user.uid}). Role claim cleared, sessions end within an hour.`);
