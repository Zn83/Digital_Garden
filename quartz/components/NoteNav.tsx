import { QuartzComponentConstructor, QuartzComponentProps } from "./types"
import { resolveRelative } from "../util/path"
import { hueOf, langOf, Page, sectionsOf, subjectOf, titleOf } from "../util/garden"

/** Bas de note : la note précédente et la suivante du même sujet, dans l'ordre de sa page d'index. */
const NoteNav = (() => {
  const Component = ({ allFiles, fileData }: QuartzComponentProps) => {
    const slug = fileData.slug!
    const subject = subjectOf(slug)
    const notes = sectionsOf(subject, allFiles).flatMap((s) => s.pages)
    const i = notes.findIndex((p) => p.slug === slug)
    if (i < 0 || notes.length < 2) return null

    const link = (note: Page | undefined, label: string, side: string) =>
      note && (
        <a href={resolveRelative(slug, note.slug!)} class={side}>
          <span class="note-nav-label">{label}</span>
          <strong lang={langOf(note) ?? undefined}>{titleOf(note)}</strong>
        </a>
      )
    return (
      <nav class="note-nav" aria-label="More notes" style={`--hue: ${hueOf(subject)}`}>
        {link(notes[i - 1], "Previous note", "prev")}
        {link(notes[i + 1], "Next note", "next")}
      </nav>
    )
  }
  return Component
}) satisfies QuartzComponentConstructor

export default NoteNav
