// 토스 검토 요청 전 점검: npm run build:toss 뒤에 돌려요. 문제가 있으면 목록을 보여 주고 실패로 끝나요.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const files = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : [join(d, f)]));
const bad = [];
if (!existsSync('haruilson.ait') || !existsSync('dist-toss')) {
  console.error('먼저 npm run build:toss 를 돌려 주세요');
  process.exit(1);
}
const all = files('dist-toss');
const text = all.filter((f) => /\.(js|html)$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n');
// 빈칸용 글자는 값을 채워도 코드에 남아서, 채운 값이 빌드에 실제로 들어갔는지 봐요
const biz = readFileSync('src/legal/docs.ts', 'utf8').match(/const BUSINESS = \{([^}]*)\}/)?.[1] ?? '';
const filled = ['name', 'owner', 'address'].every((k) => {
  const v = biz.match(new RegExp(`${k}: '([^']+)'`))?.[1];
  return v && text.includes(v);
});
if (!filled) bad.push('약관에 사업자 정보가 비어 있어요: src/legal/docs.ts 의 BUSINESS');
if (text.includes('감자일손')) bad.push('감자일손 이름이 남아 있어요');
if (/kauth\.kakao|coupang|docs\.google\.com\/forms/.test(text)) bad.push('토스에서 쓰면 안 되는 주소(카카오·쿠팡·구글 설문)가 들어 있어요');
const mb = all.reduce((n, f) => n + statSync(f).size, 0) / 1024 / 1024;
if (mb > 100) bad.push(`압축을 푼 크기가 100MB를 넘어요 (${mb.toFixed(1)}MB)`);
console.log(`크기 ${mb.toFixed(1)}MB (한도 100MB)`);
if (bad.length) {
  console.error(bad.map((b) => `- ${b}`).join('\n'));
  process.exit(1);
}
console.log('검토 요청 전 점검 통과');
