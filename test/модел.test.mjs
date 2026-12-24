import http from 'node:http';
import { чат } from '../src/модел.mjs';

const ПОРТ = 18098;
const заявки = [];

// Фалшив сървър:
// - отхвърля logit_bias с 400 (като при speculative decoding);
// - в стрийма връща мисленето в `reasoning`, а не в `reasoning_content`.
const сървър = http.createServer((req, res) => {
  let тяло = '';
  req.on('data', (д) => (тяло += д));
  req.on('end', () => {
    const обект = JSON.parse(тяло);
    заявки.push(обект);
    if (обект.logit_bias) {
      res.writeHead(400, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'logit_bias is not supported with speculative decoding' } }));
      return;
    }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write(`data: ${JSON.stringify({ choices: [{ delta: { reasoning: 'Мисля върху въпроса. ' } }] })}\n\n`);
    res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'Здрасти!' } }] })}\n\n`);
    res.write('data: [DONE]\n\n');
    res.end();
  });
});

await new Promise((р) => сървър.listen(ПОРТ, р));
const адрес = `http://localhost:${ПОРТ}/v1`;

async function събери(параметри) {
  const събития = [];
  for await (const с of чат({ адрес, модел: 'test', съобщения: [{ role: 'user', content: 'Здрасти' }], ...параметри })) {
    събития.push(с);
  }
  return събития;
}

// 1) logit_bias → 400: грешката се показва, стриймът продължава,
//    а мисленето от `reasoning` се вижда.
process.env.YADRO_BG_FIRST_TOKEN = '1';
const първи = await събери({ мислене: 'xhigh' });
const типове1 = първи.map((с) => с.type);
console.log('Сценарий 1 — събития:', типове1.join(', '));
if (!типове1.includes('предупреждение')) throw new Error('Грешката 400 е скрита — няма събитие „предупреждение“.');
if (!типове1.includes('мислене')) throw new Error('Мисленето от `reasoning` не се показва.');
if (първи[първи.length - 1].съобщение.content !== 'Здрасти!') throw new Error('Съдържанието не е правилно.');
if (заявки.length !== 2 || !заявки[0].logit_bias || заявки[1].logit_bias) {
  throw new Error(`Очаквани са 2 заявки (първи токен + стрийм), получени ${заявки.length}.`);
}

// 2) Вторият ход не опитва пак logit_bias и не предупреждава отново.
const втори = await събери({ мислене: 'xhigh' });
if (заявки.length !== 3) throw new Error(`Очаквани са общо 3 заявки, получени ${заявки.length} — опитва пак въпреки 400.`);
if (втори.some((с) => с.type === 'предупреждение')) throw new Error('Предупреждава отново, въпреки че вече знае, че не се поддържа.');

// 3) YADRO_REASONING=off: мисленето се изключва изрично в заявката.
delete process.env.YADRO_BG_FIRST_TOKEN;
await събери({ мислене: 'off' });
const последна = заявки[заявки.length - 1];
if (последна.chat_template_kwargs?.enable_thinking !== false) throw new Error('off не изпраща enable_thinking=false.');
if (последна.chat_template_kwargs?.reasoning_effort) throw new Error('off не бива да изпраща reasoning_effort.');

// 4) BgGPT-4-Q3.8: нивата отиват и на топ ниво (llama.cpp), и в chat_template_kwargs (vLLM);
//    high е алиас на xhigh.
const очаквани = { low: 'low', medium: 'medium', high: 'xhigh', xhigh: 'xhigh' };
for (const [ниво, очаквано] of Object.entries(очаквани)) {
  await събери({ мислене: ниво });
  const з = заявки[заявки.length - 1];
  if (з.reasoning_effort !== очаквано) throw new Error(`${ниво}: топ-ниво reasoning_effort = '${з.reasoning_effort}', очаквано '${очаквано}'.`);
  if (з.chat_template_kwargs?.reasoning_effort !== очаквано) throw new Error(`${ниво}: chat_template_kwargs.reasoning_effort = '${з.chat_template_kwargs?.reasoning_effort}'.`);
}

// 5) BgGPT-4-G4 има само off/on.
await събери({ модел: 'bgpt-4-g4-31b', мислене: 'medium' });
let з = заявки[заявки.length - 1];
if (з.chat_template_kwargs?.enable_thinking !== true) throw new Error('G4 + medium трябва да е enable_thinking=true.');
if (з.chat_template_kwargs?.reasoning_effort || з.reasoning_effort) throw new Error('G4 не бива да получава reasoning_effort.');
await събери({ модел: 'bgpt-4-g4-31b', мислене: 'off' });
з = заявки[заявки.length - 1];
if (з.chat_template_kwargs?.enable_thinking !== false) throw new Error('G4 + off трябва да е enable_thinking=false.');

сървър.close();
console.log('✓ Всички проверки минаха');
process.exit(0);
