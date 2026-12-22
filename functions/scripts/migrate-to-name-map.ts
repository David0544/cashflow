// One-off migration to the name map (ADR-013). Removes the rules-era fields (`ai`,
// `manual`, the old `classification`) from transactions and deletes `rule_sets` and
// `rule_set_versions`. Manual categories become admin entries in the map, so those fixes
// survive; everything else is categorized again by "Categorize new" in the Transactions tab.
// Dry run by default; --apply writes. Uses your own credentials:
//   gcloud auth application-default login
//   npm run migrate:name-map -w functions [-- --apply]
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { NAME_MAP_COLLECTION, NAME_MAP_DOC, type NameEntry, type NameMapDoc } from '../src/categorization/api.js';
import { normalizeName } from '../src/categorization/names.js';

const apply = process.argv.includes('--apply');
initializeApp({ credential: applicationDefault(), projectId: process.env.GOOGLE_CLOUD_PROJECT ?? 'cashflow-517913' });
const db = getFirestore();

const transactions = (await db.collection('transactions').get()).docs;
const stale = transactions.filter((doc) => {
  const data = doc.data();
  return 'ai' in data || 'manual' in data || (data.classification !== undefined && data.classification.byName === undefined);
});

// The latest manual category per name wins.
const manual = new Map<string, { category: string; atIso: string }>();
for (const doc of transactions) {
  const set = doc.get('manual') as { category: string; setAtIso: string } | undefined;
  const name = normalizeName(String(doc.get('description') ?? ''));
  if (set && name && (manual.get(name)?.atIso ?? '') < set.setAtIso) {
    manual.set(name, { category: set.category, atIso: set.setAtIso });
  }
}

const ruleDocs = [...(await db.collection('rule_sets').listDocuments()), ...(await db.collection('rule_set_versions').listDocuments())];

console.log(`Transactions: ${transactions.length}, with old category fields: ${stale.length}.`);
console.log(`Manual categories to keep as admin map entries: ${manual.size} name(s).`);
for (const [name, { category }] of manual) {
  console.log(`  ${name} → ${category}`);
}
console.log(`Rule documents to delete: ${ruleDocs.length}.`);
if (!apply) {
  console.log('Dry run: nothing changed. Run again with --apply to migrate.');
  process.exit(0);
}

const mapRef = db.collection(NAME_MAP_COLLECTION).doc(NAME_MAP_DOC);
await db.runTransaction(async (transaction) => {
  const names = ((await transaction.get(mapRef)).data() as NameMapDoc | undefined)?.names ?? {};
  for (const [name, { category }] of manual) {
    names[name] = { category, subCategory: null, source: 'admin' } as NameEntry;
  }
  transaction.set(mapRef, { names } satisfies NameMapDoc);
});

const writer = db.bulkWriter();
for (const doc of stale) {
  void writer.update(doc.ref, { ai: FieldValue.delete(), manual: FieldValue.delete(), classification: FieldValue.delete() });
}
for (const ref of ruleDocs) {
  void writer.delete(ref);
}
await writer.close();
console.log('Done. Next: "Categorize new" in the Transactions tab.');
