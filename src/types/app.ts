// AUTOMATICALLY GENERATED TYPES - DO NOT EDIT

export type LookupValue = { key: string; label: string };
export type GeoLocation = { lat: number; long: number; info?: string };

export type AttachmentType = 'file' | 'note' | 'url' | 'json';
export interface Attachment {
  id: string;
  type: AttachmentType;
  label: string | null;
  value: string | null;
  active: boolean;
  createdat?: string | null;
  updatedat?: string | null;
}

export interface AttachmentInput {
  type: AttachmentType;
  label?: string;
  value: string;
  active?: boolean;
}

export interface Teilnehmer {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    vorname?: string;
    nachname?: string;
    email?: string;
    anmerkungen?: string;
  };
}

export interface Speisekarte {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    gerichtname?: string;
    beschreibung?: string;
    preis?: number;
    kategorie?: LookupValue;
    restaurant?: string;
  };
}

export interface Bestellungen {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    gerichte?: string;
    teilnehmer?: string; // applookup -> URL zu 'Teilnehmer' Record
    bestelldatum?: string; // Format: YYYY-MM-DD oder ISO String
    besondere_wuensche?: string;
  };
}

export const APP_IDS = {
  TEILNEHMER: '6a5f9536ae11e38b4337987d',
  SPEISEKARTE: '6a5f953e6ab981fb1e5d321a',
  BESTELLUNGEN: '6a5f953fd561aecd7fe06c32',
} as const;


export const LOOKUP_OPTIONS: Record<string, Record<string, {key: string, label: string}[]>> = {
  'speisekarte': {
    kategorie: [{ key: "vorspeise", label: "Vorspeise" }, { key: "hauptgericht", label: "Hauptgericht" }, { key: "dessert", label: "Dessert" }, { key: "getraenk", label: "Getränk" }, { key: "beilage", label: "Beilage" }],
  },
};

export const FIELD_TYPES: Record<string, Record<string, string>> = {
  'teilnehmer': {
    'vorname': 'string/text',
    'nachname': 'string/text',
    'email': 'string/email',
    'anmerkungen': 'string/textarea',
  },
  'speisekarte': {
    'gerichtname': 'string/text',
    'beschreibung': 'string/textarea',
    'preis': 'number',
    'kategorie': 'lookup/select',
    'restaurant': 'string/text',
  },
  'bestellungen': {
    'gerichte': 'multipleapplookup/select',
    'teilnehmer': 'applookup/select',
    'bestelldatum': 'date/datetimeminute',
    'besondere_wuensche': 'string/textarea',
  },
};

export const HUB_TOPOLOGY: Record<string, { field: string; entity: string }[]> = {
};

type StripLookup<T> = {
  [K in keyof T]: T[K] extends LookupValue | undefined ? string | LookupValue | undefined
    : T[K] extends LookupValue[] | undefined ? string[] | LookupValue[] | undefined
    : T[K];
};

// Helper Types for creating new records (lookup fields as plain strings for API)
export type CreateTeilnehmer = StripLookup<Teilnehmer['fields']>;
export type CreateSpeisekarte = StripLookup<Speisekarte['fields']>;
export type CreateBestellungen = StripLookup<Bestellungen['fields']>;