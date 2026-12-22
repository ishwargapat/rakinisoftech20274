const DATABASE_NAME = "rakini.whiteboard.v1";
const STORE_NAME = "documents";

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME, { keyPath: "key" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function perform(key, action, value) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, action === "get" ? "readonly" : "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const request = action === "get" ? store.get(key) : store.put({ key, value });
    request.onsuccess = () => {
      if (action === "get") resolve(request.result?.value || null);
    };
    transaction.oncomplete = () => {
      database.close();
      if (action !== "get") resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error);
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error || new Error("Whiteboard storage transaction aborted."));
    };
  });
}

export async function readWhiteboardDocument(key) {
  const stored = await perform(key, "get");
  if (stored) return stored;
  const legacy = localStorage.getItem(key);
  if (!legacy) return null;
  const document = JSON.parse(legacy);
  await perform(key, "put", document);
  return document;
}

export function writeWhiteboardDocument(key, document) {
  return perform(key, "put", document);
}
