import { QuartzComponent, QuartzComponentConstructor } from "./types"
// @ts-ignore
import script from "./scripts/simulation.inline"
import style from "./styles/simulation.scss"

/** N'affiche rien : apporte le script et le style des blocs ```simulation (voir plugins/transformers/simulation.ts). */
export default (() => {
  const Simulation: QuartzComponent = () => null
  Simulation.afterDOMLoaded = script
  Simulation.css = style
  return Simulation
}) satisfies QuartzComponentConstructor
