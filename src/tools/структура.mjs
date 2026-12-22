import { readdir } from 'node:fs/promises';
import path from 'node:path';

const ПРОПУСКАНИ = new Set(['.git', 'node_modules', '.cache', '__pycache__', '.venv', 'venv']);
const МАКС_РЕДОВЕ = 300;

async function дърво(директория, относително, ниво, максДълбочина, редове) {
  if (ниво > максДълбочина || редове.length >= МАКС_РЕДОВЕ) return;
  let елементи;
  try {
    елементи = await readdir(директория, { withFileTypes: true });
  } catch {
    return;
  }
  елементи.sort((а, б) =>
    а.isDirectory() === б.isDirectory() ? а.name.localeCompare(б.name) : а.isDirectory() ? -1 : 1
  );
  for (const ел of елементи) {
    if (редове.length >= МАКС_РЕДОВЕ) {
      редове.push('… [още]');
      return;
    }
    if (ел.isDirectory() && ПРОПУСКАНИ.has(ел.name)) continue;
    const име = относително ? `${относително}/${ел.name}` : ел.name;
    if (ел.isDirectory()) {
      редове.push(`${име}/`);
      await дърво(path.join(директория, ел.name), име, ниво + 1, максДълбочина, редове);
    } else if (ел.isFile()) {
      редове.push(име);
    }
  }
}

export const инструмент = {
  име: 'структура',
  описание:
    'Показва дървото от файлове и директории. Пропуска .git, node_modules и .cache.',
  параметри: {
    type: 'object',
    properties: {
      директория: { type: 'string', description: 'Директорията (по подразбиране — работната директория)' },
      дълбочина: { type: 'number', description: 'Максимална дълбочина (по подразбиране 3)' },
    },
  },

  async изпълни(аргументи, контекст) {
    const директория = path.resolve(контекст.директория, аргументи.директория ?? '.');
    const дълбочина = Math.max(1, Number(аргументи.дълбочина) || 3);
    const редове = [];
    await дърво(директория, '', 1, дълбочина, редове);
    return редове.length ? редове.join('\n') : '(празна директория)';
  },
};
