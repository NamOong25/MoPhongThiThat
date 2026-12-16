import { readFile, rename, writeFile } from 'node:fs/promises';

const dataFile = new URL('../.local-accounts.json', import.meta.url);
const incomingFile = new URL('../.local-accounts.json.tmp', import.meta.url);
const localRateLimits = new Map();
let writes = Promise.resolve();

async function readLocal() {
  try {
    return JSON.parse(await readFile(dataFile, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

function localWrite(group, field, value, onlyNew) {
  const operation = writes.then(async () => {
    const data = await readLocal();
    const fields = data[group] ?? {};
    if (onlyNew && Object.hasOwn(fields, field)) return;
    data[group] = { ...fields, [field]: value };
    await writeFile(incomingFile, JSON.stringify(data), { mode: 0o600 });
    await rename(incomingFile, dataFile);
  });
  writes = operation.catch(() => {});
  return operation;
}

export function accountData() {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (redisUrl?.startsWith('https://') && redisToken) {
    const redis = async (...command) => {
      const response = await fetch(redisUrl, {
        method: 'POST',
        headers: { authorization: `Bearer ${redisToken}`, 'content-type': 'application/json' },
        body: JSON.stringify(command),
        signal: AbortSignal.timeout(5000),
      });
      const payload = await response.json();
      if (!response.ok || payload.error) throw new Error('Không truy cập được kho dữ liệu.');
      return payload.result;
    };
    const key = (name) => `toeic:accounts:v1:${name}`;
    return {
      get: (group, field) => redis('HGET', key(group), field),
      set: (group, field, value, onlyNew = false) => redis(onlyNew ? 'HSETNX' : 'HSET', key(group), field, value),
      entries: async (group) => {
        const flat = await redis('HGETALL', key(group));
        const entries = [];
        for (let i = 0; i < flat.length; i += 2) entries.push([flat[i], flat[i + 1]]);
        return entries;
      },
      limit: (name, seconds) => redis(
        'EVAL',
        'local n = redis.call("INCR", KEYS[1]); if n == 1 then redis.call("EXPIRE", KEYS[1], ARGV[1]); end; return n',
        1, key(name), seconds,
      ),
    };
  }

  if (process.env.VERCEL || redisUrl || redisToken) throw new Error('Cần cấu hình kho tài khoản Upstash.');
  return {
    async get(group, field) {
      await writes;
      const fields = (await readLocal())[group] ?? {};
      return Object.hasOwn(fields, field) ? fields[field] : null;
    },
    set: localWrite,
    async entries(group) {
      await writes;
      return Object.entries((await readLocal())[group] ?? {});
    },
    async limit(name, seconds) {
      const now = Date.now();
      for (const [key, item] of localRateLimits) {
        if (item.expires <= now) localRateLimits.delete(key);
      }
      const item = localRateLimits.get(name) ?? { count: 0, expires: now + seconds * 1000 };
      item.count++;
      localRateLimits.set(name, item);
      return item.count;
    },
  };
}
