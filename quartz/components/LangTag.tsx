import { langOf, Page } from "../util/garden"

const NAMES: Record<string, string> = { fr: "En français", en: "In English" }

/** Étiquette FR / EN, d'après la propriété `lang` de la note. Rien si elle est absente. */
export function LangTag({ page }: { page: Page }) {
  const lang = langOf(page)
  return lang ? (
    <abbr class="lang-tag" title={NAMES[lang] ?? lang}>
      {lang.toUpperCase()}
    </abbr>
  ) : null
}
