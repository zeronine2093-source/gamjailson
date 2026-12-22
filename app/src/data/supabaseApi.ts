import { CONTACT_VISIBLE, countByJob } from '../domain/confirm';
import { locateForCheckIn } from './position';
import { AppError } from './errors';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { HireProposal } from '../domain/conversion';
import { disclose, type OwnerPlan } from '../domain/disclosure';
import { contractFrom, dailyContract } from '../domain/documents';
import { storeRecordLine, summarize, type SeniorRecord } from '../domain/reputation';
import type { Application, ApplicationStatus, ContractSnapshot, Job, JobSeries, Rating, Store } from '../domain/types';
import { getPayout } from '../payment';
import type { CancelKind } from '../domain/cancel';
import type { MyReport } from '../domain/report';
import { kstDate } from '../domain/kst';
import { jobPay } from '../domain/fees';
import type { Api, AppNotification, ApplicantView, JobView, MyShift, WorkRecord } from './api';

// DB 행 → 앱 모델
type JobRow = { id: string; store_id: string; task: string; date: string; start_time: string; end_time: string; headcount: number; hourly_wage: number; note: string; status: Job['status']; five_plus?: boolean; todos?: string[]; series_id?: string | null; priority_until?: string | null; work_address?: string | null; work_lat?: number | null; work_lng?: number | null };
type StoreRow = { id: string; name: string; category: string; address: string; lat: number | null; lng: number | null; plan: OwnerPlan; auto_confirm_first?: boolean; auto_confirm_regulars?: boolean; five_plus?: boolean; biz_status?: Store['bizStatus']; market_id?: string | null };
const hm = (t: string) => t.slice(0, 5);
const toJob = (r: JobRow): Job => ({ id: r.id, storeId: r.store_id, task: r.task, date: r.date, start: hm(r.start_time), end: hm(r.end_time), headcount: r.headcount, hourlyWage: r.hourly_wage, note: r.note, status: r.status, fivePlus: !!r.five_plus, todos: r.todos ?? [], seriesId: r.series_id ?? undefined, priorityUntil: r.priority_until ?? undefined, workAddress: r.work_address ?? undefined, workLat: r.work_lat ?? undefined, workLng: r.work_lng ?? undefined });
type SeriesRow = { id: string; store_id: string; task: string; weekdays: number[]; start_time: string; end_time: string; headcount: number; hourly_wage: number; note: string; todos: string[]; priority_hours: number; until: string; active: boolean; work_address?: string | null; work_lat?: number | null; work_lng?: number | null };
const toSeries = (r: SeriesRow): JobSeries => ({ id: r.id, storeId: r.store_id, task: r.task, weekdays: r.weekdays, start: hm(r.start_time), end: hm(r.end_time), headcount: r.headcount, hourlyWage: r.hourly_wage, note: r.note, todos: r.todos, priorityHours: r.priority_hours, until: r.until, active: r.active, workAddress: r.work_address ?? undefined, workLat: r.work_lat ?? undefined, workLng: r.work_lng ?? undefined });
const toStore = (r: StoreRow): Store => ({ id: r.id, name: r.name, category: r.category, address: r.address, lat: r.lat ?? undefined, lng: r.lng ?? undefined, autoFirst: !!r.auto_confirm_first, autoRegulars: !!r.auto_confirm_regulars, fivePlus: !!r.five_plus, bizStatus: r.biz_status, marketId: r.market_id ?? undefined });

const WORKED: ApplicationStatus[] = ['confirmed', 'checked_in', 'checked_out', 'completed'];
type AppMini = { id: string; status: ApplicationStatus; contract_agreed_at: string | null };
const toRecord = (a: AppMini, r: JobRow, who: string): WorkRecord => {
  const j = toJob(r);
  return { applicationId: a.id, status: a.status, date: j.date, start: j.start, end: j.end, task: j.task, who, pay: jobPay(j), agreedAt: a.contract_agreed_at ?? undefined };
};
const monthEnd = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
};

export function createSupabaseApi(db: SupabaseClient): Api {
  const listeners = new Set<() => void>();
  const changed = () => listeners.forEach((fn) => fn());
  const must = <T>(res: { data: T | null; error: { message: string; code?: string } | null }): T => {
    if (res.error) throw new AppError(res.error);
    return res.data as T;
  };
  const rpc = async <T = unknown>(fn: string, args: Record<string, unknown> = {}) => must<T>(await db.rpc(fn, args));
  const mutate = async (fn: string, args: Record<string, unknown>) => {
    await rpc(fn, args);
    changed();
  };
  const me = async () => (await db.auth.getUser()).data.user?.id ?? '';

  async function storeLine(storeId: string) {
    const [r] = await rpc<{ total: number; goods: number; good_pct: number | null }[]>('store_rating', { p_store: storeId });
    const s = summarize([]);
    return storeRecordLine({ completedShifts: 0, rating: { ...s, count: r?.total ?? 0, good: r?.goods ?? 0, goodPercent: r?.good_pct ?? undefined } });
  }

  async function lateCancels(storeId: string) {
    return ((await db.rpc('store_late_cancels', { p_store: storeId })).data as number | null) ?? undefined;
  }

  type StoreFacts = Promise<[string, number | undefined]>;
  /** cache: 목록에서 같은 가게를 공고마다 다시 묻지 않게 */
  async function jobView(row: JobRow & { stores: StoreRow }, ownerPhone?: string, cache?: Map<string, StoreFacts>): Promise<JobView> {
    const facts: StoreFacts = cache?.get(row.store_id) ?? Promise.all([storeLine(row.store_id), lateCancels(row.store_id)]);
    cache?.set(row.store_id, facts);
    const [line, late] = await facts;
    return { job: toJob(row), store: toStore(row.stores), distanceLabel: '', ownerPhone, storeLine: line, ownerLateCancels: late };
  }

  async function getAppRow(id: string): Promise<Application> {
    const r = must(await db.from('applications').select('*').eq('id', id).single()) as Record<string, string>;
    return { id: r.id, jobId: r.job_id, seniorId: r.senior_id, status: r.status as ApplicationStatus, checkInAt: r.check_in_at ?? undefined, checkOutAt: r.check_out_at ?? undefined, checkInMethod: (r.check_in_method as 'qr') ?? undefined, contractAgreedAt: r.contract_agreed_at ?? undefined, message: r.message ?? undefined, jobChangedAt: r.job_changed_at ?? undefined, contractSnapshot: (r.contract_snapshot as unknown as ContractSnapshot | null) ?? undefined };
  }

  async function shiftOf(a: Application, ownerPhone?: string): Promise<MyShift> {
    const row = must(await db.from('jobs').select('*, stores(id,name,category,address,lat,lng,plan,auto_confirm_first,auto_confirm_regulars,five_plus,biz_status,market_id)').eq('id', a.jobId).single()) as JobRow & { stores: StoreRow };
    return { application: a, view: await jobView(row, ownerPhone) };
  }

  return {
    async listJobs(_seniorId, from, to) {
      await db.rpc('ensure_series_jobs'); // 매주 반복 공고 채우기 (실패해도 목록은 보여요)
      const worked = new Set(((await db.rpc('my_worked_stores')).data as { store_id: string }[] | null ?? []).map((w) => w.store_id));
      const now = new Date().toISOString();
      const rows = must(await db.from('jobs').select('*, stores(id,name,category,address,lat,lng,plan,auto_confirm_first,auto_confirm_regulars,five_plus,biz_status,market_id)').eq('status', 'open').gte('date', from).lte('date', to).order('date').order('start_time')) as (JobRow & { stores: StoreRow })[];
      const visible = rows.filter((r) => !r.priority_until || r.priority_until < now || worked.has(r.store_id));
      const cache = new Map<string, StoreFacts>();
      return Promise.all(visible.map(async (r) => ({ ...(await jobView(r, undefined, cache)), workedHere: worked.has(r.store_id) })));
    },
    async getJob(_s, jobId) {
      const r = must(await db.from('jobs').select('*, stores(id,name,category,address,lat,lng,plan,auto_confirm_first,auto_confirm_regulars,five_plus,biz_status,market_id)').eq('id', jobId).maybeSingle()) as (JobRow & { stores: StoreRow }) | null;
      return r ? jobView(r) : undefined;
    },
    async apply(_s, jobId, message) {
      // 가게가 바로 확정을 켜 두었으면 DB 트리거가 confirmed 로 바꿔요
      // 마감·지난 공고·단골 먼저 공개 규칙은 서버 함수가 확인해요
      const id = await rpc<string>('apply_job', { p_job: jobId, p_message: message ?? null });
      changed();
      return getAppRow(id);
    },
    async myShifts() {
      const rows = await rpc<{ application_id: string; status: ApplicationStatus; check_in_at: string | null; check_out_at: string | null; check_in_method: string | null; contract_agreed_at: string | null; job_id: string; owner_phone: string | null }[]>('my_shifts');
      const uid = await me();
      const ids = rows.map((r) => r.application_id);
      const ch = ids.length ? (must(await db.from('applications').select('id,job_changed_at').in('id', ids)) as { id: string; job_changed_at: string | null }[]) : [];
      const changed = new Map(ch.map((c) => [c.id, c.job_changed_at ?? undefined]));
      return Promise.all(rows.map((r) => shiftOf({ id: r.application_id, jobId: r.job_id, seniorId: uid, status: r.status, checkInAt: r.check_in_at ?? undefined, checkOutAt: r.check_out_at ?? undefined, checkInMethod: (r.check_in_method as 'qr') ?? undefined, contractAgreedAt: r.contract_agreed_at ?? undefined, jobChangedAt: changed.get(r.application_id) }, r.owner_phone ?? undefined)));
    },
    async checkIn(id, method, found) {
      // 위치 확인은 서버에서 다시 함. QR은 가게 비밀값이 필요 (TODO: 카메라 스캔)
      if (method === 'qr') throw new Error('QR 출근은 아직 준비 중이에요');
      const pos = found ?? await locateForCheckIn();
      await mutate('check_in', { p_app: id, p_lat: pos.lat, p_lng: pos.lng });
      return getAppRow(id);
    },
    async undoCheckIn(id) { await mutate('undo_check_in', { p_app: id }); return getAppRow(id); },
    async checkOut(id) { await mutate('check_out', { p_app: id }); return getAppRow(id); },
    async ackJobChange(id) { await mutate('ack_job_change', { p_app: id }); },
    async cancelApplication(id) {
      const kind = await rpc<CancelKind>('cancel_application', { p_app: id });
      changed();
      return kind;
    },
    async wasCancelled(_s, jobId) {
      return (must(await db.from('applications').select('id').eq('job_id', jobId).eq('senior_id', await me()).eq('status', 'cancelled').limit(1)) as unknown[]).length > 0;
    },
    async myPenalty() {
      const [r] = await rpc<{ strikes: number; no_shows: number; late_cancels: number; blocked_until: string | null; suspended_until: string | null }[]>('my_penalty');
      return { strikes: r?.strikes ?? 0, noShows: r?.no_shows ?? 0, lateCancels: r?.late_cancels ?? 0, blockedUntil: r?.blocked_until ?? undefined, suspendedUntil: r?.suspended_until ?? undefined };
    },
    async submitReport(i) {
      await rpc('submit_report', { p_kind: i.kind, p_target: i.target, p_target_id: i.targetId ?? null, p_reason: i.reason, p_detail: i.detail });
    },
    async myReports() {
      type Row = { id: string; kind: MyReport['kind']; reason: string; detail: string; status: MyReport['status']; reply: string | null; created_at: string; target_label: string };
      const rows = await rpc<Row[]>('my_reports');
      return rows.map((r) => ({ id: r.id, kind: r.kind, reason: r.reason, detail: r.detail, status: r.status, reply: r.reply ?? undefined, createdAt: r.created_at, targetLabel: r.target_label || undefined }));
    },
    async updateJob(jobId, i) {
      const r = must(await db.from('jobs').update({ task: i.task, date: i.date, start_time: i.start, end_time: i.end, headcount: i.headcount, hourly_wage: i.hourlyWage, note: i.note, todos: i.todos ?? [], work_address: i.workAddress || null, work_lat: i.workAddress ? i.workLat ?? null : null, work_lng: i.workAddress ? i.workLng ?? null : null }).eq('id', jobId).select('*').single()) as JobRow;
      changed();
      return toJob(r);
    },
    async closeJob(jobId) {
      const taken = must(await db.from('applications').select('id').eq('job_id', jobId).in('status', ['confirmed', 'checked_in', 'checked_out', 'completed']).limit(1)) as { id: string }[];
      if (taken.length) throw new AppError('확정한 분이 있어요. 먼저 확정을 취소해 주세요');
      const rows = must(await db.from('jobs').update({ status: 'closed' }).eq('id', jobId).select('id')) as { id: string }[];
      if (!rows.length) throw new AppError('공고를 찾을 수 없어요');
      changed();
    },
    async createJob(storeId, i) {
      const r = must(await db.from('jobs').insert({ store_id: storeId, task: i.task, date: i.date, start_time: i.start, end_time: i.end, headcount: i.headcount, hourly_wage: i.hourlyWage, note: i.note, todos: i.todos ?? [], priority_until: i.priorityHours ? new Date(Date.now() + i.priorityHours * 3_600_000).toISOString() : null, work_address: i.workAddress || null, work_lat: i.workAddress ? i.workLat ?? null : null, work_lng: i.workAddress ? i.workLng ?? null : null }).select('*').single()) as JobRow;
      changed();
      return toJob(r);
    },
    async createSeries(storeId, i) {
      const r = must(await db.from('job_series').insert({ store_id: storeId, task: i.task, weekdays: i.weekdays, start_time: i.start, end_time: i.end, headcount: i.headcount, hourly_wage: i.hourlyWage, note: i.note, todos: i.todos ?? [], priority_hours: i.priorityHours ?? 0, until: i.until, work_address: i.workAddress || null, work_lat: i.workAddress ? i.workLat ?? null : null, work_lng: i.workAddress ? i.workLng ?? null : null }).select('*').single()) as SeriesRow;
      // 반복 공고는 이미 저장됐어요. 날짜 채우기가 실패해도 목록을 열 때 다시 채우니, 다시 올려서 두 벌이 되지 않게 넘어가요
      await rpc('ensure_series_jobs').catch(() => undefined);
      changed();
      return toSeries(r);
    },
    async ownerSeries(storeId) {
      return (must(await db.from('job_series').select('*').eq('store_id', storeId).eq('active', true).order('created_at')) as SeriesRow[]).map(toSeries);
    },
    async stopSeries(id) {
      must(await db.from('job_series').update({ active: false }).eq('id', id).select('id'));
      changed();
    },
    async setMarket(storeId, marketId) {
      must(await db.from('stores').update({ market_id: marketId }).eq('id', storeId).select('id'));
    },
    async storeInfo(storeId) {
      return toStore(must(await db.from('stores').select('id,name,category,address,lat,lng,plan,auto_confirm_first,auto_confirm_regulars,five_plus,biz_status,market_id').eq('id', storeId).single()) as StoreRow);
    },
    async hasUpcomingWork(storeId) {
      const rows = must(await db.from('applications').select('id, jobs!inner(store_id,date)').eq('jobs.store_id', storeId).gte('jobs.date', kstDate()).in('status', ['confirmed', 'checked_in']).limit(1)) as unknown[];
      return rows.length > 0;
    },
    async updateStore(storeId, i) {
      const info: Record<string, unknown> = { name: i.name, category: i.category, address: i.address, lat: i.lat ?? null, lng: i.lng ?? null };
      if (i.bizNo) info.biz_no = i.bizNo;
      const rows = must(await db.from('stores').update(info).eq('id', storeId).select('id')) as { id: string }[];
      if (!rows.length) throw new AppError('가게 정보를 찾을 수 없어요');
      changed();
    },
    async myProfile(uid) {
      const [p, s] = await Promise.all([
        db.from('profiles').select('name,phone').eq('id', uid).single(),
        db.from('seniors').select('age_band,district,experience,wanted_tasks').eq('id', uid).maybeSingle(),
      ]);
      const pr = must(p) as { name: string; phone: string | null };
      const sr = must(s) as { age_band: string; district: string; experience: string | null; wanted_tasks: string[] | null } | null;
      return { name: pr.name, phone: pr.phone ?? '', ...(sr ? { ageBand: sr.age_band, district: sr.district, experience: sr.experience ?? '', wantedTasks: sr.wanted_tasks ?? [] } : {}) };
    },
    async updateProfile(uid, p) {
      const rows = must(await db.from('profiles').update({ name: p.name, phone: p.phone }).eq('id', uid).select('id')) as { id: string }[];
      if (!rows.length) throw new AppError('내 정보를 찾을 수 없어요');
      if (p.ageBand !== undefined) {
        const sr = must(await db.from('seniors').update({ age_band: p.ageBand, district: p.district, experience: p.experience ?? '', wanted_tasks: p.wantedTasks ?? [] }).eq('id', uid).select('id')) as { id: string }[];
        if (!sr.length) throw new AppError('내 정보를 찾을 수 없어요');
      }
      changed();
    },
    async setFivePlus(storeId, v) {
      must(await db.from('stores').update({ five_plus: v }).eq('id', storeId).select('id'));
    },
    async ownerProgress(storeId) {
      const [r] = await rpc<{ jobs: number; confirmed: number }[]>('owner_progress', { p_store: storeId });
      return r ?? { jobs: 0, confirmed: 0 };
    },
    async storeQr(storeId) {
      return rpc<string>('my_store_qr', { p_store: storeId });
    },
    async rotateStoreQr(storeId) {
      return rpc<string>('rotate_store_qr', { p_store: storeId });
    },
    async checkInByQr(_s, storeId, secret) {
      const id = await rpc<string>('check_in_by_qr', { p_store: storeId, p_secret: secret });
      changed();
      return id;
    },
    async jobCounts(storeId) {
      const rows = must(await db.from('applications').select('job_id,status,jobs!inner(store_id,date)').eq('jobs.store_id', storeId).gte('jobs.date', kstDate()).in('status', ['applied', ...CONTACT_VISIBLE])) as unknown as { job_id: string; status: ApplicationStatus }[];
      return countByJob(rows.map((r) => ({ jobId: r.job_id, status: r.status })));
    },
    async ownerJobs(storeId) {
      return (must(await db.from('jobs').select('*').eq('store_id', storeId).order('date')) as JobRow[]).map(toJob);
    },
    async confirmSettings(storeId) {
      const r = must(await db.from('stores').select('auto_confirm_first,auto_confirm_regulars').eq('id', storeId).single()) as { auto_confirm_first: boolean; auto_confirm_regulars: boolean };
      return { autoFirst: r.auto_confirm_first, autoRegulars: r.auto_confirm_regulars };
    },
    async setConfirmSettings(storeId, cs) {
      await mutate('set_confirm_settings', { p_store: storeId, p_first: cs.autoFirst, p_regulars: cs.autoRegulars });
    },
    async ownerPlan(storeId) {
      return ((must(await db.from('stores').select('plan').eq('id', storeId).single()) as { plan: OwnerPlan }).plan);
    },
    async setOwnerPlan() {
      throw new Error('요금제는 결제 후 서버에서 바뀌어요');
    },
    async applicants(jobId) {
      type Row = { application_id: string; status: ApplicationStatus; senior_id: string; name: string; age_band: string; experience: string; phone: string | null; worked: number; good_pct: number | null; attendance_pct: number | null; no_show: number | null; late: number | null };
      const rows = await rpc<Row[]>('applicants_for_job', { p_job: jobId });
      const msgs = await rpc<{ application_id: string; message: string }[]>('application_messages', { p_job: jobId }).catch(() => []);
      const msgOf = new Map(msgs.map((m) => [m.application_id, m.message]));
      const chRows = (await db.from('applications').select('id,job_changed_at').eq('job_id', jobId)).data as { id: string; job_changed_at: string | null }[] | null;
      const chOf = new Map((chRows ?? []).map((c) => [c.id, c.job_changed_at ?? undefined]));
      const ms = await rpc<{ application_id: string; market_shifts: number; store_shifts: number }[]>('applicant_market_stats', { p_job: jobId }).catch(() => []);
      const msOf = new Map(ms.map((m) => [m.application_id, m]));
      const plan = rows.length && rows[0].attendance_pct !== undefined && rows[0].no_show !== null ? 'plus' : 'basic';
      return rows.map((r): ApplicantView => {
        const rec: SeniorRecord = { confirmed: 0, worked: r.worked, noShow: r.no_show ?? 0, late: r.late ?? 0, attendancePercent: r.attendance_pct ?? undefined, rating: { count: 0, good: 0, goodPercent: r.good_pct ?? undefined }, byTask: [], regularStores: 0 };
        return {
          application: { id: r.application_id, jobId, seniorId: r.senior_id, status: r.status, message: msgOf.get(r.application_id), jobChangedAt: chOf.get(r.application_id) },
          senior: { id: r.senior_id, name: r.name, ageBand: r.age_band, district: '', experience: r.experience, phone: r.phone ?? undefined },
          record: disclose(rec, plan),
          marketShifts: msOf.get(r.application_id)?.market_shifts,
          storeShifts: msOf.get(r.application_id)?.store_shifts,
        };
      });
    },
    async confirm(id) { await mutate('confirm_application', { p_app: id }); return getAppRow(id); },
    async unconfirm(id) { await mutate('unconfirm_application', { p_app: id }); return getAppRow(id); },
    async todayShifts(storeId, date) {
      type Row = { application_id: string; job_id: string; status: ApplicationStatus; check_in_at: string | null; check_out_at: string | null; check_in_method: string | null; senior_id: string; name: string; age_band: string; phone: string };
      const rows = await rpc<Row[]>('store_shifts', { p_store: storeId, p_date: date });
      return rows.map((r) => ({
        application: { id: r.application_id, jobId: r.job_id, seniorId: r.senior_id, status: r.status, checkInAt: r.check_in_at ?? undefined, checkOutAt: r.check_out_at ?? undefined, checkInMethod: (r.check_in_method as 'qr') ?? undefined },
        senior: { id: r.senior_id, name: r.name, ageBand: r.age_band, district: '', experience: '', phone: r.phone },
        record: disclose({ confirmed: 0, worked: 0, noShow: 0, late: 0, rating: { count: 0, good: 0 }, byTask: [], regularStores: 0 }, 'basic'),
      }));
    },
    async jobAlert() {
      const { data, error } = await db.rpc('my_job_alert');
      if (error?.code === 'PGRST202') return undefined; // DB 0024 를 적용하기 전
      if (error) throw new AppError(error);
      return data as boolean;
    },
    async setJobAlert(on) { await mutate('set_job_alert', { p_on: on }); },
    async complete(id) { await mutate('complete_application', { p_app: id, p_method: getPayout().method }); return getAppRow(id); },
    async markAttended(id) {
      const { error } = await db.rpc('mark_attended', { p_app: id });
      // DB 0023 을 적용하기 전이면 함수가 없어요
      if (error) throw new AppError(error.code === 'PGRST202' ? '지금은 앱에서 바꿀 수 없어요. 고객센터로 알려 주시면 운영자가 기록해 드려요.' : error);
      changed();
      return getAppRow(id);
    },
    async markNoShow(id) { await mutate('mark_no_show', { p_app: id }); return getAppRow(id); },
    async proposeHire(storeId, seniorId, monthlyWage) {
      const r = must(await db.from('hire_proposals').insert({ store_id: storeId, senior_id: seniorId, monthly_wage: monthlyWage }).select('*').single()) as Record<string, string>;
      changed();
      return { id: r.id, storeId, seniorId, monthlyWage, status: 'proposed', createdAt: r.created_at } satisfies HireProposal;
    },
    async hireProposals(storeId) {
      const rows = must(await db.from('hire_proposals').select('*').eq('store_id', storeId).order('created_at')) as Record<string, string & number>[];
      if (!rows.length) return [];
      const apps = must(await db.from('applications').select('id,senior_id,jobs!inner(store_id)').eq('jobs.store_id', storeId).eq('status', 'completed').in('senior_id', rows.map((r) => r.senior_id))) as unknown as { id: string; senior_id: string }[];
      const appOf = new Map(apps.map((a) => [a.senior_id, a.id]));
      return rows.map((r) => ({ id: r.id, storeId, seniorId: r.senior_id, monthlyWage: r.monthly_wage, status: r.status as HireProposal['status'], createdAt: r.created_at, applicationId: appOf.get(r.senior_id) }));
    },
    async myHireProposals(uid) {
      const rows = must(await db.from('hire_proposals').select('*, stores(name)').eq('senior_id', uid).order('created_at', { ascending: false })) as { id: string; store_id: string; senior_id: string; monthly_wage: number; status: HireProposal['status']; created_at: string; stores: { name: string } | null }[];
      return rows.map((r) => ({ id: r.id, storeId: r.store_id, seniorId: r.senior_id, monthlyWage: r.monthly_wage, status: r.status, createdAt: r.created_at, storeName: r.stores?.name ?? '가게' }));
    },
    async respondHire(id, accept) { await mutate('respond_hire_proposal', { p_id: id, p_accept: accept }); },
    async storeContracts(storeId, month) {
      const jobs = must(await db.from('jobs').select('*, applications(id,status,contract_agreed_at,senior_id)').eq('store_id', storeId).gte('date', `${month}-01`).lte('date', monthEnd(month)).order('date', { ascending: false }).order('start_time', { ascending: false })) as (JobRow & { applications: AppMini[] })[];
      const busy = jobs.map((j) => ({ j, apps: j.applications.filter((a) => WORKED.includes(a.status)) })).filter((x) => x.apps.length);
      const lists = await Promise.all(busy.map(async ({ j, apps }) => {
        const names = new Map((await rpc<{ application_id: string; name: string }[]>('applicants_for_job', { p_job: j.id })).map((r) => [r.application_id, r.name]));
        return apps.map((a) => toRecord(a, j, names.get(a.id) ?? '일손'));
      }));
      return lists.flat();
    },
    async myHistory(uid) {
      const rows = must(await db.from('applications').select('id,status,contract_agreed_at,jobs!inner(*, stores(name))').eq('senior_id', uid).in('status', ['completed', 'checked_out', 'no_show']).lt('jobs.date', kstDate()).order('id').limit(1000)) as unknown as (AppMini & { jobs: JobRow & { stores: { name: string } | null } })[];
      return rows.map((r) => toRecord(r, r.jobs, r.jobs.stores?.name ?? '가게')).sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start)).slice(0, 50);
    },
    async contract(id) {
      const a = await getAppRow(id);
      if (a.contractAgreedAt && a.contractSnapshot) return contractFrom(a.contractSnapshot);
      const s = await shiftOf(a);
      const name = ((await db.from('profiles').select('name').eq('id', s.application.seniorId).maybeSingle()).data as { name: string } | null)?.name
        // 사장님은 일하는 분의 가입 정보를 직접 못 읽어요: 지원자 목록에 보이는 이름을 써요
        ?? (await rpc<{ application_id: string; name: string }[]>('applicants_for_job', { p_job: s.application.jobId })).find((r) => r.application_id === id)?.name ?? '';
      return dailyContract(s.view.job, s.view.store, { name });
    },
    async agreeContract(id) { await mutate('agree_contract', { p_app: id }); return getAppRow(id); },
    async wageStatement(storeId, month) {
      const rows = await rpc<{ senior_name: string; work_days: number; total_wage: number; income_tax: number; local_tax: number }[]>('wage_statement', { p_store: storeId, p_month: `${month}-01` });
      return rows.map((r) => ({ seniorName: r.senior_name, workDays: r.work_days, totalWage: r.total_wage, incomeTax: r.income_tax, localTax: r.local_tax }));
    },
    async getApplication(id) {
      return shiftOf(await getAppRow(id));
    },
    async rate(id, _from, rating) {
      // 평가는 그 근무의 당사자만, 근무가 끝난 뒤에만 (역할은 서버가 정해요)
      await rpc('submit_review', { p_app: id, p_rating: rating });
      changed();
    },
    async myRating(id, from) {
      return ((await db.from('reviews').select('rating').eq('application_id', id).eq('from_role', from).maybeSingle()).data as { rating: Rating } | null)?.rating;
    },
    async myRecord() {
      const [r] = await rpc<{ worked: number; no_show: number; late: number; attendance_pct: number | null; rating_total: number; good_pct: number | null }[]>('my_record');
      return { confirmed: 0, worked: r?.worked ?? 0, noShow: r?.no_show ?? 0, late: r?.late ?? 0, attendancePercent: r?.attendance_pct ?? undefined, rating: { count: r?.rating_total ?? 0, good: 0, goodPercent: r?.good_pct ?? undefined }, byTask: [], regularStores: 0 };
    },
    async myEarnings(_s, month) {
      const [r] = await rpc<{ cnt: number; total: number }[]>('my_earnings', { p_month: `${month}-01` });
      return { count: r?.cnt ?? 0, total: r?.total ?? 0 };
    },
    async notifications() {
      type Row = { id: string; kind: string; title: string; body: string; link: string; created_at: string; read_at: string | null };
      const rows = must(await db.from('notifications').select('id,kind,title,body,link,created_at,read_at').order('created_at', { ascending: false }).limit(50)) as Row[];
      return rows.map((r): AppNotification => ({ id: r.id, kind: r.kind, title: r.title, body: r.body, link: r.link, createdAt: r.created_at, readAt: r.read_at ?? undefined }));
    },
    async markNotificationsRead(_role, ids) {
      await rpc('mark_notifications_read', { p_ids: ids ?? null });
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
