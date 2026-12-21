// Parses lines like "front :: back" into cards. Returns the cards and the number of skipped lines.
export function parseBulk(text) {
  const cards = []
  let skipped = 0
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    const i = line.indexOf('::')
    const front = i === -1 ? '' : line.slice(0, i).trim()
    const back = i === -1 ? '' : line.slice(i + 2).trim()
    if (front && back) cards.push({ front, back })
    else skipped += 1
  }
  return { cards, skipped }
}
