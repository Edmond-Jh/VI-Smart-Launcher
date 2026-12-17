// Original vector scenery for the launcher. Generated at build time.
const sharp = require('sharp'),
  fs = require('fs')
let seed = 1723
const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
function coast() {
  let svg = '<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="620" viewBox="0 0 1200 310">'
  function add(s) {
    svg += s
  }
  function rect(x, y, w, h, c, a = 1) {
    add(
      '<rect x="' +
        x +
        '" y="' +
        y +
        '" width="' +
        w +
        '" height="' +
        h +
        '" fill="' +
        c +
        '" opacity="' +
        a +
        '"/>',
    )
  }
  function path(d, c, attr = '') {
    add('<path d="' + d + '" fill="' + c + '" ' + attr + '/>')
  }
  function line(x, y, x2, y2, c, w, a) {
    path(
      'M' + x + ' ' + y + 'L' + x2 + ' ' + y2,
      'none',
      'stroke="' + c + '" stroke-width="' + w + '" opacity="' + a + '"',
    )
  }
  function grad(id, colors, radial = false) {
    let tag = radial ? 'radialGradient' : 'linearGradient'
    add(
      '<' +
        tag +
        ' id="' +
        id +
        '" ' +
        (radial ? '' : 'x2="0" y2="1"') +
        '>' +
        colors
          .map(
            ([v, c, a = 1]) =>
              '<stop offset="' + v + '" stop-color="' + c + '" stop-opacity="' + a + '"/>',
          )
          .join('') +
        '</' +
        tag +
        '>',
    )
  }
  add('<defs>')
  grad('sky', [
    [0, '#342060'],
    [0.25, '#934691'],
    [0.51, '#f87282'],
    [0.78, '#ffa16d'],
    [1, '#ffd181'],
  ])
  grad('sun', [
    [0, '#fffada'],
    [0.64, '#ffdca0'],
    [1, '#ff9941'],
  ])
  grad(
    'glow',
    [
      [0, '#fffba5', 0.98],
      [0.34, '#ffb742', 0.79],
      [0.7, '#ff7370', 0.26],
      [1, '#fa4670', 0],
    ],
    true,
  )
  grad('water', [
    [0, '#ea6b80'],
    [0.2, '#ac487b'],
    [0.58, '#542762'],
    [1, '#1a143d'],
  ])
  grad(
    'shine',
    [
      [0, '#fff4bf', 0.96],
      [0.44, '#ffa156', 0.72],
      [1, '#f22d59', 0],
    ],
    true,
  )
  grad('haze', [
    [0, '#0e0922', 0],
    [0.85, '#180d31', 0.15],
    [1, '#090815', 0.84],
  ])
  add('</defs>')
  rect(0, 0, 1200, 233, 'url(#sky)')
  add('<ellipse cx="820" cy="142" rx="395" ry="260" fill="url(#glow)"/>')
  for (let i = 0; i < 200; i++) {
    const y = r() * 162,
      x = 350 + r() * 865,
      w = r() * 78
    path(
      'M' + x + ' ' + y + ' q' + w + ' -' + r() * 7 + ' ' + w * 2 + ' -' + r() * 4 + ' z',
      i % 3 === 0 ? '#ffe9b0' : '#ff8293',
      'opacity="' + (0.04 + r() * 0.26) + '"',
    )
  }
  add('<circle cx="820" cy="142" r="73" fill="url(#sun)"/>')
  for (let i = 0; i < 7; i++) rect(744, 145 + i * 9, 152, 1 + i * 0.7, '#ff965a', 0.67)
  for (let i = 0; i < 38; i++) rect(400 + r() * 800, r() * 66, r() + 0.25, 1, '#fff', 0.7)
  for (let i = 0; i < 9; i++) {
    let x = 668 + r() * 225,
      y = 32 + r() * 73,
      size = 2 + r() * 4
    path(
      'M' +
        x +
        ' ' +
        y +
        'q' +
        size +
        ' -1 ' +
        size * 1.6 +
        ' ' +
        size * 0.5 +
        ' q' +
        size * 0.72 +
        ' -' +
        size +
        ' ' +
        size * 1.6 +
        ' -' +
        size * 0.8 +
        ' q-' +
        size +
        ' .3 -' +
        size * 1.6 +
        ' ' +
        size * 1.32 +
        ' z',
      '#481e48',
    )
  }
  let towers = []
  for (let j = 0; j < 3; j++) {
    for (let x = 240; x < 1220; ) {
      let h =
        8 + r() * 42 + (j === 0 ? 0 : Math.pow(r(), 2) * ((x > 885 && x < 1080) || x < 735 ? 107 : 10))
      if (x > 744 && x < 875) h *= 0.55
      const w = 8 + r() * 23 + j * 4,
        base = 209 + j * 11,
        y = base - h,
        c = ['#be5470', '#68285c', '#251747'][j],
        edge = ['#e77870', '#b6476f', '#562260'][j]
      add('<g opacity="' + [0.48, 0.78, 1][j] + '">')
      rect(x, y, w, h, c)
      if (r() > 0.3) rect(x + 3, y - 4, w * 0.66, 5, c)
      if (h > 84) {
        line(x + w * 0.48, y, x + w * 0.48, y - 15, c, 0.9, 1)
        rect(x + w * 0.48 - 1, y - 16, 2, 1.3, '#ffbe94')
      }
      rect(x < 820 ? x + w * 0.74 : x, y, w * 0.26, h, edge)
      if (j) {
        let style = r()
        for (let k = y + 4; k < base - 4; k += 4) {
          if (style > 0.55) rect(x, k, w, 1.1, '#1c173f', 0.55)
          for (let l = x + 2; l < x + w - 2; l += 4) {
            if (r() > 0.56)
              rect(l, k, r() * 1.7 + 0.7, 1.1, r() > 0.3 ? '#ffc38b' : '#98dcf3', r() * 0.8 + 0.17)
          }
        }
        if (h > 55 && r() > 0.45) rect(x + 2, y, 1, h * 0.7, r() > 0.4 ? '#fc5d91' : '#7dddff', 0.85)
      }
      add('</g>')
      if (j === 2) towers.push([x, w, h])
      x += w + r() * 4
    }
  }
  rect(0, 231, 1200, 80, 'url(#water)')
  add('<ellipse cx="820" cy="231" rx="126" ry="118" fill="url(#shine)"/>')
  for (let [x, w, h] of towers) rect(x, 231, w, h * 0.51, '#211443', 0.42)
  for (let i = 0; i < 3400; i++) {
    let y = r() * 81,
      x = 300 + r() * 900,
      reflection = Math.abs(x - 820) < r() * (70 + y * 0.9)
    rect(
      x,
      231 + y,
      0.6 + r() * (3 + y * 0.17),
      0.25 + r() * 1.1,
      reflection ? (r() > 0.4 ? '#fff5b9' : '#ffb373') : r() > 0.64 ? '#ff8b89' : '#24183e',
      0.15 + r() * 0.64,
    )
  }
  for (let x = 210; x < 1210; x += 21) {
    rect(x, 219, 3, 14, '#291237')
    rect(x, 216, 1, 1, '#fff9b8')
  }
  rect(210, 218, 1010, 3, '#321438')
  rect(210, 217, 1010, 0.6, '#ffd183')
  rect(0, 0, 1200, 310, 'url(#haze)')
  function palm(x, y, scale, rotate, c) {
    add('<g transform="translate(' + x + ' ' + y + ') rotate(' + rotate + ') scale(' + scale + ')">')
    path('M-16 365 Q15 173 -4 0 L3 0 Q33 167 5 365Z', c)
    for (let j = 0; j < 14; j++) {
      let a = j * 26 + Math.round(r() * 15),
        L = 60 + r() * 94
      if (a > 62 && a < 116) L *= 0.66
      let dx = Math.cos(a * 0.01745) * L,
        dy = Math.sin(a * 0.01745) * L * 0.66
      let pt = (t) => [dx * t + Math.sin(j) * 14 * t * (1 - t), dy * t - 139 * t * (1 - t)]
      for (let k = 0; k < 37; k++) {
        let t = k / 37,
          [u, v] = pt(t),
          [u2, v2] = pt(t + 0.075),
          [u3, v3] = pt(t + 0.18),
          l = (1 - t * 0.75) * (10 + r() * 25),
          sign = dx > 0 ? 1 : -1
        let tipx = u3 + sign * l * 0.25,
          tipy = v3 + l
        path(
          'M' +
            u +
            ' ' +
            v +
            'Q' +
            (u2 + sign * 3) +
            ' ' +
            (v2 + l * 0.36) +
            ' ' +
            tipx +
            ' ' +
            tipy +
            ' L' +
            u2 +
            ' ' +
            v2 +
            'Z',
          c,
        )
        line(u, v, u2, v2, c, Math.max(1, 3 - 2 * t), 1)
      }
    }
    add('</g>')
  }
  palm(531, 104, 0.82, -11, '#211335')
  palm(452, 67, 1.2, 8, '#110e24')
  palm(1150, 123, 0.7, 9, '#211232')
  palm(1093, 33, 1.32, -12, '#100c20')
  palm(1206, 1, 1.67, 15, '#0e0a1a')
  add('</svg>')
  return svg
}
async function render() {
  const { data, info } = await sharp(Buffer.from(coast()))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  for (let i = 0; i < data.length; i += 3) {
    let n = (r() + r() - 1) * 11
    for (let k = 0; k < 3; k++) data[i + k] = Math.max(0, Math.min(255, data[i + k] + n))
  }
  await sharp(data, { raw: info }).webp({ quality: 92 }).toFile('dist/bay.webp')
  const mark =
    '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 64 64"><defs><linearGradient id="l" x2="0.35" y2="1"><stop stop-color="#ffbb68"/><stop offset=".54" stop-color="#ff6d83"/><stop offset="1" stop-color="#bc68ff"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="#14111e"/><path fill="url(#l)" d="M5 14h10l10 24 11-24h10L29 51h-9ZM50 14h10L44 51H34Z"/></svg>'
  let png = await sharp(Buffer.from(mark)).png().toBuffer()
  const h = Buffer.alloc(22)
  h[2] = 1
  h[4] = 1
  h[10] = 1
  h[12] = 32
  h.writeUInt32LE(png.length, 14)
  h.writeUInt32LE(22, 18)
  fs.writeFileSync('dist/app.ico', Buffer.concat([h, png]))
}
module.exports = render
