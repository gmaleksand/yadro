import http from 'node:http';
import { чат } from '../src/модел.mjs';

process.env.YADRO_BG_FIRST_TOKEN = '1';

let заявки = 0;
const сървър = http.createServer((req, res) => {
  let тяло = '';
  req.on('data', (д) => (тяло += д));
  req.on('end', () => {
    const { stream, logit_bias } = JSON.parse(тяло);
    заявки++;
    if (logit_bias && stream === false) {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        choices: [{ message: { role: 'assistant', reasoning_content: 'Доб' } }],
      }));
      return;
    }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'ър ден!' } }] })}\n\n`);
    res.write('data: [DONE]\n\n');
    res.end();
  });
});

await new Promise((р) => сървър.listen(18099, р));

const събития = [];
for await (const с of чат({
  адрес: 'http://localhost:18099/v1',
  модел: 'test',
  съобщения: [{ role: 'user', content: 'Здрасти' }],
  мислене: 'xhigh',
})) {
  събития.push(с);
  if (с.type === 'край') {
    console.log('съдържание:', JSON.stringify(с.съобщение.content));
  }
}

сървър.close();
console.log('заявки към сървъра:', заявки);
console.log('типове събития:', събития.map((с) => с.type).join(', '));
if (заявки !== 2) throw new Error('Очаквани са 2 заявки (първи токен + продължение), получени: ' + заявки);
console.log('✓ проверката мина');
process.exit(0);
