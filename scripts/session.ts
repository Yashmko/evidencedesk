import { fork, type ChildProcess } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { setTimeout as wait } from 'node:timers/promises'
import { once } from 'node:events'
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
export const engine = () =>
  chromium.launch({
    executablePath:
      process.env.CHROME_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  })
export async function session(port: number, pace: number) {
  const env = {
    ...process.env,
    DESK_DIR: mkdtempSync(tmpdir() + '/desk-ui-'),
    PORT: String(port),
    DESK_PACE: String(pace),
  }
  const url = 'http://127.0.0.1:' + port
  let server: ChildProcess, worker: ChildProcess
  async function stop(p: ChildProcess) {
    if (!p || p.exitCode !== null || p.signalCode !== null) return
    const end = once(p, 'exit')
    p.kill('SIGKILL')
    await end
  }
  const startWorker = () => {
    worker = fork('src/worker.ts', [], { env })
    return worker.pid
  }
  const startServer = async () => {
    server = fork('src/server.ts', [], { env })
    for (let i = 0; i < 100; i++) {
      if (server.exitCode !== null) throw Error('Server could not start')
      try {
        if ((await fetch(url + '/api/config')).ok) return
      } catch {}
      await wait(100)
    }
    throw Error('Server readiness timeout')
  }
  await startServer()
  startWorker()
  return {
    url,
    startWorker,
    workerPid: () => worker.pid,
    stopWorker: () => stop(worker),
    restart: async () => {
      await stop(server)
      await startServer()
    },
    close: () => Promise.all([stop(server), stop(worker)]),
  }
}
