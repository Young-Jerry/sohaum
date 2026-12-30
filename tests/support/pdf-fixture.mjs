// A small original PDF used only by local tests.
export function fixturePdf(padding = 0) {
  const stream = text => {
    const content = 'BT /F1 18 Tf 72 720 Td (' + text + ') Tj ET\n'
    return '<< /Length ' + Buffer.byteLength(content) + ' >>\nstream\n' + content + 'endstream'
  }
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 5 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 7 0 R >> >> /Contents 4 0 R >>',
    stream('First test page'),
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 7 0 R >> >> /Contents 6 0 R >>',
    stream('Second test page'),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Title (Reader test) /Author (Local fixture) >>'
  ]
  let pdf = '%PDF-1.4\n' + (padding ? '%' + 'x'.repeat(padding) + '\n' : '')
  const offsets = [0]
  objects.forEach((obj, i) => {
    offsets.push(Buffer.byteLength(pdf))
    pdf += (i+1) + ' 0 obj\n' + obj + '\nendobj\n'
  })
  const xref = Buffer.byteLength(pdf)
  pdf += 'xref\n0 ' + offsets.length + '\n0000000000 65535 f \n'
  for (const offset of offsets.slice(1)) pdf += String(offset).padStart(10, '0') + ' 00000 n \n'
  pdf += 'trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R /Info 8 0 R >>\nstartxref\n' + xref + '\n%%EOF\n'
  return Buffer.from(pdf)
}
