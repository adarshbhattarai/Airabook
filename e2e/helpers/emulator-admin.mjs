// Admin access to the local Firebase emulators for tests that seed server-authoritative data
// (books, albums, Storage objects) and check what server-side triggers did. Emulator only.
const projectId = 'demo-project';
export const emulatorBucket = 'demo-project.appspot.com';
const ADMIN = { Authorization: 'Bearer owner' };

const local = (envName, fallback) => {
  if (process.env.PLAYWRIGHT_USE_EMULATOR !== 'true') {
    throw new Error('Emulator admin helpers require PLAYWRIGHT_USE_EMULATOR=true.');
  }
  const host = process.env[envName] || fallback;
  const url = new URL(host.includes('://') ? host : `http://${host}`);
  if (!['127.0.0.1', 'localhost', '::1'].includes(url.hostname)) {
    throw new Error(`Refusing emulator admin call to non-local host: ${url.hostname}`);
  }
  return `${url.protocol}//${url.host}`;
};
const firestoreBase = () => local('FIRESTORE_EMULATOR_HOST', '127.0.0.1:8080');
const storageBase = () => local('FIREBASE_STORAGE_EMULATOR_HOST', '127.0.0.1:9199');

const docUrl = (path) => `${firestoreBase()}/v1/projects/${projectId}/databases/(default)/documents/${
  path.split('/').map(encodeURIComponent).join('/')}`;

const encode = (value) => {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encode) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encode(v)])) } };
};

const decode = (value = {}) => {
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('timestampValue' in value) return value.timestampValue;
  if ('nullValue' in value) return null;
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(decode);
  if ('mapValue' in value) return decodeFields(value.mapValue.fields || {});
  return undefined;
};
const decodeFields = (fields) => Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, decode(v)]));

const check = async (response, what) => {
  if (!response.ok) throw new Error(`${what} failed (${response.status}): ${await response.text()}`);
  return response;
};

/** Creates or replaces a document as the emulator admin. */
export async function writeDoc(path, data) {
  await check(await fetch(docUrl(path), {
    method: 'PATCH',
    headers: { ...ADMIN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: encode(data).mapValue.fields }),
  }), `Write ${path}`);
}

/** Reads a document as the emulator admin, or null when it does not exist. */
export async function readDoc(path) {
  const response = await fetch(docUrl(path), { headers: ADMIN });
  if (response.status === 404) return null;
  await check(response, `Read ${path}`);
  return decodeFields((await response.json()).fields || {});
}

export async function deleteDoc(path) {
  const response = await fetch(docUrl(path), { method: 'DELETE', headers: ADMIN });
  if (response.status !== 404) await check(response, `Delete ${path}`);
}

/** Document IDs directly under a collection. */
export async function listDocIds(collectionPath) {
  const response = await fetch(docUrl(collectionPath), { headers: ADMIN });
  if (response.status === 404) return [];
  await check(response, `List ${collectionPath}`);
  return ((await response.json()).documents || []).map((doc) => doc.name.split('/').pop());
}

export async function uploadObject(name, bytes, contentType = 'application/octet-stream') {
  const url = `${storageBase()}/upload/storage/v1/b/${emulatorBucket}/o?uploadType=media&name=${encodeURIComponent(name)}`;
  await check(await fetch(url, {
    method: 'POST',
    headers: { ...ADMIN, 'Content-Type': contentType },
    body: bytes,
  }), `Upload ${name}`);
}

/** Object names under a prefix. */
export async function listObjects(prefix) {
  const url = `${storageBase()}/storage/v1/b/${emulatorBucket}/o?prefix=${encodeURIComponent(prefix)}`;
  const response = await check(await fetch(url, { headers: ADMIN }), `List ${prefix}`);
  return ((await response.json()).items || []).map((item) => item.name);
}

export async function deleteObject(name) {
  const url = `${storageBase()}/storage/v1/b/${emulatorBucket}/o/${encodeURIComponent(name)}`;
  const response = await fetch(url, { method: 'DELETE', headers: ADMIN });
  if (response.status !== 404) await check(response, `Delete ${name}`);
}
