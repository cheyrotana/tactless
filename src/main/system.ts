import { statfs } from 'node:fs/promises'
import { cpus, freemem, totalmem } from 'node:os'

let last = { busy: 0, all: 0 }

function cpu(): number {
  let busy = 0
  let all = 0
  for (const { times } of cpus()) {
    const sum = times.user + times.nice + times.sys + times.idle + times.irq
    all += sum
    busy += sum - times.idle
  }
  const share = all > last.all ? (busy - last.busy) / (all - last.all) : 0
  last = { busy, all }
  return Math.round(share * 100)
}

export async function measure(): Promise<{ cpu: number; memory: number; disk: number }> {
  const disk = await statfs(process.env['SystemDrive'] ? process.env['SystemDrive'] + '\\' : '/')
  return {
    cpu: cpu(),
    memory: Math.round((1 - freemem() / totalmem()) * 100),
    disk: Math.round((1 - disk.bavail / disk.blocks) * 100)
  }
}
