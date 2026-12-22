import { PageLayout, SharedLayout } from "./quartz/cfg"
import * as Component from "./quartz/components"
import { QuartzComponent, QuartzComponentProps } from "./quartz/components/types"
import { simplifySlug } from "./quartz/util/path"

const isHome = (page: QuartzComponentProps) => page.fileData.slug === "index"
const onHome = (component: QuartzComponent) =>
  Component.ConditionalRender({ component, condition: isHome })
const exceptHome = (component: QuartzComponent) =>
  Component.ConditionalRender({ component, condition: (page) => !isHome(page) })

/** Les articles avec simulation prennent toute la largeur, sans colonne de droite. */
const sideColumn = (component: QuartzComponent) =>
  Component.ConditionalRender({
    component,
    condition: (page) => !isHome(page) && !page.fileData.hasSimulation,
  })

/** Le graphe n'a d'intérêt que si la note est reliée à une autre. */
const hasLinks = ({ fileData, allFiles }: QuartzComponentProps) => {
  if (fileData.slug === "index" || fileData.hasSimulation) return false
  const self = simplifySlug(fileData.slug!)
  const slugs = new Set(allFiles.map((f) => simplifySlug(f.slug!)))
  return (
    (fileData.links ?? []).some((l) => l !== self && slugs.has(l)) ||
    allFiles.some((f) => f.slug !== fileData.slug && f.links?.includes(self))
  )
}

// components shared across all pages
export const sharedPageComponents: SharedLayout = {
  head: Component.Head(),
  header: [],
  afterBody: [onHome(Component.HomeIndex()), Component.NoteNav(), Component.Simulation()],
  footer: Component.Footer({
    links: {},
  }),
}

const left = [
  Component.PageTitle(),
  Component.MobileOnly(Component.Spacer()),
  Component.Flex({
    components: [
      {
        Component: Component.Search(),
        grow: true,
      },
      { Component: Component.Darkmode() },
    ],
  }),
  Component.Explorer({
    // « 01 - Core Principles » → « Core Principles », après le tri pour garder l'ordre des numéros
    mapFn: (node) => {
      if (node.isFolder) node.displayName = node.displayName.replace(/^\d+\s*-\s*/, "")
    },
    order: ["filter", "sort", "map"],
  }),
]

// components for pages that display a single page (e.g. a single note)
export const defaultContentPageLayout: PageLayout = {
  beforeBody: [
    onHome(Component.HomeTitle()),
    exceptHome(Component.Breadcrumbs()),
    exceptHome(Component.ArticleTitle()),
    exceptHome(Component.ContentMeta()),
    Component.TagList(),
  ],
  left,
  right: [
    Component.ConditionalRender({ component: Component.Graph(), condition: hasLinks }),
    sideColumn(Component.DesktopOnly(Component.TableOfContents())),
    sideColumn(Component.Backlinks()),
  ],
}

// components for pages that display lists of pages  (e.g. tags or folders)
export const defaultListPageLayout: PageLayout = {
  beforeBody: [
    Component.Breadcrumbs(),
    Component.ArticleTitle(),
    Component.ConditionalRender({
      component: Component.IndexGrid(),
      // toutes les pages de dossier (Finance, Maths, leurs sous-dossiers), pas les tags
      condition: (page) => /^(?!tags\/).+\/index$/.test(page.fileData.slug ?? ""),
    }),
  ],
  left,
  right: [],
}
