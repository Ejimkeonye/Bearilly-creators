import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { createClient } from '@supabase/supabase-js';

import { createNotificationRouter } from './notificationRouter.js';
import { authenticate } from './authenticate.js';
import { createProductRouter } from './productRouter.js';
import { createSupabaseProductRepository } from './productRepository.js';
import { createProductService } from './products.js';

const app = express();

app.use(
  cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:3000'
  })
);

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

function createAnonymousSupabaseClient() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error('Supabase environment variables are missing');
  }

  return createClient(supabaseUrl, supabaseKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    }
  });
}

app.use(
  '/api',
  createProductRouter({
    authenticate,

    serviceForRequest(req) {
      const supabase = req.supabase || createAnonymousSupabaseClient();

      const repository = createSupabaseProductRepository(supabase);

      return createProductService(repository);
    }
  })
);

app.use('/api/notifications', createNotificationRouter({ authenticate }));

const port = process.env.PORT || 4000;

app.listen(port, () => {
  console.log(`API running on port ${port}`);
});