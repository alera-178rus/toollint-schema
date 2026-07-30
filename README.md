# toollint-schema

A focused linter for tool-calling JSON schemas. It reads each document as a tool definition, checks that object schemas declare a non-empty `required` array, verifies every required name exists in `properties`, and reports nested object problems with JSON pointers.

The command accepts one or more files and exits with status 1 when it finds errors. Warnings do not fail the run. This is useful before registering webhook-payload tools with a model runtime.

```
node --experimental-strip-types src/cli.ts tools/*.json
```

Tests use the Node test runner:

```
npm test
```
