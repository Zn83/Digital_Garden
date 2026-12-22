/**
 * Détail des calculs affichés sous la simulation : pour chaque résultat, la formule en lettres puis avec les valeurs.
 *
 * explain(clé, contexte, paint) → { title, intro, literal, numeric, terms, note, check }
 *   paint(clé, tex) colore un symbole ou un nombre ; il sait ainsi quelles grandeurs sont utilisées
 *   check           la valeur recalculée à partir de la formule, pour les tests
 */
export const QUANTITIES = {
  speed: { name: "Vitesse", tex: "V" },
  vmg: { name: "Gain contre le vent", tex: "V_g" },
  leeway: { name: "Glissement", tex: "\\lambda" },
  heel: { name: "Gîte", tex: "\\varphi" },
  sail: { name: "Voile", tex: "\\alpha" },
  apparent: { name: "Vent apparent", tex: "v_a" },
  awa: { name: "Angle du vent apparent", tex: "\\beta" },
  alpha: { name: "Incidence de la voile", tex: "\\alpha" },
  air: { name: "Force du vent", tex: "F_{vent}" },
  water: { name: "Force de l'eau", tex: "F_{eau}" },
  lift: { name: "Portance de la voile", tex: "L" },
  drag: { name: "Traînée dans l'air", tex: "D" },
  drive: { name: "Force qui fait avancer", tex: "F_x" },
  side: { name: "Force qui pousse de côté", tex: "F_y" },
  brake: { name: "Force qui freine", tex: "R" },
  hold: { name: "Force qui retient de côté", tex: "N" },
  waterLift: { name: "Portance dans l'eau", tex: "L_e" },
  waterDrag: { name: "Traînée dans l'eau", tex: "D_e" },
  // réglages
  wind: { name: "Vent", tex: "v_r" },
  twa: { name: "Cap par rapport au vent", tex: "\\theta" },
  sheet: { name: "Ouverture de la voile", tex: "\\delta" },
  keel: { name: "Dérive", tex: "k" },
}

/** Nombre à la française ; `tex` pour une formule. */
export function number(v, digits = 0, tex = false) {
  const r = Math.abs(v) < 0.5 * 10 ** -digits ? 0 : v
  const [int, dec] = Math.abs(r).toFixed(digits).split(".")
  const grouped = int.replace(/\B(?=(\d{3})+$)/g, tex ? "\\," : "\u202f")
  return (r < 0 ? (tex ? "-" : "−") : "") + grouped + (dec ? (tex ? "{,}" : ",") + dec : "")
}

export function explain(key, { P, f, state, controls }, paint) {
  const { DEG, KNOT, BOAT, RHO_AIR, RHO_WATER, G, HULL_SPEED } = P
  const { parts } = f
  const { sin, cos, sqrt, hypot, abs } = Math
  const U = state.U
  const [drive, side] = [f.air[0], -f.air[1]]
  const [brake, hold] = [-f.water[0], f.water[1]]
  const c = cos(f.leeway)
  const s = sin(f.leeway)
  const n = (v, d) => number(v, d, true)
  const neg = (v, d) => (v < 0 ? `(${n(v, d)})` : n(v, d))

  // symbole coloré, et valeur telle qu'elle est affichée dans l'interface
  const S = (k) => paint(k, QUANTITIES[k].tex)
  const shown = {
    speed: n(state.V / KNOT, 1),
    vmg: n(f.vmg / KNOT, 1),
    leeway: `${n(f.leeway / DEG, 0)}°`,
    heel: `${n(abs(state.phi) / DEG, 0)}°`,
    apparent: n(f.windApp / KNOT, 1),
    awa: `${n(f.awa / DEG, 0)}°`,
    alpha: `${n(f.alpha / DEG, 0)}°`,
    wind: n(controls.wind / KNOT, 0),
    twa: `${n(controls.twa / DEG, 0)}°`,
    sheet: `${n(controls.sheet / DEG, 0)}°`,
    keel: `${n(controls.keel * 100, 0)}\\,\\%`,
    air: n(hypot(...f.air), 0),
    water: n(hypot(...f.water), 0),
    lift: n(parts.lift, 0),
    drag: n(parts.drag, 0),
    drive: neg(drive, 0),
    side: neg(side, 0),
    brake: neg(brake, 0),
    hold: neg(hold, 0),
  }
  const N = (k) => paint(k, shown[k].startsWith("-") ? `(${shown[k]})` : shown[k])
  const R = (k, unit) => `${paint(k, shown[k])}${unit ? `\\ \\text{${unit}}` : ""}`
  /** Une vitesse de l'interface, en nœuds, convertie en m/s. */
  const MS = (k) => `(${paint(k, shown[k])}\\times 0{,}514)`

  // lignes du lexique : [symbole, sens, valeur, clé éventuelle]
  const q = (k, value) => ({ key: k, tex: S(k), label: QUANTITIES[k].name, value })
  const constant = (tex, label, value) => ({ tex, label, value })
  const kn = (v) => `${number(v / KNOT, 1)} nd`
  const dg = (v) => `${number(v / DEG)}°`
  const nw = (v) => `${number(v)} N`
  const T = {
    speed: () => q("speed", kn(state.V)),
    wind: () => q("wind", `${number(controls.wind / KNOT)} nœuds`),
    twa: () => q("twa", dg(controls.twa)),
    sheet: () => q("sheet", dg(controls.sheet)),
    keel: () => q("keel", `${number(controls.keel * 100)} %`),
    apparent: () => q("apparent", kn(f.windApp)),
    awa: () => q("awa", dg(f.awa)),
    alpha: () => q("alpha", dg(f.alpha)),
    leeway: () => q("leeway", dg(f.leeway)),
    heel: () => q("heel", dg(abs(state.phi))),
    lift: () => q("lift", nw(parts.lift)),
    drag: () => q("drag", nw(parts.drag)),
    drive: () => q("drive", nw(drive)),
    side: () => q("side", nw(side)),
    brake: () => q("brake", nw(brake)),
    hold: () => q("hold", nw(hold)),
    U: () => constant("U", "Vitesse de travers, sous le vent", kn(U)),
    rhoAir: () => constant("\\rho", "Densité de l'air", "1,225 kg/m³"),
    rhoWater: () => constant("\\rho_e", "Densité de l'eau de mer", "1 025 kg/m³"),
    sailArea: () => constant("S", "Surface de la voile", `${BOAT.sailArea} m²`),
    ms: () => constant("0{,}514", "Conversion d'un nœud en m/s", ""),
  }
  const moving = hypot(f.air[0] + f.water[0], f.air[1] + f.water[1]) / BOAT.mass > 0.02
  const settling = moving
    ? "Le bateau change encore d'allure : ces valeurs bougent jusqu'à l'équilibre."
    : "Le bateau est à l'équilibre."

  const qAir = 0.5 * RHO_AIR * f.windApp ** 2
  const qWater = 0.5 * RHO_WATER * f.speed ** 2
  const keelArea = BOAT.keelArea * controls.keel
  const speedTotal = `${n(f.speed / KNOT, 1)}\\times 0{,}514`
  const frictionTex = `\\tfrac12\\times 1025\\times ${BOAT.wetted}\\times ${n(parts.cf, 3)}\\times ${MS("speed")}^2`

  const build = {
    speed: () => ({
      intro:
        "Il n'y a pas de formule directe. La simulation calcule l'accélération à chaque instant : la vitesse se stabilise quand l'eau freine autant que le vent pousse.",
      literal: [
        `m\\,\\frac{d${S("speed")}}{dt}=${S("drive")}-${S("brake")}`,
        `${S("brake")}=\\tfrac12\\rho_e S_m C_f\\,${S("speed")}^2+0{,}04\\,m g\\left(\\frac{${S("speed")}}{V_c}\\right)^{6}+R_d`,
      ],
      numeric: [
        `1000\\times\\frac{d${S("speed")}}{dt}=${N("drive")}-${N("brake")}=${n(drive - brake, 0)}\\ \\text{N}`,
        `${frictionTex}+0{,}04\\times 9810\\times\\left(\\frac{${N("speed")}}{${n(HULL_SPEED / KNOT, 1)}}\\right)^{6}+${neg(brake - parts.friction - parts.waves, 0)}\\approx ${R("brake", "N")}`,
      ],
      terms: [T.speed(), T.drive(), T.brake(), ...hullTerms()],
      note: settling,
      check: [
        parts.friction + parts.waves + (parts.keelDrag * c - parts.keelLift * s) * way(),
        brake,
      ],
    }),
    vmg: () => ({
      intro:
        "La part de la vitesse qui rapproche vraiment du vent. Négative, elle indique que le bateau s'en éloigne.",
      literal: [`${S("vmg")}=${S("speed")}\\cos ${S("twa")}-U\\sin ${S("twa")}`],
      numeric: [
        `${S("vmg")}=${N("speed")}\\times\\cos ${N("twa")}-${neg(U / KNOT, 1)}\\times\\sin ${N("twa")}\\approx ${R("vmg", "nd")}`,
      ],
      terms: [T.speed(), T.twa(), T.U()],
      check: [state.V * cos(controls.twa) - U * sin(controls.twa), f.vmg],
    }),
    leeway: () => ({
      intro:
        "L'angle entre la direction de l'étrave et la route réelle. Le bateau glisse juste assez pour que la dérive retienne la poussée latérale.",
      literal: [
        `${S("leeway")}=\\arctan\\frac{U}{|${S("speed")}|}`,
        `\\text{à l'équilibre :}\\quad ${S("hold")}=${S("side")}`,
      ],
      numeric: [
        `${S("leeway")}=\\arctan\\frac{${n(U / KNOT, 2)}}{${paint("speed", n(abs(state.V) / KNOT, 1))}}\\approx ${R("leeway")}`,
        `${N("hold")}\\ \\text{N}\\quad\\text{pour}\\quad ${N("side")}\\ \\text{N}`,
      ],
      terms: [T.U(), T.speed(), T.hold(), T.side()],
      note: settling,
      check: [f.speed > 0.02 ? Math.atan2(U, abs(state.V)) : 0, f.leeway],
    }),
    heel: () => ({
      intro:
        "Le vent pousse en haut, l'eau retient en bas : ce couple penche le bateau, jusqu'à ce que sa stabilité le compense.",
      literal: [
        `\\sin ${S("heel")}=\\frac{${S("side")}\\;h\\,\\cos ${S("heel")}}{m\\,g\\,\\overline{GM}}`,
      ],
      numeric: [
        `\\sin ${S("heel")}=\\frac{${N("side")}\\times ${n(BOAT.sailHeight, 1)}\\times\\cos ${N("heel")}}{1000\\times 9{,}81\\times ${BOAT.gm}}=${n(f.heeling / (BOAT.mass * G * BOAT.gm), 2)}\\;\\Rightarrow\\;${S("heel")}\\approx ${paint("heel", `${n(abs(Math.asin(Math.max(-0.95, Math.min(0.95, f.heeling / (BOAT.mass * G * BOAT.gm))))) / DEG, 0)}°`)}`,
      ],
      terms: [
        T.heel(),
        T.side(),
        constant("h", "Hauteur entre la voile et la dérive", `${number(BOAT.sailHeight, 1)} m`),
        constant("m\\,g", "Poids du bateau et de l'équipage", nw(BOAT.mass * G)),
        constant("\\overline{GM}", "Stabilité de la coque", `${BOAT.gm} m`),
      ],
      note: settling,
      check: [
        Math.asin((side * BOAT.sailHeight * cos(state.phi)) / (BOAT.mass * G * BOAT.gm)),
        state.phi,
      ],
    }),
    sail: () => ({
      intro:
        "L'état de la voile dépend de son incidence, l'angle entre le vent apparent et la toile.",
      literal: [
        `\\begin{cases}${S("alpha")}<9°&\\text{elle faseye}\\\\9°\\le ${S("alpha")}\\le 25°&\\text{elle est bien gonflée}\\\\${S("alpha")}>25°&\\text{elle décroche}\\end{cases}`,
      ],
      numeric: [
        `${S("alpha")}=${N("awa")}-${N("sheet")}\\approx ${R("alpha")}\\;\\Rightarrow\\;\\text{${sailState(f, DEG)}}`,
      ],
      terms: [T.alpha(), T.awa(), T.sheet()],
      note: "Au largue et au vent arrière, une voile décrochée reste efficace : le vent la pousse au lieu de l'aspirer. La simulation la dit alors « poussée ».",
      check: [Math.max(f.awa - controls.sheet, 0), f.alpha],
    }),
    apparent: () => ({
      intro:
        "Le vent ressenti à bord : le vent réel, combiné au vent créé par l'avancée du bateau.",
      literal: [
        `${S("apparent")}=\\sqrt{(${S("wind")}\\cos ${S("twa")}+${S("speed")})^2+(${S("wind")}\\sin ${S("twa")}-U)^2}`,
      ],
      numeric: [
        `${S("apparent")}=\\sqrt{(${N("wind")}\\cos ${N("twa")}+${N("speed")})^2+(${N("wind")}\\sin ${N("twa")}-${neg(U / KNOT, 1)})^2}\\approx ${R("apparent", "nd")}`,
      ],
      terms: [T.wind(), T.twa(), T.speed(), T.U()],
      check: [
        sqrt(
          (controls.wind * cos(controls.twa) + state.V) ** 2 +
            (controls.wind * sin(controls.twa) - U) ** 2,
        ),
        f.windApp,
      ],
    }),
    awa: () => {
      const back = controls.wind * cos(controls.twa) + state.V < 0
      const turn = back ? "+180°" : ""
      return {
        intro: "La direction d'où vient le vent apparent, mesurée depuis l'étrave.",
        literal: [
          `${S("awa")}=\\arctan\\frac{${S("wind")}\\sin ${S("twa")}-U}{${S("wind")}\\cos ${S("twa")}+${S("speed")}}${turn}`,
        ],
        numeric: [
          `${S("awa")}=\\arctan\\frac{${N("wind")}\\sin ${N("twa")}-${neg(U / KNOT, 1)}}{${N("wind")}\\cos ${N("twa")}+${N("speed")}}${turn}\\approx ${R("awa")}`,
        ],
        terms: [T.wind(), T.twa(), T.speed(), T.U()],
        note: back ? "On ajoute 180° parce que le vent apparent vient de l'arrière." : undefined,
        check: [
          Math.atan2(
            controls.wind * sin(controls.twa) - U,
            controls.wind * cos(controls.twa) + state.V,
          ),
          f.awa,
        ],
      }
    },
    alpha: () => ({
      intro:
        "L'angle entre le vent apparent et la voile. C'est lui qu'on règle avec l'écoute. Si la voile est plus ouverte que le vent, elle se met en drapeau et l'incidence tombe à zéro.",
      literal: [`${S("alpha")}=\\max(${S("awa")}-${S("sheet")},\\;0)`],
      numeric: [`${S("alpha")}=\\max(${N("awa")}-${N("sheet")},\\;0)\\approx ${R("alpha")}`],
      terms: [T.awa(), T.sheet()],
      check: [Math.max(f.awa - controls.sheet, 0), f.alpha],
    }),
    air: () => ({
      intro:
        "La force totale du vent réunit la portance, perpendiculaire au vent apparent, et la traînée, dans son sens.",
      literal: [`${S("air")}=\\sqrt{${S("lift")}^2+${S("drag")}^2}`, liftTex(), dragTex()],
      numeric: [
        `${S("air")}=\\sqrt{${N("lift")}^2+${N("drag")}^2}\\approx ${R("air", "N")}`,
        liftNum(),
        dragNum(),
      ],
      terms: [T.lift(), T.drag(), ...airTerms(true)],
      check: [hypot(liftCheck(), dragCheck()), hypot(...f.air)],
    }),
    lift: () => ({
      intro:
        "La part de la force perpendiculaire au vent apparent. C'est elle qui permet de remonter au vent.",
      literal: [liftTex()],
      numeric: [liftNum()],
      terms: airTerms(false),
      check: [liftCheck(), parts.lift],
    }),
    drag: () => ({
      intro:
        "La part de la force dans le sens du vent apparent : la voile, plus le mât, la coque et l'équipage.",
      literal: [dragTex()],
      numeric: [dragNum()],
      terms: airTerms(true).filter((t) => t.tex !== "C_L"),
      check: [dragCheck(), parts.drag],
    }),
    drive: () => ({
      intro:
        "La part de la force du vent dirigée vers l'avant. La portance tire, la traînée freine tant que le vent vient de l'avant.",
      literal: [`${S("drive")}=${S("lift")}\\sin ${S("awa")}-${S("drag")}\\cos ${S("awa")}`],
      numeric: [
        `${S("drive")}=${N("lift")}\\times\\sin ${N("awa")}-${N("drag")}\\times\\cos ${N("awa")}\\approx ${R("drive", "N")}`,
      ],
      terms: [T.lift(), T.drag(), T.awa()],
      check: [parts.lift * sin(f.awa) - parts.drag * cos(f.awa), drive],
    }),
    side: () => ({
      intro: "La part de la force du vent qui pousse le bateau de travers et le fait gîter.",
      literal: [`${S("side")}=${S("lift")}\\cos ${S("awa")}+${S("drag")}\\sin ${S("awa")}`],
      numeric: [
        `${S("side")}=${N("lift")}\\times\\cos ${N("awa")}+${N("drag")}\\times\\sin ${N("awa")}\\approx ${R("side", "N")}`,
      ],
      terms: [T.lift(), T.drag(), T.awa()],
      check: [parts.lift * cos(f.awa) + parts.drag * sin(f.awa), side],
    }),
    water: () => ({
      intro:
        "La force totale de l'eau sur la coque et la dérive. À vitesse constante, elle est exactement égale et opposée à celle du vent.",
      literal: [`${S("water")}=\\sqrt{${S("brake")}^2+${S("hold")}^2}`],
      numeric: [`${S("water")}=\\sqrt{${N("brake")}^2+${N("hold")}^2}\\approx ${R("water", "N")}`],
      terms: [T.brake(), T.hold()],
      note: settling,
      check: [hypot(brake, hold), hypot(...f.water)],
    }),
    brake: () => ({
      intro:
        "La résistance à l'avancement : le frottement de l'eau, les vagues créées par la coque, et la dérive.",
      literal: [
        `${S("brake")}=\\tfrac12\\rho_e S_m C_f\\,${S("speed")}^2+0{,}04\\,m g\\left(\\frac{${S("speed")}}{V_c}\\right)^{6}+R_d`,
      ],
      numeric: [
        `${frictionTex}+0{,}04\\times 9810\\times\\left(\\frac{${N("speed")}}{${n(HULL_SPEED / KNOT, 1)}}\\right)^{6}+${neg(brake - parts.friction - parts.waves, 0)}`,
        `=${n(parts.friction, 0)}+${neg(parts.waves, 0)}+${neg(brake - parts.friction - parts.waves, 0)}\\approx ${R("brake", "N")}`,
      ],
      terms: [T.speed(), ...hullTerms(), T.rhoWater(), T.ms()],
      note: state.V < 0 ? "En marche arrière, cette force change de sens." : undefined,
      check: [
        parts.friction + parts.waves + (parts.keelDrag * c - parts.keelLift * s) * way(),
        brake,
      ],
    }),
    hold: () => ({
      intro:
        "La force de l'eau qui empêche le bateau de partir de travers. Presque tout vient de la portance de la dérive.",
      literal: [
        `${S("hold")}=L_d\\cos ${S("leeway")}+D_d\\sin ${S("leeway")}+F_c`,
        `L_d=\\tfrac12\\rho_e\\,(${S("keel")}\\,S_d)\\,V_e^2\\,C_L(${S("leeway")})`,
      ],
      numeric: [
        `${S("hold")}=${n(parts.keelLift, 0)}\\times\\cos ${N("leeway")}+${n(parts.keelDrag, 0)}\\times\\sin ${N("leeway")}+${neg(parts.hullSide, 0)}\\approx ${R("hold", "N")}`,
        `L_d=\\tfrac12\\times 1025\\times ${N("keel")}\\times ${BOAT.keelArea}\\times(${speedTotal})^2\\times ${n(parts.keelCl, 2)}\\approx ${n(parts.keelLift, 0)}\\ \\text{N}`,
      ],
      terms: [
        T.leeway(),
        T.keel(),
        constant("S_d", "Surface de la dérive baissée", `${BOAT.keelArea} m²`),
        constant("V_e", "Vitesse de l'eau sur la dérive", kn(f.speed)),
        constant(
          "C_L",
          "Coefficient de portance, qui dépend du glissement",
          number(parts.keelCl, 2),
        ),
        constant(
          "L_d,\\ D_d",
          "Portance et traînée de la dérive",
          `${nw(parts.keelLift)}, ${nw(parts.keelDrag)}`,
        ),
        constant("F_c", "Résistance de la coque au travers", nw(parts.hullSide)),
        T.rhoWater(),
      ],
      check: [qWater * keelArea * (parts.keelCl * c + parts.keelCd * s) + parts.hullSide, hold],
    }),
    waterLift: () => ({
      intro: "La part de la force de l'eau perpendiculaire à la route du bateau.",
      literal: [
        `${S("waterLift")}=${S("hold")}\\cos ${S("leeway")}-${S("brake")}\\sin ${S("leeway")}`,
      ],
      numeric: [
        `${S("waterLift")}=${N("hold")}\\times\\cos ${N("leeway")}-${N("brake")}\\times\\sin ${N("leeway")}\\approx ${paint("water", n(hold * c - brake * s, 0))}\\ \\text{N}`,
      ],
      terms: [T.hold(), T.brake(), T.leeway()],
      check: waterSplit(0),
    }),
    waterDrag: () => ({
      intro: "La part de la force de l'eau qui s'oppose à la route du bateau.",
      literal: [
        `${S("waterDrag")}=${S("brake")}\\cos ${S("leeway")}+${S("hold")}\\sin ${S("leeway")}`,
      ],
      numeric: [
        `${S("waterDrag")}=${N("brake")}\\times\\cos ${N("leeway")}+${N("hold")}\\times\\sin ${N("leeway")}\\approx ${paint("water", n(brake * c + hold * s, 0))}\\ \\text{N}`,
      ],
      terms: [T.brake(), T.hold(), T.leeway()],
      check: waterSplit(1),
    }),
  }

  function way() {
    return state.V < 0 ? -1 : 1
  }
  function waterSplit(i) {
    const l = hypot(state.V, U) || 1
    const u = [-state.V / l, U / l]
    const d = f.water[0] * u[0] + f.water[1] * u[1]
    const total = hypot(...f.water)
    return i
      ? [brake * c * way() + hold * s, d]
      : [abs(hold * c - brake * s * way()), sqrt(Math.max(0, total ** 2 - d ** 2))]
  }
  function liftTex() {
    return `${S("lift")}=\\tfrac12\\rho S\\,${S("apparent")}^2\\,C_L(${S("alpha")})\\cos ${S("heel")}`
  }
  function dragTex() {
    return `${S("drag")}=\\tfrac12\\rho\\,${S("apparent")}^2\\,\\bigl(S\\,C_D(${S("alpha")})\\cos ${S("heel")}+S_p\\bigr)`
  }
  function liftNum() {
    return `${S("lift")}=\\tfrac12\\times 1{,}225\\times ${BOAT.sailArea}\\times ${MS("apparent")}^2\\times ${n(f.cl, 2)}\\times\\cos ${N("heel")}\\approx ${R("lift", "N")}`
  }
  function dragNum() {
    return `${S("drag")}=\\tfrac12\\times 1{,}225\\times ${MS("apparent")}^2\\times\\bigl(${BOAT.sailArea}\\times ${n(f.cd, 2)}\\times\\cos ${N("heel")}+${BOAT.windage}\\bigr)\\approx ${R("drag", "N")}`
  }
  function liftCheck() {
    return qAir * BOAT.sailArea * f.cl * cos(state.phi)
  }
  function dragCheck() {
    return qAir * (BOAT.sailArea * f.cd * cos(state.phi) + BOAT.windage)
  }
  function airTerms(withDrag) {
    return [
      T.apparent(),
      T.alpha(),
      T.heel(),
      constant("C_L", "Coefficient de portance, qui dépend de l'incidence", number(f.cl, 2)),
      ...(withDrag
        ? [
            constant("C_D", "Coefficient de traînée, qui dépend de l'incidence", number(f.cd, 2)),
            constant(
              "S_p",
              "Prise au vent du mât, de la coque et de l'équipage",
              `${BOAT.windage} m²`,
            ),
          ]
        : []),
      T.sailArea(),
      T.rhoAir(),
      T.ms(),
    ]
  }
  function hullTerms() {
    return [
      constant(
        "S_m,\\ C_f",
        "Surface mouillée et coefficient de frottement",
        `${BOAT.wetted} m², ${number(parts.cf, 3)}`,
      ),
      constant("V_c", "Vitesse de carène, où les vagues freinent brutalement", kn(HULL_SPEED)),
      constant("m\\,g", "Poids du bateau et de l'équipage", nw(BOAT.mass * G)),
      constant(
        "R_d",
        "Part de la dérive : elle freine, ou tire un peu vers l'avant si elle est négative",
        nw(brake - parts.friction - parts.waves),
      ),
    ]
  }

  const d = build[key]()
  return { title: QUANTITIES[key].name, ...d, intro: typo(d.intro), note: d.note && typo(d.note) }
}

export function sailState(f, DEG) {
  if (f.sailFill < 0.7) return "faseye"
  if (f.sailAttached > 0.6) return "bien gonflée"
  return f.awa > 100 * DEG ? "poussée" : "décroche"
}

/** Espaces insécables devant la ponctuation double, à la française. */
const typo = (s) => s.replace(/ ([:;!?%»])/g, "\u00a0$1").replace(/« /g, "«\u00a0")

/** Conseils de réglage pour la situation actuelle, tirés du modèle : [titre, texte]. */
export function advise({ P, controls }) {
  const { DEG, KNOT } = P
  const sail = P.pointOfSail(controls.twa)
  const a = P.assess(controls)
  const deg = (v) => `${Math.round(v / DEG)}°`
  const tips = []
  const twa = controls.twa / DEG

  if (twa < 30) {
    tips.push([
      "Cap",
      "Trop près du vent : la voile faseye ou ne pousse presque plus. Abattez jusqu'à 40° environ, puis louvoyez pour gagner au vent.",
    ])
  } else {
    const loss = (a.ideal.V - a.current.V) / KNOT
    const gap = controls.sheet - a.best
    tips.push([
      "Voile",
      loss < 0.1
        ? `Ouverture idéale : environ ${deg(a.best)}. Votre réglage (${deg(controls.sheet)}) est bon.`
        : `Ouverture idéale : environ ${deg(a.best)}. À ${deg(controls.sheet)}, elle est trop ${gap > 0 ? "choquée : refermez-la" : "bordée : ouvrez-la"} pour gagner ${number(loss, 1)} nd.`,
    ])
  }
  tips.push([
    "Repère",
    {
      "Vent debout":
        "Une voile qui bat, c'est un vent trop de face : aucun réglage n'y change rien.",
      Près: "Voile presque dans l'axe. Ouvrez jusqu'à ce qu'elle commence à faseyer, puis refermez juste ce qu'il faut.",
      "Bon plein":
        "Ouvrez un peu plus qu'au près : la force s'oriente vers l'avant et le bateau accélère.",
      "Petit largue": "Ouvrez encore, toujours à la limite du faseyement.",
      Travers:
        "Voile à moitié ouverte. C'est ici que l'erreur classique, trop border, coûte le plus cher.",
      Largue:
        "Voile bien ouverte. L'air la contourne encore : évitez de la fermer, elle décrocherait.",
      "Grand largue":
        "Voile très ouverte. Elle travaille de plus en plus en poussée, et de moins en moins comme une aile.",
      "Vent arrière":
        "Voile ouverte au maximum, face au vent : elle est simplement poussée. Attention, en vrai, à l'empannage involontaire.",
    }[sail],
  ])
  const keel = Math.round(a.keel * 100)
  tips.push([
    "Dérive",
    keel === 100
      ? "Baissée : la poussée latérale est forte, il faut la retenir."
      : keel === 0
        ? "Relevée : presque rien ne pousse de côté, elle ne ferait que freiner."
        : `Baissée à ${keel} % environ : assez pour ne pas glisser, sans freiner inutilement.`,
  ])
  const heel = a.current.phi / DEG
  if (heel > 30)
    tips.push([
      "Gîte",
      `${Math.round(heel)}°, c'est beaucoup. Ouvrez un peu la voile pour redresser le bateau. En vrai, on réduirait aussi la toile.`,
    ])
  return {
    title: typo(`Bien régler : ${sail.toLowerCase()}`),
    tips: tips.map(([name, text]) => [name, typo(text)]),
  }
}
