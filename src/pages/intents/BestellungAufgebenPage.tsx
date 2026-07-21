import { useState, useMemo, useCallback } from 'react';
import type { Teilnehmer, Speisekarte } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { LivingAppsService, createRecordUrl } from '@/services/livingAppsService';
import { useDashboardData } from '@/hooks/useDashboardData';
import { IntentWizardShell } from '@/components/IntentWizardShell';
import { EntitySelectStep } from '@/components/EntitySelectStep';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import {
  IconUser,
  IconCheck,
  IconShoppingCart,
  IconArrowRight,
  IconArrowLeft,
  IconRefresh,
} from '@tabler/icons-react';

const WIZARD_STEPS = [
  { label: 'Teilnehmer' },
  { label: 'Gerichte' },
  { label: 'Bestätigen' },
];

function formatPrice(price: number | undefined): string {
  if (price == null) return '€ 0,00';
  return `€ ${price.toFixed(2).replace('.', ',')}`;
}

function formatDatetimeLocal(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function groupByKategorie(dishes: Speisekarte[]): Map<string, Speisekarte[]> {
  const map = new Map<string, Speisekarte[]>();
  for (const dish of dishes) {
    const label =
      dish.fields.kategorie && typeof dish.fields.kategorie === 'object'
        ? dish.fields.kategorie.label
        : (dish.fields.kategorie as string | undefined) ?? 'Sonstiges';
    if (!map.has(label)) map.set(label, []);
    map.get(label)!.push(dish);
  }
  return map;
}

export default function BestellungAufgebenPage() {
  const { teilnehmer, speisekarte, loading, error, fetchAll } = useDashboardData();

  const [step, setStep] = useState(1);
  const [selectedTeilnehmer, setSelectedTeilnehmer] = useState<Teilnehmer | null>(null);
  const [selectedDishIds, setSelectedDishIds] = useState<Set<string>>(new Set());
  const [bestelldatum, setBestelldatum] = useState<string>(formatDatetimeLocal(new Date()));
  const [besondereWuensche, setBesondereWuensche] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const grouped = useMemo(() => groupByKategorie(speisekarte), [speisekarte]);

  const selectedDishes = useMemo(
    () => speisekarte.filter(d => selectedDishIds.has(d.record_id)),
    [speisekarte, selectedDishIds]
  );

  const gesamtbetrag = useMemo(
    () => selectedDishes.reduce((sum, d) => sum + (d.fields.preis ?? 0), 0),
    [selectedDishes]
  );

  const toggleDish = useCallback((id: string) => {
    setSelectedDishIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleReset = useCallback(() => {
    setStep(1);
    setSelectedTeilnehmer(null);
    setSelectedDishIds(new Set());
    setBestelldatum(formatDatetimeLocal(new Date()));
    setBesondereWuensche('');
    setSubmitError(null);
    setSuccess(false);
  }, []);

  const handleSubmit = useCallback(async () => {
    if (!selectedTeilnehmer || selectedDishIds.size === 0) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const gerichteUrls = Array.from(selectedDishIds).map(id =>
        createRecordUrl(APP_IDS.SPEISEKARTE, id)
      );
      await LivingAppsService.createBestellungenEntry({
        teilnehmer: createRecordUrl(APP_IDS.TEILNEHMER, selectedTeilnehmer.record_id),
        gerichte: gerichteUrls.length > 0 ? (gerichteUrls as unknown as string) : ([] as unknown as string),
        bestelldatum: bestelldatum.slice(0, 16),
        besondere_wuensche: besondereWuensche || undefined,
      });
      await fetchAll();
      setSuccess(true);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unbekannter Fehler beim Bestellen.');
    } finally {
      setSubmitting(false);
    }
  }, [selectedTeilnehmer, selectedDishIds, bestelldatum, besondereWuensche, fetchAll]);

  if (success) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <a
            href="#/"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors mb-2"
          >
            <IconArrowLeft size={14} className="shrink-0" />
            Zurück zum Dashboard
          </a>
          <h1 className="text-2xl font-bold tracking-tight">Bestellung aufgeben</h1>
        </div>
        <div className="rounded-2xl border bg-card p-8 flex flex-col items-center text-center gap-4 shadow-lg">
          <div className="w-14 h-14 rounded-full bg-green-100 flex items-center justify-center">
            <IconCheck size={28} className="text-green-600" stroke={2.5} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-foreground mb-1">Bestellung erfolgreich aufgegeben!</h2>
            <p className="text-sm text-muted-foreground">
              Die Bestellung für{' '}
              <span className="font-semibold text-foreground">
                {selectedTeilnehmer?.fields.vorname} {selectedTeilnehmer?.fields.nachname}
              </span>{' '}
              wurde gespeichert.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 w-full max-w-xs mt-2">
            <Button onClick={handleReset} className="flex-1 gap-2">
              <IconRefresh size={16} />
              Neue Bestellung
            </Button>
            <Button variant="outline" asChild className="flex-1">
              <a href="#/">Zum Dashboard</a>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <IntentWizardShell
      title="Bestellung aufgeben"
      subtitle="Wähle einen Teilnehmer, such dir Gerichte aus und bestätige deine Bestellung."
      steps={WIZARD_STEPS}
      currentStep={step}
      onStepChange={setStep}
      loading={loading}
      error={error}
      onRetry={fetchAll}
    >
      {/* ── Step 1: Teilnehmer auswählen ── */}
      {step === 1 && (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Teilnehmer auswählen</h2>
            <p className="text-sm text-muted-foreground mt-0.5">
              Für wen soll die Bestellung aufgegeben werden?
            </p>
          </div>
          <EntitySelectStep
            items={teilnehmer.map(t => ({
              id: t.record_id,
              title: [t.fields.vorname, t.fields.nachname].filter(Boolean).join(' ') || 'Unbekannt',
              subtitle: t.fields.email ?? '',
              icon: <IconUser size={20} className="text-primary" />,
            }))}
            onSelect={(id) => {
              const found = teilnehmer.find(t => t.record_id === id) ?? null;
              setSelectedTeilnehmer(found);
              setStep(2);
            }}
            searchPlaceholder="Teilnehmer suchen..."
            emptyText="Keine Teilnehmer gefunden."
            emptyIcon={<IconUser size={32} />}
          />
        </div>
      )}

      {/* ── Step 2: Gerichte auswählen ── */}
      {step === 2 && (
        <div className="space-y-5">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-lg font-semibold">Gerichte auswählen</h2>
              <p className="text-sm text-muted-foreground mt-0.5">
                Wähle ein oder mehrere Gerichte für{' '}
                <span className="font-medium text-foreground">
                  {selectedTeilnehmer?.fields.vorname} {selectedTeilnehmer?.fields.nachname}
                </span>
                .
              </p>
            </div>
            <button
              onClick={() => setStep(1)}
              className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors shrink-0"
            >
              <IconArrowLeft size={13} />
              Zurück
            </button>
          </div>

          {speisekarte.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground text-sm">
              Keine Gerichte in der Speisekarte gefunden.
            </div>
          ) : (
            Array.from(grouped.entries()).map(([kategorie, dishes]) => (
              <div key={kategorie} className="space-y-2">
                <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                  {kategorie}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {dishes.map(dish => {
                    const selected = selectedDishIds.has(dish.record_id);
                    return (
                      <button
                        key={dish.record_id}
                        onClick={() => toggleDish(dish.record_id)}
                        className={`text-left rounded-xl border p-4 transition-all overflow-hidden flex flex-col gap-2 ${
                          selected
                            ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                            : 'border-border bg-card hover:border-primary/40 hover:bg-accent'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-medium text-sm leading-snug min-w-0">
                            {dish.fields.gerichtname ?? 'Gericht'}
                          </span>
                          {selected && (
                            <div className="w-5 h-5 rounded-full bg-primary flex items-center justify-center shrink-0 mt-0.5">
                              <IconCheck size={12} className="text-primary-foreground" stroke={2.5} />
                            </div>
                          )}
                        </div>
                        {dish.fields.beschreibung && (
                          <p className="text-xs text-muted-foreground line-clamp-2">
                            {dish.fields.beschreibung}
                          </p>
                        )}
                        <span className="text-sm font-semibold text-primary mt-auto">
                          {formatPrice(dish.fields.preis)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}

          {/* Gesamtbetrag + Weiter */}
          <div className="sticky bottom-4 z-10">
            <div className="rounded-2xl border bg-card shadow-lg p-4 flex items-center justify-between gap-4 flex-wrap">
              <div>
                <p className="text-xs text-muted-foreground">
                  {selectedDishIds.size === 0
                    ? 'Noch kein Gericht gewählt'
                    : `${selectedDishIds.size} ${selectedDishIds.size === 1 ? 'Gericht' : 'Gerichte'} gewählt`}
                </p>
                <p className="text-lg font-bold text-foreground">
                  Gesamtbetrag: {formatPrice(gesamtbetrag)}
                </p>
              </div>
              <Button
                onClick={() => setStep(3)}
                disabled={selectedDishIds.size === 0}
                className="gap-2 shrink-0"
              >
                Weiter
                <IconArrowRight size={16} />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Step 3: Bestellen & Bestätigen ── */}
      {step === 3 && (
        <div className="space-y-5">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-lg font-semibold">Bestellen &amp; Bestätigen</h2>
              <p className="text-sm text-muted-foreground mt-0.5">
                Überprüfe deine Bestellung und bestätige sie.
              </p>
            </div>
            <button
              onClick={() => setStep(2)}
              className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors shrink-0"
            >
              <IconArrowLeft size={13} />
              Zurück
            </button>
          </div>

          {/* Summary card */}
          <div className="rounded-2xl border bg-card overflow-hidden">
            {/* Teilnehmer */}
            <div className="p-4 border-b">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">
                Teilnehmer
              </p>
              <p className="font-semibold text-foreground">
                {selectedTeilnehmer?.fields.vorname} {selectedTeilnehmer?.fields.nachname}
              </p>
              {selectedTeilnehmer?.fields.email && (
                <p className="text-sm text-muted-foreground">{selectedTeilnehmer.fields.email}</p>
              )}
            </div>

            {/* Gerichte */}
            <div className="p-4 border-b">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                Gewählte Gerichte
              </p>
              <div className="space-y-1.5">
                {selectedDishes.map(dish => (
                  <div key={dish.record_id} className="flex items-center justify-between gap-2">
                    <span className="text-sm text-foreground truncate min-w-0">
                      {dish.fields.gerichtname ?? 'Gericht'}
                    </span>
                    <span className="text-sm font-medium text-foreground shrink-0">
                      {formatPrice(dish.fields.preis)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-3 pt-3 border-t flex items-center justify-between">
                <span className="text-sm font-semibold text-foreground">Gesamtbetrag</span>
                <span className="text-base font-bold text-primary">{formatPrice(gesamtbetrag)}</span>
              </div>
            </div>

            {/* Bestelldatum + Besondere Wünsche */}
            <div className="p-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="bestelldatum" className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                  Bestelldatum
                </Label>
                <Input
                  id="bestelldatum"
                  type="datetime-local"
                  value={bestelldatum}
                  onChange={e => setBestelldatum(e.target.value)}
                  className="w-full"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wuensche" className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                  Besondere Wünsche <span className="font-normal normal-case">(optional)</span>
                </Label>
                <Textarea
                  id="wuensche"
                  placeholder="z. B. keine Zwiebeln, laktosefrei, extra scharf..."
                  value={besondereWuensche}
                  onChange={e => setBesondereWuensche(e.target.value)}
                  rows={3}
                  className="w-full resize-none"
                />
              </div>
            </div>
          </div>

          {submitError && (
            <div className="rounded-xl bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">
              {submitError}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <Button
              onClick={handleSubmit}
              disabled={submitting}
              className="flex-1 gap-2"
              size="lg"
            >
              <IconShoppingCart size={18} />
              {submitting ? 'Wird bestellt...' : 'Jetzt bestellen'}
            </Button>
            <Button variant="outline" onClick={handleReset} disabled={submitting} className="sm:w-auto">
              Abbrechen
            </Button>
          </div>
        </div>
      )}
    </IntentWizardShell>
  );
}
