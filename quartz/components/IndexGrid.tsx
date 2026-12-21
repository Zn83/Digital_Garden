import { QuartzComponentConstructor, QuartzComponentProps } from "./types"
import { resolveRelative } from "../util/path"
import readingTime from "reading-time"

/**
 * Grille de cartes des pages d'index (Finance, Maths, et tout futur dossier de premier niveau).
 * Elle se remplit avec les notes publiées du dossier. Côté Obsidian, les propriétés d'une note pilotent sa carte :
 *   sticker      → l'émoji de la carte
 *   title        → son titre
 *   description  → son texte (sinon : les premières parties de la note)
 *   section      → sa section, pour une note qui n'est pas dans un sous-dossier
 */
const ICONS: Record<string, string> = {
  // Finance
  "Core Principles": "🧠",
  "Financial Metrics": "📊",
  "Financial Models": "📐",
  "Asset Classes": "📦",
  Applications: "⚙️",
  "Case Studies": "📘",
  // Maths
  Algèbre: "🔢",
  Analyse: "📈",
  "Maths appliquées": "🛠️",
  "Probabilités et statistiques": "🎲",
  "Géométrie et topologie": "🌀",
}

const MAX_TOPICS = 3
type Page = QuartzComponentProps["fileData"]

function stickerToEmoji(sticker: unknown): string | null {
  const m = typeof sticker === "string" ? sticker.match(/^emoji\/\/([0-9a-f-]+)$/i) : null
  return m ? String.fromCodePoint(...m[1].split("-").map((h) => parseInt(h, 16))) : null
}

/** Titres principaux de la note : le niveau le plus haut qui en compte au moins deux, sinon tous. */
function mainTopics(page: Page): string[] {
  const toc = page.toc ?? []
  const byDepth = [0, 1, 2].map((depth) => toc.filter((e) => e.depth === depth))
  return (byDepth.find((entries) => entries.length >= 2) ?? toc)
    .map((e) => e.text.replace(/^[^\p{L}]+/u, "").replace(/\s*:\s*$/, "").trim())
    .filter(Boolean)
}

const IndexGrid: QuartzComponentConstructor = () => {
  const Component = ({ allFiles, fileData }: QuartzComponentProps) => {
    const root = fileData.slug!.split("/")[0] + "/"
    const sections = new Map<string, { sort: string; pages: Page[] }>()

    for (const page of allFiles) {
      if (!page.slug?.startsWith(root) || page.slug.endsWith("/index")) continue
      const parts = page.relativePath!.split("/")
      const folder = parts.length > 2 ? parts[1] : String(page.frontmatter?.section ?? "")
      const name = folder.replace(/^\d+\s*-\s*/, "") // « 01 - Core Principles » → « Core Principles »
      if (!sections.has(name)) sections.set(name, { sort: folder, pages: [] })
      sections.get(name)!.pages.push(page)
    }
    if (sections.size === 0) return null

    const titleOf = (p: Page) => p.frontmatter?.title ?? p.slug!
    const sorted = [...sections.entries()].sort(([, a], [, b]) =>
      a.sort.localeCompare(b.sort, "fr", { numeric: true }),
    )

    return (
      <div class="index-grid">
        {sorted.map(([name, { pages }]) => (
          <section class={`index-section span-${Math.min(pages.length, 3)}`} key={name}>
            {name && (
              <h2>
                <span class="index-icon">{ICONS[name] ?? "📁"}</span>
                {name}
              </h2>
            )}
            <div class="card-grid">
              {pages
                .sort((a, b) => titleOf(a).localeCompare(titleOf(b), "fr", { numeric: true }))
                .map((page) => {
                  const topics = mainTopics(page)
                  const description = page.frontmatter?.description
                  const minutes = Math.max(1, Math.ceil(readingTime(page.text ?? "").minutes))
                  return (
                    <a href={resolveRelative(fileData.slug!, page.slug!)} class="card" key={page.slug}>
                      <span class="card-title">
                        <span class="card-icon">
                          {stickerToEmoji(page.frontmatter?.sticker) ?? "📄"}
                        </span>
                        {titleOf(page)}
                      </span>
                      {description ? (
                        <span class="card-desc">{description}</span>
                      ) : (
                        topics.length > 0 && (
                          <span class="card-desc">
                            {topics.slice(0, MAX_TOPICS).join(" · ")}
                            {topics.length > MAX_TOPICS && `\u00a0· +${topics.length - MAX_TOPICS}`}
                          </span>
                        )
                      )}
                      <span class="card-meta">{minutes} min read</span>
                    </a>
                  )
                })}
            </div>
          </section>
        ))}
      </div>
    )
  }
  return Component
}

export default IndexGrid
