import test from 'node:test';
import assert from 'node:assert/strict';
import { bridgeFailure, windowsDebugProbe } from '../src/bridge-diagnostics.js';
test('bridge diagnostics distinguish network failure from Chrome startup failure',()=>{
 assert.match(bridgeFailure('http://127.0.0.1:9227','reachable'),/works on Windows, but WSL cannot reach/);
 assert.match(bridgeFailure('http://127.0.0.1:9227','unreachable'),/not listening on Windows/);
 assert.match(bridgeFailure('http://127.0.0.1:9227','unknown'),/could not be checked/);
});
test('Windows debug probe rejects invalid port before executing a command',async()=>{await assert.rejects(windowsDebugProbe('9227;whoami'),/Invalid debug port/);});
