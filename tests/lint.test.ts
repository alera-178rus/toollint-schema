import test from 'node:test';
import assert from 'node:assert/strict';
import { lintDocument } from '../src/lint.ts';
import type { Finding } from '../src/types.ts';

const codes = (findings: Finding[]): string[] => findings.map((finding) => finding.code);

const tool = (schema: unknown): Record<string, unknown> => ({
  name: 'send_webhook',
  description: 'Send a webhook payload.',
  input_schema: schema,
});

test('accepts required object fields', () => {
  const document = tool({
    type: 'object',
    properties: {
      url: { type: 'string' },
      payload: {
        type: 'object',
        properties: {
          event: { type: 'string' },
        },
        required: ['event'],
      },
    },
    required: ['url', 'payload'],
  });

  assert.deepEqual(lintDocument('tool.json', document), []);
});

test('reports a missing required list', () => {
  const document = tool({
    type: 'object',
    properties: { url: { type: 'string' } },
  });

  assert.ok(codes(lintDocument('tool.json', document)).includes('required_missing'));
});

test('reports required names outside properties', () => {
  const document = tool({
    type: 'object',
    properties: { url: { type: 'string' } },
    required: ['url', 'secret'],
  });

  assert.ok(codes(lintDocument('tool.json', document)).includes('required_unknown'));
});

test('reports duplicate required names', () => {
  const document = tool({
    type: 'object',
    properties: { url: { type: 'string' } },
    required: ['url', 'url'],
  });

  assert.ok(codes(lintDocument('tool.json', document)).includes('required_duplicate'));
});

test('reports non-array required values', () => {
  const document = tool({
    type: 'object',
    properties: { url: { type: 'string' } },
    required: 'url',
  });

  assert.ok(codes(lintDocument('tool.json', document)).includes('required_type'));
});

test('walks nested object schemas', () => {
  const document = tool({
    type: 'object',
    properties: {
      payload: {
        type: 'object',
        properties: { event: { type: 'string' } },
      },
    },
    required: ['payload'],
  });

  const findings = lintDocument('tool.json', document);
  assert.ok(findings.some((finding) => finding.pointer === '/input_schema/properties/payload/required'));
});

test('accepts a tools wrapper', () => {
  const document = {
    tools: [
      tool({
        type: 'object',
        properties: { url: { type: 'string' } },
        required: ['url'],
      }),
    ],
  };

  assert.deepEqual(lintDocument('tools.json', document), []);
});

test('warns when descriptions are required', () => {
  const document = {
    name: 'send_webhook',
    input_schema: {
      type: 'object',
      properties: { url: { type: 'string' } },
      required: ['url'],
    },
  };

  const findings = lintDocument('tool.json', document, { requireDescription: true });
  assert.equal(findings[0]?.severity, 'warning');
  assert.equal(findings[0]?.code, 'tool_description_missing');
});

test('rejects non-object documents', () => {
  assert.ok(codes(lintDocument('tool.json', [])).includes('document_type'));
});
