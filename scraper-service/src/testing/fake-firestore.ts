// Minimal in-memory stand-in for the firebase-admin Firestore surface this service uses.
// Supports merge semantics and the FieldValue sentinels that decide what survives re-scrapes.

export const SERVER_TIMESTAMP = Symbol('serverTimestamp');
export const DELETE_FIELD = Symbol('deleteField');

type DocData = Record<string, unknown>;

function applySet(existing: DocData | undefined, data: DocData, merge: boolean): DocData {
  const result: DocData = merge && existing ? { ...existing } : {};
  for (const [key, value] of Object.entries(data)) {
    if (value === DELETE_FIELD) {
      delete result[key];
    } else if (value === SERVER_TIMESTAMP) {
      result[key] = '<server-timestamp>';
    } else {
      result[key] = value;
    }
  }
  return result;
}

export class FakeDocRef {
  constructor(
    private readonly store: FakeFirestore,
    readonly collectionName: string,
    readonly id: string
  ) {}

  async get() {
    const data = this.store.read(this.collectionName, this.id);
    return { id: this.id, exists: data !== undefined, get: (field: string) => data?.[field] };
  }

  async set(data: DocData, options?: { merge?: boolean }): Promise<void> {
    this.store.write(this.collectionName, this.id, data, options?.merge ?? false);
  }
}

class FakeQuery {
  constructor(
    private readonly store: FakeFirestore,
    private readonly collectionName: string,
    private readonly filters: [string, unknown][] = []
  ) {}

  where(field: string, op: string, value: unknown): FakeQuery {
    if (op !== '==') {
      throw new Error(`FakeFirestore only supports '==' filters, got '${op}'`);
    }
    return new FakeQuery(this.store, this.collectionName, [...this.filters, [field, value]]);
  }

  // Field projection doesn't change which docs match, so it is a no-op here.
  select(..._fields: string[]): FakeQuery {
    return this;
  }

  async get() {
    const docs = [...this.store.docsOf(this.collectionName).entries()]
      .filter(([, data]) => this.filters.every(([field, value]) => data[field] === value))
      .map(([id, data]) => ({
        id,
        ref: new FakeDocRef(this.store, this.collectionName, id),
        get: (field: string) => data[field]
      }));
    return { docs };
  }
}

class FakeCollection extends FakeQuery {
  constructor(
    private readonly owner: FakeFirestore,
    private readonly name: string
  ) {
    super(owner, name);
  }

  doc(id: string): FakeDocRef {
    return new FakeDocRef(this.owner, this.name, id);
  }
}

export class FakeFirestore {
  private readonly collections = new Map<string, Map<string, DocData>>();
  batchCommits = 0;

  collection(name: string): FakeCollection {
    return new FakeCollection(this, name);
  }

  batch() {
    const ops: (() => void)[] = [];
    return {
      set: (ref: FakeDocRef, data: DocData, options?: { merge?: boolean }) => {
        ops.push(() => this.write(ref.collectionName, ref.id, data, options?.merge ?? false));
      },
      delete: (ref: FakeDocRef) => {
        ops.push(() => this.docsOf(ref.collectionName).delete(ref.id));
      },
      commit: async () => {
        ops.forEach((op) => op());
        this.batchCommits++;
      }
    };
  }

  docsOf(collectionName: string): Map<string, DocData> {
    let docs = this.collections.get(collectionName);
    if (!docs) {
      docs = new Map();
      this.collections.set(collectionName, docs);
    }
    return docs;
  }

  read(collectionName: string, id: string): DocData | undefined {
    return this.docsOf(collectionName).get(id);
  }

  write(collectionName: string, id: string, data: DocData, merge: boolean): void {
    const docs = this.docsOf(collectionName);
    docs.set(id, applySet(docs.get(id), data, merge));
  }

  reset(): void {
    this.collections.clear();
    this.batchCommits = 0;
  }
}
