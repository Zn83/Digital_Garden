/**
 * Boîte à outils commune aux simulations.
 *
 * Une simulation est un dossier de quartz/static/simulations/ avec un index.js :
 *
 *   export default async function ({ root, params, load }) {
 *     const kit = await load("lib/kit.js")   // toujours passer par load() : il gère la version en cache
 *     …construire l'interface dans root…
 *     return () => { …tout arrêter… }        // appelé quand on quitte la page
 *   }
 */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (k in node) node[k] = v
    else node.setAttribute(k, v)
  }
  node.append(...children)
  return node
}

/** Curseur avec sa valeur affichée ; tint(couleur) le colore, tint(null) lui rend son aspect normal. */
export function slider({ label, min, max, step = 1, value, format = String, onInput }) {
  const output = el("output")
  const input = el("input", { type: "range" })
  Object.assign(input, { min, max, step, value })
  const show = () => {
    output.textContent = format(+input.value)
    input.setAttribute("aria-valuetext", output.textContent)
  }
  input.addEventListener("input", () => {
    show()
    onInput(+input.value)
  })
  show()
  const node = el("label", { className: "sim-slider" }, el("span", {}, label), output, input)
  return {
    node,
    set(v) {
      input.value = v
      show()
    },
    tint: (color) => tint(node, color),
  }
}

const tint = (node, color) =>
  color ? node.style.setProperty("--tint", color) : node.style.removeProperty("--tint")

/** Interrupteur. */
export function toggle(text, checked, onChange) {
  const input = el("input", { type: "checkbox", checked })
  input.setAttribute("role", "switch")
  input.addEventListener("change", () => onChange(input.checked))
  return el("label", { className: "sim-switch" }, input, el("span", {}, text))
}

/** Groupe de boutons dont un seul est actif. */
export function choice({ label, options, value, onChange }) {
  const buttons = options.map(([key, text]) =>
    el("button", { type: "button", onclick: () => set(key, true) }, text),
  )
  const set = (key, notify) => {
    options.forEach(([k], i) => buttons[i].setAttribute("aria-pressed", String(k === key)))
    if (notify) onChange(key)
  }
  set(value)
  const row = el("div", { className: "sim-row" }, ...buttons)
  return { node: el("fieldset", { className: "sim-group" }, el("legend", {}, label), row), set }
}

export const button = (text, onclick) => el("button", { type: "button", onclick }, text)

/** Mesures cliquables ; `set({ clé: texte })` ne touche au DOM que si la valeur change. */
export function readouts(items, onSelect) {
  const cells = {}
  const values = {}
  for (const [key, label] of items) {
    values[key] = el("strong")
    cells[key] = el(
      "button",
      { type: "button", className: "sim-value", onclick: () => onSelect(key) },
      el("span", {}, label),
      values[key],
    )
    cells[key].setAttribute("aria-pressed", "false")
  }
  return {
    node: el("div", { className: "sim-readouts" }, ...Object.values(cells)),
    set(next) {
      for (const [k, v] of Object.entries(next))
        if (values[k].textContent !== v) values[k].textContent = v
    },
    select(key) {
      for (const k in cells) cells[k].setAttribute("aria-pressed", String(k === key))
    },
    tint: (key, color) => cells[key] && tint(cells[key], color),
  }
}

/**
 * Formules en TeX. KaTeX n'est chargé qu'au premier besoin, dans la même version que la feuille de style du site.
 * Renvoie une fonction (élément, tex, grand format) qui ne redessine que si la formule a changé.
 */
let katex
export async function formulas() {
  katex ??= import("https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.mjs").catch((e) => {
    katex = undefined
    throw e
  })
  const { default: k } = await katex
  return (node, tex, displayMode = false) => {
    if (node.dataset.tex === tex) return
    node.dataset.tex = tex
    k.render(tex.replaceAll("°", "^\\circ "), node, {
      displayMode,
      throwOnError: false,
      strict: false,
    })
  }
}

/** Canvas net sur tous les écrans ; onResize(largeur, hauteur) en pixels CSS. */
export function canvas(className, label, onResize) {
  const node = el("canvas", { className, role: "img" })
  node.setAttribute("aria-label", label)
  const ctx = node.getContext("2d")
  const observer = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = node
    if (!w || !h) return
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    node.width = Math.round(w * ratio)
    node.height = Math.round(h * ratio)
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    onResize?.(w, h)
  })
  observer.observe(node)
  return { node, ctx, stop: () => observer.disconnect() }
}

/** Couleurs du thème du site, relues quand on bascule clair / sombre. */
export function theme(root, onChange) {
  const read = () => {
    const css = getComputedStyle(root)
    const v = (name) => css.getPropertyValue(name).trim()
    return {
      dark: document.documentElement.getAttribute("saved-theme") === "dark",
      background: v("--light"),
      text: v("--dark"),
      muted: v("--darkgray"),
      line: v("--gray"),
      font: css.fontFamily,
    }
  }
  const colors = read()
  const update = () => {
    Object.assign(colors, read())
    onChange?.()
  }
  document.addEventListener("themechange", update)
  return { colors, stop: () => document.removeEventListener("themechange", update) }
}

/** Boucle d'animation : s'arrête hors de l'écran, en pause ou onglet caché. */
export function loop(target, frame) {
  let id = 0
  let last = 0
  let visible = false
  let playing = !matchMedia("(prefers-reduced-motion: reduce)").matches
  const tick = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000 || 0.016)
    last = now
    frame(dt)
    id = requestAnimationFrame(tick)
  }
  const update = () => {
    cancelAnimationFrame(id)
    if (visible && playing) {
      last = performance.now()
      id = requestAnimationFrame(tick)
    }
  }
  const observer = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting
    update()
  })
  observer.observe(target)
  return {
    get playing() {
      return playing
    },
    toggle() {
      playing = !playing
      update()
      return playing
    },
    stop() {
      observer.disconnect()
      cancelAnimationFrame(id)
    },
  }
}

/** Texte lisible sur n'importe quel fond. */
export function text(
  ctx,
  string,
  x,
  y,
  { color, halo, font, align = "left", size = 14, weight = 600 },
) {
  ctx.font = `${weight} ${size}px ${font}`
  ctx.textAlign = align
  ctx.textBaseline = "middle"
  ctx.lineJoin = "round"
  ctx.lineWidth = 4
  ctx.strokeStyle = halo
  ctx.strokeText(string, x, y)
  ctx.fillStyle = color
  ctx.fillText(string, x, y)
}

/** Flèche de (x, y) vers (x + dx, y + dy). Rien si elle est trop courte pour être lue. */
export function arrow(ctx, x, y, dx, dy, { color, width = 3, dash = [] }) {
  const length = Math.hypot(dx, dy)
  if (length < 4) return false
  const head = Math.min(6 + width * 2, length * 0.6)
  const ux = dx / length
  const uy = dy / length
  const ex = x + dx
  const ey = y + dy
  ctx.strokeStyle = ctx.fillStyle = color
  ctx.lineWidth = width
  ctx.lineCap = "butt"
  ctx.setLineDash(dash)
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(ex - ux * head * 0.8, ey - uy * head * 0.8)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.beginPath()
  ctx.moveTo(ex, ey)
  ctx.lineTo(ex - ux * head - uy * head * 0.5, ey - uy * head + ux * head * 0.5)
  ctx.lineTo(ex - ux * head + uy * head * 0.5, ey - uy * head - ux * head * 0.5)
  ctx.fill()
  return true
}
