// The source MP4 is stored in four byte ranges. Serve one ordinary, seekable
// file so browsers can use HTTP range requests and native playback controls.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const target = fileURLToPath(new URL('../public/tour/nthawi-tutorial.mp4', import.meta.url))
const checksum = '1a8e955cf01f525c040c7079e4159627b4421ff72d2b8e8b7d2dd7729a98eb72'
const matches = bytes => createHash('sha256').update(bytes).digest('hex') === checksum

if (!existsSync(target) || !matches(readFileSync(target))) {
  const parts = ['000', '001', '002', '003'].map(number =>
    readFileSync(new URL(`../media/tutorial/tutorial.${number}`, import.meta.url)))
  const video = Buffer.concat(parts)
  if (!matches(video)) throw new Error('Incomplete Nthawi tutorial. Check the four files in media/tutorial.')
  const temporary = target + '.' + process.pid + '.tmp'
  writeFileSync(temporary, video)
  renameSync(temporary, target)
}
