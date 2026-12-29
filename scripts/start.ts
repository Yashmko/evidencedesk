import { fork } from 'node:child_process'
const server = fork('src/server.ts')
const worker = fork('src/worker.ts')
let stopping = false
function stop(code: number) {
  if (stopping) return
  stopping = true
  server.kill()
  worker.kill()
  process.exitCode = code
}
server.on('exit', (code) => stop(code ?? 1))
worker.on('exit', () => {
  if (!stopping) console.log('Worker stopped. Run npm run worker in another terminal to resume.')
})
process.on('SIGINT', () => stop(0))
process.on('SIGTERM', () => stop(0))
