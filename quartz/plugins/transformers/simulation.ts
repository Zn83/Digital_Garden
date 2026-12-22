import { Root } from "mdast"
import { visit } from "unist-util-visit"
import { QuartzTransformerPlugin } from "../types"
import { escapeHTML } from "../../util/escape"

/**
 * Simulations interactives. Dans une note Obsidian :
 *
 *   ```simulation
 *   voilier
 *   vent: 12
 *   cap: 45
 *   ```
 *
 * La première ligne est le nom du dossier dans quartz/static/simulations/, les suivantes ses réglages de départ.
 * Le bloc devient un <div class="simulation"> que scripts/simulation.inline.ts anime dans le navigateur.
 */
export const Simulation: QuartzTransformerPlugin = () => ({
  name: "Simulation",
  markdownPlugins() {
    return [
      () => (tree: Root, file) => {
        visit(tree, "code", (node, index, parent) => {
          if (node.lang !== "simulation" || !parent || index === undefined) return
          const [name = "", ...lines] = node.value
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean)
          if (!/^[a-z0-9-]+$/.test(name)) {
            throw new Error(`Bloc simulation : nom invalide « ${name} » dans ${file.path}`)
          }
          const params = Object.fromEntries(
            lines.map((l) => {
              const [key, ...value] = l.split(":")
              return [key.trim(), value.join(":").trim()]
            }),
          )
          parent.children[index] = {
            type: "html",
            value: `<div class="simulation" data-sim="${name}" data-params="${escapeHTML(JSON.stringify(params))}"></div>`,
          }
          file.data.hasSimulation = true
        })
      },
    ]
  },
})

declare module "vfile" {
  interface DataMap {
    hasSimulation: boolean
  }
}
