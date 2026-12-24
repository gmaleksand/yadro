import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { decode as decodeTokens } from './tokens-bin.mjs';

const ДИР_SRC = fileURLToPath(new URL('./', import.meta.url));
const кешКирилски = new Map();
let известниОснови = null;

// Основите на наличните файлове: 'cyrillic-tokens.X.bin' -> X
function основи() {
  if (известниОснови === null) {
    известниОснови = readdirSync(ДИР_SRC)
      .filter((ф) => ф.startsWith('cyrillic-tokens.') && ф.endsWith('.bin'))
      .map((ф) => ф.slice('cyrillic-tokens.'.length, -'.bin'.length));
  }
  return известниОснови;
}

// Нормализиране на името на модела:
// 'INSAIT-Institute/BgGPT-4-Q3.8-27B-GGUF' -> 'bgpt-4-q3.8-27b-gguf'
function нормализирай(модел) {
  let н = String(модел || '').toLowerCase().replace(/[^a-z0-9.-]+/g, '-').replace(/^-+|-+$/g, '');
  if (н.startsWith('insait-institute-')) н = н.slice('insait-institute-'.length);
  if (н.startsWith('bggpt-')) н = `bgpt-${н.slice(6)}`;
  return н;
}

// Списък с токени за модела. Търси се най-дългата основа на файл, която е
// префикс на името на модела — така 'bgpt-4-q3.8-27b' пасва и на
// 'bgpt-4-q3.8-27b-gguf', и на 'bgpt-4-q3.8-27b-q4_k_xl', а
// 'bgpt-4-g4-31b' — и на 'bgpt-4-g4-31b-assistant' (MTP drafter със същия токенизатор).
// Без съвпадение — празен списък (без наклон), за да не се бият чужди ID-та.
function вземиКирилскиТокени(модел) {
  const ключ = String(модел || '');
  if (кешКирилски.has(ключ)) return кешКирилски.get(ключ);
  const н = нормализирай(модел);
  let основа = null;
  for (const о of основи()) {
    if ((н === о || н.startsWith(`${о}-`)) && (основа === null || о.length > основа.length)) {
      основа = о;
    }
  }
  let списък = [];
  if (основа) {
    try {
      списък = decodeTokens(readFileSync(path.join(ДИР_SRC, `cyrillic-tokens.${основа}.bin`)));
    } catch { /* файлът е изчезнал — без наклон */ }
  }
  кешКирилски.set(ключ, списък);
  return списък;
}

// BgGPT-4-Q3.8 има режими off/low/medium/xhigh (няма „high“) — high и max са алиаси на xhigh.
const НИВА = { low: 'low', medium: 'medium', high: 'xhigh', xhigh: 'xhigh', max: 'xhigh' };

// BgGPT-4-G4 (Gemma) има само off/on; Q3.8 (Qwen) — off/low/medium/xhigh.
function еGemma(модел) {
  const м = String(модел || '').toLowerCase();
  return м.includes('g4') || м.includes('gemma');
}

// Настройва нивото на мислене в заявката.
// llama.cpp чете reasoning_effort на топ ниво, а vLLM — от chat_template_kwargs;
// enable_thinking и двата го четат от chat_template_kwargs.
function добавиМислене(тяло, модел, мислене) {
  if (мислене && мислене !== 'off' && !еGemma(модел)) {
    const ниво = НИВА[мислене] ?? мислене;
    тяло.reasoning_effort = ниво;
    тяло.chat_template_kwargs = { ...(тяло.chat_template_kwargs ?? {}), reasoning_effort: ниво };
  } else if (мислене && мислене !== 'off' && еGemma(модел)) {
    тяло.chat_template_kwargs = { ...(тяло.chat_template_kwargs ?? {}), enable_thinking: true };
  } else if (мислене === 'off') {
    тяло.chat_template_kwargs = { ...(тяло.chat_template_kwargs ?? {}), enable_thinking: false };
  }
}

// Комбинации адрес+модел, чийто сървър е отхвърлил заявката с logit_bias
// (напр. при speculative decoding) — не опитваме пак в рамките на сесията.
const безПървиТокен = new Set();

export async function* чат({ адрес, ключ, модел, съобщения, инструменти, сигнал, мислене }) {
  if (process.env.YADRO_BG_FIRST_TOKEN === '1' && мислене && мислене !== 'off') {
    const идентификатор = `${адрес}|${модел}`;
    if (!безПървиТокен.has(идентификатор)) {
      const първи = await първиБгТокен({ адрес, ключ, модел, съобщения, инструменти, сигнал, мислене });
      if (първи.грешка) {
        безПървиТокен.add(идентификатор);
        yield { type: 'предупреждение', текст: `⚠ Първи български токен: ${първи.грешка} — продължавам без него и няма да опитвам пак в тази сесия.` };
      } else if (първи.токен) {
        yield първи.вМислене
          ? { type: 'мислене', текст: първи.токен }
          : { type: 'текст', текст: първи.токен };
        съобщения = [
          ...съобщения,
          първи.вМислене
            ? { role: 'assistant', content: '', reasoning_content: първи.токен }
            : { role: 'assistant', content: първи.токен },
        ];
      }
    }
  }
  const тяло = { model: модел, messages: съобщения, stream: true };
  if (инструменти?.length) тяло.tools = инструменти;
  добавиМислене(тяло, модел, мислене);

  const заглавки = { 'content-type': 'application/json', accept: 'text/event-stream' };
  if (ключ) заглавки.authorization = `Bearer ${ключ}`;

  let отговор;
  try {
    отговор = await fetch(`${адрес.replace(/\/$/, '')}/chat/completions`, { method: 'POST', headers: заглавки, body: JSON.stringify(тяло), signal: сигнал });
  } catch (грешка) {
    if (грешка.name === 'AbortError') throw грешка;
    throw new Error(`Не може да се свърже със сървъра на ${адрес}: ${грешка.message}`);
  }

  if (!отговор.ok) {
    const текст = await отговор.text().catch(() => '');
    throw new Error(`Сървърът върна грешка ${отговор.status}: ${текст.slice(0, 500)}`);
  }

  const декодер = new TextDecoder();
  let буфер = '';
  let съдържание = '';
  let използване = null;
  const извиквания = new Map();

  const обработка = function* (ред) {
    if (!ред.startsWith('data:')) return;
    const данни = ред.slice(5).trim();
    if (данни === '[DONE]') return;
    let обект;
    try {
      обект = JSON.parse(данни);
    } catch {
      return;
    }
    if (обект.usage) използване = обект.usage;
    const стъпка = обект.choices?.[0]?.delta;
    if (!стъпка) return;
    // Някои сървъри пращат мисленето в reasoning_content, други — в reasoning.
    const разсъждение = (typeof стъпка.reasoning_content === 'string' && стъпка.reasoning_content)
      ? стъпка.reasoning_content
      : (typeof стъпка.reasoning === 'string' ? стъпка.reasoning : '');
    if (разсъждение) yield { type: 'мислене', текст: разсъждение };
    if (typeof стъпка.content === 'string' && стъпка.content) {
      съдържание += стъпка.content;
      yield { type: 'текст', текст: стъпка.content };
    }
    for (const извикване of стъпка.tool_calls ?? []) {
      const i = извикване.index ?? 0;
      const текущо = извиквания.get(i) ?? { id: '', name: '', arguments: '' };
      if (извикване.id) текущо.id = извикване.id;
      if (извикване.function?.name) текущо.name += извикване.function.name;
      if (извикване.function?.arguments) текущо.arguments += извикване.function.arguments;
      извиквания.set(i, текущо);
    }
  };

  for await (const парче of отговор.body) {
    буфер += декодер.decode(парче, { stream: true });
    let новРед;
    while ((новРед = буфер.indexOf('\n')) !== -1) {
      const ред = буфер.slice(0, новРед).replace(/\r$/, '');
      буфер = буфер.slice(новРед + 1);
      yield* обработка(ред);
    }
  }

  const списъкИзвиквания = [...извиквания.values()]
    .filter((т) => т.id || т.name)
    .map((т) => ({ id: т.id || `call_${т.name}`, type: 'function', function: { name: т.name, arguments: т.arguments } }));

  yield {
    type: 'край',
    съобщение: {
      role: 'assistant',
      content: съдържание,
      ...(списъкИзвиквания.length ? { tool_calls: списъкИзвиквания } : {}),
    },
    usage: използване,
  };
}

async function първиБгТокен({ адрес, ключ, модел, съобщения, инструменти, сигнал, мислене }) {
  const наклон = {};
  for (const id of вземиКирилскиТокени(модел)) наклон[String(id)] = Number(process.env.YADRO_BG_BIAS) || 100;
  const тяло = { model: модел, messages: съобщения, stream: false, max_tokens: 1, logit_bias: наклон };
  if (инструменти?.length) тяло.tools = инструменти;
  добавиМислене(тяло, модел, мислене);
  const заглавки = { 'content-type': 'application/json' };
  if (ключ) заглавки.authorization = `Bearer ${ключ}`;
  try {
    const отговор = await fetch(`${адрес.replace(/\/$/, '')}/chat/completions`, { method: 'POST', headers: заглавки, body: JSON.stringify(тяло), signal: сигнал });
    if (!отговор.ok) return { токен: null, грешка: `сървърът върна ${отговор.status} за заявката с logit_bias` };
    const обект = await отговор.json();
    const съобщение = обект.choices?.[0]?.message ?? {};
    // Ако първият токен не е кирилица (напр. файлът с токени не пасва на модела),
    // не го инжектираме — продължаваме с обикновен стрийминг.
    const еКирилица = (t) => /[\u0400-\u047f]/.test(t);
    const разсъждение = typeof съобщение.reasoning_content === 'string'
      ? съобщение.reasoning_content
      : (typeof съобщение.reasoning === 'string' ? съобщение.reasoning : '');
    if (разсъждение && еКирилица(разсъждение)) return { токен: разсъждение, вМислене: true };
    if (typeof съобщение.content === 'string' && еКирилица(съобщение.content)) return { токен: съобщение.content, вМислене: false };
    return { токен: null };
  } catch {
    return { токен: null };
  }
}
