import { FullSlug, getFullSlug, joinSegments, pathToRoot } from "../../util/path"

type Mount = (ctx: {
  root: HTMLElement
  params: Record<string, string>
  load: (path: string) => Promise<any>
}) => (() => void) | Promise<() => void>

document.addEventListener("nav", async () => {
  const blocks = [...document.querySelectorAll<HTMLElement>(".center .simulation[data-sim]")]
  if (blocks.length === 0) return

  let gone = false
  const cleanups: (() => void)[] = []
  window.addCleanup(() => {
    gone = true
    cleanups.forEach((fn) => fn())
  })

  // même version que la feuille de style : une publication recharge aussi les simulations
  const css = document.querySelector('link[href*="index.css?v="]')?.getAttribute("href")
  const version = css?.split("?v=")[1] ?? ""
  const base = new URL(
    joinSegments(pathToRoot(getFullSlug(window) as FullSlug), "static/simulations") + "/",
    window.location.href,
  )
  const load = (path: string) => import(new URL(`${path}?v=${version}`, base).href)

  for (const root of blocks) {
    try {
      const mount: Mount = (await load(`${root.dataset.sim}/index.js`)).default
      if (gone) return
      root.replaceChildren()
      const cleanup = await mount({ root, params: JSON.parse(root.dataset.params ?? "{}"), load })
      if (gone) cleanup()
      else cleanups.push(cleanup)
    } catch (e) {
      console.error(e)
      root.textContent = "This simulation could not be loaded. Reload the page to try again."
    }
  }
})
