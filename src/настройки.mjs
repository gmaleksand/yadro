import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

export const ДИР = path.join(homedir(), '.yadro');

function прочетиJson(файл) {
  try {
    return JSON.parse(readFileSync(файл, 'utf8'));
  } catch {
    return {};
  }
}

const запазено = прочетиJson(path.join(ДИР, 'config.json'));

export const настройки = {
  адрес: process.env.YADRO_BASE_URL || запазено.baseUrl || 'http://localhost:8080/v1',
  ключ: process.env.YADRO_API_KEY || process.env.BGGPT_API_KEY || запазено.apiKey || '',
  модел: process.env.YADRO_MODEL || запазено.model || 'bgpt-4-q3.8-27b',
  таймаутСек: Number(process.env.YADRO_TIMEOUT_SEC || запазено.timeoutSec || 300),
  мислене: process.env.YADRO_REASONING || запазено.reasoningEffort || 'high',
  контекстенПрозорец: Number(process.env.YADRO_CONTEXT || запазено.contextWindow || 128000),
  пазитокени: Number(process.env.YADRO_KEEP_RECENT || запазено.keepRecentTokens || 20000),
  директорияСесии: path.join(ДИР, 'sessions'),
  директория: process.cwd(),
};

export function осигуриДиректории() {
  mkdirSync(ДИР, { recursive: true });
  mkdirSync(настройки.директорияСесии, { recursive: true });
}

export function последнаСесия() {
  const път = path.join(ДИР, 'последна-сесия.txt');
  if (!existsSync(път)) return null;
  const файл = readFileSync(път, 'utf8').trim();
  return файл && existsSync(файл) ? файл : null;
}

export function запомниСесия(файл) {
  осигуриДиректории();
  writeFileSync(path.join(ДИР, 'последна-сесия.txt'), файл);
}

export function списъкСесии() {
  осигуриДиректории();
  return readdirSync(настройки.директорияСесии)
    .filter((име) => име.endsWith('.jsonl'))
    .map((име) => {
      const пълно = path.join(настройки.директорияСесии, име);
      return { файл: пълно, име, време: statSync(пълно).mtimeMs };
    })
    .sort((а, б) => б.време - а.време);
}

export function имаКонфигурация() {
  if (process.env.YADRO_API_KEY || process.env.BGGPT_API_KEY) return true;
  return existsSync(path.join(ДИР, 'config.json'));
}

export function запазиНастройки() {
  осигуриДиректории();
  writeFileSync(path.join(ДИР, 'config.json'), JSON.stringify({
    baseUrl: настройки.адрес,
    apiKey: настройки.ключ,
    model: настройки.модел,
    timeoutSec: настройки.таймаутСек,
    reasoningEffort: настройки.мислене,
    contextWindow: настройки.контекстенПрозорец,
    keepRecentTokens: настройки.пазитокени,
  }, null, 2) + '\n');
}

export function намериСесия(задание) {
  const всички = списъкСесии();
  const точен = path.resolve(задание);
  if (existsSync(точен)) return точен;
  const съвпадения = всички.filter((с) => с.име.includes(задание));
  if (съвпадения.length === 1) return съвпадения[0].файл;
  return null;
}
