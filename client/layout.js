// Keep the highest ranked peers nearest the viewer, then group neighbours by discipline.
export function positions(nodes, stretch, compact) {
  const inner = compact ? 0 : Math.min(5, Math.floor(nodes.length / 3))
  const points = []
  for (const [band, entries] of [nodes.slice(0, inner), nodes.slice(inner)].entries()) {
    const radius = band ? (nodes.length < 4 ? 200 : 258) : 136
    const sorted = entries.sort((a, b) => a.category.localeCompare(b.category))
    for (const [i, p] of sorted.entries()) {
      const angle =
        (2 * Math.PI * (i + (band && sorted.length % 2 === 0 ? 0.5 : 0))) / sorted.length - Math.PI / 2
      points.push({ p, x: Math.cos(angle) * radius * stretch, y: Math.sin(angle) * radius, band })
    }
  }
  // Reserve node and center bounds before placing horizontal labels.
  const r = compact ? 42 : 29
  const boxes = [...points, { x: 0, y: 6 }].map(({ x, y }) => ({ x, y, w: r + 5, h: r + 6 }))
  return points.map((point) => {
    const { x, y, p } = point
    const name = p.name.length > 14 ? p.name.slice(0, 12) + '…' : p.name
    const width = Math.min(compact ? 170 : 120, Math.max(44, name.length * (compact ? 15 : 9)))
    const h = compact ? 17 : 12
    const dy = r + h + 10
    const dx = width / 2 + r + 10
    const offset = y < 0 ? -dy : dy
    const choices = [
      [0, offset],
      [0, -offset],
      [dx, 0],
      [-dx, 0],
      [dx, dy],
      [-dx, dy],
      [dx, -dy],
      [-dx, -dy],
    ]
    for (const [a, b] of choices) {
      const u = Math.max(-340 * stretch + width / 2, Math.min(340 * stretch - width / 2, x + a))
      const v = y + b
      if (
        Math.abs(v) + h > 344 ||
        boxes.some(
          (box) => Math.abs(box.x - u) < box.w + width / 2 + 3 && Math.abs(box.y - v) < box.h + h + 3,
        )
      )
        continue
      boxes.push({ x: u, y: v, w: width / 2, h })
      return { ...point, label: { name, x: u - x, y: b, width } }
    }
    return { ...point, label: null }
  })
}
