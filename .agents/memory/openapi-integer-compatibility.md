---
name: OpenAPI integer compatibility
description: Compatibility note for OpenAPI code generation and the workspace's installed Zod runtime.
---

When generated Zod output targets a runtime without `z.int()`, represent integer-valued API fields as numeric schemas with `multipleOf: 1` in OpenAPI.

**Why:** The current generator/runtime combination can successfully generate clients but fail the shared library typecheck on `z.int()`.

**How to apply:** If codegen reports that `z.int` does not exist, adjust the API contract rather than hand-editing generated files, then regenerate and run the library typecheck.