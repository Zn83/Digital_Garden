import { QuartzComponentConstructor, QuartzComponentProps } from "./types"
import { FullSlug, resolveRelative } from "../util/path"
import { hueOf, minutesOf, plural, sectionsOf, subjectsOf, titleOf } from "../util/garden"

/** Sommaire de l'accueil : chaque sujet et toutes ses notes. Voir util/garden.ts. */
const HomeIndex = (() => {
  const Component = ({ allFiles, fileData }: QuartzComponentProps) => (
    <div class="home-index">
      {subjectsOf(allFiles).map((subject) => {
        const sections = sectionsOf(subject, allFiles)
        const index = `${subject}/index` as FullSlug
        const page = allFiles.find((p) => p.slug === index)
        const count = sections.reduce((n, s) => n + s.pages.length, 0)
        return (
          <section class="home-subject" style={`--hue: ${hueOf(subject)}`} key={subject}>
            <h2>
              <a href={resolveRelative(fileData.slug!, index)}>{page ? titleOf(page) : subject}</a>
              <span class="home-count">{plural(count, "note")}</span>
            </h2>
            <ul>
              {sections.flatMap(({ name, pages }) =>
                pages.map((note) => (
                  <li key={note.slug}>
                    <a href={resolveRelative(fileData.slug!, note.slug!)}>
                      <span class="home-title">{titleOf(note)}</span>
                      <span class="home-section">{name}</span>
                      <span class="home-time">{minutesOf(note)} min</span>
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
