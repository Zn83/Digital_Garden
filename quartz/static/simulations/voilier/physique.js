/**
 * Voilier : modèle de forces (vue de dessus, amure bâbord, vent venant du nord).
 *
 * Repère du bateau : x vers l'avant, y vers bâbord (au vent). Unités SI, angles en radians.
 * V = vitesse vers l'avant, U = glissement vers tribord (sous le vent), phi = gîte.
 *
 * Voile et dérive sont deux ailes. Leurs coefficients suivent un modèle classique :
 *   écoulement attaché → ligne portante,  CL = 2π/(1 + 2/A) · (α + α0)
 *   écoulement décollé → plaque inclinée, CL = Cn·sin α·cos α, CD = Cn·sin² α
 * avec une transition progressive autour de l'angle de décrochage.
 */
export const BOAT = {
  length: 6, // m, longueur à la flottaison
  beam: 2.1,
  mass: 1000, // kg, équipage compris
  wetted: 9, // m², surface mouillée de la coque
  gm: 1, // m, stabilité : couple de redressement = m·g·gm·sin(phi)
  sailArea: 20, // m²
  windage: 4, // m², prise au vent du mât, de la coque et de l'équipage
  draft: 0.15, // m, tirant d'eau de la coque seule
  sailChord: 3.3, // m, corde moyenne dessinée
  sailHeight: 4.2, // m, centre de voilure au-dessus du centre de dérive
  keelArea: 1, // m², dérive baissée
  keelChord: 0.9,
}
export const RHO_AIR = 1.225
export const RHO_WATER = 1025
export const G = 9.81
export const DEG = Math.PI / 180
export const KNOT = 0.5144 // m/s
/** Vitesse de carène : au-delà, la coque doit grimper sa propre vague. */
export const HULL_SPEED = Math.sqrt((G * BOAT.length) / (2 * Math.PI))

const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const smooth = (x, a, b) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

/** Coefficients d'une aile ; `attached` vaut 1 en écoulement attaché, 0 en décrochage complet. */
function wing(alpha, { aspect, alpha0, stall, spread, cd0, plate }) {
  const s = Math.sign(alpha) || 1
  const a = Math.abs(alpha)
  const attached = 1 - smooth(a, stall - 3 * DEG, stall + spread)
  const clFoil = ((2 * Math.PI) / (1 + 2 / aspect)) * Math.sin(a + alpha0)
  const cdFoil = cd0 + (clFoil * clFoil) / (Math.PI * aspect * 0.9)
  const clPlate = plate * Math.sin(a) * Math.cos(a)
  const cdPlate = cd0 + plate * Math.sin(a) ** 2
  return {
    cl: s * (attached * clFoil + (1 - attached) * clPlate),
    cd: attached * cdFoil + (1 - attached) * cdPlate,
    attached,
  }
}

const SAIL = {
  aspect: 4,
  alpha0: 5 * DEG,
  stall: 19 * DEG,
  spread: 19 * DEG,
  cd0: 0.06,
  plate: 1.5,
}
const KEEL = { aspect: 4, alpha0: 0, stall: 14 * DEG, spread: 14 * DEG, cd0: 0.012, plate: 1.3 }

/** La toile ne se gonfle qu'à partir de quelques degrés d'incidence ; avant, elle faseye. */
export const sailFill = (alpha) => smooth(alpha, 2 * DEG, 13 * DEG)

export function sailCoefficients(alpha) {
  const fill = sailFill(alpha)
  const c = wing(alpha, SAIL)
  return { cl: c.cl * fill, cd: 0.08 * (1 - fill) + c.cd * fill, attached: c.attached, fill }
}
export const keelCoefficients = (alpha) => wing(alpha, KEEL)

/**
 * Toutes les forces à un instant donné.
 * controls : { wind (m/s), twa (cap par rapport au vent), sheet (ouverture max. de la bôme), keel (0 à 1) }
 */
export function forces(state, controls) {
  const { V, U, phi } = state
  const { wind, twa, sheet, keel } = controls

  // Vent apparent = vent réel − vitesse du bateau
  const ax = -wind * Math.cos(twa) - V
  const ay = -wind * Math.sin(twa) + U
  const windApp = Math.hypot(ax, ay)
  const awa = Math.atan2(-ay, -ax)

  // L'écoute limite l'ouverture de la bôme ; choquée trop loin, la voile se met en drapeau.
  const boom = clamp(Math.min(sheet, awa), 0, 90 * DEG)
  const alpha = Math.max(0, awa - boom)
  const cs = sailCoefficients(alpha)
  const qs = 0.5 * RHO_AIR * BOAT.sailArea * windApp ** 2 * Math.cos(phi)
  const lift = qs * cs.cl
  const drag = qs * cs.cd
  const sail = {
    lift: [lift * Math.sin(awa), -lift * Math.cos(awa)],
    drag: [-drag * Math.cos(awa), -drag * Math.sin(awa)],
  }
  sail.total = [sail.lift[0] + sail.drag[0], sail.lift[1] + sail.drag[1]]
  const qw = 0.5 * RHO_AIR * BOAT.windage * windApp
  const windage = [qw * ax, qw * ay]

  // Eau : elle arrive de l'avant et, avec le glissement, un peu de sous le vent.
  const speed = Math.hypot(V, U)
  const leeway = speed > 0.02 ? Math.atan2(U, Math.abs(V)) : 0
  const ck = keelCoefficients(leeway)
  const qk = 0.5 * RHO_WATER * BOAT.keelArea * keel * speed ** 2
  const kl = qk * ck.cl
  const kd = qk * ck.cd
  const c = Math.cos(leeway)
  const s = Math.sin(leeway)
  const way = V < 0 ? -1 : 1 // marche arrière
  const keelF = { lift: [way * kl * s, kl * c], drag: [-way * kd * c, kd * s] }
  keelF.total = [keelF.lift[0] + keelF.drag[0], keelF.lift[1] + keelF.drag[1]]

  // Coque : frottement + vagues en longueur, résistance de travers en largeur (tirant d'eau faible).
  const cf = V < 0 ? 0.024 : 0.004
  const friction = 0.5 * RHO_WATER * BOAT.wetted * cf * V * Math.abs(V)
  const waves = 0.04 * BOAT.mass * G * Math.sign(V) * (Math.abs(V) / HULL_SPEED) ** 6
  const hull = [
    -(friction + waves),
    -0.5 * RHO_WATER * BOAT.length * BOAT.draft * 0.8 * -U * Math.abs(U),
  ]

  const water = [keelF.total[0] + hull[0], keelF.total[1] + hull[1]]
  const air = [sail.total[0] + windage[0], sail.total[1] + windage[1]]
  return {
    windApp,
    awa,
    boom,
    alpha,
    leeway,
    speed,
    air, // force totale du vent : voile + mât et coque
    water, // force totale de l'eau : dérive + coque
    sailAttached: cs.attached,
    sailFill: cs.fill,
    keelAttached: ck.attached,
    cl: cs.cl,
    cd: cs.cd,
    // détail des calculs, pour calculs.js
    parts: {
      lift,
      drag: drag + qw * windApp,
      cf,
      friction,
      waves,
      keelCl: ck.cl,
      keelCd: ck.cd,
      keelLift: kl,
      keelDrag: kd,
      hullSide: hull[1],
    },
    heeling: -air[1] * BOAT.sailHeight * Math.cos(phi),
    vmg: V * Math.cos(twa) - U * Math.sin(twa), // gain contre le vent
  }
}

/** Avance l'état de dt secondes. */
export function step(state, controls, dt) {
  const n = Math.max(1, Math.ceil(dt / 0.01))
  const h = dt / n
  for (let i = 0; i < n; i++) {
    const f = forces(state, controls)
    state.V += ((f.air[0] + f.water[0]) / BOAT.mass) * h
    state.U -= ((f.air[1] + f.water[1]) / BOAT.mass) * h
    // La gîte tend vers l'équilibre entre couple de chavirage et couple de redressement.
    const target = Math.asin(clamp(f.heeling / (BOAT.mass * G * BOAT.gm), -0.95, 0.95))
    state.phi += (target - state.phi) * Math.min(1, h * 1.5)
  }
  return state
}

/** Régime établi pour des réglages donnés. */
export function steady(controls, from = { V: 1.5, U: 0.1, phi: 0.1 }, seconds = 60) {
  const s = { ...from }
  step(s, controls, seconds)
  return s
}

/** Ouverture de voile la plus rapide pour ce vent et ce cap. */
export function bestSheet(controls) {
  let best = { V: -Infinity, sheet: 0 }
  for (let d = 2; d <= 88; d += 2) {
    const c = { ...controls, sheet: d * DEG }
    const { V } = steady(c, undefined, 40)
    if (V > best.V) best = { V, sheet: c.sheet }
  }
  return best.sheet
}

/** Allure du bateau, d'après son cap par rapport au vent réel. */
export function pointOfSail(twa) {
  const a = twa / DEG
  if (a < 30) return "Vent debout"
  if (a < 52) return "Près"
  if (a < 67) return "Bon plein"
  if (a < 80) return "Petit largue"
  if (a <= 100) return "Travers"
  if (a < 120) return "Largue"
  if (a < 160) return "Grand largue"
  return "Vent arrière"
}

/** Ce que valent les réglages actuels par rapport aux meilleurs possibles au même cap. */
export function assess(controls) {
  const best = bestSheet(controls)
  const run = (c) => {
    const s = steady(c, undefined, 60)
    return { ...s, vmg: s.V * Math.cos(c.twa) - s.U * Math.sin(c.twa) }
  }
  const upwind = controls.twa < 67 * DEG
  const score = (r) => (upwind ? r.vmg : r.V)
  let keel = { value: 1, score: -Infinity }
  // on ne relève la dérive que si le gain est réel
  for (const value of [1, 0.75, 0.5, 0.25, 0]) {
    const sc = score(run({ ...controls, sheet: best, keel: value }))
    if (sc > keel.score + 0.01) keel = { value, score: sc }
  }
  return {
    best,
    upwind,
    keel: keel.value,
    current: run(controls),
    ideal: run({ ...controls, sheet: best }),
  }
}
