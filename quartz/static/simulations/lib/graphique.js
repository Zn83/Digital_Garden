/** Courbes en fonction du temps, dessinées dans un canvas. Une seule échelle par graphique. */

/** Graduations rondes (1, 2 ou 5 × 10ⁿ) couvrant [min, max]. */
function ticks(min, max, count = 4) {
  const raw = (max - min) / count || 1
  const p = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw * 0.999)
  const out = []
  for (let i = Math.floor(min / step + 1e-9); i * step < max + step * 0.999; i++) out.push(i * step)
  return out
}

/**
 * box    { x, y, w, h }      place disponible
 * rows   [[t, a, b…], …]     mesures, par temps croissant
 * series [{ name, color, at }]  `at` = indice de la mesure dans une ligne
 * hover  temps pointé, ou null
 */
export function timeChart(
  ctx,
  { box, rows, series, title, format, minMax, range: [t0, t1], hover, colors },
) {
  const { font, text, muted, line } = colors
  const write = (s, x, y, { color = muted, align = "left", weight = 400, size = 13 } = {}) => {
    ctx.font = `${weight} ${size}px ${font}`
    ctx.textAlign = align
    ctx.textBaseline = "middle"
    ctx.fillStyle = color
    ctx.fillText(s, x, y)
    return ctx.measureText(s).width
  }
  const visible = rows.filter((r) => r[0] >= t0)
  const all = visible.flatMap((r) => series.map((s) => r[s.at]))
  const marks = ticks(Math.min(0, ...all), Math.max(minMax, ...all))
  const [lo, hi] = [marks[0], marks.at(-1)]
  const left = box.x + 44
  const right = box.x + box.w - 10
  const top = box.y + (series.length > 1 ? 48 : 30)
  const bottom = box.y + box.h - 22
  const X = (t) => left + ((t - t0) / (t1 - t0)) * (right - left)
  const Y = (v) => bottom - ((v - lo) / (hi - lo)) * (bottom - top)

  write(title, box.x, box.y + 9, { color: text, weight: 600, size: 14 })

  ctx.lineWidth = 1
  for (const m of marks) {
    ctx.strokeStyle = line
    ctx.globalAlpha = Math.abs(m) < 1e-9 ? 0.9 : 0.35
    ctx.beginPath()
    ctx.moveTo(left, Math.round(Y(m)) + 0.5)
    ctx.lineTo(right, Math.round(Y(m)) + 0.5)
    ctx.stroke()
    ctx.globalAlpha = 1
    write(format(m), left - 8, Y(m), { align: "right" })
  }
  const step = t1 - t0 > 20 && right - left < 260 ? 10 : 5
  for (let t = Math.ceil(t0 / step) * step; t <= t1; t += step)
    write(`${t} s`, X(t), bottom + 13, { align: "center" })

  const pointed = hover === null ? null : visible.findLast((r) => r[0] <= hover)
  const shown = pointed ?? visible.at(-1)

  // légende, avec la valeur du moment ou celle du temps pointé
  if (series.length > 1) {
    let x = box.x
    for (const s of series) {
      ctx.fillStyle = s.color
      ctx.fillRect(x, box.y + 28, 14, 3)
      x += 20
      x += write(s.name, x, box.y + 30) + 16
    }
  }

  ctx.lineWidth = 2
  ctx.lineJoin = ctx.lineCap = "round"
  for (const s of series) {
    ctx.strokeStyle = s.color
    ctx.beginPath()
    visible.forEach((r, i) => ctx[i ? "lineTo" : "moveTo"](X(r[0]), Y(r[s.at])))
    ctx.stroke()
  }
  if (!shown) return
  if (pointed) {
    ctx.strokeStyle = muted
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(X(shown[0]), top)
    ctx.lineTo(X(shown[0]), bottom)
    ctx.stroke()
  }
  for (const s of series) {
    ctx.fillStyle = s.color
    ctx.beginPath()
    ctx.arc(X(shown[0]), Y(shown[s.at]), 4.5, 0, 7)
    ctx.fill()
  }
  if (pointed) {
    const s = `${Math.round(shown[0])} s : ${series.map((e) => format(shown[e.at], true)).join(" / ")}`
    const near = X(shown[0]) > (left + right) / 2
    write(s, X(shown[0]) + (near ? -8 : 8), top + 6, {
      color: text,
      weight: 600,
      align: near ? "right" : "left",
    })
  }
  return { left, right }
}
