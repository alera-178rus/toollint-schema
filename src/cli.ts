import { readFileSync } from 'node:fs';
import { lintDocument } from './lint.ts';
import type { Finding, LintOptions } from './types.ts';

interface CliOptions {
  files: string[];
  json: boolean;
  requireDescription: boolean;
  help: boolean;
}

const usage = (): string => {
  return [
    'usage: toollint [--json] [--require-description] <tool.json...>',
    '',
    'Lint tool-calling JSON schemas for missing required fields.',
    '',
    'options:',
    '  --json                 print findings as JSON',
    '  --require-description  warn when a tool has no description',
    '  --help                 show this message',
  ].join('\n');
};

const parseArgs = (argv: string[]): CliOptions => {
  const options: CliOptions = {
    files: [],
    json: false,
    requireDescription: false,
    help: false,
  };

  for (const arg of argv) {
    if (arg === '--json') {
      options.json = true;
    } else if (arg === '--require-description') {
      options.requireDescription = true;
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg.startsWith('-')) {
      throw new Error(`unknown option: ${arg}`);
    } else {
      options.files.push(arg);
    }
  }

  return options;
};

const readDocument = (file: string): unknown => {
  const text = readFileSync(file, 'utf8');
  return JSON.parse(text) as unknown;
};

const printHuman = (findings: Finding[]): void => {
  if (findings.length === 0) {
    console.log('no findings');
    return;
  }

  for (const finding of findings) {
    const location = `${finding.file}${finding.pointer}`;
    console.log(`${location}: ${finding.severity} ${finding.code}: ${finding.message}`);
  }
};

export const main = (argv: string[]): number => {
  let options: CliOptions;
  try {
    options = parseArgs(argv);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    console.error(usage());
    return 2;
  }

  if (options.help) {
    console.log(usage());
    return 0;
  }

  if (options.files.length === 0) {
    console.error(usage());
    return 2;
  }

  const lintOptions: LintOptions = {
    requireDescription: options.requireDescription,
  };
  const findings: Finding[] = [];

  for (const file of options.files) {
    try {
      const document = readDocument(file);
      findings.push(...lintDocument(file, document, lintOptions));
    } catch (error) {
      console.error(`${file}: error io_or_json: ${error instanceof Error ? error.message : String(error)}`);
      return 2;
    }
  }

  const errors = findings.filter((finding) => finding.severity === 'error').length;
  const warnings = findings.length - errors;

  if (options.json) {
    console.log(JSON.stringify({ findings, errors, warnings }, null, 2));
  } else {
    printHuman(findings);
  }

  return errors > 0 ? 1 : 0;
};

const exitCode = main(process.argv.slice(2));
process.exitCode = exitCode;
