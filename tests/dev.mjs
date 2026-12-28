// Runs the app on port 3001 with the fake OpenRouter (tests/fake-gemini.mjs).
import { spawn } from 'node:child_process';
process.loadEnvFile(new URL('./test.env', import.meta.url));
spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '-p', '3001'], { stdio: 'inherit' });
