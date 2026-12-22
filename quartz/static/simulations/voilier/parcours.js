/**
 * Le parcours du bateau, calculé d'avance : le modèle étant prévisible, on peut s'y déplacer comme dans une vidéo.
 * À chaque réglage, la suite est recalculée à partir de l'instant affiché.
 */
const STEP = 0.1 // secondes entre deux instants
const DOT = 8 // un point de sillage tous les 8 instants
const LONGEST = 1200 // instants gardés
const DRIFT = 0.275 // l'eau défile au ralenti : mètres dessinés par mètre parcouru

export function createTape(P, controls) {
  let rows = [] // { V, U, phi, x, y, distance, controls, values }
  let first = 0 // numéro du premier instant gardé
  let time = 0
  let cruise = null // après la fin : le bateau continue à vitesse constante
  let changes = [] // instants où un réglage a changé

  const last = () => first + rows.length - 1
  const index = () => Math.min(rows.length - 1, Math.max(0, Math.floor(time / STEP + 1e-6) - first))

  function row(state, place, c) {
    const f = P.forces(state, c)
    return {
      ...state,
      ...place,
      controls: c,
      values: [f.air[0], -f.water[0], -f.air[1], f.water[1], state.V / P.KNOT, state.U / P.KNOT],
    }
  }
  /** Position après dt secondes. Axes de l'écran : le vent vient du haut. */
  function move({ x, y, distance }, { V, U }, { twa }, dt) {
    const [s, c] = [Math.sin(twa), Math.cos(twa)]
    return {
      x: x + (V * s + U * c) * dt * DRIFT,
      y: y + (U * s - V * c) * dt * DRIFT,
      distance: distance + Math.hypot(V, U) * dt,
    }
  }
  /** Calcule la suite, jusqu'à l'équilibre, entre `least` et 60 secondes. */
  function extend(c, least) {
    const from = rows.at(-1)
    const state = { V: from.V, U: from.U, phi: from.phi }
    let place = from
    let calm = 0
    for (let i = 1; i <= 60 / STEP; i++) {
      const before = { ...state }
      P.step(state, c, STEP)
      place = move(place, state, c, STEP)
      rows.push(row({ ...state }, place, c))
      const still = ["V", "U", "phi"].every((k) => Math.abs(state[k] - before[k]) < 2e-4)
      calm = still ? calm + 1 : 0
      if (i * STEP >= least - 1e-6 && calm > 10) break
    }
    // on oublie le plus ancien, par paquets, pour que les points du sillage ne sautent pas
    const extra = Math.ceil(Math.max(0, rows.length - LONGEST) / DOT) * DOT
    rows.splice(0, extra)
    first += extra
    changes = []
    rows.forEach((r, i) => {
      const t = (first + i) * STEP
      if (i && r.controls !== rows[i - 1].controls && !(t - changes.at(-1) < 1)) changes.push(t)
    })
  }

  const tape = {
    get time() {
      return time
    },
    get start() {
      return first * STEP
    },
    get end() {
      return last() * STEP
    },
    get cruising() {
      return cruise !== null
    },
    get changes() {
      return changes
    },
    /** Repart de zéro, bateau immobile. */
    launch() {
      const c = { ...controls }
      rows = [row({ V: 0, U: 0, phi: 0 }, { x: 0, y: 0, distance: 0 }, c)]
      first = time = 0
      cruise = null
      extend(c, 30)
    },
    /** Un réglage a changé : la suite est recalculée. */
    change() {
      const i = index()
      if (cruise) {
        // le bateau a avancé depuis la fin du parcours : on recolle les morceaux
        const end = rows.at(-1)
        const shift = ["x", "y", "distance"].map((k) => cruise[k] - end[k])
        for (const r of rows) {
          r.x += shift[0]
          r.y += shift[1]
          r.distance += shift[2]
        }
        cruise = null
      }
      const c = { ...controls }
      const { V, U, phi, x, y, distance } = rows[i]
      rows.length = i
      rows.push(row({ V, U, phi }, { x, y, distance }, c))
      time = (first + i) * STEP
      extend(c, 10)
    },
    seek(t) {
      cruise = null
      time = Math.min(tape.end, Math.max(tape.start, t))
    },
    advance(dt) {
      const left = tape.end - time
      if (dt < left) {
        time += dt
        return
      }
      time = tape.end
      const end = rows.at(-1)
      cruise ??= { x: end.x, y: end.y, distance: end.distance, dots: [], since: 0 }
      const rest = dt - Math.max(0, left)
      Object.assign(cruise, move(cruise, end, end.controls, rest))
      cruise.since += rest
      if (cruise.since < DOT * STEP) return
      cruise.since = 0
      cruise.dots.push({ x: cruise.x, y: cruise.y })
      if (cruise.dots.length > 40) cruise.dots.shift()
    },
    /** L'état du bateau à l'instant affiché. */
    now() {
      const i = index()
      const a = rows[i]
      const b = rows[i + 1]
      const k = b && b.controls === a.controls ? time / STEP - first - i : 0
      const mix = (key) => (k > 0 ? a[key] + (b[key] - a[key]) * k : a[key])
      const place = cruise ?? { x: mix("x"), y: mix("y"), distance: mix("distance") }
      return {
        state: { V: mix("V"), U: mix("U"), phi: mix("phi") },
        controls: a.controls,
        ...{ x: place.x, y: place.y, distance: place.distance },
      }
    },
    /** Points laissés derrière le bateau. */
    wake() {
      const dots = []
      for (let i = index() - ((first + index()) % DOT); i >= 0 && dots.length < 40; i -= DOT)
        dots.push(rows[i])
      return cruise ? dots.concat(cruise.dots) : dots
    },
    /** [temps, avance, freine, côté, retient, vitesse, glissement] pour les courbes. */
    series: () => rows.map((r, i) => [(first + i) * STEP, ...r.values]),
  }
  return tape
}
