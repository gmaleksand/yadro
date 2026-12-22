import { appendFileSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export class Сесия {
  constructor(файл) {
    this.файл = файл;
    this.записи = [];
    if (existsSync(файл)) {
      const редове = readFileSync(файл, 'utf8').split('\n').filter(Boolean);
      for (const ред of редове) {
        try {
          this.записи.push(JSON.parse(ред));
        } catch {}
      }
    } else {
      writeFileSync(файл, '', 'utf8');
    }
  }

  добави(запис) {
    const пълно = { id: randomUUID(), ts: new Date().toISOString(), ...запис };
    this.записи.push(пълно);
    appendFileSync(this.файл, JSON.stringify(пълно) + '\n');
    return пълно;
  }

  активенКонтекст() {
    let последноОбобщение = -1;
    this.записи.forEach((з, i) => {
      if (з.role === 'summary') последноОбобщение = i;
    });
    if (последноОбобщение === -1) return { обобщение: null, записи: this.записи, от: 0 };
    const от = typeof this.записи[последноОбобщение].from === 'number'
      ? this.записи[последноОбобщение].from
      : последноОбобщение + 1;
    return {
      обобщение: this.записи[последноОбобщение].content,
      записи: this.записи.slice(от).filter((з) => з.role !== 'summary'),
      от,
    };
  }

  къмСъобщения() {
    const { обобщение, записи } = this.активенКонтекст();
    const съобщения = [];
    if (обобщение) {
      съобщения.push({ role: 'user', content: `[Обобщение на предишната част от разговора]\n${обобщение}` });
    }
    for (const з of записи) {
      if (з.role === 'user') съобщения.push({ role: 'user', content: з.content });
      else if (з.role === 'assistant') {
        const съобщение = { role: 'assistant', content: з.content ?? '' };
        if (з.reasoning) съобщение.reasoning_content = з.reasoning;
        if (з.tool_calls?.length) съобщение.tool_calls = з.tool_calls;
        съобщения.push(съобщение);
      } else if (з.role === 'tool') {
        съобщения.push({ role: 'tool', tool_call_id: з.tool_call_id, content: з.content });
      }
    }
    return съобщения;
  }

  static нова(директория) {
    const време = new Date().toISOString().replace(/[:]/g, '-').slice(0, 19);
    const файл = path.join(директория, `${време}_${randomUUID().slice(0, 8)}.jsonl`);
    return new Сесия(файл);
  }
}
