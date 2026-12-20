// Adds a dashboard user ahead of their first sign-in, or changes an existing user's role.
// Usage (repo root): npm run add-user -w functions -- <email> <admin|viewer>
//
// Creates the Auth account for the email with no sign-in method; Google sign-in is
// expected to attach to it on first use (account linking by email). Then sets the
// `role` custom claim. While the deployed blocking functions still read allowed_users,
// it writes the role there too, so the two stay in step.
import { initializeApp } from 'firebase-admin/app';
import { getAuth, type UserRecord } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { ALLOWED_USERS, isRole, normalizeEmail } from '../src/access.js';

const [rawEmail, role] = process.argv.slice(2);
if (!rawEmail || !isRole(role)) {
  console.error('Usage: npm run add-user -w functions -- <email> <admin|viewer>');
  process.exit(1);
}
const email = normalizeEmail(rawEmail);

initializeApp();
const auth = getAuth();

async function findUser(address: string): Promise<UserRecord | undefined> {
  try {
    return await auth.getUserByEmail(address);
  } catch (error) {
    if ((error as { code?: string }).code === 'auth/user-not-found') {
      return undefined;
    }
    throw error;
  }
}

const existing = await findUser(email);
// emailVerified: the address was chosen by an admin, and Google only links to verified accounts.
const user = existing ?? (await auth.createUser({ email, emailVerified: true }));
await auth.setCustomUserClaims(user.uid, { role });
await getFirestore().collection(ALLOWED_USERS).doc(email).set({ role }, { merge: true });

console.log(`${existing ? 'Updated' : 'Created'} ${email} (${user.uid}) with role ${role}.`);
