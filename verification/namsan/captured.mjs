import { readFileSync } from 'node:fs';
import { checkCaptured } from './arrivals.mjs';
import expected from './arrivals.json' with { type: 'json' };

// Pass the pattern as the argument following the output folder.
if (process.argv[2] === '--pattern') {
  console.log('/seoul-(' + Object.keys(expected).map(id => id.replace(/\W/g, '-')).join('|') + ')$');
} else {
  console.log('남산 실제 촬영 대상 대조', checkCaptured(JSON.parse(readFileSync(process.argv[2], 'utf8'))));
}
