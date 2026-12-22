/** Voilier vu de dessus : écoulement de l'air et de l'eau, forces et équilibre. */
const TEXT = {
  views: [
    ["ensemble", "Bateau"],
    ["air", "Air sur la voile"],
    ["eau", "Eau sur la dérive"],
  ],
  splits: [
    ["aucune", "Totales"],
    ["bateau", "Avancer / côté"],
    ["flux", "Portance / traînée"],
  ],
}

export default async function ({ root, params, load }) {
  const [kit, P, C, { ThinFoil }, { timeChart }, { createTape }] = await Promise.all([
    load("lib/kit.js"),
    load("voilier/physique.js"),
    load("voilier/calculs.js"),
    load("lib/tourbillons.js"),
    load("lib/graphique.js"),
    load("voilier/parcours.js"),
  ])
  const { DEG, KNOT, BOAT } = P
  const num = (key, fallback) =>
    Number.isFinite(parseFloat(params[key])) ? parseFloat(params[key]) : fallback

  /* ───── État ───── */
  const controls = {
    wind: num("vent", 12) * KNOT,
    twa: num("cap", 45) * DEG,
    keel: num("derive", 100) / 100,
  }
  controls.sheet = "voile" in params ? num("voile", 15) * DEG : P.bestSheet(controls)
  let state = P.steady(controls)
  let f = P.forces(state, controls)
  let view = params.vue ?? "ensemble"
  let split = params.forces ?? "aucune"
  let clock = 0
  let boom = f.boom // position affichée : la bôme pivote, elle ne saute pas

  const sailFoil = new ThinFoil({ lesp: 0.3 })
  const keelFoil = new ThinFoil({ lesp: 0.2 })
  // bord d'attaque de la voile (mât) et de la dérive, dans le repère du bateau
  const MAST = [0.95, 0]
  const KEEL_LE = [0.5, 0]

  /* ───── Champs de vitesse, en m/s, dans le repère du bateau ───── */
  const v2 = [0, 0]
  function airVelocity(x, y, out) {
    const c = BOAT.sailChord
    const cb = Math.cos(boom)
    const sb = Math.sin(boom)
    const rx = (x - MAST[0]) / c
    const ry = (y - MAST[1]) / c
    sailFoil.velocity(-cb * rx - sb * ry, sb * rx - cb * ry, v2)
    out[0] = f.windApp * (-cb * v2[0] + sb * v2[1])
    out[1] = f.windApp * (-sb * v2[0] - cb * v2[1])
  }
  function keelVelocity(x, y, out) {
    const c = BOAT.keelChord
    keelFoil.velocity((KEEL_LE[0] - x) / c, (y - KEEL_LE[1]) / c, v2)
    out[0] = -f.speed * v2[0] * (state.V < 0 ? -1 : 1)
    out[1] = f.speed * v2[1]
  }
  // En surface, la coque écarte l'eau : des sources à l'avant, des puits à l'arrière.
  const halfBeam = (x) => {
    const t = (x + BOAT.length / 2) / BOAT.length // 0 = tableau arrière, 1 = étrave
    if (t < 0 || t > 1) return 0
    return (BOAT.beam / 2) * (0.8 + 0.75 * t) * (1 - Math.pow(t, 2.4))
  }
  const SOURCES = Array.from({ length: 24 }, (_, i) => {
    const x = BOAT.length * ((i + 0.5) / 24 - 0.5)
    const h = BOAT.length / 48
    return [x, (2 * (halfBeam(x - h) - halfBeam(x + h))) / (2 * Math.PI)]
  })
  function surfaceVelocity(x, y, out) {
    let u = -state.V
    let v = state.U
    for (const [sx, m] of SOURCES) {
      const dx = x - sx
      const k = (state.V * m) / (dx * dx + y * y + 0.02)
      u += k * dx
      v += k * y
    }
    out[0] = u
    out[1] = v
  }

  /* ───── Caméra ───── */
  const camera = { x: 0, y: 0, span: 12 }
  let W = 0
  let H = 0
  let scale = 1
  let fx, fy, px, py // axes avant et bâbord à l'écran
  function aim(k) {
    const cb = Math.cos(boom)
    const sb = Math.sin(boom)
    const goal =
      view === "air"
        ? [MAST[0] - 1.9 * cb, -1.9 * sb, 6.2]
        : view === "eau"
          ? [KEEL_LE[0] - 0.6, 0, 2.2]
          : [-0.2, 0, 10.5]
    camera.x += (goal[0] - camera.x) * k
    camera.y += (goal[1] - camera.y) * k
    camera.span += (goal[2] - camera.span) * k
    scale = Math.min(W, H) / camera.span
    const s = Math.sin(controls.twa)
    const c = Math.cos(controls.twa)
    fx = s * scale
    fy = -c * scale
    px = -c * scale
    py = -s * scale
  }
  const sx = (x, y) => W / 2 + (x - camera.x) * fx + (y - camera.y) * px
  const sy = (x, y) => H / 2 + (x - camera.x) * fy + (y - camera.y) * py
  function randomPoint() {
    const u = (Math.random() - 0.5) * (W + 40)
    const v = (Math.random() - 0.5) * (H + 40)
    const s2 = scale * scale
    return [camera.x + (u * fx + v * fy) / s2, camera.y + (u * px + v * py) / s2]
  }

  /* ───── Particules : chacune garde la trace de ses dernières positions ───── */
  const TRAIL = 9
  class Particles {
    constructor(max, velocity) {
      Object.assign(this, { max, velocity, count: 0 })
      this.x = new Float32Array(max * TRAIL)
      this.y = new Float32Array(max * TRAIL)
      this.life = new Float32Array(max)
      this.rate = new Float32Array(max)
      this.head = 0
    }
    spawn(i, scatter) {
      const [x, y] = randomPoint()
      this.x.fill(x, i * TRAIL, (i + 1) * TRAIL)
      this.y.fill(y, i * TRAIL, (i + 1) * TRAIL)
      this.life[i] = (1.2 + Math.random() * 2.2) * (scatter ? Math.random() : 1)
    }
    resize(count) {
      count = Math.min(this.max, Math.round(count))
      for (let i = this.count; i < count; i++) this.spawn(i, true)
      this.count = count
    }
    update(dt, clockDt, reference) {
      const next = (this.head + 1) % TRAIL
      const v = [0, 0]
      for (let i = 0; i < this.count; i++) {
        const a = i * TRAIL + this.head
        const x = this.x[a]
        const y = this.y[a]
        this.velocity(x, y, v)
        const nx = x + v[0] * dt
        const ny = y + v[1] * dt
        this.rate[i] = Math.hypot(v[0], v[1]) / (reference || 1)
        this.x[i * TRAIL + next] = nx
        this.y[i * TRAIL + next] = ny
        this.life[i] -= clockDt
        const ex = sx(nx, ny)
        const ey = sy(nx, ny)
        if (this.life[i] < 0 || ex < -40 || ex > W + 40 || ey < -40 || ey > H + 40) this.spawn(i)
      }
      this.head = next
    }
    /** colors : du plus lent au plus rapide (une seule couleur = pas d'échelle de vitesse). */
    draw(ctx, colors, width, { hidden, gain = 5 } = {}) {
      ctx.lineWidth = width
      ctx.lineCap = "round"
      colors.forEach((color, bucket) => {
        ctx.strokeStyle = color
        ctx.beginPath()
        for (let i = 0; i < this.count; i++) {
          const b =
            colors.length === 1
              ? 0
              : Math.min(4, Math.max(0, Math.round((this.rate[i] - 1) * gain + 2)))
          if (b !== bucket) continue
          const o = i * TRAIL
          const hx = this.x[o + this.head]
          const hy = this.y[o + this.head]
          if (hidden?.(hx, hy)) continue
          ctx.moveTo(sx(hx, hy), sy(hx, hy))
          for (let k = 1; k < TRAIL; k++) {
            const j = o + ((this.head - k + TRAIL) % TRAIL)
            ctx.lineTo(sx(this.x[j], this.y[j]), sy(this.x[j], this.y[j]))
          }
        }
        ctx.stroke()
      })
    }
  }
  const air = new Particles(900, airVelocity)
  const surface = new Particles(700, surfaceVelocity)
  const deep = new Particles(900, keelVelocity)
  function populate() {
    const area = (W * H) / 480000
    air.resize(view === "ensemble" ? 420 * area : view === "air" ? 850 * area : 0)
    surface.resize(view === "ensemble" ? 380 * area : 0)
    deep.resize(view === "eau" ? 800 * area : 0)
  }

  /* ───── Repères fixes : ils montrent que le bateau se déplace, même quand les forces s'annulent ───── */
  const tape = createTape(P, controls)
  tape.launch()
  tape.seek(tape.end) // au chargement, le bateau est déjà lancé
  let here = tape.now()
  /** Vitesse du bateau sur l'eau, en m/s, axes de l'écran. */
  const velocity = () => [
    (state.V * fx - state.U * px) / scale,
    (state.V * fy - state.U * py) / scale,
  ]
  const BUOYS = 7 // écart moyen, en mètres
  function drawMarks(ctx, c) {
    const place = (x, y) => [sx(0, 0) + (x - here.x) * scale, sy(0, 0) + (y - here.y) * scale]
    ctx.fillStyle = c.track
    for (const t of tape.wake()) {
      ctx.beginPath()
      ctx.arc(...place(t.x, t.y), 3, 0, 7)
      ctx.fill()
    }
    const reach = [W, H].map((size) => Math.ceil(size / 2 / scale / BUOYS) + 1)
    const [cx, cy] = [Math.round(here.x / BUOYS), Math.round(here.y / BUOYS)]
    for (let i = cx - reach[0]; i <= cx + reach[0]; i++)
      for (let j = cy - reach[1]; j <= cy + reach[1]; j++) {
        // décalage pseudo-aléatoire, toujours le même pour une bouée donnée
        const h = Math.abs(Math.sin(i * 127.1 + j * 311.7) * 43758.5)
        const [x, y] = place((i + (h % 0.6) - 0.3) * BUOYS, (j + ((h * 7) % 0.6) - 0.3) * BUOYS)
        if (x < -10 || x > W + 10 || y < -10 || y > H + 10) continue
        ctx.beginPath()
        ctx.arc(x, y, 6, 0, 7)
        ctx.fillStyle = c.buoy
        ctx.fill()
        ctx.lineWidth = 2
        ctx.strokeStyle = "#fff"
        ctx.stroke()
      }
  }

  /* ───── Interface ───── */
  const stage = kit.el("div", { className: "sim-stage" })
  const main = kit.canvas(
    "",
    "Voilier vu de dessus, avec l'air autour de la voile, l'eau autour de la coque et les forces",
    (w, h) => {
      const first = W === 0
      W = w
      H = h
      aim(first ? 1 : 0)
      populate()
      draw()
    },
  )
  const badge = kit.el("div", { className: "sim-badge" })
  stage.append(main.node, badge)
  // les étiquettes des forces se cliquent, comme les valeurs affichées dessous
  let hotspots = []
  const spotAt = (e) => {
    const box = main.node.getBoundingClientRect()
    const x = e.clientX - box.left
    const y = e.clientY - box.top
    return hotspots.find((s) => x > s.x - 6 && x < s.x + s.w + 6 && y > s.y - 12 && y < s.y + s.h)
  }
  main.node.addEventListener("pointermove", (e) => {
    main.node.style.cursor = spotAt(e) ? "pointer" : ""
  })
  main.node.addEventListener("click", (e) => {
    const spot = spotAt(e)
    if (spot) select(spot.key)
  })
  const rear = kit.canvas("sim-inset", "Voilier vu de l'arrière, avec sa gîte", () => draw())
  const look = kit.theme(root, () => {
    renderDetail()
    draw()
  })

  /** Un réglage a changé : la suite du parcours est recalculée. En pause, le temps reste arrêté. */
  const settled = () => {
    tape.change()
    showInstant()
    changed()
    renderTimeline()
    refresh()
  }
  /** Se place à l'instant affiché du parcours, avec les réglages de ce moment-là. */
  let shown = null
  function showInstant() {
    here = tape.now()
    state = here.state
    if (here.controls !== shown) {
      shown = here.controls
      Object.assign(controls, shown)
      sliders.twa.set(controls.twa / DEG)
      sliders.sheet.set(Math.round(controls.sheet / DEG))
      sliders.wind.set(Math.round(controls.wind / KNOT))
      sliders.keel.set(controls.keel * 100)
      changed()
    }
    f = P.forces(state, controls)
  }
  /** Image arrêtée : l'écoulement s'adapte d'un coup. */
  function refresh() {
    if (animation?.playing) return
    boom = f.boom
    aim(1)
    for (let i = 0; i < 40; i++) stepFoils()
    for (let i = 0; i < TRAIL; i++) moveParticles(0.016)
    renderDetail()
    draw()
  }
  const deg = (v) => `${Math.round(v)}°`
  const sliders = {
    twa: kit.slider({
      label: "Cap par rapport au vent",
      min: 0,
      max: 180,
      value: controls.twa / DEG,
      format: deg,
      onInput: (v) => ((controls.twa = v * DEG), settled()),
    }),
    sheet: kit.slider({
      label: "Ouverture de la voile",
      min: 2,
      max: 90,
      value: controls.sheet / DEG,
      format: deg,
      onInput: (v) => ((controls.sheet = v * DEG), settled()),
    }),
    wind: kit.slider({
      label: "Vent",
      min: 4,
      max: 25,
      value: controls.wind / KNOT,
      format: (v) => `${v} nœuds`,
      onInput: (v) => ((controls.wind = v * KNOT), settled()),
    }),
    keel: kit.slider({
      label: "Dérive",
      min: 0,
      max: 100,
      step: 5,
      value: controls.keel * 100,
      format: (v) => (v === 0 ? "0 %, relevée" : v === 100 ? "100 %, baissée" : `${v} %`),
      onInput: (v) => ((controls.keel = v / 100), settled()),
    }),
  }
  function apply(next) {
    Object.assign(controls, next)
    if (next.sheet === undefined || next.trim)
      controls.sheet = P.bestSheet(controls) + (next.trim ?? 0) * DEG
    controls.sheet = Math.min(90 * DEG, Math.max(2 * DEG, controls.sheet))
    delete controls.trim
    settled()
  }
  const EXPERIMENTS = [
    ["Au près", { twa: 45 * DEG, keel: 1 }],
    ["Au près, trop choqué", { twa: 45 * DEG, keel: 1, trim: 14 }],
    ["Au près, sans dérive", { twa: 45 * DEG, keel: 0 }],
    ["Face au vent", { twa: 0, keel: 1, sheet: 10 * DEG }],
    ["Vent de travers", { twa: 90 * DEG, keel: 1 }],
    ["Travers, trop bordé", { twa: 90 * DEG, keel: 1, sheet: 8 * DEG }],
    ["Vent arrière", { twa: 170 * DEG, keel: 1 }],
  ]
  const views = kit.choice({
    label: "Regarder",
    options: TEXT.views,
    value: view,
    onChange: (v) => {
      frameView(v)
      refresh()
    },
  })
  function frameView(v) {
    view = v
    aim(1) // cadrage immédiat, pour répartir les particules dans la nouvelle vue
    for (const p of [air, surface, deep]) p.count = 0
    populate()
  }
  const splits = kit.choice({
    label: "Forces",
    options: TEXT.splits,
    value: split,
    onChange: (v) => ((split = v), draw()),
  })
  const values = kit.readouts(
    [
      ["speed", "Vitesse"],
      ["vmg", "Gain contre le vent"],
      ["leeway", "Glissement"],
      ["heel", "Gîte"],
      ["sail", "Voile"],
      ["apparent", "Vent apparent"],
      ["awa", "Angle du vent apparent"],
      ["alpha", "Incidence de la voile"],
      ["air", "Force du vent"],
      ["water", "Force de l'eau"],
    ],
    (key) => select(key),
  )
  const hint = kit.el(
    "p",
    { className: "sim-hint" },
    "Cliquez sur une valeur, ou sur une force dans l'image, pour la repérer sur le bateau et voir son calcul.",
  )

  /* ───── Détail d'un calcul ───── */
  let selected = null
  let colored = true
  let active = new Set() // grandeurs présentes dans la formule affichée
  let write = null // moteur de formules, chargé au premier clic
  const detail = kit.el("section", { className: "sim-detail", hidden: true })
  detail.setAttribute("aria-label", "Détail du calcul")
  const title = kit.el("h3")
  const intro = kit.el("p")
  const literal = kit.el("div", { className: "sim-formulas" })
  const numeric = kit.el("div", { className: "sim-formulas" })
  const terms = kit.el("div", { className: "sim-terms" })
  const note = kit.el("p", { className: "sim-hint" })
  detail.append(
    kit.el(
      "div",
      { className: "sim-detail-head" },
      title,
      kit.toggle("Colorer les valeurs", colored, (on) => {
        colored = on
        renderDetail()
        draw()
      }),
      kit.button("Fermer", () => select(null)),
    ),
    intro,
    kit.el("h4", {}, "La formule"),
    literal,
    kit.el("h4", {}, "Avec les valeurs du moment"),
    numeric,
    note,
    kit.el("h4", {}, "Ce que veut dire chaque symbole"),
    terms,
  )

  const TINTS = {
    //          clair      sombre
    air: ["#b5440a", "#ff9d5c"],
    water: ["#0b6a96", "#5cc3ee"],
    wind: ["#806200", "#f0cf4a"],
    apparent: ["#1c7a3e", "#74d99a"],
    awa: ["#6b3fc4", "#c2a5ff"],
    speed: ["#c2185b", "#ff86a5"],
    twa: ["#007a72", "#43d1c3"],
    leeway: ["#5a6c00", "#bccf4a"],
    heel: ["#9c27a8", "#ea92f2"],
    sheet: ["#7a5230", "#d9b595"],
    alpha: ["#3b4fc0", "#93a8ff"],
    keel: ["#4a6572", "#b3c5cf"],
  }
  const FAMILY = {
    ...{ lift: "air", drag: "air", drive: "air", side: "air", vmg: "alpha", sail: "alpha" },
    ...{ brake: "water", hold: "water", waterLift: "water", waterDrag: "water" },
  }
  const tintOf = (key) => TINTS[FAMILY[key] ?? key]?.[look.colors.dark ? 1 : 0]
  /** Couleur d'une grandeur dans l'interface : seulement si elle figure dans la formule affichée. */
  const highlight = (key) => (selected && colored && active.has(key) ? tintOf(key) : null)

  /* La grandeur mise en valeur sur l'image : un réglage choisi dans le lexique, sinon la valeur cliquée. */
  let pinned = null
  const FORCES = {
    aucune: ["air", "water"],
    bateau: ["air", "water", "drive", "side", "brake", "hold"],
    flux: ["air", "water", "lift", "drag", "waterLift", "waterDrag"],
  }
  const isForce = (key) => FORCES.bateau.includes(key) || FORCES.flux.includes(key)
  const spotlight = () =>
    pinned ?? selected ?? (follow.hidden ? null : axis === "avant" ? "speed" : "leeway")
  /** Passe à la vue et au découpage où la grandeur est visible. */
  function reveal(key) {
    const family = FAMILY[key] ?? key
    const zoom = {
      air: family === "air" || ["alpha", "sail", "sheet"].includes(key),
      eau: family === "water" || key === "keel",
    }
    if (view !== "ensemble" && !zoom[view]) {
      frameView("ensemble")
      views.set(view)
    }
    if (isForce(key) && !FORCES[split].includes(key)) {
      split = FORCES.bateau.includes(key) ? "bateau" : "flux"
      splits.set(split)
    }
  }
  function pin(key) {
    pinned = key === pinned ? null : key
    if (pinned) reveal(pinned)
    renderDetail()
    draw()
  }

  async function select(key) {
    selected = key === selected ? null : key
    pinned = null
    if (selected) reveal(selected)
    draw()
    values.select(selected)
    detail.hidden = !selected
    if (selected && !write) {
      title.textContent = C.QUANTITIES[selected].name
      intro.textContent = "Chargement des formules…"
      try {
        write = await kit.formulas()
      } catch {
        intro.textContent =
          "Les formules n'ont pas pu être chargées. Vérifiez la connexion, puis cliquez de nouveau."
        return
      }
    }
    renderDetail()
    draw()
  }

  /** Réutilise les lignes existantes : seules les formules qui changent sont redessinées. */
  function lines(box, formulas) {
    while (box.children.length > formulas.length) box.lastChild.remove()
    while (box.children.length < formulas.length) box.append(kit.el("div"))
    formulas.forEach((tex, i) => write(box.children[i], tex, true))
  }
  function renderDetail() {
    const uses = new Set()
    if (selected && write) {
      const paint = (key, tex) => {
        uses.add(key)
        return colored ? `\\textcolor{${tintOf(key)}}{${tex}}` : tex
      }
      const d = C.explain(selected, { P, f, state, controls }, paint)
      uses.add(selected)
      title.textContent = d.title
      intro.textContent = d.intro
      lines(literal, d.literal)
      lines(numeric, d.numeric)
      note.textContent = d.note ?? ""
      note.hidden = !d.note
      renderTerms(d.terms)
    }
    active = uses
    // la part d'une force se retrouve dans la valeur totale affichée
    if ([...uses].some((k) => FAMILY[k] === "air")) active.add("air")
    if ([...uses].some((k) => FAMILY[k] === "water")) active.add("water")
    for (const k of Object.keys(C.QUANTITIES)) {
      values.tint(k, highlight(k))
      sliders[k]?.tint(highlight(k))
    }
  }
  function renderTerms(list) {
    const signature = selected + list.map((t) => t.tex).join()
    if (terms.dataset.signature !== signature) {
      terms.dataset.signature = signature
      terms.replaceChildren(
        ...list.map((t) => {
          const cells = [
            kit.el("span", { className: "sim-symbol" }),
            kit.el("span", {}, t.label),
            kit.el("strong"),
          ]
          // une grandeur calculée mène à son propre détail, un réglage se repère sur l'image
          if (!t.key || t.key === selected) return kit.el("div", {}, ...cells)
          const go = () => (t.key in sliders ? pin(t.key) : select(t.key))
          return kit.el("button", { type: "button", onclick: go }, ...cells)
        }),
      )
    }
    list.forEach((t, i) => {
      const row = terms.children[i]
      if (t.key in sliders) row.setAttribute("aria-pressed", String(t.key === pinned))
      write(row.children[0], t.tex)
      if (row.children[2].textContent !== t.value) row.children[2].textContent = t.value
      row.children[2].style.color = (colored && t.key && tintOf(t.key)) || ""
    })
  }

  /* ───── Suivi dans le temps ───── */
  let axis = "avant"
  let pointed = null
  const follow = kit.el("section", { className: "sim-detail sim-follow", hidden: true })
  follow.setAttribute("aria-label", "Forces et vitesse au fil du temps")
  const balance = kit.el("p", { className: "sim-balance" })
  const verdict = kit.el("p")
  const axes = kit.choice({
    label: "Suivre",
    options: [
      ["avant", "Vers l'avant"],
      ["cote", "De côté"],
    ],
    value: axis,
    onChange: (v) => ((axis = v), draw()),
  })
  const chart = kit.canvas("sim-chart", "Courbes des forces et de la vitesse", () => draw())
  let plots = []
  const point = (e) => {
    const box = chart.node.getBoundingClientRect()
    const x = e.clientX - box.left
    const y = e.clientY - box.top
    const p = plots.find((p) => x >= p.left && x <= p.right && y >= p.top && y <= p.bottom)
    pointed = p ? p.t0 + ((x - p.left) / (p.right - p.left)) * p.span : null
    if (!animation.playing) draw()
  }
  chart.node.addEventListener("pointermove", point)
  chart.node.addEventListener("pointerdown", point)
  chart.node.addEventListener("pointerleave", () => {
    pointed = null
    if (!animation.playing) draw()
  })
  // un clic sur les courbes y amène le bateau
  chart.node.addEventListener("click", () => pointed !== null && seek(pointed))
  follow.append(
    kit.el(
      "div",
      { className: "sim-detail-head" },
      kit.el("h3", {}, "Au fil du temps"),
      kit.button("Fermer", () => showCurves(false)),
    ),
    axes.node,
    balance,
    verdict,
    chart.node,
    kit.el(
      "p",
      { className: "sim-hint" },
      "Les bouées rouges sont ancrées : si elles défilent, le bateau avance. Il laisse un point derrière lui à intervalles réguliers. Des points de plus en plus espacés : il accélère. Également espacés : sa vitesse est constante.",
    ),
  )

  /* ───── Timeline : départ, lecture, curseur ───── */
  const ICONS = {
    play: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z"/></svg>',
    pause:
      '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z"/></svg>',
  }
  const start = kit.button("Départ arrêté", () => launch())
  start.className = "sim-start"
  const playButton = kit.button("", () => play(!animation.playing))
  playButton.className = "sim-play"
  const curves = kit.button("Courbes", () => showCurves(follow.hidden))
  const clockText = kit.el("output", { className: "sim-clock" })
  const cursor = kit.el("input", { type: "range", step: 0.1 })
  cursor.setAttribute("aria-label", "Instant affiché")
  const marks = kit.el("div", { className: "sim-marks" })
  marks.setAttribute("aria-hidden", "true")
  const timeline = kit.el(
    "div",
    { className: "sim-timeline" },
    start,
    playButton,
    kit.el("div", { className: "sim-track" }, cursor, marks),
    clockText,
    curves,
  )
  let scrubbing = false
  cursor.addEventListener("pointerdown", () => (scrubbing = true))
  const release = () => (scrubbing = false)
  for (const type of ["pointerup", "pointercancel", "change", "blur"])
    cursor.addEventListener(type, release)
  cursor.addEventListener("input", () => seek(+cursor.value))

  function seek(t) {
    tape.seek(t)
    showInstant()
    boom = f.boom
    aim(1)
    renderTimeline()
    refresh()
  }
  function play(on) {
    if (on !== animation.playing) animation.toggle()
    renderPlay()
  }
  function renderPlay() {
    playButton.innerHTML = ICONS[animation.playing ? "pause" : "play"]
    playButton.setAttribute("aria-label", animation.playing ? "Pause" : "Lecture")
    playButton.title = animation.playing ? "Pause" : "Lecture"
  }
  function showCurves(on) {
    follow.hidden = !on
    curves.setAttribute("aria-pressed", String(on))
    dock()
    // l'image, la timeline et les valeurs tiennent ensemble à l'écran
    if (on && follow.classList.contains("docked"))
      values.node.scrollIntoView({ block: "nearest", behavior: "smooth" })
    draw()
  }
  /**
   * Sur grand écran, les courbes prennent la place de la navigation du site, tant que la simulation est visible.
   * Sinon, elles restent sous l'image.
   */
  let inView = true
  function dock() {
    const room = viewer.getBoundingClientRect().left
    const wide = window.innerWidth > 1000 && room >= 300
    follow.classList.toggle("docked", wide)
    follow.classList.toggle("away", wide && !inView)
    follow.style.setProperty("--room", `${room}px`)
    document.documentElement.classList.toggle("sim-docked", wide && inView && !follow.hidden)
  }
  const roomObserver = new ResizeObserver(() => dock())
  const viewObserver = new IntersectionObserver(
    ([e]) => {
      inView = e.intersectionRatio > 0.3
      dock()
    },
    { threshold: [0.25, 0.35] },
  )
  const seconds = (t) => `${Math.floor(t + 1e-6)}\u00a0s`
  let drawnMarks = ""
  function renderTimeline() {
    const [a, b] = [tape.start, tape.end]
    if (+cursor.min !== a) cursor.min = a
    if (Math.abs(cursor.max - b) > 1e-6) cursor.max = b
    cursor.value = tape.time
    const share = (t) => (t - a) / (b - a)
    timeline.style.setProperty("--played", share(tape.time))
    const label = tape.cruising ? "Vitesse stable" : `${seconds(tape.time - a)} / ${seconds(b - a)}`
    if (clockText.textContent !== label) {
      clockText.textContent = label
      cursor.setAttribute("aria-valuetext", label)
    }
    const signature = [a, b, ...tape.changes].join()
    if (signature === drawnMarks) return
    drawnMarks = signature
    marks.replaceChildren(
      ...tape.changes.map((t) => {
        const mark = kit.el("i")
        mark.style.setProperty("--at", share(t))
        return mark
      }),
    )
  }
  /** Lâche le bateau à l'arrêt, avec les réglages actuels. */
  function launch() {
    if (selected) select(null)
    pinned = null
    frameView("ensemble")
    views.set(view)
    split = "bateau"
    splits.set(split)
    tape.launch()
    seek(0)
    showCurves(true)
    play(true)
  }

  function renderFollow(c) {
    if (follow.hidden) return
    const forward = axis === "avant"
    const [push, hold] = forward ? [f.air[0], -f.water[0]] : [-f.air[1], f.water[1]]
    const rest = push - hold
    const even = Math.abs(rest) < Math.max(4, 0.01 * Math.abs(push))
    const n = (v) => C.number(v)
    const [a, b] = forward ? ["Fait avancer", "Freine"] : ["Pousse de côté", "Retient de côté"]
    const say = (node, string) => {
      if (node.textContent !== string) node.textContent = string
    }
    say(
      balance,
      `${n(push)} N − ${hold < -0.5 ? `(${n(hold)})` : n(hold)} N = ${even ? "0" : n(rest)} N`,
    )
    const v = (forward ? state.V : state.U) / KNOT
    const speed = `${C.number(Math.abs(v), 1)}\u00a0nd`
    const far = `${C.number(here.distance)}\u00a0m parcourus.`
    let sentence
    if (forward) {
      if (even && Math.abs(v) < 0.1) sentence = "Les forces s'annulent et le bateau est immobile."
      else if (even)
        sentence = `Les forces s'annulent : la vitesse ne change plus. Le bateau continue ${v < 0 ? "de reculer" : "d'avancer"} à ${speed}.`
      else if (hold < -10 && v >= 0)
        sentence =
          "La dérive accroche l'eau : elle transforme le glissement en poussée vers l'avant. Le bateau accélère d'un coup."
      else if (rest > 0 === v >= 0 || Math.abs(v) < 0.05)
        sentence = `Il reste une force ${rest > 0 ? "vers l'avant" : "vers l'arrière"} : le bateau accélère.`
      else sentence = "L'eau freine plus que le vent ne pousse : le bateau ralentit."
    } else if (even)
      sentence = `Les forces s'annulent : le glissement ne grandit plus, mais il ne disparaît pas. Le bateau dérive toujours à ${speed}.`
    else if (rest > 0)
      sentence = "Le vent pousse plus que l'eau ne retient : le bateau glisse de plus en plus vite."
    else sentence = "L'eau retient plus que le vent ne pousse : le glissement diminue."
    say(verdict, `${sentence} ${far}`)

    const { ctx, node } = chart
    const [w, h] = [node.clientWidth, node.clientHeight]
    if (!w) return
    ctx.clearRect(0, 0, w, h)
    const stacked = w < 520
    const gap = 24
    const size = stacked ? [w, (h - gap) / 2] : [(w - gap) / 2, h]
    const range = [tape.start, tape.end]
    const rows = tape.series()
    const draws = [
      {
        title: "Forces, en newtons",
        minMax: 100,
        series: [
          { name: a, color: c.wind, at: forward ? 1 : 3 },
          { name: b, color: c.water, at: forward ? 2 : 4 },
        ],
        format: (v) => C.number(v),
      },
      {
        title: forward ? "Vitesse, en nœuds" : "Vitesse de glissement, en nœuds",
        minMax: 1,
        series: [{ color: tintOf(forward ? "speed" : "leeway"), at: forward ? 5 : 6 }],
        format: (v, precise) => C.number(v, precise || v % 1 ? 1 : 0),
      },
    ]
    plots = draws.map((d, i) => {
      const box = {
        x: stacked ? 0 : i * (size[0] + gap),
        y: stacked ? i * (size[1] + gap) : 0,
        w: size[0],
        h: size[1],
      }
      const area = timeChart(ctx, {
        ...{ box, rows, range, now: tape.time, hover: pointed, colors: look.colors },
        ...d,
      })
      return { ...area, top: box.y, bottom: box.y + box.h, t0: range[0], span: range[1] - range[0] }
    })
  }

  /* ───── Aide au réglage ───── */
  const help = kit.el("div", { className: "sim-help", hidden: true })
  const helpButton = kit.button("?", () => {
    help.hidden = !help.hidden
    helpButton.setAttribute("aria-expanded", String(!help.hidden))
    renderHelp()
  })
  helpButton.className = "sim-round"
  helpButton.setAttribute("aria-label", "Comment bien régler dans cette configuration ?")
  helpButton.setAttribute("aria-expanded", "false")
  let helpTimer
  function renderHelp() {
    if (help.hidden) return
    const { title, tips } = C.advise({ P, controls })
    help.replaceChildren(
      kit.el("strong", {}, title),
      ...tips.map(([name, text]) => kit.el("p", {}, kit.el("strong", {}, `${name} : `), text)),
    )
  }
  /** À appeler quand un réglage change. */
  function changed() {
    badge.textContent = P.pointOfSail(controls.twa)
    clearTimeout(helpTimer)
    if (!help.hidden) helpTimer = setTimeout(renderHelp, 200)
  }

  const viewer = kit.el("div", { className: "sim-view" }, stage, timeline)
  const left = kit.el("div", { className: "sim-left" }, viewer, follow, values.node, hint, detail)
  const panel = kit.el(
    "div",
    { className: "sim-panel" },
    views.node,
    splits.node,
    sliders.twa.node,
    sliders.sheet.node,
    kit.el(
      "div",
      { className: "sim-row" },
      kit.button("Régler au mieux", () => apply({})),
      helpButton,
    ),
    help,
    sliders.wind.node,
    sliders.keel.node,
    rear.node,
  )
  const experiments = kit.el(
    "fieldset",
    { className: "sim-group sim-experiments" },
    kit.el("legend", {}, "Expériences"),
    kit.el(
      "div",
      { className: "sim-row" },
      ...EXPERIMENTS.map(([label, next]) =>
        kit.button(label, () => {
          apply({ wind: 12 * KNOT, ...next })
          play(true)
        }),
      ),
    ),
  )
  left.append(experiments)
  root.append(kit.el("div", { className: "sim-layout" }, left, panel))

  /* ───── Évolution ───── */
  function stepFoils() {
    const flap = (1 - f.sailFill) * 0.05 * Math.sin(clock * 11)
    sailFoil.camber = 0.09 * f.sailFill + flap
    sailFoil.alpha = f.awa - boom
    keelFoil.alpha = f.leeway
    if (view !== "eau") sailFoil.step()
    if (view === "eau") keelFoil.step()
  }
  const TICK = 1 / 60
  let pending = 0
  let airTime = 0
  function moveParticles(dt) {
    // ralenti, pour que l'œil suive
    const slow = { ensemble: 0.55, air: 0.3, eau: 0.22 }[view]
    const t = dt * slow
    const chordTime =
      view === "eau" ? BOAT.keelChord / Math.max(f.speed, 0.2) : BOAT.sailChord / f.windApp
    airTime = Math.min(airTime + t / chordTime, sailFoil.dt * 4)
    while (airTime > sailFoil.dt) {
      stepFoils()
      airTime -= sailFoil.dt
    }
    air.update(t, dt, f.windApp)
    surface.update(t, dt, f.speed)
    deep.update(t, dt, f.speed)
  }
  function frame(dt) {
    clock += dt
    // le temps du bateau passe 2 fois plus vite qu'en vrai
    if (!scrubbing) tape.advance(dt * 2)
    showInstant()
    renderTimeline()
    const k = 1 - Math.exp(-dt * 7)
    boom += (f.boom - boom) * k
    aim(k)
    // pas réguliers : les traînées gardent la même longueur quelle que soit la fréquence de l'écran
    pending = Math.min(pending + dt, 0.05)
    while (pending >= TICK) {
      moveParticles(TICK)
      pending -= TICK
    }
    draw()
  }

  /* ───── Dessin ───── */
  const trace = (ctx, points, close) => {
    ctx.beginPath()
    points.forEach(([x, y], i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, sx(x, y), sy(x, y)))
    if (close) ctx.closePath()
  }
  const HULL = []
  for (let i = 0; i <= 40; i++)
    HULL.push([BOAT.length * (i / 40 - 0.5), halfBeam(BOAT.length * (i / 40 - 0.5))])
  for (let i = 40; i >= 0; i--) HULL.push([HULL[i][0], -HULL[i][1]])

  const palette = () =>
    look.colors.dark
      ? {
          wind: "#ff9d5c",
          water: "#5cc3ee",
          hull: "#2b353c",
          hullLine: "#8a9aa5",
          sail: "#f4f1ea",
          track: "#cfe3ec",
          buoy: "#e5484d",
          air: "rgba(235,238,240,0.5)",
          sea: "rgba(82,164,205,0.55)",
          speed: ["#3f62c9", "#5f93d6", "#9db4bd", "#f0b35a", "#ff7a3d"],
        }
      : {
          wind: "#c24a0a",
          water: "#0b6a96",
          hull: "#fdfdfc",
          hullLine: "#5d6d78",
          sail: "#23292e",
          track: "#4c7f98",
          buoy: "#d3353b",
          air: "rgba(60,72,80,0.42)",
          sea: "rgba(40,125,165,0.45)",
          speed: ["#2847a8", "#4f7fc4", "#8a9ca5", "#cf8420", "#c93d08"],
        }

  /** Une même échelle pour toutes les forces d'une image : on peut comparer leurs longueurs. */
  function forceScale() {
    const biggest = Math.max(Math.hypot(...f.air), Math.hypot(...f.water), 1)
    return (0.36 * Math.min(W, H) * (1 - Math.exp(-biggest / 550))) / biggest
  }
  const newtons = (v) => `${C.number(Math.hypot(...v))} N`

  /** La force choisie ressort, les autres s'effacent ; idem quand on montre un angle. */
  function emphasis(key) {
    const spot = spotlight()
    if (!spot || ["speed", "leeway"].includes(spot)) return { alpha: 1, extra: 0 }
    if (isForce(spot) && !FORCES[split].includes(spot)) return { alpha: 1, extra: 0 }
    return key === spot ? { alpha: 1, extra: 2.5 } : { alpha: 0.25, extra: 0 }
  }

  function drawForce(ctx, at, total, flow, names, color, c) {
    const k = forceScale() / scale
    const ox = sx(...at)
    const oy = sy(...at)
    const toScreen = ([x, y]) => [(x * fx + y * px) * k, (x * fy + y * py) * k]
    const labels = []
    const add = (vector, name, options) => {
      const [dx, dy] = toScreen(vector)
      const { alpha, extra } = emphasis(options.key)
      ctx.globalAlpha = alpha
      const drawn = kit.arrow(ctx, ox, oy, dx, dy, {
        color,
        ...options,
        width: options.width + extra,
      })
      ctx.globalAlpha = 1
      if (!drawn) return
      const l = Math.hypot(dx, dy)
      if (l > 16)
        labels.push({
          x: ox + dx + (dx / l) * 12,
          y: oy + dy + (dy / l) * 14,
          dx: dx / l,
          name,
          vector,
          key: options.key,
          alpha,
        })
    }
    if (split !== "aucune") {
      let a, b
      if (split === "bateau") {
        a = [total[0], 0]
        b = [0, total[1]]
      } else {
        const l = Math.hypot(...flow) || 1
        const u = [flow[0] / l, flow[1] / l]
        const d = total[0] * u[0] + total[1] * u[1]
        b = [d * u[0], d * u[1]]
        a = [total[0] - b[0], total[1] - b[1]]
      }
      // parallélogramme de décomposition
      const [tx, ty] = toScreen(total)
      ctx.strokeStyle = color
      ctx.lineWidth = 1
      ctx.setLineDash([3, 4])
      for (const v of [a, b]) {
        const [dx, dy] = toScreen(v)
        ctx.beginPath()
        ctx.moveTo(ox + dx, oy + dy)
        ctx.lineTo(ox + tx, oy + ty)
        ctx.stroke()
      }
      ctx.setLineDash([])
      add(a, names[split][0], { width: 2, key: names.keys[split][0] })
      add(b, names[split][1], { width: 2, key: names.keys[split][1] })
    }
    add(total, split === "aucune" ? names.total : "", { width: 4.5, key: names.keys.total })
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(ox, oy, 4, 0, 7)
    ctx.fill()
    return labels.filter((l) => l.name).map((l) => ({ ...l, color }))
  }

  function drawLabels(ctx, labels, reserved) {
    const { background, font } = look.colors
    // places réservées : l'allure en haut à droite, le triangle des vents en haut à gauche
    const placed = [{ x: W - 140, y: 20, w: 140, fixed: true }]
    if (view === "ensemble")
      for (const y of [20, 58, 96]) placed.push({ x: 0, y, w: W < 480 ? 112 : 150, fixed: true })
    placed.push(...reserved)
    hotspots = []
    for (const l of labels) {
      const lines = [l.name, newtons(l.vector)]
      ctx.font = `600 14px ${font}`
      const w = Math.max(...lines.map((s) => ctx.measureText(s).width))
      let x = l.dx > 0.3 ? l.x : l.dx < -0.3 ? l.x - w : l.x - w / 2
      let y = l.y
      x = Math.min(W - w - 8, Math.max(8, x))
      y = Math.min(H - 28, Math.max(18, y))
      // deux étiquettes ne se recouvrent pas
      for (let tries = 0; tries < 6; tries++) {
        const hit = placed.find(
          (p) => x < p.x + p.w + 6 && x + w + 6 > p.x && Math.abs(y - p.y) < 38,
        )
        if (!hit) break
        y = hit.y + (y >= hit.y || hit.fixed ? 38 : -38)
      }
      placed.push({ x, y, w })
      hotspots.push({ x, y, w, h: 28, key: l.key })
      ctx.globalAlpha = l.alpha
      lines.forEach((s, i) =>
        kit.text(ctx, s, x, y + i * 17, {
          color: l.color,
          halo: background,
          font,
          weight: i ? 400 : 600,
        }),
      )
      ctx.globalAlpha = 1
    }
  }

  function drawWinds(ctx, c) {
    // triangle des vents : vent réel + vent de la vitesse = vent apparent
    const { font, background, text, muted } = look.colors
    const unit = W < 480 ? 5 : 8 // pixels par m/s
    const dir = (x, y) => [((x * fx + y * px) / scale) * unit, ((x * fy + y * py) / scale) * unit]
    const t = [0, controls.wind * unit]
    const boat = dir(-state.V, state.U)
    const ax = W < 480 ? 58 : 84
    const ay = 34
    kit.arrow(ctx, ax, ay, ...t, { color: highlight("wind") ?? muted, width: 2 })
    kit.arrow(ctx, ax + t[0], ay + t[1], ...boat, { color: highlight("speed") ?? c.sea, width: 2 })
    kit.arrow(ctx, ax, ay, t[0] + boat[0], t[1] + boat[1], {
      color: highlight("apparent") ?? text,
      width: 3,
    })
    const label = (s, x, y, color, align) =>
      kit.text(ctx, s, x, y, { color, halo: background, font, size: 13, align })
    label("vent réel", 12, 16, highlight("wind") ?? muted)
    const x = Math.max(12, ax + boat[0] - 40)
    const y = ay + t[1] + Math.max(0, boat[1]) + 18
    label("vent apparent", x, y, highlight("apparent") ?? text)
    hotspots.push({ x, y, w: 90, h: 12, key: "apparent" })
  }

  /** Profil symétrique de la dérive, vu de dessus. */
  function keelShape() {
    const half = (t) =>
      0.62 *
      (0.2969 * Math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t ** 3 - 0.1036 * t ** 4)
    const pts = []
    for (let i = 0; i <= 20; i++)
      pts.push([KEEL_LE[0] - BOAT.keelChord * (i / 20), half(i / 20) * BOAT.keelChord])
    return [...pts, ...pts.map(([x, y]) => [x, -y]).reverse()]
  }
  /** Ligne de la voile, qui bat quand elle faseye. */
  function sailShape() {
    const cb = Math.cos(boom)
    const sb = Math.sin(boom)
    const pts = []
    for (let i = 0; i <= 24; i++) {
      const t = i / 24
      const n = sailFoil.line(t) + (1 - f.sailFill) * 0.03 * Math.sin(t * 13 - clock * 16) * t
      pts.push([
        MAST[0] + BOAT.sailChord * (-cb * t + sb * n),
        MAST[1] + BOAT.sailChord * (-sb * t - cb * n),
      ])
    }
    return pts
  }

  function draw() {
    if (!W) return
    const { ctx } = main
    const c = palette()
    ctx.clearRect(0, 0, W, H)
    const inHull = (x, y) => Math.abs(y) < halfBeam(x) * 0.97

    if (view === "ensemble") {
      surface.draw(ctx, [c.sea], 1.6, { hidden: inHull })
      drawMarks(ctx, c)
    }
    if (view === "eau") deep.draw(ctx, c.speed, 1.7, { gain: 16 })

    trace(ctx, HULL, true)
    if (view !== "eau") {
      ctx.fillStyle = c.hull
      ctx.globalAlpha = view === "air" ? 0.55 : 1
      ctx.fill()
      ctx.globalAlpha = 1
    }
    ctx.strokeStyle = c.hullLine
    ctx.lineWidth = 1.5
    ctx.setLineDash(view === "eau" ? [6, 5] : [])
    ctx.stroke()
    ctx.setLineDash([])

    // dérive : profil symétrique, visible à travers la coque
    if (controls.keel > 0 || view === "eau") {
      trace(ctx, keelShape(), true)
      ctx.fillStyle = c.water
      ctx.globalAlpha = view === "eau" ? (controls.keel > 0 ? 1 : 0.25) : 0.25 + 0.5 * controls.keel
      ctx.fill()
      ctx.globalAlpha = 1
    }

    if (view === "ensemble") air.draw(ctx, [c.air], 1.3)
    if (view === "air") air.draw(ctx, c.speed, 1.6)

    // voile, bombée du côté sous le vent
    if (view !== "eau") {
      trace(ctx, sailShape())
      ctx.strokeStyle = c.sail
      ctx.lineWidth = view === "air" ? 5 : 4
      ctx.lineCap = "round"
      ctx.stroke()
      ctx.fillStyle = c.sail
      ctx.beginPath()
      ctx.arc(sx(...MAST), sy(...MAST), view === "air" ? 6 : 4.5, 0, 7)
      ctx.fill()
    }

    // forces
    const labels = []
    const ce = [
      MAST[0] + BOAT.sailChord * (-Math.cos(boom) * 0.4 + Math.sin(boom) * 0.08),
      MAST[1] + BOAT.sailChord * (-Math.sin(boom) * 0.4 - Math.cos(boom) * 0.08),
    ]
    if (view !== "eau")
      labels.push(
        ...drawForce(
          ctx,
          ce,
          f.air,
          [-Math.cos(f.awa), -Math.sin(f.awa)],
          {
            total: "Force du vent",
            bateau: [f.air[0] < 0 ? "Fait reculer" : "Fait avancer", "Pousse de côté"],
            flux: ["Portance", "Traînée"],
            keys: { total: "air", bateau: ["drive", "side"], flux: ["lift", "drag"] },
          },
          c.wind,
          c,
        ),
      )
    if (view !== "air")
      labels.push(
        ...drawForce(
          ctx,
          [KEEL_LE[0] - 0.35 * BOAT.keelChord, 0],
          f.water,
          [-state.V, state.U],
          {
            total: "Force de l'eau",
            bateau: [
              f.water[0] > 0 && state.V >= 0 ? "Pousse vers l'avant" : "Freine",
              "Retient de côté",
            ],
            flux: ["Portance (dérive)", "Traînée"],
            keys: {
              total: "water",
              bateau: ["brake", "hold"],
              flux: ["waterLift", "waterDrag"],
            },
          },
          c.water,
          c,
        ),
      )
    drawLabels(ctx, labels, drawSpotlight(ctx, c))
    if (view === "ensemble") drawWinds(ctx, c)
    else drawSpeedLegend(ctx, c)
    drawRear(c)
    renderFollow(c)
    showValues()
  }

  /** Montre sur l'image la grandeur choisie. Renvoie la place prise par ses étiquettes. */
  function drawSpotlight(ctx, c) {
    const spot = spotlight()
    if (!spot || isForce(spot)) return []
    const color = tintOf(spot)
    const { background, font } = look.colors
    const reserved = []
    const at = ([x, y], r, angle) => [x + r * Math.cos(angle), y + r * Math.sin(angle)]
    const label = (string, x, y) => {
      ctx.font = `600 15px ${font}`
      const w = ctx.measureText(string).width
      x = Math.min(W - w - 8, Math.max(8, x - w / 2))
      y = Math.min(H - 14, Math.max(14, y))
      kit.text(ctx, string, x, y, { color, halo: background, font, size: 15 })
      reserved.push({ x, y, w })
    }
    const stroke = (points, width, dash = []) => {
      trace(ctx, points)
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.setLineDash(dash)
      ctx.stroke()
      ctx.setLineDash([])
    }
    /** Angle entre deux directions, vu depuis un point du bateau (angles comptés depuis l'étrave). */
    const angle = (origin, r, from, to, string) => {
      stroke([origin, at(origin, r * 1.15, from)], 1.5, [5, 5])
      stroke([origin, at(origin, r * 1.15, to)], 1.5, [5, 5])
      const arc = []
      for (let i = 0; i <= 32; i++) arc.push(at(origin, r, from + ((to - from) * i) / 32))
      // secteur plein, pour que l'angle se voie d'un coup d'œil
      trace(ctx, [origin, ...arc], true)
      ctx.fillStyle = color
      ctx.globalAlpha = 0.16
      ctx.fill()
      ctx.globalAlpha = 1
      stroke(arc, 3)
      const p = at(origin, r + (30 + string.length * 2) / scale, (from + to) / 2)
      label(string, sx(...p), sy(...p))
    }
    const incoming = (from, string) => {
      const [a, b] = [at(MAST, 3.6, from), at(MAST, 0.5, from)]
      const [x, y] = [sx(...a), sy(...a)]
      kit.arrow(ctx, x, y, sx(...b) - x, sy(...b) - y, { color, width: 6 })
      label(string, x, y - 16)
    }
    const degrees = (v) => `${Math.round(v / DEG)}°`
    const knots = (v) => `${C.number(v / KNOT, 1)} nd`
    // la flèche de vitesse part de l'étrave (de l'arrière si le bateau recule)
    const motion = () => {
      const bow = [((state.V < -0.05 ? -1 : 1) * BOAT.length) / 2, 0]
      const k = (0.2 * Math.min(W, H)) / (8 * KNOT)
      const [vx, vy] = velocity()
      return { x: sx(...bow), y: sy(...bow), dx: vx * k, dy: vy * k, k }
    }
    const route = Math.atan2(-state.U, state.V)

    if (spot === "speed") {
      const m = motion()
      kit.arrow(ctx, m.x, m.y, m.dx, m.dy, { color, width: 6 })
      const l = Math.hypot(m.dx, m.dy) || 1
      label(`Vitesse ${knots(state.V)}`, m.x + m.dx * (1 + 20 / l), m.y + m.dy + (m.dy / l) * 18)
    }
    if (spot === "vmg") {
      // projection de la vitesse sur l'axe du vent, vertical à l'écran
      const m = motion()
      const k = 1.6
      const speed = tintOf("speed")
      kit.arrow(ctx, m.x, m.y, m.dx * k, m.dy * k, { color: speed, width: 3 })
      ctx.setLineDash([4, 4])
      ctx.strokeStyle = color
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(m.x + m.dx * k, m.y + m.dy * k)
      ctx.lineTo(m.x, m.y + m.dy * k)
      ctx.stroke()
      ctx.setLineDash([])
      kit.arrow(ctx, m.x, m.y, 0, m.dy * k, { color, width: 6 })
      label(`Gain ${knots(f.vmg)}`, m.x - 58, m.y + m.dy * k * 0.6)
    }
    if (spot === "leeway") {
      const back = state.V < 0 ? Math.PI : 0
      angle(
        [0, 0],
        4.1,
        back,
        back ? route + (route < 0 ? 2 * Math.PI : 0) : route,
        `Glissement ${degrees(f.leeway)}`,
      )
    }
    if (spot === "twa") angle([0, 0], 3.7, 0, controls.twa, `Cap ${degrees(controls.twa)}`)
    if (spot === "awa") {
      angle(MAST, 2.4, 0, f.awa, degrees(f.awa))
      incoming(f.awa, "Vent apparent")
    }
    if (spot === "alpha") {
      stroke([at(MAST, 2.4, f.awa), MAST], 1.5, [5, 5])
      angle(MAST, 3, Math.PI + f.awa, Math.PI + boom, `Incidence ${degrees(f.alpha)}`)
    }
    if (spot === "sheet") angle(MAST, 3, Math.PI, Math.PI + boom, `Ouverture ${degrees(boom)}`)
    if (spot === "apparent") incoming(f.awa, `Vent apparent ${knots(f.windApp)}`)
    if (spot === "wind") incoming(controls.twa, `Vent réel ${knots(controls.wind)}`)
    if (spot === "sail") {
      stroke(sailShape(), 8)
      const p = at(MAST, BOAT.sailChord + 0.5, Math.PI + boom)
      label(`Voile ${C.sailState(f, DEG)}`, sx(...p), sy(...p))
    }
    if (spot === "keel") {
      stroke(keelShape(), 3.5)
      const p = [KEEL_LE[0] - BOAT.keelChord / 2, 0]
      label(`Dérive ${Math.round(controls.keel * 100)} %`, sx(...p), sy(...p) - 28)
    }
    if (spot === "heel") {
      const w = Math.min(230, W * 0.5)
      const h = w * 0.72
      const [x, y] = [W - w - 10, H - h - 10]
      ctx.save()
      ctx.translate(x, y)
      ctx.beginPath()
      ctx.roundRect(0, 0, w, h, 8)
      ctx.fillStyle = background
      ctx.fill()
      ctx.strokeStyle = color
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.clip()
      paintRear(ctx, w, h, c)
      ctx.restore()
      for (let row = y; row < H; row += 30) reserved.push({ x, y: row, w })
    }
    return reserved
  }

  function drawSpeedLegend(ctx, c) {
    const { font, background, muted } = look.colors
    const y = 20
    kit.text(ctx, "lent", 14, y, { color: muted, halo: background, font, size: 13 })
    c.speed.forEach((color, i) => {
      ctx.fillStyle = color
      ctx.fillRect(44 + i * 18, y - 4, 18, 8)
    })
    kit.text(ctx, "rapide", 142, y, { color: muted, halo: background, font, size: 13 })
  }

  function drawRear(c) {
    const { ctx, node } = rear
    const w = node.clientWidth
    const h = node.clientHeight
    if (!w) return
    ctx.clearRect(0, 0, w, h)
    paintRear(ctx, w, h, c)
    kit.text(ctx, "Vue de l'arrière", 0, 10, {
      color: look.colors.muted,
      halo: look.colors.background,
      font: look.colors.font,
      size: 14,
      weight: 400,
    })
  }
  function paintRear(ctx, w, h, c) {
    const { font, background, line } = look.colors
    const m = h / 7.6 // pixels par mètre
    const cx = w / 2
    const cy = h * 0.76
    ctx.strokeStyle = c.water
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(8, cy)
    ctx.lineTo(w - 8, cy)
    ctx.stroke()
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(state.phi)
    ctx.strokeStyle = c.water
    ctx.lineWidth = 4
    if (controls.keel > 0) {
      ctx.beginPath()
      ctx.moveTo(0, 0.2 * m)
      ctx.lineTo(0, (0.2 + 1.1 * controls.keel) * m)
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.moveTo(-1.05 * m, -0.45 * m)
    ctx.quadraticCurveTo(-0.9 * m, 0.3 * m, 0, 0.32 * m)
    ctx.quadraticCurveTo(0.9 * m, 0.3 * m, 1.05 * m, -0.45 * m)
    ctx.closePath()
    ctx.fillStyle = c.hull
    ctx.fill()
    ctx.strokeStyle = c.hullLine
    ctx.lineWidth = 1.5
    ctx.stroke()
    // voile vue par la tranche : elle s'ouvre avec la bôme
    const open = Math.sin(boom) * 1.6 * m
    ctx.beginPath()
    ctx.moveTo(0, -5.4 * m)
    ctx.quadraticCurveTo(open * 0.9 + 0.35 * m, -2.6 * m, open, -0.95 * m)
    ctx.lineTo(0, -0.95 * m)
    ctx.closePath()
    ctx.fillStyle = line
    ctx.globalAlpha = 0.35
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.strokeStyle = c.sail
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.moveTo(0, -0.45 * m)
    ctx.lineTo(0, -5.4 * m)
    ctx.stroke()
    ctx.restore()
    // couple de forces latérales : l'une en haut, l'autre en bas
    const k =
      (0.3 * w * (1 - Math.exp(-Math.abs(f.air[1]) / 550))) / Math.max(1, Math.abs(f.air[1]))
    const at = (d) => [cx - Math.sin(state.phi) * d * m, cy + Math.cos(state.phi) * d * m]
    kit.arrow(ctx, ...at(-2.6), -f.air[1] * k, 0, { color: c.wind, width: 3.5 })
    kit.arrow(ctx, ...at(0.7), -f.water[1] * k, 0, { color: c.water, width: 3.5 })
    if (spotlight() !== "heel") return
    // angle entre la verticale et le mât
    const color = tintOf("heel")
    const r = 4.3 * m
    ctx.strokeStyle = ctx.fillStyle = color
    ctx.lineWidth = 1.5
    ctx.setLineDash([4, 4])
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx, cy - 5.4 * m)
    ctx.stroke()
    ctx.setLineDash([])
    const arc = [cx, cy, r, -Math.PI / 2, -Math.PI / 2 + state.phi, state.phi < 0]
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.arc(...arc)
    ctx.globalAlpha = 0.2
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(...arc)
    ctx.stroke()
    const degrees = `Gîte ${Math.round(Math.abs(state.phi) / DEG)}°`
    kit.text(ctx, degrees, cx - 8, cy - 4.6 * m, {
      ...{ color, halo: background, font, size: 14, align: "right" },
    })
  }

  let lastShown = -1
  function showValues() {
    if (animation?.playing && clock - lastShown < 0.15) return
    lastShown = clock
    const one = (v) => (Math.abs(v) < 0.05 ? 0 : v).toFixed(1).replace(".", ",").replace("-", "−")
    values.set({
      speed: `${one(state.V / KNOT)} nd`,
      vmg: `${one(f.vmg / KNOT)} nd`,
      leeway: `${Math.round(f.leeway / DEG)}°`,
      heel: `${Math.round(Math.abs(state.phi) / DEG)}°`,
      sail: C.sailState(f, DEG),
      apparent: `${one(f.windApp / KNOT)} nd`,
      awa: `${Math.round(f.awa / DEG)}°`,
      alpha: `${Math.round(f.alpha / DEG)}°`,
      air: `${C.number(Math.hypot(...f.air))} N`,
      water: `${C.number(Math.hypot(...f.water))} N`,
    })
    if (selected) renderDetail()
  }

  let animation
  for (let i = 0; i < 160; i++) {
    sailFoil.camber = 0.09 * f.sailFill
    sailFoil.alpha = f.alpha
    keelFoil.alpha = f.leeway
    sailFoil.step()
    keelFoil.step()
  }
  animation = kit.loop(stage, frame)
  roomObserver.observe(document.body)
  viewObserver.observe(viewer)
  showInstant()
  renderTimeline()
  renderPlay()
  curves.setAttribute("aria-pressed", "false")

  return () => {
    animation.stop()
    roomObserver.disconnect()
    viewObserver.disconnect()
    document.documentElement.classList.remove("sim-docked")
    main.stop()
    rear.stop()
    chart.stop()
    look.stop()
  }
}
