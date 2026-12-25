/**
 * Look up a Supabase auth user by email.
 *
 * The Auth admin API has no lookup by email, so the database function `auth_user_id_by_email`
 * (service role only) resolves the id. Where that function is not installed yet, the paginated
 * user list is scanned instead, up to a fixed number of pages.
 */
import type { SupabaseClient, User } from '@supabase/supabase-js';

export const FIND_USER_PAGE_SIZE = 1000;
export const FIND_USER_MAX_PAGES = 20;

type AdminClient = Pick<SupabaseClient, 'auth' | 'rpc'>;

const FUNCTION_MISSING = new Set(['42883', 'PGRST202']);

/**
 * @returns the matching user, or null when there is none.
 * @throws the Supabase error when a lookup fails (callers decide how to respond).
 */
export async function findAuthUserByEmail(
  adminClient: AdminClient,
  email: string
): Promise<User | null> {
  const target = (email ?? '').trim().toLowerCase();
  if (!target) return null;

  const { data: userId, error: lookupError } = await adminClient.rpc('auth_user_id_by_email', { p_email: target });
  if (!lookupError) {
    if (!userId) return null;
    const { data, error } = await adminClient.auth.admin.getUserById(userId as string);
    if (error) throw error;
    return data.user;
  }
  if (!FUNCTION_MISSING.has(lookupError.code)) throw lookupError;

  for (let page = 1; page <= FIND_USER_MAX_PAGES; page++) {
    const { data, error } = await adminClient.auth.admin.listUsers({
      page,
      perPage: FIND_USER_PAGE_SIZE,
    });

    if (error) {
      throw error;
    }

    const users = data?.users ?? [];
    const match = users.find((u) => u.email?.toLowerCase() === target);
    if (match) return match;

    // A short page means we reached the end of the user list.
    if (users.length < FIND_USER_PAGE_SIZE) return null;
  }

  return null;
}
