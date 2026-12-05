import { cpSync, mkdirSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { resolve } from 'node:path'

const root = resolve('.')
const standalone = resolve(root, '.next/standalone')
mkdirSync(resolve(standalone, '.next'), { recursive: true })
cpSync(resolve(root, '.next/static'), resolve(standalone, '.next/static'), { recursive: true, force: true })
mkdirSync(resolve(standalone, 'public'), { recursive: true })
cpSync(resolve(root, 'public'), resolve(standalone, 'public'), { recursive: true, force: true })
const child = spawn(process.execPath, ['server.js'], {
  cwd: standalone,
  env: process.env,
  stdio: 'inherit',
})
let stopping = false
const stop = (signal) => {
  if (stopping) return
  stopping = true
  child.kill(signal)
}
process.on('SIGINT', () => stop('SIGINT'))
process.on('SIGTERM', () => stop('SIGTERM'))
child.on('exit', (code, signal) => process.exit(stopping ? 0 : code ?? (signal ? 1 : 0)))
