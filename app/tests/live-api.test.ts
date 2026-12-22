// @ts-nocheck
// 진짜 Postgres + PostgREST 위에서 supabaseApi 를 끝까지 써 보는 시험. 평소에는 건너뛰고 supabase/tests/live-api.sh 가 켜요.
// 3022 = 0022 까지만 적용한 DB, 3023 = 모든 migrations
import { createHmac } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { createSupabaseApi } from '../src/data/supabaseApi';
import { kstDate, kstMonth } from '../src/domain/kst';
import { addDays } from '../src/domain/series';
const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (sub) => { const h = `${b({ alg: 'HS256', typ: 'JWT' })}.${b({ sub, role: 'authenticated', exp: 4102444800 })}`; return `${h}.${createHmac('sha256', 'local-only-secret-local-only-secret-123').update(h).digest('base64url')}`; };
const U = (x) => '00000000-0000-0000-0000-00000000000' + x;
for (const port of ['3022', '3023']) describe.skipIf(!process.env.LIVE_API)('DB ' + port, () => {
  const post = port === '3023';
  const client = (x) => { const t = jwt(U(x)); const c = createClient('http://127.0.0.1:' + port, 'anon', { auth: { persistSession: false }, global: { fetch: (u, i) => { const h = new Headers(i.headers); h.set('Authorization', 'Bearer ' + t); return fetch(String(u).replace('/rest/v1', ''), { ...i, headers: h }); } } }); c.auth.getUser = async () => ({ data: { user: { id: U(x) } } }); return c; };
  const O = client('a'), S = client('b'), S2 = client('c'), A = client('d'); const o = createSupabaseApi(O), s = createSupabaseApi(S), s2 = createSupabaseApi(S2);
  const today = kstDate(); let store, jid, aid;
  const step = (n, f) => it(n, f, 15000);
  step('가입', async () => {
    const prof = (id, role, name) => ({ id, role, name, phone: '010-1234-5678', terms_version: 'x', location_agreed_at: new Date().toISOString() });
    for (const [c, x, r, n] of [[O, 'a', 'owner', '김사장'], [S, 'b', 'senior', '박일손'], [S2, 'c', 'senior', '최일손']]) { const e = (await c.from('profiles').upsert(prof(U(x), r, n))).error; expect(e).toBeNull(); }
    for (const [c, x] of [[S, 'b'], [S2, 'c']]) expect((await c.from('seniors').upsert({ id: U(x), age_band: '60~64세', district: '대구 중구', experience: '', wanted_tasks: ['설거지'], disclosure_agreed_at: new Date().toISOString() })).error).toBeNull();
    const info = { owner_id: U('a'), name: '국수집', category: '한식·일반 식당', address: '대구 중구', biz_no: '120-81-47521', five_plus: false, market_id: null };
    const e1 = (await O.from('stores').insert({ ...info, lat: null, lng: null })).error;
    if (post) expect(e1).toBeNull(); else { expect(e1.code).toBe('23502'); expect((await O.from('stores').insert({ ...info, lat: 35.87, lng: 128.59 })).error).toBeNull(); }
    store = (await O.from('stores').select('id').eq('owner_id', U('a')).single()).data.id;
    const si = await o.storeInfo(store); expect(si.lat).toBe(post ? undefined : 35.87);
    if (post) await o.updateStore(store, { name: si.name, category: si.category, address: si.address, lat: 35.87, lng: 128.59 });
  });
  step('공고와 신청', async () => {
    const j = await o.createJob(store, { task: '설거지', date: addDays(today, 1), start: '10:00', end: '14:00', headcount: 2, hourlyWage: 11000, note: '', todos: [], priorityHours: 0 }); jid = j.id;
    expect((await s.listJobs(U('b'), today, addDays(today, 27))).map((v) => v.job.id)).toContain(jid);
    expect((await s.getJob(U('b'), jid)).job.id).toBe(jid); expect(await s.getJob(U('b'), U('f'))).toBeUndefined();
    aid = (await s.apply(U('b'), jid, '안녕하세요')).id; await s2.apply(U('c'), jid);
    expect(await o.jobCounts(store)).toEqual({ [jid]: { applied: 2, confirmed: 0 } });
    expect((await o.applicants(jid)).length).toBe(2);
    await o.confirm(aid); expect(await o.jobCounts(store)).toEqual({ [jid]: { applied: 1, confirmed: 1 } });
    expect((await o.ownerProgress(store)).confirmed).toBe(1); expect(await o.hasUpcomingWork(store)).toBe(true);
  });
  step('새 일 알림', async () => {
    if (!post) return expect(await s.jobAlert()).toBeUndefined(); // 0024 전에는 버튼을 숨겨요
    expect(await s.jobAlert()).toBe(false); await s.setJobAlert(true); expect(await s.jobAlert()).toBe(true); expect(await s2.jobAlert()).toBe(false);
    await s.setJobAlert(false); expect(await s.jobAlert()).toBe(false); await expect(o.setJobAlert(true)).rejects.toThrow(/일하는 분만/);
  });
  step('일정·계약', async () => {
    const m = await s.myShifts(U('b')); expect(m[0].view.ownerPhone).toBe('010-1234-5678');
    await s.agreeContract(aid); expect((await s.getApplication(aid)).application.contractAgreedAt).toBeTruthy();
    expect(JSON.stringify(await s.contract(aid))).toContain('국수집'); expect(JSON.stringify(await o.contract(aid))).toContain('국수집');
    expect((await o.storeContracts(store, addDays(today, 1).slice(0, 7))).length).toBeGreaterThan(0);
    await expect(o.closeJob(jid)).rejects.toThrow(/확정/);
  });
  step('겹치는 일', async () => {
    const j2 = await o.createJob(store, { task: '청소·정리', date: addDays(today, 1), start: '13:00', end: '15:00', headcount: 1, hourlyWage: 11000, note: '', todos: [], priorityHours: 0 });
    const a2 = await s.apply(U('b'), j2.id); if (post) await expect(o.confirm(a2.id)).rejects.toThrow(/다른 일이 확정/);
    expect(await s.wasCancelled(U('b'), j2.id)).toBe(false); await s.cancelApplication(a2.id); expect(await s.wasCancelled(U('b'), j2.id)).toBe(true); await o.closeJob(j2.id); expect((await o.ownerJobs(store)).find((x) => x.id === j2.id).status).toBe('closed');
  });
  step('정보 고치기', async () => {
    const p = await s.myProfile(U('b')); expect(p.name).toBe('박일손');
    await s.updateProfile(U('b'), { ...p, name: '박새손', phone: '010-9999-8888' }); expect((await s.myProfile(U('b'))).name).toBe('박새손');
    await o.updateProfile(U('a'), { name: '김대표', phone: '010-1111-2222' });
  });
  step('나머지 읽기', async () => {
    for (const f of [() => s.myHistory(U('b')), () => s.myEarnings(U('b'), kstMonth()), () => s.myRecord(U('b')), () => s.myPenalty(U('b')), () => s.myHireProposals(U('b')), () => s.notifications('senior'), () => o.notifications('owner'), () => o.todayShifts(store, today), () => o.hireProposals(store), () => o.wageStatement(store, kstMonth()), () => o.ownerSeries(store), () => o.confirmSettings(store), () => s.myReports(), () => s.myRating(aid, 'senior')]) await f();
  });
  step('반복 공고·신고', async () => {
    const sr = await o.createSeries(store, { task: '설거지', date: today, start: '10:00', end: '14:00', headcount: 1, hourlyWage: 11000, note: '', todos: [], priorityHours: 0, weekdays: [1, 2, 3, 4, 5, 6, 7], until: addDays(today, 10) });
    expect((await s.listJobs(U('b'), today, addDays(today, 27))).length).toBeGreaterThan(5); await o.stopSeries(sr.id);
    await s.submitReport({ kind: 'report', target: 'application', targetId: aid, reason: '임금을 안 줘요', detail: '' }); expect((await s.myReports()).length).toBe(1);
  });
  step('운영자 내리기', async () => {
    const r = await A.rpc('admin_jobs'); if (!post) { expect(r.error.code).toBe('PGRST202'); return; }
    expect(r.data.length).toBeGreaterThan(0); expect((await A.rpc('admin_close_job', { p_job: jid, p_reason: '시험' })).error).toBeNull();
    expect((await s.notifications('senior')).some((n) => n.kind === 'job_closed')).toBe(true);
  });
  step('출근 기록 없는 일', async () => { if (!post) await expect(o.markAttended(aid)).rejects.toThrow(/고객센터/); });
});
