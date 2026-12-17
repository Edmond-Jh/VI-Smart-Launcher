const fs = require('node:fs')
const { version } = require('../package.json')
if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version) ||
    version.split('.').some(part => Number(part) > 65534)) {
  throw new Error('Use a numeric major.minor.patch version with each component below 65535.')
}
const tag = 'v' + version
function checkTag(value) {
  if (value !== tag) throw new Error('Expected ' + tag + ' from package.json, received ' + value)
}
function writeVersion() {
  const full = version + '.0'
  fs.writeFileSync('dist/Version.cs', [
    'using System.Reflection;',
    '[assembly:AssemblyVersion("' + full + '")]',
    '[assembly:AssemblyFileVersion("' + full + '")]',
    '[assembly:AssemblyInformationalVersion("' + version + '")]',
    '[assembly:AssemblyCopyright("Copyright (c) 2026 Edmond")]',
    ''
  ].join('\n'))
}
if (require.main === module) {
  if (process.argv[2]) checkTag(process.argv[2])
  console.log(tag)
}
module.exports = { version, tag, writeVersion, checkTag }
