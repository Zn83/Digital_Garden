import { Element, ElementContent, Root } from "hast"
import { toString } from "hast-util-to-string"
import readingTime from "reading-time"
import { QuartzPluginData } from "../plugins/vfile"

/**
 * Lecture du jardin pour l'accueil (HomeIndex) et les pages de dossier (IndexGrid).
 * Tout vient des notes publiées. Côté Obsidian, les propriétés d'une note pilotent son affichage :
 *   sticker      → son émoji
 *   title        → son titre
 *   description  → son résumé (sinon : le premier vrai paragraphe, sinon ses premières parties)
 *   lang         → sa langue (fr ou en), affichée en étiquette
 *   section      → sa section, pour une note qui n'est pas dans un sous-dossier
 */
export type Page = QuartzPluginData
export interface Section {
  name: string
  slug: string | null
  pages: Page[]
}

/** Teinte (0-360) de chaque sujet. Un nouveau dossier en reçoit une automatiquement. */
const HUES: Record<string, number> = { Finance: 158, Maths: 232, Simulations: 24 }

const SECTION_EMOJI: Record<string, string> = {
  // Finance
  "Core Principles": "🧠",
  "Financial Metrics": "📊",
  "Financial Models": "📐",
  "Asset Classes": "📦",
  Applications: "⚙️",
  "Case Studies": "📘",
  // Simulations
  Physique: "🌊",
  "Machine learning": "🤖",
  // Maths
  Algèbre: "🔢",
  Analyse: "📈",
  "Maths appliquées": "🛠️",
  "Probabilités et statistiques": "🎲",
  "Géométrie et topologie": "🌀",
}

const GENERIC_STICKERS = ["📄", "📝"] // icône de fichier par défaut : n'apporte rien sur une carte

export const sectionEmoji = (name: string) => SECTION_EMOJI[name] ?? null

export const subjectOf = (slug: string) => slug.split("/")[0]

export function hueOf(subject: string): number {
  return HUES[subject] ?? [...subject].reduce((h, c) => (h * 31 + c.codePointAt(0)!) % 360, 7)
}

/** « 01 - Core Principles » ou « 01---Core-Principles » → « Core Principles » */
export function cleanFolderName(name: string): string {
  const bare = name.replace(/^\d+\s*-+\s*/, "")
  return bare.includes(" ") ? bare : bare.replace(/-+/g, " ")
}

export const titleOf = (page: Page) => page.frontmatter?.title ?? page.slug!

export const minutesOf = (page: Page) =>
  Math.max(1, Math.ceil(readingTime(page.text ?? "").minutes))

/** Langue de la note : « fr », « en »… (« FR » ou « fr-FR » conviennent aussi) */
export function langOf(page: Page): string | null {
  const m = String(page.frontmatter?.lang ?? "").match(/^\s*([a-z]{2})\b/i)
  return m ? m[1].toLowerCase() : null
}

export function stickerOf(page: Page): string | null {
  const sticker = page.frontmatter?.sticker
  const m = typeof sticker === "string" ? sticker.match(/^emoji\/\/([0-9a-f-]+)$/i) : null
  return m ? String.fromCodePoint(...m[1].split("-").map((h) => parseInt(h, 16))) : null
}

/** Émoji d'une carte : le sticker, sauf l'icône de fichier par défaut */
export function emojiOf(page: Page): string | null {
  const emoji = stickerOf(page)
  return emoji && !GENERIC_STICKERS.includes(emoji) ? emoji : null
}

const hasMath = (node: ElementContent): boolean =>
  node.type === "element" &&
  ([node.properties?.className ?? []].flat().some((c) => String(c).startsWith("katex")) ||
    node.children.some(hasMath))

/** Premier vrai paragraphe de la note, sans formule. */
function firstParagraph(page: Page): string | null {
  for (const node of (page.htmlAst as Root | undefined)?.children ?? []) {
    if (node.type !== "element" || (node as Element).tagName !== "p" || hasMath(node)) continue
    const text = toString(node).replace(/\s+/g, " ").trim()
    if (text.length >= 40) return text.replace(/\s*:$/, ".")
  }
  return null
}

/** Titres principaux : le niveau le plus haut qui en compte au moins deux, sinon tous. */
function mainTopics(page: Page): string[] {
  const toc = page.toc ?? []
  const byDepth = [0, 1, 2].map((depth) => toc.filter((e) => e.depth === depth))
  return (byDepth.find((entries) => entries.length >= 2) ?? toc)
    .map((e) =>
      e.text
        .replace(/^[^\p{L}]+/u, "")
        .replace(/\s*:\s*$/, "")
        .trim(),
    )
    .filter(Boolean)
}

export function summaryOf(page: Page): string | null {
  return (
    page.frontmatter?.description ??
    firstParagraph(page) ??
    (mainTopics(page).slice(0, 4).join(" · ") || null)
  )
}

/** Notes d'un dossier (slug « Finance » ou « Finance/01---Core-Principles »), rangées par section. */
export function sectionsOf(folder: string, allFiles: Page[]): Section[] {
  const root = folder + "/"
  const depth = root.split("/").length - 1
  const sections = new Map<string, Section & { sort: string }>()

  for (const page of allFiles) {
    if (!page.slug?.startsWith(root) || page.slug.endsWith("/index")) continue
    const dirs = page.relativePath!.split("/").slice(0, -1)
    const inSubfolder = dirs.length > depth
    const raw = inSubfolder
      ? dirs[depth]
      : depth === 1
        ? String(page.frontmatter?.section ?? "")
        : ""
    const name = cleanFolderName(raw)
    if (!sections.has(name)) sections.set(name, { name, slug: null, sort: raw, pages: [] })
    const section = sections.get(name)!
    if (inSubfolder) section.slug = root + page.slug.split("/")[depth] + "/index"
    section.pages.push(page)
  }

  const compare = (a: string, b: string) => a.localeCompare(b, "fr", { numeric: true })
  const sorted = [...sections.values()].sort((a, b) => compare(a.sort, b.sort))
  sorted.forEach((s) => s.pages.sort((a, b) => compare(titleOf(a), titleOf(b))))
  return sorted
}

/** Dossiers de premier niveau qui contiennent au moins une note publiée. */
export function subjectsOf(allFiles: Page[]): string[] {
  const names = allFiles
    .map((p) => p.slug ?? "")
    .filter((s) => s.includes("/") && !s.startsWith("tags/") && !s.endsWith("/index"))
    .map(subjectOf)
  return [...new Set(names)].sort((a, b) => a.localeCompare(b, "fr"))
}

export const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`
