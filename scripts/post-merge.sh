#!/bin/bash
set -e

npm install
npm run db:user-access
npm run db:team-workspaces
npm run db:sprint-plans
npm run db:live
npm run db:reflections
NODE_ENV=development npx tsx scripts/apply-chat-references-schema.ts
NODE_ENV=development npx tsx scripts/apply-mcp-schema.ts
