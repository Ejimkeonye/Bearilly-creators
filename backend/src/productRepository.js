const PRODUCT_FIELDS = [
  'id',
  'creator_id',
  'title',
  'description',
  'status',
  'slug',
  'version',
  'created_at',
  'updated_at'
].join(',');

function throwIfError(error) {
  if (error) {
    throw error;
  }
}

export function createSupabaseProductRepository(supabase) {
  if (!supabase) {
    throw new TypeError('Supabase client is required');
  }

  return {
    async insert(fields) {
      const payload = {
        title: fields.title,
        description: fields.description ?? '',
        slug: fields.slug
      };

      const { data, error } = await supabase
        .from('products')
        .insert(payload)
        .select(PRODUCT_FIELDS)
        .single();

      throwIfError(error);
      return data;
    },

    async listOwned(owner) {
      const { data, error } = await supabase
        .from('products')
        .select(PRODUCT_FIELDS)
        .eq('creator_id', owner)
        .order('created_at', { ascending: false });

      throwIfError(error);
      return data;
    },

    async findOwned(owner, id) {
      const { data, error } = await supabase
        .from('products')
        .select(PRODUCT_FIELDS)
        .eq('id', id)
        .eq('creator_id', owner)
        .maybeSingle();

      throwIfError(error);
      return data;
    },

    async updateOwned(owner, id, expectedStatus, changes, expectedVersion) {
      const payload = {
        title: changes.title,
        description: changes.description
      };

      if (payload.title === undefined) delete payload.title;
      if (payload.description === undefined) delete payload.description;

      const { data, error } = await supabase
        .from('products')
        .update(payload)
        .eq('id', id)
        .eq('creator_id', owner)
        .eq('status', expectedStatus)
        .eq('version', expectedVersion)
        .select(PRODUCT_FIELDS)
        .maybeSingle();

      throwIfError(error);
      return data;
    },

    async transitionOwned(owner, id, expectedVersion, targetStatus) {
      const { data, error } = await supabase.rpc(
        'transition_product_status',
        {
          p_product_id: id,
          p_expected_version: expectedVersion,
          p_target_status: targetStatus
        }
      );

      throwIfError(error);

      if (!data) {
        return null;
      }

      return Array.isArray(data) ? data[0] ?? null : data;
    },

    async deleteOwned(owner, id, expectedStatus, expectedVersion) {
      let query = supabase
        .from('products')
        .delete()
        .eq('id', id)
        .eq('creator_id', owner)
        .eq('version', expectedVersion);

      if (expectedStatus) {
        query = query.eq('status', expectedStatus);
      }

      const { data, error } = await query.select('id');

      throwIfError(error);
      return Array.isArray(data) && data.length > 0;
    },

    async findPublished(slug) {
      const { data, error } = await supabase
        .from('published_products')
        .select('title,slug')
        .eq('slug', slug)
        .maybeSingle();

      throwIfError(error);
      return data;
    }
  };
}