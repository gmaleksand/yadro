import http from 'node:http';

const ПОРТ = 18082;

function изпрати(res, обект) {
  res.write(`data: ${JSON.stringify(обект)}\n\n`);
}

let бройИзвиквания = 0;
let ималоСъкращаване = false;

const сървър = http.createServer((req, res) => {
  if (req.method !== 'POST' || !req.url.endsWith('/chat/completions')) {
    res.writeHead(404).end('няма');
    return;
  }
  let тяло = '';
  req.on('data', (д) => (тяло += д));
  req.on('end', () => {
    const { messages, tools } = JSON.parse(тяло);
    const последенПотребител = [...messages].reverse().find((м) => м.role === 'user');
    const еСъкращаване = !tools?.length && String(последенПотребител?.content ?? '').includes('<conversation>');
    const имаИнструмент = messages.some((м) => м.role === 'tool');

    res.writeHead(200, { 'content-type': 'text/event-stream' });

    if (еСъкращаване) {
      ималоСъкращаване = true;
      изпрати(res, {
        choices: [{
          delta: {
            content:
              '## Цел\nДълга сесия.\n\n## Напредък\n### Извършено\n- [x] Много неща\n\n## Следващи стъпки\n1. Край.',
          },
        }],
      });
    } else if (!имаИнструмент) {
      бройИзвиквания++;
      изпрати(res, { choices: [{ delta: { content: `Стъпка ${бройИзвиквания}. ` } }] });
      изпрати(res, {
        choices: [{
          delta: {
            tool_calls: [{
              index: 0,
              id: `call_${бройИзвиквания}`,
              function: { name: 'четене', arguments: `{"път":"f${бройИзвиквания}.txt"}` },
            }],
          },
        }],
      });
    } else if (ималоСъкращаване) {
      изпрати(res, { choices: [{ delta: { content: 'Готово след съкращаването.' } }] });
    } else {
      бройИзвиквания++;
      изпрати(res, { choices: [{ delta: { content: `Стъпка ${бройИзвиквания}. ` } }] });
      изпрати(res, {
        choices: [{
          delta: {
            tool_calls: [{
              index: 0,
              id: `call_${бройИзвиквания}`,
              function: { name: 'четене', arguments: `{"път":"f${бройИзвиквания}.txt"}` },
            }],
          },
        }],
      });
    }

    res.write('data: [DONE]\n\n');
    res.end();
  });
});

сървър.listen(ПОРТ, () => {
  console.log(`Дългосесиен имитатор на http://localhost:${ПОРТ}/v1`);
});
