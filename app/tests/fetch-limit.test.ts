import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { toKorean } from '../src/data/errors';
import { fetchWithLimit } from '../src/data/fetchWithLimit';

let base = '';
const srv = createServer((req, res) => {
  if (req.url === '/hang') return;
  if (req.url === '/half') { res.writeHead(200); res.write('{'); return; }
  if (req.url === '/empty') { res.writeHead(204); res.end(); return; }
  res.writeHead(201, { 'content-type': 'application/json', 'content-range': '0-0/7' });
  res.end('{"ok":true}');
});
beforeAll(() => new Promise<void>((r) => srv.listen(0, () => { base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`; r(); })));
afterAll(() => { srv.closeAllConnections(); srv.close(); });

test('대답이 없으면 시간 안에 끊고 인터넷 안내를 보여요', async () => {
  for (const path of ['/hang', '/half']) {
    const err = await fetchWithLimit(base + path, {}, 100).then(() => null, (e) => e);
    expect(toKorean(err)).toBe('인터넷 연결을 확인한 뒤 다시 해 주세요.');
  }
});

test('정상 응답은 상태·머리글·내용이 그대로예요', async () => {
  const r = await fetchWithLimit(base + '/ok');
  expect([r.status, r.headers.get('content-range'), await r.json()]).toEqual([201, '0-0/7', { ok: true }]);
  expect((await fetchWithLimit(base + '/empty')).status).toBe(204);
});
