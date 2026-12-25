import { Problem } from '../core/errors.ts';
import type { Workflow } from '../core/workflow/workflow.ts';

/** Keeps the workflows in the browser, with their settings and watermark pictures. Documents and passwords are never here. */

const DATABASE = 'ownpdf';
const STORE = 'workflows';

const answer = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** Private windows and strict settings block the store, some of them with an exception. */
async function withStore<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  try {
    const opening = indexedDB.open(DATABASE, 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(STORE, { keyPath: 'id' });
    const database = await answer(opening);
    try {
      const change = database.transaction(STORE, mode);
      const done = new Promise<void>((resolve, reject) => {
        change.oncomplete = () => resolve();
        change.onabort = () => reject(change.error);
      });
      const value = await answer(work(change.objectStore(STORE)));
      await done;
      return value;
    } finally {
      database.close();
    }
  } catch (error) {
    throw new Problem('storage-blocked', String(error));
  }
}

/** As they were stored. The caller checks them, because another version of OwnPDF may have made them. */
export const loadWorkflows = (): Promise<unknown[]> => withStore<unknown[]>('readonly', (store) => store.getAll());
export const storeWorkflow = (workflow: Workflow): Promise<unknown> => withStore('readwrite', (store) => store.put(workflow));
export const removeWorkflow = (id: string): Promise<unknown> => withStore('readwrite', (store) => store.delete(id));

/** It works on every address, unlike "randomUUID", which needs HTTPS. */
export const newWorkflowId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => byte.toString(16).padStart(2, '0')).join('');
