import { defineConfig } from 'vitest/config'
import path from 'path'
export default defineConfig({ esbuild: { jsx: 'automatic' }, resolve: { alias: { '@': path.resolve(__dirname) } }, test: { environment: 'node', env: { HUB_MASTER_KEY: Buffer.alloc(32, 7).toString('base64'), CRON_SECRET: 'test-cron' } } })
