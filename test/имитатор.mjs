import http from 'node:http';

const ПОРТ = 18081;

function изпрати(res, обект) {
  res.write(`data: ${JSON.stringify(обект)}\n\n`);
}

let бройЗаявки = 0;

const сървър = http.createServer((req, res) => {
  if (req.method !== 'POST' || !req.url.endsWith('/chat/completions')) {
    res.writeHead(404).end('няма');
    return;
  }
  let тяло = '';
  req.on('data', (д) => (тяло += д));
  req.on('end', () => {
    const { messages, tools, stream, grammar } = JSON.parse(тяло);
    бройЗаявки++;

    if (grammar && stream === false) {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        choices: [{ message: { role: 'assistant', reasoning_content: 'Доб' } }],
      }));
      return;
    }

    const последенПотребител = [...messages].reverse().find((м) => м.role === 'user');
    const еСъкращаване = !tools?.length && String(последенПотребител?.content ?? '').includes('<conversation>');

    res.writeHead(200, { 'content-type': 'text/event-stream' });

    if (еСъкращаване) {
      изпрати(res, {
        choices: [{
          delta: {
            content:
              '## Цел\nТест на съкращаването.\n\n## Напредък\n### Извършено\n- [x] Прочетен е test.txt\n\n## Следващи стъпки\n1. Нищо.',
          },
        }],
      });
    } else if (!messages.some((м) => м.role === 'tool')) {
      изпрати(res, { choices: [{ delta: { role: 'assistant', content: 'Ще прочета файла и ще видя структурата. ' } }] });
      изпрати(res, {
        choices: [{
          delta: {
            tool_calls: [
              { index: 0, id: 'call_1', function: { name: 'четене', arguments: '{"път":"test.txt"}' } },
              { index: 1, id: 'call_2', function: { name: 'структура', arguments: '{"дълбочина":2}' } },
            ],
          },
        }],
      });
    } else {
      const резултатиОтИнструменти = messages.filter((м) => м.role === 'tool');
      изпрати(res, {
        choices: [{
          delta: { content: `Готово. Получих ${резултатиОтИнструменти.length} резултата от инструменти.` },
        }],
      });
    }

    res.write('data: [DONE]\n\n');
    res.end();
  });
});

сървър.listen(ПОРТ, () => {
  console.log(`Фалшив сървър на http://localhost:${ПОРТ}/v1`);
});
