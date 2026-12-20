const fs = require('fs'),
  path = require('path'),
  cp = require('child_process'),
  esbuild = require('esbuild')
const base = process.env.VI_MODULES || path.resolve('node_modules')
const modules = (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean)
const dist = path.resolve('dist')
fs.mkdirSync(dist, { recursive: true })
const { writeVersion, version } = require('./version.cjs')
writeVersion()
const csc = path.join(process.env.WINDIR, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe')
function compile(out, src, assets, extra = []) {
  const args = [
    '/nologo',
    '/target:winexe',
    '/optimize+',
    '/platform:x64',
    '/codepage:65001',
    '/win32icon:' + path.resolve('dist/app.ico'),
    '/out:' + path.join(dist, out),
    path.join(dist, 'Version.cs'),
    ...extra,
    ...src.map((f) => path.resolve(f)),
    ...assets.map((a) => '/resource:' + path.resolve('dist', a) + ',' + a),
  ]
  cp.execFileSync(csc, args, { stdio: 'inherit' })
}
async function build() {
  if (
    !fs.existsSync('dist/app.ico') ||
    !fs.existsSync('dist/bay.webp') ||
    fs.statSync('tools/coast.cjs').mtimeMs > fs.statSync('dist/bay.webp').mtimeMs
  )
    await require('./coast.cjs')()
  const icons = require('lucide')
  const use =
    'LayoutGrid Cpu Gpu MemoryStick HardDrive ShieldCheck SlidersHorizontal RefreshCw FolderPlus GitCompareArrows ArrowUpRight ChevronRight ChevronLeft ChevronsUpDown Search Play Star X FolderOpen CircleCheck CircleAlert Monitor Database Languages ArrowRight ArrowLeft FileCheck2 Fingerprint TriangleAlert Info Upload Trash2 Link Settings2 Gauge Zap CloudDownload RotateCcw Gamepad2 Activity CircleHelp Copy Check Shield ListFilter Clock3'.split(
      ' ',
    )
  fs.writeFileSync('dist/icons.json', JSON.stringify(Object.fromEntries(use.map((k) => [k, icons[k]]))))
  let notices = 'VI Smart Launcher | Open source notices\n'
  notices += '\n' + fs.readFileSync('LICENSE', 'utf8') + '\n'
  for (const m of ['react', 'react-dom', 'scheduler', 'tailwindcss', 'lucide']) {
    let dir = path.dirname(require.resolve(m + '/package.json'))
    notices +=
      '\n' +
      m +
      '\n' +
      fs.readFileSync(
        path.join(
          dir,
          fs.readdirSync(dir).find((f) => /^LICEN[SC]E(\.|$)/i.test(f)),
        ),
        'utf8',
      ) +
      '\n'
  }
  fs.writeFileSync('dist/notices.txt', notices)
  const ts = require('typescript')
  const cfg = {
    compilerOptions: {
      strict: true,
      noEmit: true,
      esModuleInterop: true,
      skipLibCheck: true,
      target: 'ES2021',
      jsx: 'react-jsx',
      moduleResolution: 'node',
      module: 'ESNext',
      resolveJsonModule: true,
      baseUrl: base,
      typeRoots: [path.join(base, '@types')],
      paths: {
        react: ['@types/react'],
        'react/*': ['@types/react/*'],
        'react-dom/*': ['@types/react-dom/*'],
      },
    },
    include: ['app/*.ts', 'app/*.tsx'],
  }
  const c = ts.parseJsonConfigFileContent(cfg, ts.sys, process.cwd())
  const prog = ts.createProgram(c.fileNames, c.options)
  const errors = ts.getPreEmitDiagnostics(prog)
  if (errors.length) {
    console.error(
      ts.formatDiagnosticsWithColorAndContext(errors, {
        getCurrentDirectory: () => process.cwd(),
        getCanonicalFileName: (f) => f,
        getNewLine: () => '\n',
      }),
    )
    process.exit(1)
  }
  console.log('TypeScript checked')
  await esbuild.build({
    entryPoints: ['app/index.tsx'],
    bundle: true,
    minify: true,
    jsx: 'automatic',
    outfile: 'dist/main.js',
    define: {
      'process.env.NODE_ENV': '"production"',
      APP_VERSION: JSON.stringify(version),
    },
    nodePaths: modules,
    target: 'chrome110',
    legalComments: 'inline',
  })
  let css = await require('postcss')([
    require('tailwindcss')({ content: ['./app/*.tsx'], corePlugins: { preflight: false } }),
  ]).process(fs.readFileSync('app/style.css', 'utf8'), { from: 'app/style.css' })
  fs.writeFileSync('dist/style.css', css.css)
  fs.copyFileSync('app/index.html', 'dist/index.html')
  compile(
    'VI-Smart-Launcher.exe',
    ['native/Device.cs', 'native/Launcher.cs', 'native/Library.cs', 'native/Project.cs', 'native/Updater.cs'],
    ['index.html', 'main.js', 'style.css', 'app.ico', 'bay.webp', 'notices.txt'],
    ['/r:System.Web.Extensions.dll', '/r:System.IO.Compression.dll'],
  )
  compile('Setup.exe', ['native/Setup.cs'], ['VI-Smart-Launcher.exe'])
  console.log('Windows app and setup built')
}
build().catch((e) => {
  console.error(e)
  process.exit(1)
})
