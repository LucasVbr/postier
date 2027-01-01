#!/usr/bin/env node
import {writeFile} from 'node:fs/promises';
import {parseArgs} from 'node:util';
import {translateFile} from './file.ts';
import {describe, PostierError} from './problems.ts';

const HELP = `Usage: postier <page.html> [options]

Translates a web page into the HTML of a mail.

  -o, --output <file>   Write the mail in a file instead of the terminal
  -w, --width <pixels>  Width of the mail (600 by default)
      --strict          Fail on warnings too
  -h, --help            Show this help`;

async function main() {
  const {values, positionals} = parseArgs({
    allowPositionals: true,
    options: {
      output: {type: 'string', short: 'o'},
      width: {type: 'string', short: 'w', default: '600'},
      strict: {type: 'boolean', default: false},
      help: {type: 'boolean', short: 'h', default: false},
    },
  });
  const [file] = positionals;
  if (values.help || !file) {
    console.log(HELP);
    return values.help ? 0 : 1;
  }
  const width = Number(values.width);
  if (!Number.isInteger(width) || width < 200) throw new Error(`"${values.width}" is not a valid width`);

  let warnings = 0;
  const mail = await translateFile(file, {
    width,
    onWarning: (problem) => {
      warnings++;
      console.error(`warning  ${describe(problem)}`);
    },
  });
  if (values.strict && warnings > 0) return 1;
  if (values.output) await writeFile(values.output, mail);
  else process.stdout.write(mail);
  return 0;
}

try {
  process.exitCode = await main();
} catch (error) {
  if (error instanceof PostierError) for (const problem of error.problems) console.error(`error    ${describe(problem)}`);
  else console.error(`error    ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
}
