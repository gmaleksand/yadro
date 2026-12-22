import { spawn } from 'node:child_process';

export function пусниКоманда(команда, директория) {
  return spawn('bash', ['-c', команда], {
    cwd: директория,
    env: process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
}

export async function убийПроцес(процес, милисекунди = 3000) {
  if (процес.exitCode !== null || процес.signalCode !== null) return;
  try {
    process.kill(-процес.pid, 'SIGTERM');
  } catch {
    try {
      процес.kill('SIGTERM');
    } catch {
      return;
    }
  }
  const приключи = await new Promise((resolve) => {
    const т = setTimeout(() => resolve(false), милисекунди);
    процес.once('close', () => {
      clearTimeout(т);
      resolve(true);
    });
  });
  if (!приключи) {
    try {
      process.kill(-процес.pid, 'SIGKILL');
    } catch {
      try {
        процес.kill('SIGKILL');
      } catch {}
    }
  }
}

export class Задачи {
  constructor() {
    this.карта = new Map();
    this.брой = 0;
  }

  добави(команда, процес, първоначаленИзход = '') {
    const номер = String(++this.брой);
    const задача = {
      номер,
      команда,
      процес,
      изход: първоначаленИзход,
      приключила: false,
      код: null,
      сигнал: null,
      слушател: (данни) => {
        задача.изход += данни.toString();
        if (Buffer.byteLength(задача.изход) > 200 * 1024) {
          задача.изход = задача.изход.slice(-200 * 1024);
        }
      },
    };
    процес.stdout.on('data', задача.слушател);
    процес.stderr.on('data', задача.слушател);
    процес.on('close', (код, сигнал) => {
      задача.приключила = true;
      задача.код = код;
      задача.сигнал = сигнал;
    });
    this.карта.set(номер, задача);
    return задача;
  }

  вземи(номер) {
    return this.карта.get(String(номер));
  }

  живи() {
    return [...this.карта.values()].filter((з) => !з.приключила);
  }

  списък() {
    return [...this.карта.values()].map((з) =>
      `${з.номер}: ${з.приключила ? `приключила (код ${з.код ?? з.сигнал})` : 'работи'} — ${з.команда.slice(0, 100)}`
    );
  }

  async чакай(номер, секунди = 60) {
    const з = this.вземи(номер);
    if (!з) return null;
    if (з.приключила) return true;
    const край = new Promise((resolve) => з.процес.on('close', () => resolve(true)));
    const таймер = new Promise((resolve) => setTimeout(() => resolve(false), секунди * 1000));
    return await Promise.race([край, таймер]);
  }

  async спри(номер) {
    const з = this.вземи(номер);
    if (!з) return 'Няма такава задача.';
    if (з.приключила) return `Задача ${номер} вече е приключила с код ${з.код ?? з.сигнал}.`;
    await убийПроцес(з.процес);
    return `Задача ${номер} е спряна.`;
  }

  async сприВсички() {
    await Promise.all(this.живи().map((з) => убийПроцес(з.процес)));
  }
}
