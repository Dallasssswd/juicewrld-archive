const TIMESTAMP_PATTERN = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g

export function parseLrc(text) {
  const offsetMatch = text.match(/^\[offset:\s*(-?\d+)\s*\]/im)
  const offset = offsetMatch ? Number(offsetMatch[1]) / 1000 : 0
  const lines = []
  let order = 0

  for (const rawLine of text.split(/\r?\n/)) {
    const matches = [...rawLine.matchAll(TIMESTAMP_PATTERN)]
    const lyric = rawLine.replace(TIMESTAMP_PATTERN, '').trim()
    if (!lyric || !matches.length) continue

    for (const match of matches) {
      const minutes = Number(match[1])
      const seconds = Number(match[2])
      const fraction = match[3] || '0'
      const milliseconds = Number(fraction.padEnd(3, '0').slice(0, 3))
      const time = Math.max(0, minutes * 60 + seconds + milliseconds / 1000 + offset)
      lines.push({ time, text: lyric, order: order++ })
    }
  }

  return lines
    .sort((a, b) => a.time - b.time || a.order - b.order)
    .map(({ time, text }) => ({ time, text }))
}

export function findActiveLyric(lines, time) {
  let low = 0
  let high = lines.length - 1
  let active = -1

  while (low <= high) {
    const middle = Math.floor((low + high) / 2)
    if (lines[middle].time <= time) {
      active = middle
      low = middle + 1
    } else {
      high = middle - 1
    }
  }

  return active
}
