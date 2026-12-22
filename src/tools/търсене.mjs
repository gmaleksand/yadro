import { readdir, stat, readFile } from 'node:fs/promises';
import path from 'node:path';

const ПРОПУСКАНИ_ДИРЕКТОРИИ = new Set(['.git', 'node_modules', '.cache', '__pycache__', '.venv', 'venv']);
const МАКС_РАЗМЕР = 1024 * 1024;

async function* файлове(директория, относително = '') {
  let елементи;
  try {
    елементи = await readdir(директория, { withFileTypes: true });
  } catch {
    return;
  }
  елементи.sort((а, б) => а.name.localeCompare(б.name));
  for (const ел of елементи) {
    const път = path.join(директория, ел.name);
    const име = относително ? `${относително}/${ел.name}` : ел.name;
    if (ел.isDirectory()) {
      if (!ПРОПУСКАНИ_ДИРЕКТОРИИ.has(ел.name)) yield* файлове(път, име);
    } else if (ел.isFile()) {
      yield { път, име };
    }
  }
}

export const инструмент = {
  име: 'търсене',
  описание:
    'Търси регулярен израз във всички файлове в директория (рекурсивно). Връща съвпадения във вид „файл:ред: текст“. Пропуска .git, node_modules и бинарни файлове.',
  параметри: {
    type: 'object',
    required: ['шаблон'],
    properties: {
      шаблон: { type: 'string', description: 'Регулярен израз (синтаксис на JavaScript)' },
      директория: { type: 'string', description: 'Директорията за търсене (по подразбиране — работната директория)' },
      максимум: { type: 'number', description: 'Максимален брой съвпадения (по подразбиране 50)' },
    },
  },

  async изпълни(аргументи, контекст) {
    let рег;
    try {
      рег = new RegExp(аргументи.шаблон, 'g');
    } catch (грешка) {
      return `Грешка: невалиден регулярен израз: ${грешка.message}`;
    }
    const директория = path.resolve(контекст.директория, аргументи.директория ?? '.');
    const максимум = Math.max(1, Math.min(500, Number(аргументи.максимум) || 50));
    const резултати = [];
    let проверени = 0;

    for await (const { път, име } of файлове(директория)) {
      let инфо;
      try {
        инфо = await stat(път);
      } catch {
        continue;
      }
      if (инфо.size > МАКС_РАЗМЕР) continue;
      let текст;
      try {
        текст = await readFile(път, 'utf8');
      } catch {
        continue;
      }
      if (текст.includes('\0')) continue;
      проверени++;
      const редове = текст.split('\n');
      for (let i = 0; i < редове.length; i++) {
        рег.lastIndex = 0;
        if (рег.test(редове[i])) {
          резултати.push(`${име}:${i + 1}: ${редове[i].trim().slice(0, 200)}`);
          if (резултати.length >= максимум) {
            return `${резултати.join('\n')}\n… [спряно след ${максимум} съвпадения; проверени ${проверени} файла]`;
          }
        }
      }
    }
    return резултати.length
      ? `${резултати.join('\n')}\n[проверени ${проверени} файла]`
      : `Няма съвпадения за „${аргументи.шаблон}“ (${проверени} файла).`;
  },
};
