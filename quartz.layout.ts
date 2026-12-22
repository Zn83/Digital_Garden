import { PageLayout, SharedLayout } from "./quartz/cfg"
import * as Component from "./quartz/components"
import { QuartzComponent, QuartzComponentProps } from "./quartz/components/types"

const isHome = (page: QuartzComponentProps) => page.fileData.slug === "index"
const onHome = (component: QuartzComponent) =>
  Component.ConditionalRender({ component, condition: isHome })
const exceptHome = (component: QuartzComponent) =>
  Component.ConditionalRender({ component, condition: (page) => !isHome(page) })

// components shared across all pages
export const sharedPageComponents: SharedLayout = {
  head: Component.Head(),
  header: [],
  afterBody: [onHome(Component.HomeIndex())],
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
    exceptHome(Component.Graph()),
    exceptHome(Component.DesktopOnly(Component.TableOfContents())),
    exceptHome(Component.Backlinks()),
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
