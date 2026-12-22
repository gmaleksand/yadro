const разрешено = process.stdout.isTTY && !process.env.NO_COLOR;
export const цветове = разрешено;

const ц = (код) => (текст) => (разрешено ? `\x1b[${код}m${текст}\x1b[0m` : String(текст));

export const удебелен = ц('1');
export const приглушен = ц('2');
export const сив = ц('90');
export const червен = ц('31');
export const зелен = ц('32');
export const жълт = ц('33');
export const магента = ц('35');
export const циан = ц('36');

export function съкрати(текст, макс = 50 * 1024) {
  текст = String(текст);
  if (Buffer.byteLength(текст) <= макс) return текст;
  return текст.slice(0, макс) + '\n… [изходът е съкратен]';
}
