#!/usr/bin/env node
import { основен } from '../src/конзола.mjs';

основен(process.argv).catch((грешка) => {
  console.error('Фатална грешка:', грешка.message);
  process.exit(1);
});
