import { enMessages } from './en.js';
import { hiMessages } from './hi.js';

export type SupportedLocale = 'en' | 'hi';

export interface LocaleDescriptor {
  code: SupportedLocale;
  nativeName: string;
  dir: 'ltr' | 'rtl';
}

export const LOCALE_REGISTRY: Record<SupportedLocale, LocaleDescriptor> = {
  en: { code: 'en', nativeName: 'English', dir: 'ltr' },
  hi: { code: 'hi', nativeName: 'हिन्दी', dir: 'ltr' },
};

export type TranslationBundle = typeof enMessages;

const BUNDLES: Record<SupportedLocale, TranslationBundle> = {
  en: enMessages,
  hi: hiMessages as unknown as TranslationBundle,
};

/**
 * Dynamic runtime catalog allows adding future locales (including RTL like 'ur', 'ar')
 * via remote JSON without changing application code.
 */
const runtimeLocales = new Map<string, { dir: 'ltr' | 'rtl'; messages: TranslationBundle }>();

export function registerLocalePack(
  code: string,
  dir: 'ltr' | 'rtl',
  messages: TranslationBundle
): void {
  runtimeLocales.set(code, { dir, messages });
}

export function getMessages(locale: string): {
  locale: string;
  dir: 'ltr' | 'rtl';
  t: TranslationBundle;
} {
  const custom = runtimeLocales.get(locale);
  if (custom) {
    return { locale, dir: custom.dir, t: custom.messages };
  }
  const normalized = (locale in BUNDLES ? locale : 'en') as SupportedLocale;
  return {
    locale: normalized,
    dir: LOCALE_REGISTRY[normalized].dir,
    t: BUNDLES[normalized],
  };
}
