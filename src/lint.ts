import type { Finding, LintOptions } from './types.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};

const isStringArray = (value: unknown): value is string[] => {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
};

const pointerKey = (key: string): string => {
  return key.replaceAll('~', '~0').replaceAll('/', '~1');
};

const joinPointer = (base: string, key: string): string => {
  return `${base}/${pointerKey(key)}`;
};

const add = (
  findings: Finding[],
  file: string,
  pointer: string,
  severity: 'error' | 'warning',
  code: string,
  message: string,
): void => {
  findings.push({ file, pointer, severity, code, message });
};

const lintSchema = (
  schema: unknown,
  pointer: string,
  file: string,
  findings: Finding[],
): void => {
  if (!isRecord(schema)) {
    add(findings, file, pointer, 'error', 'schema_type', 'schema must be a JSON object');
    return;
  }

  if (typeof schema.$ref === 'string') {
    add(findings, file, pointer, 'warning', 'ref_unsupported', 'external references are not resolved');
  }

  const typeValue = schema.type;
  if (typeValue !== undefined && typeof typeValue !== 'string' && !isStringArray(typeValue)) {
    add(findings, file, joinPointer(pointer, 'type'), 'error', 'schema_type_invalid', 'type must be a string or string array');
  }

  const properties = schema.properties;
  if (properties !== undefined && !isRecord(properties)) {
    add(findings, file, joinPointer(pointer, 'properties'), 'error', 'properties_type', 'properties must be a JSON object');
  }

  if (isRecord(properties)) {
    const names = Object.keys(properties);
    if (names.length > 0 && schema.type === undefined) {
      add(findings, file, pointer, 'warning', 'object_type_missing', 'object schema should declare type object');
    }
    for (const name of names) {
      if (name.trim().length === 0) {
        add(findings, file, joinPointer(joinPointer(pointer, 'properties'), name), 'error', 'property_name_empty', 'property names must not be empty');
      }
    }

    if (names.length > 0) {
      const required = schema.required;
      if (required === undefined) {
        add(findings, file, joinPointer(pointer, 'required'), 'error', 'required_missing', 'object schemas with properties must declare required');
      } else if (!Array.isArray(required)) {
        add(findings, file, joinPointer(pointer, 'required'), 'error', 'required_type', 'required must be an array');
      } else {
        const seen = new Set<string>();
        if (required.length === 0) {
          add(findings, file, joinPointer(pointer, 'required'), 'warning', 'required_empty', 'required is empty, so every field is optional');
        }
        required.forEach((entry, index) => {
          if (typeof entry !== 'string') {
            add(findings, file, joinPointer(joinPointer(pointer, 'required'), String(index)), 'error', 'required_entry_type', 'required entries must be strings');
            return;
          }
          if (seen.has(entry)) {
            add(findings, file, joinPointer(pointer, 'required'), 'error', 'required_duplicate', `required lists ${entry} more than once`);
          }
          seen.add(entry);
          if (!Object.prototype.hasOwnProperty.call(properties, entry)) {
            add(findings, file, joinPointer(pointer, 'required'), 'error', 'required_unknown', `required name ${entry} is not in properties`);
          }
        });
      }
    }

    for (const [name, child] of Object.entries(properties)) {
      lintSchema(child, joinPointer(joinPointer(pointer, 'properties'), name), file, findings);
    }
  } else if (schema.required !== undefined) {
    add(findings, file, joinPointer(pointer, 'required'), 'warning', 'required_without_properties', 'required has no matching properties object');
  }

  const items = schema.items;
  if (Array.isArray(items)) {
    items.forEach((item, index) => {
      lintSchema(item, joinPointer(joinPointer(pointer, 'items'), String(index)), file, findings);
    });
  } else if (items !== undefined) {
    lintSchema(items, joinPointer(pointer, 'items'), file, findings);
  }

  for (const key of ['anyOf', 'oneOf', 'allOf'] as const) {
    const branches = schema[key];
    if (branches === undefined) {
      continue;
    }
    if (!Array.isArray(branches) || branches.length === 0) {
      add(findings, file, joinPointer(pointer, key), 'error', 'branches_type', `${key} must be a non-empty array`);
      continue;
    }
    branches.forEach((branch, index) => {
      lintSchema(branch, joinPointer(joinPointer(pointer, key), String(index)), file, findings);
    });
  }
};

const lintTool = (
  tool: unknown,
  pointer: string,
  file: string,
  options: LintOptions,
  findings: Finding[],
): void => {
  if (!isRecord(tool)) {
    add(findings, file, pointer, 'error', 'tool_type', 'tool definition must be a JSON object');
    return;
  }

  if (typeof tool.name !== 'string' || tool.name.trim().length === 0) {
    add(findings, file, joinPointer(pointer, 'name'), 'error', 'tool_name_missing', 'tool name must be a non-empty string');
  }

  if (options.requireDescription) {
    if (typeof tool.description !== 'string' || tool.description.trim().length === 0) {
      add(findings, file, joinPointer(pointer, 'description'), 'warning', 'tool_description_missing', 'tool description is missing');
    }
  }

  const schemaKey = tool.input_schema !== undefined ? 'input_schema' : 'parameters';
  const schema = tool[schemaKey];
  if (schema === undefined) {
    add(findings, file, pointer, 'error', 'tool_schema_missing', 'tool must define input_schema or parameters');
    return;
  }

  lintSchema(schema, joinPointer(pointer, schemaKey), file, findings);
};

export const lintDocument = (
  file: string,
  document: unknown,
  options: LintOptions = {},
): Finding[] => {
  const findings: Finding[] = [];

  if (!isRecord(document)) {
    add(findings, file, '', 'error', 'document_type', 'document must be a JSON object');
    return findings;
  }

  if (document.tools !== undefined) {
    if (!Array.isArray(document.tools)) {
      add(findings, file, joinPointer('', 'tools'), 'error', 'tools_type', 'tools must be an array');
      return findings;
    }
    document.tools.forEach((tool, index) => {
      lintTool(tool, joinPointer(joinPointer('', 'tools'), String(index)), file, options, findings);
    });
    return findings;
  }

  lintTool(document, '', file, options, findings);
  return findings;
};
