import { fromBufferPromise } from 'yauzl'
import { SaxesParser } from 'saxes'

// Read only the main document. No filesystem extraction or relationships.
export async function docx(buffer: Buffer) {
  const archive = await fromBufferPromise(buffer)
  try {
    if (archive.entryCount > 1000) throw Error('Too many Word parts.')
    for await (const entry of archive.eachEntry()) {
      if (entry.fileName !== 'word/document.xml') continue
      if (entry.uncompressedSize > 4 * 1024 * 1024 || entry.isEncrypted())
        throw Error('Oversize or encrypted document.')
      const parser = new SaxesParser({ xmlns: true })
      const stream = await archive.openReadStreamPromise(entry)
      let text = '',
        inside = false
      const decoder = new TextDecoder('utf8', { fatal: true })
      const ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
      parser.on('doctype', () => {
        throw Error('Unexpected doctype.')
      })
      parser.on('opentag', (node) => {
        if (node.uri !== ns) return
        if (node.local === 't') inside = true
        if (node.local === 'tab') text += '\t'
        if (node.local === 'br') text += '\n'
      })
      parser.on('text', (s) => {
        if (inside) text += s
      })
      parser.on('closetag', (node) => {
        if (node.uri !== ns) return
        if (node.local === 't') inside = false
        if (node.local === 'p') text += '\n'
      })
      for await (const chunk of stream) parser.write(decoder.decode(chunk, { stream: true }))
      parser.write(decoder.decode()).close()
      return [text]
    }
    throw Error('Missing document body.')
  } finally {
    archive.close()
  }
}
