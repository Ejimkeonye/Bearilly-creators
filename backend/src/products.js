import { randomUUID } from 'node:crypto';

export class ProductError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

function fail(status, code) {
  throw new ProductError(status, code);
}

function requireString(value, status = 400, code = 'INVALID_INPUT') {
  if (typeof value !== 'string' || !value.trim()) fail(status, code);
}

function validate(input, creating = false) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail(400, 'INVALID_INPUT');
  const fields = {};
  const limits = { title: 150, description: 2000 };
  for (const [key, value] of Object.entries(input)) {
    if (!Object.hasOwn(limits, key) || typeof value !== 'string' ||
        value.trim().length > limits[key]) fail(400, 'INVALID_INPUT');
    fields[key] = value.trim();
  }
  if (!Object.keys(fields).length) fail(400, 'INVALID_INPUT');
  if (creating || Object.hasOwn(fields, 'title')) requireString(fields.title);
  return fields;
}

function slugFor(title) {
  const base = title.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').slice(0, 60).replace(/^-+|-+$/g, '');
  return (base || 'product') + '-' + randomUUID();
}

function eligible(row) {
  return [row.title, row.description].every(v => typeof v === 'string' && v.trim());
}

// The adapter must scope writes by owner and prior status atomically.
export function createProductService(repo) {
  async function query(operation) {
    try {
      return await operation();
    } catch {
      fail(503, 'PRODUCT_STORE_UNAVAILABLE');
    }
  }

  function authenticate(owner) {
    requireString(owner, 401, 'AUTH_REQUIRED');
  }

  function owned(row, owner, id) {
    if (!row || row.creator_id !== owner || row.id !== id || !id ||
        !['draft', 'published'].includes(row.status)) fail(404, 'PRODUCT_NOT_FOUND');
    return row;
  }

  async function get(owner, id) {
    authenticate(owner);
    requireString(id);
    return owned(await query(() => repo.findOwned(owner, id)), owner, id);
  }

  async function change(owner, id, patch, target) {
    const row = await get(owner, id);
    if (target && row.status === target) fail(409, 'INVALID_TRANSITION');
    const changes = target ? { status: target } : validate(patch);
    const next = { ...row, ...changes };
    if (next.status === 'published' && !eligible(next)) fail(422, 'NOT_PUBLISHABLE');
    const saved = await query(() => repo.updateOwned(owner, id, row.status, changes));
    if (!saved) fail(409, 'PRODUCT_CHANGED');
    return owned(saved, owner, id);
  }

  return {
    async create(owner, input) {
      authenticate(owner);
      const fields = validate(input, true);
      const row = await query(() => repo.insert({
        description: '', ...fields, creator_id: owner, status: 'draft', slug: slugFor(fields.title)
      }));
      return owned(row, owner, row?.id);
    },
    async list(owner) {
      authenticate(owner);
      const rows = await query(() => repo.listOwned(owner));
      if (!Array.isArray(rows)) fail(503, 'PRODUCT_STORE_UNAVAILABLE');
      return rows.map(row => owned(row, owner, row?.id));
    },
    get,
    update: (owner, id, input) => change(owner, id, input),
    publish: (owner, id) => change(owner, id, null, 'published'),
    unpublish: (owner, id) => change(owner, id, null, 'draft'),
    async remove(owner, id) {
      const row = await get(owner, id);
      if (!await query(() => repo.deleteOwned(owner, id, row.status))) fail(409, 'PRODUCT_CHANGED');
    },
    async getPublic(slug) {
      requireString(slug);
      const row = await query(() => repo.findPublished(slug));
      if (row?.status !== 'published' || row.slug !== slug ||
          typeof row.title !== 'string') fail(404, 'PRODUCT_NOT_FOUND');
      return { slug, title: row.title };
    }
  };
}
