import { spawn } from 'node:child_process';
import { mkdtemp, readFile, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';

export async function browserFixture(handler, output = 'tmp/client-launch-screenshots') {
  const profile = await mkdtemp(join(tmpdir(), 'sagheri-launch-'));
  const chrome = spawn(
    process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    [
      '--headless',
      '--disable-gpu',
      '--no-first-run',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  let socket,
    sequence = 0;
  const pending = new Map(),
    errors = [];
  const until = async (check, label = 'browser condition') => {
    for (let i = 0; i < 220; i++) {
      const value = await check();
      if (value) return value;
      await delay(100);
    }
    throw new Error('Timed out: ' + label);
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++sequence;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error('CDP timeout: ' + method));
      }, 20000);
      pending.set(id, { resolve, reject, timer });
      socket.send(JSON.stringify({ id, method, params }));
    });
  const close = () => {
    for (const task of pending.values()) clearTimeout(task.timer);
    socket?.close();
    chrome.kill();
  };
  try {
    const port = await until(async () => {
      try {
        return (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0];
      } catch {
        return null;
      }
    }, 'Chrome startup');
    const tabs = await fetch(`http://127.0.0.1:${port}/json/list`).then((response) =>
      response.json(),
    );
    socket = new WebSocket(tabs.find((tab) => tab.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.onopen = resolve;
      socket.onerror = reject;
    });
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.method === 'Runtime.exceptionThrown')
        errors.push(message.params.exceptionDetails.text);
      if (message.method === 'Fetch.requestPaused')
        void (async () => {
          const result = await handler(message.params.request);
          await send('Fetch.fulfillRequest', {
            requestId: message.params.requestId,
            responseCode: result.status || 200,
            responseHeaders: [
              { name: 'Content-Type', value: result.type || 'application/json' },
              { name: 'Cache-Control', value: 'no-store' },
              { name: 'Access-Control-Allow-Origin', value: '*' },
            ],
            body: (result.bytes || Buffer.from(JSON.stringify(result.body))).toString('base64'),
          });
        })().catch((error) => errors.push(error.message));
      if (!message.id) return;
      const task = pending.get(message.id);
      if (!task) return;
      clearTimeout(task.timer);
      pending.delete(message.id);
      message.error ? task.reject(new Error(message.error.message)) : task.resolve(message.result);
    };
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Fetch.enable', {
      patterns: [{ urlPattern: '*api/v1/*' }, { urlPattern: '*images/specialists/*' }],
    });
    await mkdir(output, { recursive: true });
    const evaluate = async (expression) => {
      const result = await send('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
      return result.result.value;
    };
    return {
      send,
      evaluate,
      until,
      errors,
      close,
      delay,
      route: async (path) => {
        await send('Page.navigate', { url: 'http://localhost:4200' + path });
      },
      wait: async (expression) => until(() => evaluate(expression), expression),
      field: async (name, value) => {
        await evaluate(
          `{const element=document.querySelector('[name=${JSON.stringify(name)}]');if(!element)throw new Error('Missing field ${name}');element.value=${JSON.stringify(value)};element.dispatchEvent(new Event(element.tagName==='SELECT'?'change':'input',{bubbles:true}));}`,
        );
        await delay(100);
      },
      shot: async (name) => {
        await evaluate('document.fonts.ready.then(()=>true)');
        await delay(250);
        assert.equal(
          await evaluate('document.documentElement.scrollWidth>innerWidth'),
          false,
          'Horizontal overflow: ' + name,
        );
        const result = await send('Page.captureScreenshot', { format: 'png' });
        await writeFile(`${output}/${name}.png`, Buffer.from(result.data, 'base64'));
      },
    };
  } catch (error) {
    close();
    throw error;
  }
}
