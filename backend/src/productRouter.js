import express from 'express';
import { ProductError } from './products.js';

function ownerView({ id, creator_id, title, description, status, slug }) {
  return { id, creator_id, title, description, status, slug };
}

function problem(res, status, code) {
  return res.status(status).json({ error: { code } });
}

export function createProductRouter({ service, authenticate }) {
  if (!service || typeof authenticate !== 'function') throw new TypeError('Missing product dependencies');
  const router = express.Router();
  const json = express.json({ limit: '32kb' });

  function prepare(req, res, next) {
    res.set('Cache-Control', 'no-store');
    next();
  }

  router.get('/public/products/:slug', prepare, async (req, res) => {
    const { title, slug } = await service.getPublic(req.params.slug);
    res.json({ title, slug });
  });

  function privateRoute(method, path, operation, acceptsBody = false) {
    router[method]('/products' + path, prepare, authenticate, (req, res, next) => {
      const owner = req.user?.id;
      if (typeof owner !== 'string' || !owner.trim()) return problem(res, 401, 'AUTH_REQUIRED');
      res.locals.productOwner = owner;
      next();
    }, json, async (req, res) => {
      if (req.body !== undefined && !acceptsBody) return problem(res, 400, 'INVALID_INPUT');
      if (req.body === undefined && (acceptsBody || req.headers['transfer-encoding'] ||
          Number(req.headers['content-length']) > 0)) return problem(res, 400, 'INVALID_INPUT');
      await operation(res.locals.productOwner, req.params.id, req.body, res);
    });
  }

  privateRoute('post', '', async (owner, id, body, res) => {
    res.status(201).json(ownerView(await service.create(owner, body)));
  }, true);
  privateRoute('get', '', async (owner, id, body, res) => {
    res.json((await service.list(owner)).map(ownerView));
  });
  privateRoute('get', '/:id', async (owner, id, body, res) => {
    res.json(ownerView(await service.get(owner, id)));
  });
  privateRoute('patch', '/:id', async (owner, id, body, res) => {
    res.json(ownerView(await service.update(owner, id, body)));
  }, true);
  privateRoute('delete', '/:id', async (owner, id, body, res) => {
    await service.remove(owner, id);
    res.status(204).end();
  });
  for (const action of ['publish', 'unpublish']) {
    privateRoute('patch', '/:id/' + action, async (owner, id, body, res) => {
      res.json(ownerView(await service[action](owner, id)));
    });
  }

  router.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof ProductError) return problem(res, error.status, error.code);
    if (error.type === 'entity.too.large') return problem(res, 413, 'BODY_TOO_LARGE');
    if (error instanceof URIError || ['entity.parse.failed', 'charset.unsupported',
      'encoding.unsupported', 'request.size.invalid'].includes(error.type)) {
      return problem(res, 400, 'INVALID_INPUT');
    }
    return problem(res, 500, 'INTERNAL_ERROR');
  });
  return router;
}
