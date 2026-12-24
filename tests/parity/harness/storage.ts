import type { Page } from '@playwright/test';

/** What the app keeps in the browser. The new app must read the same database, keys, and record shapes. */
export interface StorageSnapshot {
  localStorage: Record<string, string>;
  project?: unknown;
  /** Image bytes travel as base64 text. `blobBase64` is the older record form that held a Blob. */
  images: Record<
    string,
    Record<string, unknown> & { bufferBase64?: string; blobBase64?: string }
  >;
}

export function dumpStorage(page: Page): Promise<StorageSnapshot> {
  return page.evaluate(async () => {
    const request = <T>(source: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        source.onsuccess = () => resolve(source.result);
        source.onerror = () => reject(source.error);
      });
    const database = await request(indexedDB.open('collage', 1));
    const images = database.transaction('img').objectStore('img');
    const [keys, records] = await Promise.all([
      request(images.getAllKeys()),
      request(images.getAll()),
    ]);
    const snapshot: StorageSnapshot = {
      localStorage: Object.fromEntries(Object.entries(localStorage)),
      project: await request(
        database.transaction('kv').objectStore('kv').get('project'),
      ),
      images: {},
    };
    const base64 = (bytes: ArrayBuffer) => {
      let text = '';
      for (const byte of new Uint8Array(bytes))
        text += String.fromCharCode(byte);
      return btoa(text);
    };
    for (const [index, key] of keys.entries()) {
      const { buf, blob, ...rest } = records[index] as {
        buf?: ArrayBuffer;
        blob?: Blob;
      };
      snapshot.images[key as string] = {
        ...rest,
        ...(buf ? { bufferBase64: base64(buf) } : {}),
        ...(blob ? { blobBase64: base64(await blob.arrayBuffer()) } : {}),
      };
    }
    database.close();
    return snapshot;
  });
}

/** Writes storage on the app's origin before the app runs there. */
export async function seedStorage(
  page: Page,
  appUrl: string,
  snapshot: StorageSnapshot,
) {
  const blankUrl = new URL('/__blank', appUrl).href;
  await page.route(blankUrl, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
  );
  await page.goto(blankUrl);
  await page.evaluate(async ({ localStorage: entries, project, images }) => {
    for (const [key, value] of Object.entries(entries))
      localStorage.setItem(key, value);
    const bytesOf = (base64: string) =>
      Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('collage', 1);
      open.onupgradeneeded = () => {
        open.result.createObjectStore('kv');
        open.result.createObjectStore('img');
      };
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const transaction = database.transaction(['kv', 'img'], 'readwrite');
    if (project) transaction.objectStore('kv').put(project, 'project');
    for (const [key, { bufferBase64, blobBase64, ...record }] of Object.entries(
      images,
    )) {
      if (bufferBase64) record.buf = bytesOf(bufferBase64).buffer;
      if (blobBase64)
        record.blob = new Blob([bytesOf(blobBase64)], { type: 'image/png' });
      transaction.objectStore('img').put(record, key);
    }
    await new Promise((resolve, reject) => {
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
    });
    database.close();
  }, snapshot);
}
