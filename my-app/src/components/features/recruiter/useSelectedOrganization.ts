'use client';

import { useEffect, useState } from 'react';
import { useOrganization } from '@/contexts/OrganizationContext';
import { getSelectedOrganizationId, setSelectedOrganizationId } from '@/lib/apiClient';

/**
 * Keeps the X-Organization-ID header in step with the organization shown on screen. `ready` turns true
 * once that is settled; requests sent earlier could answer for a different set of organizations.
 */
export function useSelectedOrganization() {
  const { currentOrganization, organizations, switchOrganization, isLoading } = useOrganization();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (isLoading) return;
    const url = new URL(window.location.href);
    const wanted = url.searchParams.get('org');
    if (wanted) {
      // Removed first: switching reloads the page, and a leftover ?org would undo a later choice.
      url.searchParams.delete('org');
      window.history.replaceState(null, '', url);
      if (wanted !== currentOrganization?.id && organizations.some((o) => o.id === wanted)) {
        setSelectedOrganizationId(wanted);
        void switchOrganization(wanted);
        return;
      }
    }
    if (currentOrganization && getSelectedOrganizationId() !== currentOrganization.id) {
      setSelectedOrganizationId(currentOrganization.id);
    }
    setReady(true);
  }, [isLoading, currentOrganization, organizations, switchOrganization]);

  const select = (id: string) => {
    setSelectedOrganizationId(id);
    void switchOrganization(id);
  };

  return { ready, current: currentOrganization, organizations, select };
}
