import { inflateSync } from 'node:zlib';

/** The pixels of a PNG as Playwright writes it (8 bit, RGB or RGBA, not interlaced). */
export interface Pixels {
  width: number;
  height: number;
  /** Red, green and blue of one pixel, each 0 to 255. */
  at(x: number, y: number): [number, number, number];
}

/**
 * Decodes a screenshot, so a test can look at what was really painted. Only a screenshot of
 * the whole window shows what the browser composes; the canvas alone can be right while the
 * page hides it.
 */
export function decodePng(png: Buffer): Pixels {
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  const colourType = png.readUInt8(25);
  if (png.readUInt8(24) !== 8 || (colourType !== 2 && colourType !== 6)) {
    throw new Error(`unsupported PNG: depth ${png.readUInt8(24)}, colour type ${colourType}`);
  }
  const channels = colourType === 6 ? 4 : 3;
  const chunks: Buffer[] = [];
  for (let offset = 8; offset < png.length;) {
    const length = png.readUInt32BE(offset);
    if (png.toString('latin1', offset + 4, offset + 8) === 'IDAT') {
      chunks.push(png.subarray(offset + 8, offset + 8 + length));
    }
    offset += length + 12;
  }
  const raw = inflateSync(Buffer.concat(chunks));
  const stride = width * channels;
  const data = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)] ?? 0;
    for (let i = 0; i < stride; i++) {
      const value = raw[y * (stride + 1) + 1 + i] ?? 0;
      const left = i >= channels ? (data[y * stride + i - channels] ?? 0) : 0;
      const up = y > 0 ? (data[(y - 1) * stride + i] ?? 0) : 0;
      const corner = y > 0 && i >= channels ? (data[(y - 1) * stride + i - channels] ?? 0) : 0;
      let predicted = 0;
      if (filter === 1) predicted = left;
      else if (filter === 2) predicted = up;
      else if (filter === 3) predicted = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - corner;
        const [a, b, c] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
        predicted = a <= b && a <= c ? left : b <= c ? up : corner;
      }
      data[y * stride + i] = (value + predicted) & 255;
    }
  }
  return {
    width,
    height,
    at: (x, y) => {
      const i = y * stride + x * channels;
      return [data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0];
    },
  };
}
