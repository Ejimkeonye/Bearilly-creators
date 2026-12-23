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
  if (typeof value !== 'string' || !value.trim()) {
    fail(status, code);
  }
}

function validate(input, creating = false) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    fail(400, 'INVALID_INPUT');
  }

  const fields = {};
  const limits = { title: 150, description: 2000 };

  for (const [key, value] of Object.entries(input)) {
    if (
      !Object.hasOwn(limits, key) ||
      typeof value !== 'string' ||
      value.trim().length > limits[key]
    ) {
      fail(400, 'INVALID_INPUT');
    }

    fields[key] = value.trim();
  }

  if (Object.keys(fields).length === 0) {
    fail(400, 'INVALID_INPUT');
  }

  if (creating || Object.hasOwn(fields, 'title')) {
    requireString(fields.title);
  }

  return fields;
}

function slugFor(title) {
  const base = title
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 60)
    .replace(/^-+|-+$/g, '');

  return `${base || 'product'}-${randomUUID()}`;
}

function eligible(row) {
  return (
    typeof row.title === 'string' &&
    row.title.trim().length > 0 &&
    typeof row.description === 'string' &&
    row.description.trim().length > 0
  );
}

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
    if (
      !row ||
      row.creator_id !== owner ||
      row.id !== id ||
      !id ||
      !['draft', 'published'].includes(row.status)
    ) {
      fail(404, 'PRODUCT_NOT_FOUND');
    }

    return row;
  }

  async function get(owner, id) {
    authenticate(owner);
    requireString(id);

    const row = await query(() => repo.findOwned(owner, id));

    return owned(row, owner, id);
  }

  async function change(owner, id, patch, target) {
    const row = await get(owner, id);

    if (target && row.status === target) {
      fail(409, 'INVALID_TRANSITION');
    }

    const changes = target ? { status: target } : validate(patch);
    const next = { ...row, ...changes };

    if (next.status === 'published' && !eligible(next)) {
      fail(422, 'NOT_PUBLISHABLE');
    }

    const saved = await query(() => {
      if (target && typeof repo.transitionOwned === 'function') {
        return repo.transitionOwned(owner, id, row.version, target);
      }

      return repo.updateOwned(
        owner,
        id,
        row.status,
        changes,
        row.version
      );
    });

    if (!saved) {
      fail(409, 'PRODUCT_CHANGED');
    }

    return owned(saved, owner, id);
  }

  return {
    async create(owner, input) {
      authenticate(owner);
      const fields = validate(input, true);

      for (let attempt = 1; attempt <= 3; attempt++) {
        const slug = slugFor(fields.title);

        try {
          const row = await repo.insert({
            description: '',
            ...fields,
            creator_id: owner,
            status: 'draft',
            slug
          });

          return owned(row, owner, row?.id);
        } catch (error) {
          if (error?.code === '23505' && attempt < 3) {
            continue;
          }

          fail(503, 'PRODUCT_STORE_UNAVAILABLE');
        }
      }

      fail(503, 'PRODUCT_STORE_UNAVAILABLE');
    },

    async list(owner) {
      authenticate(owner);

      const rows = await query(() => repo.listOwned(owner));

      if (!Array.isArray(rows)) {
        fail(503, 'PRODUCT_STORE_UNAVAILABLE');
      }

      return rows.map(row => owned(row, owner, row?.id));
    },

    get,

    update: (owner, id, input) => change(owner, id, input),

    publish: (owner, id) => change(owner, id, null, 'published'),

    unpublish: (owner, id) => change(owner, id, null, 'draft'),

    async remove(owner, id) {
      const row = await get(owner, id);

      const deleted = await query(() =>
        repo.deleteOwned(owner, id, row.status, row.version)
      );

      if (!deleted) {
        fail(409, 'PRODUCT_CHANGED');
      }
    },

    async getPublic(slug) {
      requireString(slug);

      const row = await query(() => repo.findPublished(slug));

      if (
        !row ||
        row.slug !== slug ||
        typeof row.title !== 'string' ||
        (row.status !== undefined && row.status !== 'published')
      ) {
        fail(404, 'PRODUCT_NOT_FOUND');
      }

      return { title: row.title, slug };
    }
  };
}