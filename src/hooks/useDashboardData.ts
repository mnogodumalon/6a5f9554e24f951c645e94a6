import { useState, useEffect, useMemo, useCallback } from 'react';
import type { Teilnehmer, Speisekarte, Bestellungen } from '@/types/app';
import { LivingAppsService } from '@/services/livingAppsService';

/** Dashboard data + the OPTIMISTIC-WRITE API.
 *
 *  The per-entity setters (`set<Entity>`) are exported for exactly one job:
 *  optimistic updates on drag writes (onEventDrop / onEventResize /
 *  onCardMove). Call the setter FIRST — the bar/card lands instantly — then
 *  fire the PATCH in the background and call `fetchAll()` ONLY in the catch.
 *  Never await the PATCH before updating state (the UI freezes for the full
 *  round-trip on every drag) and never refetch after a successful write.
 *  There is no other mechanism (no `__optimistic`, no `mutate`).
 */
export function useDashboardData() {
  const [teilnehmer, setTeilnehmer] = useState<Teilnehmer[]>([]);
  const [speisekarte, setSpeisekarte] = useState<Speisekarte[]>([]);
  const [bestellungen, setBestellungen] = useState<Bestellungen[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchAll = useCallback(async () => {
    setError(null);
    try {
      const [teilnehmerData, speisekarteData, bestellungenData] = await Promise.all([
        LivingAppsService.getTeilnehmer(),
        LivingAppsService.getSpeisekarte(),
        LivingAppsService.getBestellungen(),
      ]);
      setTeilnehmer(teilnehmerData);
      setSpeisekarte(speisekarteData);
      setBestellungen(bestellungenData);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Fehler beim Laden der Daten'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // Silent background refresh (no loading state change → no flicker)
  useEffect(() => {
    async function silentRefresh() {
      try {
        const [teilnehmerData, speisekarteData, bestellungenData] = await Promise.all([
          LivingAppsService.getTeilnehmer(),
          LivingAppsService.getSpeisekarte(),
          LivingAppsService.getBestellungen(),
        ]);
        setTeilnehmer(teilnehmerData);
        setSpeisekarte(speisekarteData);
        setBestellungen(bestellungenData);
      } catch {
        // silently ignore — stale data is better than no data
      }
    }
    function handleRefresh() { void silentRefresh(); }
    window.addEventListener('dashboard-refresh', handleRefresh);
    return () => window.removeEventListener('dashboard-refresh', handleRefresh);
  }, []);

  const teilnehmerMap = useMemo(() => {
    const m = new Map<string, Teilnehmer>();
    teilnehmer.forEach(r => m.set(r.record_id, r));
    return m;
  }, [teilnehmer]);

  const speisekarteMap = useMemo(() => {
    const m = new Map<string, Speisekarte>();
    speisekarte.forEach(r => m.set(r.record_id, r));
    return m;
  }, [speisekarte]);

  return { teilnehmer, setTeilnehmer, speisekarte, setSpeisekarte, bestellungen, setBestellungen, loading, error, fetchAll, teilnehmerMap, speisekarteMap };
}