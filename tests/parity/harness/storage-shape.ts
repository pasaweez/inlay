// What an app stores, in a form that two apps can be compared in: every database, key, and record, with
// the type of each value. Random ids and times differ from run to run, so they are replaced.
import type { Page } from '@playwright/test';

type Value = unknown;
type Entries = Record<string, Value>;

export interface StorageShape {
  localStorage: Entries;
  databases: Record<
    string,
    { version: number; stores: Record<string, Entries> }
  >;
}

function readStorage(page: Page): Promise<StorageShape> {
  return page.evaluate(async () => {
    const request = <T>(source: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        source.onsuccess = () => resolve(source.result);
        source.onerror = () => reject(source.error);
      });
    const hash = async (bytes: BufferSource) =>
      [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
    const describe = async (value: unknown): Promise<unknown> => {
      if (value instanceof ArrayBuffer)
        return { ArrayBuffer: await hash(value) };
      if (value instanceof Blob)
        return {
          Blob: value.type,
          bytes: await hash(await value.arrayBuffer()),
        };
      if (ArrayBuffer.isView(value))
        return { [value.constructor.name]: await hash(value as BufferSource) };
      if (typeof value === 'string' && value.startsWith('data:'))
        return { dataUrl: await hash(new TextEncoder().encode(value)) };
      if (Array.isArray(value)) return Promise.all(value.map(describe));
      if (value === null || typeof value !== 'object') return value;
      if (Object.getPrototypeOf(value) !== Object.prototype)
        return { object: value.constructor.name };
      const entries = await Promise.all(
        Object.entries(value).map(async ([key, item]) => [
          key,
          await describe(item),
        ]),
      );
      return Object.fromEntries(entries);
    };
    const parsed = (text: string): unknown => {
      try {
        return { json: JSON.parse(text) as unknown };
      } catch {
        return { text };
      }
    };
    const shape: StorageShape = {
      localStorage: Object.fromEntries(
        Object.entries(localStorage as Record<string, string>).map(
          ([key, text]) => [key, parsed(text)],
        ),
      ),
      databases: {},
    };
    for (const { name } of await indexedDB.databases()) {
      const database = await request(indexedDB.open(name!));
      const stores: Record<string, Record<string, unknown>> = {};
      for (const store of database.objectStoreNames) {
        const source = database.transaction(store).objectStore(store);
        const [keys, records] = await Promise.all([
          request(source.getAllKeys()),
          request(source.getAll()),
        ]);
        stores[store] = {};
        for (const [index, key] of keys.entries())
          stores[store][key as string] = await describe(records[index]);
      }
      shape.databases[name!] = { version: database.version, stores };
      database.close();
    }
    return shape;
  });
}

const ISO_TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/;

interface StoredProject {
  sheets?: { id?: string; cells?: { img?: string | null }[] }[];
}

/** Gives each random id a number in the order of first use. Ids of built-in templates are not random. */
export function withoutRandomValues(
  value: Value,
  ids: Map<string, string> = new Map(),
): Value {
  if (typeof value === 'string')
    return ids.get(value) ?? (ISO_TIME.test(value) ? 'a time' : value);
  if (Array.isArray(value))
    return value.map((item) => withoutRandomValues(item, ids));
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      ids.get(key) ?? key,
      withoutRandomValues(item, ids),
    ]),
  );
}

export function numberTheIds(randomIds: (string | null | undefined)[]) {
  const ids = new Map<string, string>();
  for (const id of randomIds)
    if (id && !ids.has(id)) ids.set(id, `id ${ids.size}`);
  return ids;
}

export async function storageShape(page: Page): Promise<Value> {
  const shape = await readStorage(page);
  const stores = shape.databases.collage?.stores ?? {};
  const project = stores.kv?.project as StoredProject | undefined;
  const templates = shape.localStorage['collage.templates.v1'] as
    { json?: { id?: string }[] } | undefined;
  const sheets = project?.sheets ?? [];
  const photos = Object.entries(stores.img ?? {}).sort(
    ([, first], [, second]) =>
      JSON.stringify(first).localeCompare(JSON.stringify(second)),
  );
  const ids = numberTheIds([
    ...sheets.flatMap((sheet) => [
      sheet.id,
      ...(sheet.cells ?? []).map((cell) => cell.img),
    ]),
    ...(templates?.json ?? []).map((template) => template.id),
    ...photos.map(([id]) => id),
  ]);
  return withoutRandomValues(shape, ids);
}

export async function storedPhotoCount(page: Page) {
  const shape = await readStorage(page);
  return Object.keys(shape.databases.collage?.stores.img ?? {}).length;
}
