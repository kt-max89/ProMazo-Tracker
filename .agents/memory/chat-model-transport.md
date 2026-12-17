---
name: Chat model transport
description: Preserve optional edit semantics across providers with different strict JSON constraints.
---
Keep omission separate from explicit null when adapting native structured output between providers.

**Why:** OpenAI strict schemas require every property, whereas task edits must distinguish untouched fields from intentional clears. In live checks, nested object omission tags also caused malformed repetitive text in full edit prompts despite passing small compatibility probes.

**How to apply:** Test both small capability probes and full signed-in creation/edit flows when changing transport schemas. Decode transport-only omission markers before application validation; never treat all nulls as omissions.
