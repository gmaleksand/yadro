import assert from 'node:assert';
import { spawn } from 'node:child_process';
import { setTimeout as пауза } from 'node:timers/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';

const ПОРТ = 18099;
const ДИРЕКТОРИЯ = new URL('..', import.meta.url).pathname;
const РАБОТНА = path.join(tmpdir(), `yadro-int-${Date.now()}`);

mkdirSync(РАБОТНА, { recursive: true });
for (let i = 1; i <= 10; i++) {
  writeFileSync(path.join(РАБОТНА, `f${i}.txt`), `Файл ${i}.\n` + 'съдържание '.repeat(500));
}

const ИМИТАТОР = `
import http from 'node:http';
const ПОРТ = ${ПОРТ};
const изпрати = (res, о) => res.write('data: ' + JSON.stringify(о) + '\\n\\n');
let брой = 0, съкратено = false;
const сървър = http.createServer((req, res) => {
  if (req.method !== 'POST' || !req.url.endsWith('/chat/completions')) { res.writeHead(404).end(); return; }
  let б = '';
  req.on('data', (д) => (б += д));
  req.on('end', () => {
    const { messages, tools } = JSON.parse(б);
    const последенПотребител = [...messages].reverse().find((м) => м.role === 'user');
    const еСъкращаване = !tools?.length && String(последенПотребител?.content ?? '').includes('<conversation>');
    const имаИнструмент = messages.some((м) => м.role === 'tool');
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    if (еСъкращаване) {
      съкратено = true;
      изпрати(res, { choices: [{ delta: { content: '## Цел\\nДълга сесия.\\n\\n## Напредък\\n### Извършено\\n- [x] много\\n\\n## Следващи стъпки\\n1. Край.' } }] });
    } else if (!имаИнструмент) {
      брой++;
      изпрати(res, { choices: [{ delta: { content: 'Стъпка ' + брой + '. ' } }] });
      изпрати(res, { choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_' + брой, function: { name: 'четене', arguments: '{\\"път\\":\\"f' + брой + '.txt\\"}' } }] } }] });
    } else if (съкратено) {
      изпрати(res, { choices: [{ delta: { content: 'Готово след съкращаването.' } }] });
    } else {
      брой++;
      изпрати(res, { choices: [{ delta: { content: 'Стъпка ' + брой + '. ' } }] });
      изпрати(res, { choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_' + брой, function: { name: 'четене', arguments: '{\\"път\\":\\"f' + брой + '.txt\\"}' } }] } }] });
    }
    res.write('data: [DONE]\\n\\n');
    res.end();
  });
});
сървър.listen(ПОРТ, () => console.log('готов'));
`;

function стартирайИмитатора() {
  const процес = spawn(process.execPath, ['-e', ИМИТАТОР], { stdio: ['ignore', 'pipe', 'pipe'] });
  let изход = '';
  процес.stdout.on('data', (д) => (изход += д));
  процес.stderr.on('data', (д) => (изход += д));
  return {
    async чакай() {
      for (let i = 0; i < 50; i++) {
        if (изход.includes('готов')) return;
        await пауза(100);
      }
      throw new Error('Имитаторът не тръгна: ' + изход);
    },
    стопни() {
      процес.kill('SIGTERM');
    },
  };
}

async function пусниТест({ прозорец, пази, име }) {
  const имитатор = стартирайИмитатора();
  await имитатор.чакай();
  let изход = '';
  try {
    const дете = spawn(
      process.execPath,
      [path.join(ДИРЕКТОРИЯ, 'bin/yadro.mjs'), '--нов', 'дълга сесия'],
      {
        cwd: РАБОТНА,
        env: {
          ...process.env,
          YADRO_BASE_URL: `http://localhost:${ПОРТ}/v1`,
          YADRO_CONTEXT: String(прозорец),
          YADRO_KEEP_RECENT: String(пази),
          YADRO_REASONING: 'off',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    дете.stdout.on('data', (д) => (изход += д));
    дете.stderr.on('data', (д) => (изход += д));
    const код = await new Promise((resolve) => дете.on('close', resolve));
    assert.strictEqual(код, 0, `${име}: изходен код ${код}\n${изход}`);
    assert.ok(изход.includes('Готово след съкращаването.'), `${име}: липсва крайният отговор\n${изход}`);
    assert.ok(изход.includes('📄'), `${име}: съкращаването не е показано\n${изход}`);
    console.log(`✓ ${име}`);
  } finally {
    имитатор.стопни();
  }
}

await пусниТест({
  прозорец: 900,
  пази: 200,
  име: 'автоматично съкращаване по средата на сесията и край без лимит на ходовете',
});

console.log('\nИнтеграционните тестове минаха.');
process.exit(0);
