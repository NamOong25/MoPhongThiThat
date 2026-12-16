const pending = new Map();
const media = new Map();
export const currentPaperFiles = (exam) => media.get(exam?.id);

async function findPaperFiles({ media: paperFiles, mediaKey }) {
  const local = await Promise.all(Object.values(paperFiles).map(async ({ url, type, size }) => {
    try {
      const response = await fetch(url, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(4500) });
      return response.ok && response.headers.get('content-type') === type && Number(response.headers.get('content-length')) === size;
    } catch {
      return false;
    }
  }));
  if (local.every(Boolean)) return Object.fromEntries(Object.entries(paperFiles).map(([key, { url }]) => [key, url]));
  try {
    const files = await requestFiles('readonly', (store) => store.get(mediaKey));
    return files ? createUrls(files, paperFiles) : null;
  } catch {
    return null;
  }
}

export async function loadPaperFiles(exam) {
  if (media.has(exam.id)) return;
  if (!pending.has(exam.id)) {
    pending.set(exam.id, findPaperFiles(exam).then((files) => {
      if (files && !media.has(exam.id)) media.set(exam.id, files);
    }).finally(() => pending.delete(exam.id)));
  }
  await pending.get(exam.id);
}

export async function selectPaperFiles(exam, formData) {
  const { media: paperFiles, mediaKey } = exam;
  const files = {};
  await Promise.all(Object.entries(paperFiles).map(async ([key, expected]) => {
    const file = formData.get(key);
    if (!(file instanceof File) || file.size !== expected.size) throw new Error(`Hãy chọn đúng tệp ${expected.name}.`);
    const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
    if (hash !== expected.hash) throw new Error(`Tệp ${file.name} không khớp với ${expected.name}.`);
    files[key] = file;
  }));
  try {
    await requestFiles('readwrite', (store) => store.put(files, mediaKey));
  } catch {
    // Browsers that block storage can still run the exam with the files in memory.
  }
  const previous = media.get(exam.id);
  if (previous) Object.values(previous).forEach((url) => URL.revokeObjectURL(url));
  media.set(exam.id, createUrls(files, paperFiles));
}

function createUrls(files, paperFiles) {
  return Object.fromEntries(Object.entries(paperFiles).map(([key, { type }]) => [key, URL.createObjectURL(new Blob([files[key]], { type }))]));
}

function requestFiles(mode, operation) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('toeic-local-exam-files', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('files');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const transaction = db.transaction('files', mode);
      const request = operation(transaction.objectStore('files'));
      transaction.oncomplete = () => { db.close(); resolve(request.result); };
      transaction.onabort = () => { db.close(); reject(transaction.error); };
    };
  });
}
