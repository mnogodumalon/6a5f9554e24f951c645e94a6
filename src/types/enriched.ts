import type { Bestellungen } from './app';

export type EnrichedBestellungen = Bestellungen & {
  gerichteName: string;
  teilnehmerName: string;
};
