const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { execFileSync } = require('node:child_process')
const { version, tag, checkTag } = require('./version.cjs')
if (process.argv[2]) checkTag(process.argv[2])
const dir = path.join('dist', 'release', tag)
const files = ['VI-Smart-Launcher.exe', 'Setup.exe']
const expected = version + '.0'
const versions = execFileSync('powershell.exe', [
  '-NoProfile', '-NonInteractive', '-Command',
  "Get-Item -LiteralPath 'dist/VI-Smart-Launcher.exe','dist/Setup.exe' | ForEach-Object { $_.VersionInfo.FileVersion }"
], { encoding: 'utf8', windowsHide: true }).trim().split(/\r?\n/)
if (versions.length !== files.length || versions.some(v => v !== expected)) {
  throw new Error('Binary version mismatch. Rebuild before packaging ' + tag)
}
fs.mkdirSync(dir, { recursive: true })
const checksums = []
for (const name of files) {
  const data = fs.readFileSync(path.join('dist', name))
  if (data.subarray(0, 2).toString() !== 'MZ') throw new Error('Invalid Windows file ' + name)
  fs.writeFileSync(path.join(dir, name), data)
  checksums.push(createHash('sha256').update(data).digest('hex') + '  ' + name)
}
fs.writeFileSync(path.join(dir, 'SHA256SUMS.txt'), checksums.join('\n') + '\n')
console.log('Windows x64 release ready in ' + dir)
