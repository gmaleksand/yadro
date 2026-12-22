import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

export const инструмент = {
  име: 'запис',
  описание: 'Създава нов файл или изцяло презаписва съществуващ. Родителските директории се създават автоматично.',
  параметри: {
    type: 'object',
    required: ['път', 'съдържание'],
    properties: {
      път: { type: 'string', description: 'Път до файла за запис (относителен или абсолютен)' },
      съдържание: { type: 'string', description: 'Съдържанието, което да се запише във файла' },
    },
  },

  async изпълни(аргументи, контекст) {
    const път = path.resolve(контекст.директория, аргументи.път);
    await mkdir(path.dirname(път), { recursive: true });
    await writeFile(път, аргументи.съдържание ?? '', 'utf8');
    return `Записано: ${път} (${Buffer.byteLength(аргументи.съдържание ?? '')} байта).`;
  },
};
