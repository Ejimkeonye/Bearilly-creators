
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY;

export async function authenticate(req, res, next) {
  try {
    if (!supabaseUrl || !supabaseKey) {
      return res.status(503).json({
        error: { code: 'AUTH_SERVICE_UNAVAILABLE' }
      });
    }

    const authorization = req.headers.authorization || '';
    const match = authorization.match(/^Bearer\s+(.+)$/i);

    if (!match) {
      return res.status(401).json({
        error: { code: 'AUTH_REQUIRED' }
      });
    }

    const token = match[1];

    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
      },
      global: {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    });

    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data.user) {
      return res.status(401).json({
        error: { code: 'AUTH_REQUIRED' }
      });
    }

    req.user = {
      id: data.user.id
    };

    req.supabase = supabase;

    next();
  } catch {
    return res.status(503).json({
      error: { code: 'AUTH_SERVICE_UNAVAILABLE' }
    });
  }
}
