import type { Photo, Project } from '../domain/types.ts';
import {
  isSavedAsBlob,
  readSavedPhoto,
  readSavedProject,
  toSavedPhoto,
  toSavedProject,
} from './legacyFormat.ts';

// The names of the old app. With other names a user would lose the saved work.
const DATABASE_NAME = 'collage';
const DATABASE_VERSION = 1;
const PROJECT_STORE = 'kv';
const PROJECT_KEY = 'project';
const PHOTO_STORE = 'img';

export interface ProjectStorage {
  loadProject(): Promise<Project | null>;
  saveProject(project: Project): Promise<void>;
  /** Also saves each old Blob record again as ArrayBuffer. No caller can see which ones they were. */
  loadPhotos(): Promise<readonly Photo[]>;
  savePhoto(photo: Photo): Promise<void>;
  clear(): Promise<void>;
}

/** null when the browser has no IndexedDB or refuses it, as in some private windows. */
function openDatabase(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(PROJECT_STORE);
        request.result.createObjectStore(PHOTO_STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/** Resolves when the transaction is complete, so a failed write is not taken for a good one. */
function runInStore<T>(
  database: IDBDatabase,
  storeName: string,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, mode);
    const request = run(transaction.objectStore(storeName));
    const fail = () => reject(transaction.error ?? new Error('Not saved'));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = fail;
    transaction.onabort = fail;
  });
}

/** A read error rejects. A short list would empty the Cells of the missing Photos, and that would be saved. */
function readAllRecords(
  database: IDBDatabase,
  storeName: string,
): Promise<[string, unknown][]> {
  return new Promise((resolve, reject) => {
    const records: [string, unknown][] = [];
    const request = database
      .transaction(storeName)
      .objectStore(storeName)
      .openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return resolve(records);
      records.push([cursor.key as string, cursor.value]);
      cursor.continue();
    };
    request.onerror = () => reject(request.error ?? new Error('Not read'));
  });
}

function createProjectStorage(database: IDBDatabase): ProjectStorage {
  async function savePhoto(photo: Photo): Promise<void> {
    try {
      const record = await toSavedPhoto(photo);
      await runInStore(database, PHOTO_STORE, 'readwrite', (store) =>
        store.put(record, photo.id),
      );
    } catch {
      // Silent, as before. A known bug.
    }
  }

  async function clearStore(storeName: string): Promise<void> {
    try {
      await runInStore(database, storeName, 'readwrite', (store) =>
        store.clear(),
      );
    } catch {
      // A new Project must start also when the browser cannot delete.
    }
  }

  return {
    async loadProject() {
      const saved: unknown = await runInStore(
        database,
        PROJECT_STORE,
        'readonly',
        (store) => store.get(PROJECT_KEY),
      );
      return readSavedProject(saved);
    },
    async saveProject(project) {
      await runInStore(database, PROJECT_STORE, 'readwrite', (store) =>
        store.put(toSavedProject(project), PROJECT_KEY),
      );
    },
    async loadPhotos() {
      const records = await readAllRecords(database, PHOTO_STORE);
      return records.map(([photoId, record]) => {
        const photo = readSavedPhoto(photoId, record);
        // Not awaited: the start of the app must not wait for this.
        if (isSavedAsBlob(record)) void savePhoto(photo);
        return photo;
      });
    },
    savePhoto,
    async clear() {
      await clearStore(PHOTO_STORE);
      await clearStore(PROJECT_STORE);
    },
  };
}

const NO_STORAGE: ProjectStorage = {
  loadProject: () => Promise.resolve(null),
  saveProject: () => Promise.resolve(),
  loadPhotos: () => Promise.resolve([]),
  savePhoto: () => Promise.resolve(),
  clear: () => Promise.resolve(),
};

/** Always resolves. Without IndexedDB, loads give nothing and saves do nothing. */
export async function openProjectStorage(): Promise<ProjectStorage> {
  const database = await openDatabase();
  return database ? createProjectStorage(database) : NO_STORAGE;
}
