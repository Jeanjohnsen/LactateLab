// All text in the app is in one file per language. To add one: copy da.ts, translate it, and list it here.

import { da } from './da'
import { en, type Texts } from './en'

export type { Texts }

/** Each language in its own words, so that it can be found by someone who reads no other. */
export const LANGUAGES = { en: 'English', da: 'Dansk' }
export type Language = keyof typeof LANGUAGES

const texts: Record<Language, Texts> = { en, da }

export let language: Language = 'en'

/**
 * The texts in the chosen language. Read them while rendering or when something happens, never once at module level:
 * `t` is another object after a change of language.
 */
export let t: Texts = en

/** Null when nobody has chosen: then Danish in a Danish browser, and English in any other. */
export function setLanguage(chosen: Language | null) {
  const browser = /^da\b/i.test(navigator.language) ? 'da' : 'en'
  language = chosen && Object.hasOwn(texts, chosen) ? chosen : browser
  t = texts[language]
  document.documentElement.lang = language
  document.title = t.pageTitle
}
