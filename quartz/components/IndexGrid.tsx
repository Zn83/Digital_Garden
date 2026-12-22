import { QuartzComponentConstructor, QuartzComponentProps } from "./types"
import { FullSlug, resolveRelative } from "../util/path"
import {
  emojiOf,
  hueOf,
  langOf,
  minutesOf,
  plural,
  sectionEmoji,
  sectionsOf,
  subjectOf,
  summaryOf,
  titleOf,
} from "../util/garden"
import { LangTag } from "./LangTag"

/** Pages de dossier : une ligne par section, avec ses notes en cartes. Voir util/garden.ts. */
const IndexGrid = (() => {
  const Component = ({ allFiles, fileData }: QuartzComponentProps) => {
    const slug = fileData.slug!
    const sections = sectionsOf(slug.replace(/\/index$/, ""), allFiles)
    if (sections.length === 0) return null

    const count = sections.reduce((n, s) => n + s.pages.length, 0)
    const named = sections.filter((s) => s.name).length

    return (
      <div class="index-grid" style={`--hue: ${hueOf(subjectOf(slug))}`}>
        <p class="index-count">
          {plural(count, "note")}
          {named > 1 && ` in ${named} sections`}
        </p>
        {sections.map(({ name, slug: sectionSlug, pages }) => (
          <section class={name ? "index-section" : "index-section unnamed"} key={name}>
            {name && (
              <h2>
                {sectionEmoji(name) && <span class="index-emoji">{sectionEmoji(name)}</span>}
                {sectionSlug ? (
                  <a href={resolveRelative(slug, sectionSlug as FullSlug)}>{name}</a>
                ) : (
                  name
                )}
              </h2>
            )}
            <ul class={`cards cards-${Math.min(pages.length, 3)}`}>
              {pages.map((page) => {
                const summary = summaryOf(page)
                const emoji = emojiOf(page)
                return (
                  <li key={page.slug} lang={langOf(page) ?? undefined}>
                    <a href={resolveRelative(slug, page.slug!)} class="card">
                      <strong class="card-title">
                        {emoji && <span class="index-emoji">{emoji}</span>}
                        {titleOf(page)}
                      </strong>
                      {summary && <span class="card-desc">{summary}</span>}
                      <span class="card-meta">
                        <LangTag page={page} />
                        {minutesOf(page)} min read
                      </span>
                    </a>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    )
  }
  return Component
}) satisfies QuartzComponentConstructor

export default IndexGrid
