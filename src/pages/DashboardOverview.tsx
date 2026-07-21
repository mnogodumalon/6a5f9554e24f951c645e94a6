import { useDashboardData } from '@/hooks/useDashboardData';
import { enrichBestellungen } from '@/lib/enrich';
import type { Bestellungen, Speisekarte, Teilnehmer } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { LivingAppsService, extractRecordId, extractRecordIds } from '@/services/livingAppsService';
import { formatDateTime } from '@/lib/formatters';
import { useState, useMemo, useCallback } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { IconAlertCircle, IconTool, IconRefresh, IconCheck, IconShoppingCart, IconUsers, IconMenu2, IconPlus, IconClock } from '@tabler/icons-react';
import { DashboardGrid } from '@/components/DashboardGrid';
import { StatStrip, StatStripItem } from '@/components/StatCard';
import { WorkList } from '@/components/WorkList';
import {
  TableWidget, TableSkeleton, TableError,
  type TableColumn, type TableRow,
} from '@/components/widgets/TableWidget';
import {
  ChartWidget, ChartSkeleton, ChartError,
  type ChartRow,
} from '@/components/widgets/ChartWidget';
import {
  RecordOverlay, RecordHeader,
  RecordAttachments,
  useRecordOverlayStack,
} from '@/components/widgets/RecordView';
import { BestellungenDetails } from '@/components/details/BestellungenDetails';
import { TeilnehmerDetails } from '@/components/details/TeilnehmerDetails';
import { SpeisekarteDetails } from '@/components/details/SpeisekarteDetails';
import { BestellungenDialog } from '@/components/dialogs/BestellungenDialog';
import { TeilnehmerDialog } from '@/components/dialogs/TeilnehmerDialog';
import { SpeisekarteDialog } from '@/components/dialogs/SpeisekarteDialog';
import { AI_PHOTO_SCAN, AI_PHOTO_LOCATION } from '@/config/ai-features';
import { useClock, gruss, namen, undoToast } from '@/lib/polish';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';

const APPGROUP_ID = '6a5f9554e24f951c645e94a6';
const REPAIR_ENDPOINT = '/claude/build/repair';

// ── overlay type union ─────────────────────────────────────────────────────
type OverlayItem =
  | { type: 'bestellung'; record: Bestellungen }
  | { type: 'teilnehmer'; record: Teilnehmer }
  | { type: 'speisekarte'; record: Speisekarte };

// ── table row prefix ────────────────────────────────────────────────────────
const ROW_PREFIX = 'bestellung';

export default function DashboardOverview() {
  const {
    teilnehmer, speisekarte, bestellungen,
    setBestellungen,
    teilnehmerMap, speisekarteMap,
    loading, error, fetchAll,
  } = useDashboardData();

  const clock = useClock();

  // ── hooks BEFORE early returns ─────────────────────────────────────────────
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingBestellung, setEditingBestellung] = useState<Bestellungen | null>(null);
  const [teilnehmerDialogOpen, setTeilnehmerDialogOpen] = useState(false);
  const [speisekarteDialogOpen, setSpeisekarteDialogOpen] = useState(false);
  const [newBestellungDefaults, setNewBestellungDefaults] = useState<Partial<Bestellungen['fields']>>({});

  const overlay = useRecordOverlayStack<OverlayItem>();

  const enrichedBestellungen = enrichBestellungen(bestellungen, { speisekarteMap, teilnehmerMap });

  // ── KPI computations ───────────────────────────────────────────────────────
  const todayKey = format(clock, 'yyyy-MM-dd');
  const todayBestellungen = useMemo(
    () => bestellungen.filter(b => (b.fields.bestelldatum ?? '').startsWith(todayKey)),
    [bestellungen, todayKey],
  );

  const teilnehmerOhneBestellung = useMemo(
    () => teilnehmer.filter(t => !bestellungen.some(b => extractRecordId(b.fields.teilnehmer) === t.record_id)),
    [teilnehmer, bestellungen],
  );

  // ── table columns ─────────────────────────────────────────────────────────
  const columns = useMemo<TableColumn<Bestellungen>[]>(() => [
    {
      key: 'teilnehmer',
      label: 'Teilnehmer',
      accessor: r => {
        const id = extractRecordId(r.data.fields.teilnehmer);
        if (!id) return '';
        const t = teilnehmerMap.get(id);
        return t ? `${t.fields.vorname ?? ''} ${t.fields.nachname ?? ''}`.trim() : '—';
      },
      cardRole: 'title',
      priority: 100,
    },
    {
      key: 'gerichte',
      label: 'Gerichte',
      accessor: r => {
        const ids = extractRecordIds(r.data.fields.gerichte);
        return ids.map(id => speisekarteMap.get(id)?.fields.gerichtname ?? '—').join(', ');
      },
      cardRole: 'subtitle',
    },
    {
      key: 'bestelldatum',
      label: 'Bestellzeitpunkt',
      accessor: r => r.data.fields.bestelldatum,
      format: 'datetime',
      filterable: true,
    },
    {
      key: 'besondere_wuensche',
      label: 'Besondere Wünsche',
      accessor: r => r.data.fields.besondere_wuensche,
      format: 'longtext',
    },
  ], [teilnehmerMap, speisekarteMap]);

  const tableRows = useMemo<TableRow<Bestellungen>[]>(
    () => bestellungen.map(b => ({ id: `${ROW_PREFIX}:${b.record_id}`, data: b })),
    [bestellungen],
  );

  // ── chart rows (Speisekarte nach Kategorie) ───────────────────────────────
  const chartRows = useMemo<ChartRow<Speisekarte>[]>(
    () => speisekarte.map(s => ({ id: `speisekarte:${s.record_id}`, data: s })),
    [speisekarte],
  );

  // ── handlers ──────────────────────────────────────────────────────────────
  const openCreateBestellung = useCallback((defaults: Partial<Bestellungen['fields']> = {}) => {
    setEditingBestellung(null);
    setNewBestellungDefaults(defaults);
    setDialogOpen(true);
  }, []);

  const openEditBestellung = useCallback((b: Bestellungen) => {
    setEditingBestellung(b);
    setNewBestellungDefaults({});
    setDialogOpen(true);
  }, []);

  const handleBestellungSubmit = useCallback(async (fields: Bestellungen['fields']) => {
    if (editingBestellung) {
      const prev = editingBestellung;
      setBestellungen(bs => bs.map(b => b.record_id === prev.record_id ? { ...b, fields: { ...b.fields, ...fields } } : b));
      LivingAppsService.updateBestellungenEntry(prev.record_id, fields).catch(() => fetchAll());
      undoToast('Bestellung aktualisiert', () => {
        LivingAppsService.updateBestellungenEntry(prev.record_id, prev.fields).then(() => fetchAll()).catch(() => {});
      });
    } else {
      await LivingAppsService.createBestellungenEntry(fields);
      fetchAll();
    }
  }, [editingBestellung, setBestellungen, fetchAll]);

  // ── greeting context line ─────────────────────────────────────────────────
  const contextLine = useMemo(() => {
    const g = gruss(clock);
    if (bestellungen.length === 0) {
      return `${g}! Noch keine Bestellungen — leg die erste gleich an.`;
    }
    const names = namen(todayBestellungen.map(b => {
      const id = extractRecordId(b.fields.teilnehmer);
      const t = id ? teilnehmerMap.get(id) : undefined;
      return t ? `${t.fields.vorname ?? ''} ${t.fields.nachname ?? ''}`.trim() : '';
    }).filter(Boolean));
    if (todayBestellungen.length === 0) {
      return `${g}! Heute noch keine Bestellungen eingegangen.`;
    }
    return `${g}! Heute bestellt: ${names}.`;
  }, [clock, bestellungen.length, todayBestellungen, teilnehmerMap]);

  // ── overlay helpers ───────────────────────────────────────────────────────
  const pushBestellung = useCallback((b: Bestellungen) => overlay.push({ type: 'bestellung', record: b }), [overlay]);
  const pushTeilnehmer = useCallback((t: Teilnehmer) => overlay.push({ type: 'teilnehmer', record: t }), [overlay]);
  const pushSpeisekarte = useCallback((s: Speisekarte) => overlay.push({ type: 'speisekarte', record: s }), [overlay]);

  // ── WorkList: Teilnehmer ohne Bestellung heute ────────────────────────────
  const workListItems = useMemo(
    () => teilnehmerOhneBestellung.slice(0, 8).map(t => ({
      id: t.record_id,
      title: `${t.fields.vorname ?? ''} ${t.fields.nachname ?? ''}`.trim() || '—',
      secondLine: <span className="text-muted-foreground text-xs">Noch keine Bestellung</span>,
      icon: <IconUsers size={14} className="shrink-0 text-muted-foreground" />,
      action: {
        label: '+ Bestellen',
        onClick: () => openCreateBestellung({ teilnehmer: t.record_id }),
      },
    })),
    [teilnehmerOhneBestellung, openCreateBestellung],
  );

  if (loading) return <DashboardSkeleton />;
  if (error) return <DashboardError error={error} onRetry={fetchAll} />;

  // ── overlay top ────────────────────────────────────────────────────────────
  const top = overlay.top;

  return (
    <>
      {/* Page header */}
      <div className="mb-6 flex items-start justify-between gap-4 flex-wrap">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-foreground truncate">Gemeinsam Essen Bestellen</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{contextLine}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <Button variant="outline" size="sm" onClick={() => setTeilnehmerDialogOpen(true)}>
            <IconUsers size={14} className="mr-1.5" />
            Teilnehmer
          </Button>
          <Button variant="outline" size="sm" onClick={() => setSpeisekarteDialogOpen(true)}>
            <IconMenu2 size={14} className="mr-1.5" />
            Speisekarte
          </Button>
          <Button size="sm" onClick={() => openCreateBestellung()}>
            <IconPlus size={14} className="mr-1.5" />
            Bestellung
          </Button>
        </div>
      </div>

      <DashboardGrid
        variant="wide"
        kpis={
          <StatStrip>
            <StatStripItem
              title="Bestellungen gesamt"
              value={bestellungen.length}
              icon={<IconShoppingCart size={14} />}
            />
            <StatStripItem
              title="Heute"
              value={todayBestellungen.length}
              icon={<IconClock size={14} />}
              tone={todayBestellungen.length > 0 ? 'success' : 'default'}
            />
            <StatStripItem
              title="Teilnehmer"
              value={teilnehmer.length}
              icon={<IconUsers size={14} />}
            />
            <StatStripItem
              title="Ohne Bestellung"
              value={teilnehmerOhneBestellung.length}
              icon={<IconAlertCircle size={14} />}
              tone={teilnehmerOhneBestellung.length > 0 ? 'warning' : 'default'}
            />
          </StatStrip>
        }
        primary={
          <TableWidget
            columns={columns}
            rows={tableRows}
            initialSort={{ key: 'bestelldatum', dir: 'desc' }}
            searchPlaceholder="Bestellung suchen …"
            exportable
            onRowClick={row => {
              const id = row.id.split(':')[1] ?? '';
              const b = bestellungen.find(b => b.record_id === id);
              if (b) overlay.replace({ type: 'bestellung', record: b });
            }}
          />
        }
        aside={
          <>
            <WorkList
              title="Ohne Bestellung"
              icon={<IconUsers size={14} />}
              items={workListItems}
              onItemClick={id => {
                const t = teilnehmer.find(t => t.record_id === id);
                if (t) overlay.replace({ type: 'teilnehmer', record: t });
              }}
              empty={{
                text: 'Alle Teilnehmer haben bereits bestellt — super!',
                action: { label: 'Teilnehmer anlegen', onClick: () => setTeilnehmerDialogOpen(true) },
              }}
            />
            {speisekarte.length > 0 ? (
              <ChartWidget
                title="Speisekarte nach Kategorie"
                rows={chartRows}
                dimension={{
                  kind: 'category',
                  accessor: r => r.data.fields.kategorie,
                }}
                measure={{
                  aggregate: 'count',
                  label: 'Gerichte',
                  format: 'number',
                }}
              />
            ) : (
              <ChartSkeleton />
            )}
          </>
        }
      />

      {/* Single RecordOverlayHost — one shell, all types */}
      <RecordOverlay
        open={overlay.open}
        onClose={overlay.close}
        onBack={overlay.canGoBack ? overlay.pop : undefined}
        onEdit={
          top?.type === 'bestellung'
            ? () => { openEditBestellung(top.record); overlay.close(); }
            : undefined
        }
        ariaLabel={
          top?.type === 'bestellung' ? 'Bestellung'
          : top?.type === 'teilnehmer' ? 'Teilnehmer'
          : 'Speisekarte'
        }
      >
        {top?.type === 'bestellung' && (() => {
          const b = bestellungen.find(r => r.record_id === top.record.record_id) ?? top.record;
          const tName = (() => {
            const id = extractRecordId(b.fields.teilnehmer);
            if (!id) return 'Bestellung';
            const t = teilnehmerMap.get(id);
            return t ? `${t.fields.vorname ?? ''} ${t.fields.nachname ?? ''}`.trim() : 'Bestellung';
          })();
          return (
            <>
              <RecordHeader
                title={tName}
                subtitle={b.fields.bestelldatum ? formatDateTime(b.fields.bestelldatum) : undefined}
              />
              <BestellungenDetails
                record={b}
                speisekarteList={speisekarte}
                onOpenSpeisekarte={pushSpeisekarte}
                teilnehmerList={teilnehmer}
                onOpenTeilnehmer={pushTeilnehmer}
              />
            </>
          );
        })()}

        {top?.type === 'teilnehmer' && (() => {
          const t = teilnehmer.find(r => r.record_id === top.record.record_id) ?? top.record;
          return (
            <>
              <RecordHeader
                title={`${t.fields.vorname ?? ''} ${t.fields.nachname ?? ''}`.trim() || '—'}
                subtitle={t.fields.email}
              />
              <TeilnehmerDetails
                record={t}
                bestellungenList={bestellungen}
                onOpenBestellungen={pushBestellung}
                onAddBestellungen={() => openCreateBestellung({ teilnehmer: t.record_id })}
              />
            </>
          );
        })()}

        {top?.type === 'speisekarte' && (() => {
          const s = speisekarte.find(r => r.record_id === top.record.record_id) ?? top.record;
          return (
            <>
              <RecordHeader
                title={s.fields.gerichtname ?? '—'}
                subtitle={s.fields.kategorie?.label}
              />
              <SpeisekarteDetails
                record={s}
                bestellungenList={bestellungen}
                onOpenBestellungen={pushBestellung}
                onAddBestellungen={() => openCreateBestellung()}
              />
            </>
          );
        })()}
      </RecordOverlay>

      {/* Dialogs */}
      <BestellungenDialog
        open={dialogOpen}
        onClose={() => { setDialogOpen(false); setEditingBestellung(null); }}
        onSubmit={handleBestellungSubmit}
        defaultValues={editingBestellung ? editingBestellung.fields : newBestellungDefaults}
        recordId={editingBestellung?.record_id}
        speisekarteList={speisekarte}
        teilnehmerList={teilnehmer}
        enablePhotoScan={AI_PHOTO_SCAN['Bestellungen']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Bestellungen']}
      />

      <TeilnehmerDialog
        open={teilnehmerDialogOpen}
        onClose={() => setTeilnehmerDialogOpen(false)}
        onSubmit={async (fields) => {
          await LivingAppsService.createTeilnehmerEntry(fields);
          fetchAll();
        }}
        enablePhotoScan={AI_PHOTO_SCAN['Teilnehmer']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Teilnehmer']}
      />

      <SpeisekarteDialog
        open={speisekarteDialogOpen}
        onClose={() => setSpeisekarteDialogOpen(false)}
        onSubmit={async (fields) => {
          await LivingAppsService.createSpeisekarteEntry(fields);
          fetchAll();
        }}
        enablePhotoScan={AI_PHOTO_SCAN['Speisekarte']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Speisekarte']}
      />
    </>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-9 w-36" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
      </div>
      <Skeleton className="h-64 rounded-2xl" />
    </div>
  );
}

function DashboardError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const [repairing, setRepairing] = useState(false);
  const [repairStatus, setRepairStatus] = useState('');
  const [repairDone, setRepairDone] = useState(false);
  const [repairFailed, setRepairFailed] = useState(false);

  const handleRepair = async () => {
    setRepairing(true);
    setRepairStatus('Reparatur wird gestartet...');
    setRepairFailed(false);

    const errorContext = JSON.stringify({
      type: 'data_loading',
      message: error.message,
      stack: (error.stack ?? '').split('\n').slice(0, 10).join('\n'),
      url: window.location.href,
    });

    try {
      const resp = await fetch(REPAIR_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ appgroup_id: APPGROUP_ID, error_context: errorContext }),
      });

      if (!resp.ok || !resp.body) {
        setRepairing(false);
        setRepairFailed(true);
        return;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const raw of lines) {
          const line = raw.trim();
          if (!line.startsWith('data: ')) continue;
          const content = line.slice(6);
          if (content.startsWith('[STATUS]')) {
            setRepairStatus(content.replace(/^\[STATUS]\s*/, ''));
          }
          if (content.startsWith('[DONE]')) {
            setRepairDone(true);
            setRepairing(false);
          }
          if (content.startsWith('[ERROR]') && !content.includes('Dashboard-Links')) {
            setRepairFailed(true);
          }
        }
      }
    } catch {
      setRepairing(false);
      setRepairFailed(true);
    }
  };

  if (repairDone) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <div className="w-12 h-12 rounded-2xl bg-green-500/10 flex items-center justify-center">
          <IconCheck size={22} className="text-green-500" />
        </div>
        <div className="text-center">
          <h3 className="font-semibold text-foreground mb-1">Dashboard repariert</h3>
          <p className="text-sm text-muted-foreground max-w-xs">Das Problem wurde behoben. Bitte laden Sie die Seite neu.</p>
        </div>
        <Button size="sm" onClick={() => window.location.reload()}>
          <IconRefresh size={14} className="mr-1" />Neu laden
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-24 gap-4">
      <div className="w-12 h-12 rounded-2xl bg-destructive/10 flex items-center justify-center">
        <IconAlertCircle size={22} className="text-destructive" />
      </div>
      <div className="text-center">
        <h3 className="font-semibold text-foreground mb-1">Fehler beim Laden</h3>
        <p className="text-sm text-muted-foreground max-w-xs">
          {repairing ? repairStatus : error.message}
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={onRetry} disabled={repairing}>Erneut versuchen</Button>
        <Button size="sm" onClick={handleRepair} disabled={repairing}>
          {repairing
            ? <span className="inline-block w-3.5 h-3.5 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin mr-1" />
            : <IconTool size={14} className="mr-1" />}
          {repairing ? 'Reparatur läuft...' : 'Dashboard reparieren'}
        </Button>
      </div>
      {repairFailed && <p className="text-sm text-destructive">Automatische Reparatur fehlgeschlagen. Bitte kontaktieren Sie den Support.</p>}
    </div>
  );
}
