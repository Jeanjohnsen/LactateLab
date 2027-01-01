// Just enough of a reader for the published spreadsheets that validate.ts needs, so the repo gains no dependency.
// Not for files from strangers: it trusts the file to be well formed.

import { readFileSync } from 'node:fs'
import { inflateRawSync } from 'node:zlib'

export type Cell = string | number | undefined
export interface Sheet {
  name: string
  rows: () => Cell[][]
}

/** The files in a zip archive, unpacked when asked for. */
function unzip(path: string): Map<string, () => string> {
  const b = readFileSync(path)
  let end = b.length - 22
  while (end >= 0 && b.readUInt32LE(end) !== 0x06054b50) end--
  if (end < 0) throw new Error(`${path} is not an xlsx file`)
  const files = new Map<string, () => string>()
  let at = b.readUInt32LE(end + 16)
  for (let left = b.readUInt16LE(end + 10); left > 0; left--) {
    const packed = b.readUInt16LE(at + 10) !== 0
    const size = b.readUInt32LE(at + 20)
    const nameLength = b.readUInt16LE(at + 28)
    const offset = b.readUInt32LE(at + 42)
    files.set(b.toString('utf8', at + 46, at + 46 + nameLength), () => {
      const start = offset + 30 + b.readUInt16LE(offset + 26) + b.readUInt16LE(offset + 28)
      const data = b.subarray(start, start + size)
      return (packed ? inflateRawSync(data) : data).toString('utf8')
    })
    at += 46 + nameLength + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32)
  }
  return files
}

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|quot|apos|amp);/gi, (_, e: string) =>
    ENTITIES[e] ?? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))))

const attribute = (tag: string, name: string) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag)?.[1] ?? ''

export function sheets(path: string): Sheet[] {
  const files = unzip(path)
  const text = (name: string) => files.get(name)?.() ?? ''
  const shared = [...text('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    decode([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')))
  const targets = new Map([...text('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\s[^>]*>/g)].map(([tag]) =>
    [attribute(tag, 'Id'), attribute(tag, 'Target').replace(/^\/?(xl\/)?/, 'xl/')]))

  const read = (file: string): Cell[][] => {
    const rows: Cell[][] = []
    for (const r of text(file).matchAll(/<row\s([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const row: Cell[] = []
      for (const c of (r[2] ?? '').matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        let column = 0
        for (const letter of attribute(c[1], 'r').replace(/\d/g, '')) column = column * 26 + letter.charCodeAt(0) - 64
        const value = /<v[^>]*>([\s\S]*?)<\/v>/.exec(c[2] ?? '')?.[1]
        const type = attribute(c[1], 't')
        if (value === undefined) continue
        row[column - 1] = type === 's' ? shared[Number(value)] : type === 'str' || type === 'e' ? decode(value) : Number(value)
      }
      rows[Number(attribute(r[1], 'r')) - 1] = row
    }
    return Array.from(rows, (row) => row ?? [])
  }
  return [...text('xl/workbook.xml').matchAll(/<sheet\s[^>]*>/g)].map(([tag]) => ({
    name: decode(attribute(tag, 'name')),
    rows: () => read(targets.get(attribute(tag, 'r:id'))!),
  }))
}
