'use client';

import { useEffect, useState } from 'react';
import type { ShellRole } from '@/components/app';
import { request } from './api';

interface Session {
  user_id: string;
  role: string | null;
}

/** Kept between admin pages so the navigation does not disappear on every page change. */
let remembered: Session | null = null;

function shellRole(role: string | null | undefined): ShellRole {
  if (role === 'super_admin') return 'super';
  return role === 'admin' || role === 'org_admin' ? 'admin' : 'none';
}

/** Who is signed in, and which navigation they get. The navigation stays empty until the server has said so. */
export function useAdminSession(): { session: Session | null; shell: ShellRole } {
  const [session, setSession] = useState(remembered);

  useEffect(() => {
    let active = true;
    request<Session>('/api/auth/me')
      .then((me) => {
        remembered = me;
        if (active) setSession(me);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  return { session, shell: shellRole(session?.role) };
}
