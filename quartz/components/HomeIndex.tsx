import { QuartzComponentConstructor, QuartzComponentProps } from "./types"
import { FullSlug, resolveRelative } from "../util/path"
import {
  hueOf,
  langOf,
  minutesOf,
  plural,
  sectionsOf,
  stickerOf,
  subjectsOf,
  titleOf,
} from "../util/garden"
import { LangTag } from "./LangTag"

/** Sommaire de l'accueil : un panneau par sujet, avec toutes ses notes. Voir util/garden.ts. */
const HomeIndex = (() => {
  const Component = ({ allFiles, fileData }: QuartzComponentProps) => (
    <div class="home-index">
      {subjectsOf(allFiles).map((subject) => {
        const sections = sectionsOf(subject, allFiles)
        const index = `${subject}/index` as FullSlug
        const page = allFiles.find((p) => p.slug === index)
        const emoji = page && stickerOf(page)
        const count = sections.reduce((n, s) => n + s.pages.length, 0)
        return (
          <section class="home-subject" style={`--hue: ${hueOf(subject)}`} key={subject}>
            <header>
              <h2>
                {emoji && <span class="index-emoji">{emoji}</span>}
                <a href={resolveRelative(fileData.slug!, index)}>
                  {page ? titleOf(page) : subject}
                </a>
              </h2>
              <span class="home-count">{plural(count, "note")}</span>
            </header>
            <ul>
              {sections.flatMap(({ name, pages }) =>
                pages.map((note) => (
                  <li key={note.slug}>
                    <a href={resolveRelative(fileData.slug!, note.slug!)}>
                      <strong class="home-title" lang={langOf(note) ?? undefined}>
                        {titleOf(note)}
                      </strong>
                      <span class="home-meta">
                        <LangTag page={note} />
                        {name && <span>{name}</span>}
                        <span>{minutesOf(note)} min read</span>
                      </span>
                    </a>
                  </li>
                )),
              )}
            </ul>
          </section>
        )
      })}
    </div>
  )
  return Component
}) satisfies QuartzComponentConstructor

export default HomeIndex
