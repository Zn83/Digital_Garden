import { QuartzComponentConstructor, QuartzComponentProps } from "./types"

/** Titre de l'accueil : le `title` de la note d'accueil, ou la description du site s'il vaut « Index ». */
const HomeTitle = (() => {
  const Component = ({ fileData, cfg }: QuartzComponentProps) => {
    const title = fileData.frontmatter?.title
    const text =
      !title || title.toLowerCase() === "index" ? (cfg.description ?? cfg.pageTitle) : title
    return <h1 class="article-title home-heading">{text}</h1>
  }
  return Component
}) satisfies QuartzComponentConstructor

export default HomeTitle
