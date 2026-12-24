// tokens-bin.mjs — компактен бинарен формат за списъци от цели числа.
//
// Формат:
//   [4 байта: брой числа, uint32 LE]
//   [за всяко число: varint(zigzag(delta))]
//
// delta[0] = numbers[0]
// delta[i] = numbers[i] - numbers[i-1]  (i > 0)
//
// Тъй като числата са сортирани, делтите са малки → varint е 1-2 байта.

/**
 * Кодираща функция: number[] → Buffer
 */
export function encode(numbers) {
  const bytes = [];
  // header: брой числа (uint32 LE)
  const count = numbers.length;
  bytes.push(count & 0xff, (count >>> 8) & 0xff, (count >>> 16) & 0xff, (count >>> 24) & 0xff);

  let prev = 0;
  for (let i = 0; i < count; i++) {
    const delta = numbers[i] - prev;
    prev = numbers[i];
    // zigzag: -1→1, 1→2, -2→3, 2→4 ...
    const zz = (delta << 1) ^ (delta >> 31);
    // varint
    let n = zz >>> 0; // unsigned 32-bit
    while (n > 0x7f) {
      bytes.push((n & 0x7f) | 0x80);
      n >>>= 7;
    }
    bytes.push(n & 0x7f);
  }
  return Buffer.from(bytes);
}

/**
 * Декодираща функция: Buffer → number[]
 */
export function decode(buf) {
  const count = buf.readUInt32LE(0);
  const result = new Array(count);
  let offset = 4;
  let prev = 0;

  for (let i = 0; i < count; i++) {
    // decode varint
    let zz = 0;
    let shift = 0;
    while (true) {
      const byte = buf[offset++];
      zz |= (byte & 0x7f) << shift;
      if ((byte & 0x80) === 0) break;
      shift += 7;
    }
    // unzigzag
    const delta = (zz >>> 1) ^ -(zz & 1);
    prev += delta;
    result[i] = prev;
  }
  return result;
}
