import { инструмент } from '../src/tools/команда.mjs';
import { Задачи } from '../src/задачи.mjs';
import { execSync } from 'node:child_process';

let провалени = 0;
function проверяй(име, условие) {
  if (условие) console.log(`  ✓ ${име}`);
  else {
    провалени++;
    console.log(`  ✗ ${име}`);
  }
}

function бройСпящи() {
  const изход = execSync('pgrep -ax sleep || true').toString();
  return изход.split('\n').filter((л) => л.includes('sleep 300')).length;
}

console.log('убиване на процесна група при прекъсване:');

const преди = бройСпящи();

const задачи = new Задачи();
const контролер = new AbortController();
const контекст = { директория: process.cwd(), настройки: { таймаутСек: 300 }, задачи, сигнал: контролер.signal };

const обещание = инструмент.изпълни({ команда: 'sleep 300 & wait' }, контекст);
setTimeout(() => контролер.abort(), 400);
const резултат = await обещание;

проверяй('резултатът казва, че е прекъснато', резултат.includes('прекъсната'));

await new Promise((р) => setTimeout(р, 800));

const след = бройСпящи();
проверяй(`няма нови спящи процеси (преди=${преди}, след=${след})`, след <= преди);

const контролер2 = new AbortController();
const контекст2 = { директория: process.cwd(), настройки: { таймаутСек: 300 }, задачи, сигнал: контролер2.signal };
const р2 = await инструмент.изпълни({ команда: 'echo x; sleep 300 & wait', таймаут: 1 }, контекст2);
const номер = р2.match(/задача (\d+)/)?.[1];
проверяй('командата стана задача', Boolean(номер));

if (номер) {
  const { инструмент: инструментЗадача } = await import('../src/tools/задача.mjs');
  await инструментЗадача.изпълни({ действие: 'спиране', номер }, контекст2);
  await new Promise((р) => setTimeout(р, 800));
  проверяй('след спиране на задачата — няма нови спящи процеси', бройСпящи() <= преди);
}

console.log(провалени ? `\n${провалени} провала` : '\nВсички тестове минаха.');
process.exit(провалени ? 1 : 0);
