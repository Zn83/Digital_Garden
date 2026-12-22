/**
 * Écoulement plan autour d'un profil mince, par la méthode des tourbillons discrets.
 *
 * Le profil est remplacé par N tourbillons, réglés à chaque pas pour que le fluide ne le traverse pas.
 * Des tourbillons libres partent du bord de fuite et, quand l'incidence dépasse la limite `lesp`,
 * aussi du bord d'attaque : c'est le décrochage. Fluide sans viscosité, en deux dimensions.
 *
 * Unités : corde = 1, vitesse à l'infini = 1. Le profil va de (0,0) à (1,0) ; le vent va vers (cos α, sin α).
 */
const TAU = 2 * Math.PI

export class ThinFoil {
  constructor({ panels = 20, dt = 0.05, lesp = 0.24, maxAge = 6, core = 0.05 } = {}) {
    Object.assign(this, { n: panels, dt, lesp, core2: core * core })
    this.maxWake = Math.round(maxAge / dt) * 2
    this.wake = [] // { x, y, g, age }
    this.camber = 0
    this.alpha = 0.1
    this.time = 0
    this.bound = new Float64Array(panels)
    this.bx = new Float64Array(panels)
    this.by = new Float64Array(panels)
    // tableau compact lu par velocity()
    this.fx = new Float64Array(panels + this.maxWake + 4)
    this.fy = new Float64Array(this.fx.length)
    this.fg = new Float64Array(this.fx.length)
    this.count = 0
    this.lost = 0
    this.shedding = false
  }

  line(x) {
    return 4 * this.camber * x * (1 - x)
  }

  /** Vitesse induite par tous les tourbillons (sans le vent à l'infini). */
  induced(x, y, out) {
    let u = 0
    let v = 0
    const { fx, fy, fg, count, core2 } = this
    for (let i = 0; i < count; i++) {
      const dx = x - fx[i]
      const dy = y - fy[i]
      const k = fg[i] / (dx * dx + dy * dy + core2)
      u += k * dy
      v -= k * dx
    }
    out[0] = u / TAU
    out[1] = v / TAU
    return out
  }

  velocity(x, y, out) {
    this.induced(x, y, out)
    out[0] += Math.cos(this.alpha)
    out[1] += Math.sin(this.alpha)
    return out
  }

  pack() {
    const { n, wake, fx, fy, fg } = this
    for (let i = 0; i < n; i++) {
      fx[i] = this.bx[i]
      fy[i] = this.by[i]
      fg[i] = this.bound[i]
    }
    let k = n
    for (const w of wake) {
      fx[k] = w.x
      fy[k] = w.y
      fg[k] = w.g
      k++
    }
    this.count = k
  }

  /** Un pas de temps `dt`. Γ > 0 tourne dans le sens horaire (portance vers +y). */
  step() {
    const { n, dt } = this
    const ca = Math.cos(this.alpha)
    const sa = Math.sin(this.alpha)
    const wake = this.wake

    // 1. le sillage dérive avec l'écoulement
    this.pack()
    const vel = wake.map((w) => this.velocity(w.x, w.y, [0, 0]))
    wake.forEach((w, i) => {
      w.x += vel[i][0] * dt
      w.y += vel[i][1] * dt
      w.age += dt
    })
    // les tourbillons anciens s'éteignent doucement avant d'être oubliés
    const limit = (this.maxWake / 2) * dt
    // (leur circulation reste comptée dans le bilan de Kelvin)
    this.wake = wake.filter((w) => {
      const kept = w.age >= limit ? 0 : w.age > limit * 0.6 ? w.g * (1 - dt * 1.5) : w.g
      this.lost += w.g - kept
      w.g = kept
      return w.age < limit
    })

    // 2. géométrie du profil
    const dx = 1 / n
    for (let i = 0; i < n; i++) {
      this.bx[i] = (i + 0.25) * dx
      this.by[i] = this.line(this.bx[i])
    }
    const te = { x: 1 + 0.5 * dt * Math.max(ca, 0.3), y: 0.5 * dt * sa }
    const le = { x: 0, y: 0.5 * dt * Math.max(sa, 0.3) }

    // 3. imperméabilité en n points + conservation de la circulation (+ limite au bord d'attaque)
    this.pack()
    const nb = this.count
    const solve = (withLev) => {
      const m = n + 1 + (withLev ? 1 : 0)
      const A = Array.from({ length: m }, () => new Float64Array(m + 1))
      const unit = (x, y, px, py, nx, ny, core) => {
        const rx = x - px
        const ry = y - py
        const r2 = rx * rx + ry * ry + core
        return (ry * nx - rx * ny) / (TAU * r2)
      }
      for (let i = 0; i < n; i++) {
        const x = (i + 0.75) * dx
        const y = this.line(x)
        const slope = 4 * this.camber * (1 - 2 * x)
        const l = Math.hypot(1, slope)
        const nx = -slope / l
        const ny = 1 / l
        for (let j = 0; j < n; j++) A[i][j] = unit(x, y, this.bx[j], this.by[j], nx, ny, 0)
        A[i][n] = unit(x, y, te.x, te.y, nx, ny, 0)
        if (withLev) A[i][n + 1] = unit(x, y, le.x, le.y, nx, ny, this.core2 * 0.25)
        // vent + sillage existant (indices ≥ n du tableau compact)
        let u = 0
        let v = 0
        for (let k = n; k < nb; k++) {
          const rx = x - this.fx[k]
          const ry = y - this.fy[k]
          const g = this.fg[k] / (rx * rx + ry * ry + this.core2)
          u += g * ry
          v -= g * rx
        }
        A[i][m] = -((ca + u / TAU) * nx + (sa + v / TAU) * ny)
      }
      let shed = 0
      for (const w of this.wake) shed += w.g
      for (let j = 0; j < m; j++) A[n][j] = 1
      A[n][m] = -this.lost - shed
      if (withLev) {
        A[n + 1][0] = 1
        A[n + 1][m] = this.lesp * Math.sign(this.bound0 || 1)
      }
      return gauss(A)
    }
    let sol = solve(false)
    this.bound0 = sol[0]
    this.shedding = Math.abs(sol[0]) > this.lesp
    if (this.shedding) sol = solve(true)

    for (let i = 0; i < n; i++) this.bound[i] = sol[i]
    this.wake.push({ x: te.x, y: te.y, g: sol[n], age: 0 })
    if (this.shedding) this.wake.push({ x: le.x, y: le.y, g: sol[n + 1], age: 0 })
    this.gamma = this.bound.reduce((s, g) => s + g, 0)
    this.pack()
    this.time += dt
  }
}

function gauss(A) {
  const m = A.length
  for (let c = 0; c < m; c++) {
    let p = c
    for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r
    ;[A[c], A[p]] = [A[p], A[c]]
    for (let r = c + 1; r < m; r++) {
      const f = A[r][c] / A[c][c]
      if (f) for (let k = c; k <= m; k++) A[r][k] -= f * A[c][k]
    }
  }
  const x = new Float64Array(m)
  for (let r = m - 1; r >= 0; r--) {
    let s = A[r][m]
    for (let k = r + 1; k < m; k++) s -= A[r][k] * x[k]
    x[r] = s / A[r][r]
  }
  return x
}
