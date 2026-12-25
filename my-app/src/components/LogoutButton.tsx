'use client';

import { LogOut } from 'lucide-react';
import { useState } from 'react';
import { emitAuthEvent } from '@/lib/authEvents';

interface LogoutButtonProps {
  className?: string;
}

export default function LogoutButton({ className = '' }: LogoutButtonProps) {
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (loggingOut) return;
    
    setLoggingOut(true);
    try {
      // The server ends the session and clears the (HttpOnly) cookies
      const response = await fetch('/api/auth/signout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error('Logout failed');
      }
    } catch {
      // Even if the API call fails, still go to the login page
    }

    try {
      // Per-user selections must not leak to the next person on this browser
      localStorage.removeItem('currentOrganizationId');
      localStorage.removeItem('selectedOrganizationId');
    } catch {
      // storage unavailable
    }
    // Tell other tabs (and listeners in this one) the session is gone
    emitAuthEvent('logout');

    try {
      // Force a full page reload to clear all client-side state
      window.location.href = '/login';
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <button
      onClick={handleLogout}
      disabled={loggingOut}
      className={`flex min-h-11 items-center gap-2 rounded px-3 py-2 font-semibold text-ink-soft hover:text-ink disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      title="Sign out of your account"
    >
      <LogOut className={`w-4 h-4 ${loggingOut ? 'animate-pulse' : ''}`} />
      {loggingOut ? 'Signing out...' : 'Sign out'}
    </button>
  );
}

