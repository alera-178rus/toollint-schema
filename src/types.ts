export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export interface JsonSchema {
  type?: string | string[];
  properties?: Record<string, JsonSchema>;
  required?: unknown;
  items?: JsonSchema | JsonSchema[];
  additionalProperties?: boolean | JsonSchema;
  anyOf?: JsonSchema[];
  oneOf?: JsonSchema[];
  allOf?: JsonSchema[];
  $ref?: string;
}

export interface ToolDefinition {
  name?: unknown;
  description?: unknown;
  input_schema?: unknown;
  parameters?: unknown;
}

export type Severity = 'error' | 'warning';

export interface Finding {
  file: string;
  pointer: string;
  code: string;
  severity: Severity;
  message: string;
}

export interface LintOptions {
  requireDescription?: boolean;
}
