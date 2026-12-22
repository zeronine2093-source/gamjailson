import { kstDate, kstTime } from '../domain/kst';
import { CONTACT_VISIBLE, countByJob, shouldAutoConfirm } from '../domain/confirm';
import { OWNER_CANCEL_SHOW_DAYS, canMarkNoShow, cancelKind, penalty, startOf, type CancelKind, type StrikeEvent } from '../domain/cancel';
import type { MyReport } from '../domain/report';
import { editBlockReason, isCoreChange } from '../domain/jobEdit';
import { contractFrom, dailyContract, monthlyStatement, snapshotOf } from '../domain/documents';
import { jobPay } from '../domain/fees';
import type { HireProposal } from '../domain/conversion';
import { disclose, type OwnerPlan } from '../domain/disclosure';
import { seniorRecord, storeRecord, storeRecordLine } from '../domain/reputation';
import type { Application, ApplicationStatus, Job, JobSeries, Role } from '../domain/types';
import { seriesDates } from '../domain/series';
import type { Api, AppNotification, ApplicantView, JobView, MyShift, NewJobInput, WorkRecord } from './api';
import { distanceLabels, ownerPhones, seed, today } from './seed';

type State = ReturnType<typeof seed> & { owner?: { name: string; phone: string }; plans?: Record<string, OwnerPlan>; hires?: HireProposal[]; series?: JobSeries[]; notes?: (AppNotification & { role: Role })[]; jobAlert?: boolean; reports?: MyReport[]; ownerCancels?: { storeId: string; at: string; kind: CancelKind }[] };

const KEY = 'gamjailson-mock-v6';

export function createMockApi(storage: Pick<Storage, 'getItem' | 'setItem'> | null = globalThis.localStorage ?? null): Api {
  let state: State = load();
  const listeners = new Set<() => void>();

  function load(): State {
    try {
      const raw = storage?.getItem(KEY);
      if (raw) return JSON.parse(raw) as State;
    } catch {
      /* 손상된 데이터는 새로 시작 */
    }
    return seed();
  }
  function save() {
    storage?.setItem(KEY, JSON.stringify(state));
    listeners.forEach((fn) => fn());
  }
  let seq = Date.now();
  const id = (p: string) => `${p}-${(seq++).toString(36)}`;

  const store = (sid: string) => state.stores.find((s) => s.id === sid)!;
  const job = (jid: string) => state.jobs.find((j) => j.id === jid);
  const app = (aid: string) => {
    const a = state.applications.find((x) => x.id === aid);
    if (!a) throw new Error('신청을 찾을 수 없어요');
    return a;
  };

  const workedStores = (seniorId: string) => new Set(state.applications.filter((a) => a.seniorId === seniorId && a.status === 'completed').map((a) => job(a.jobId)?.storeId));
  const shiftsBy = (seniorId: string, pred: (st: string) => boolean) =>
    state.applications.filter((a) => a.seniorId === seniorId && a.status === 'completed' && pred(job(a.jobId)?.storeId ?? '')).length;

  function ensureSeries() {
    for (const sr of state.series ?? []) {
      if (!sr.active) continue;
      for (const d of seriesDates(sr.weekdays, today(), sr.until)) {
        if (state.jobs.some((j) => j.seriesId === sr.id && j.date === d)) continue;
        state.jobs.push({ id: id('job'), storeId: sr.storeId, seriesId: sr.id, task: sr.task, date: d, start: sr.start, end: sr.end, headcount: sr.headcount, hourlyWage: sr.hourlyWage, note: sr.note, todos: sr.todos, status: 'open', workAddress: sr.workAddress, workLat: sr.workLat, workLng: sr.workLng, fivePlus: !!store(sr.storeId).fivePlus, priorityUntil: sr.priorityHours ? new Date(Date.now() + sr.priorityHours * 3_600_000).toISOString() : undefined });
      }
    }
  }

  function view(j: Job, a?: Application): JobView {
    return {
      job: j,
      store: store(j.storeId),
      distanceLabel: distanceLabels[j.storeId] ?? '',
      ownerPhone: a && CONTACT_VISIBLE.includes(a.status) ? ownerPhones[j.storeId] : undefined,
      storeLine: storeRecordLine(storeRecord(j.storeId, state.applications, state.jobs, state.reviews)),
      ownerLateCancels: lateCancelsOf(j.storeId),
    };
  }

  function applicantView(a: Application): ApplicantView {
    const s = state.seniors.find((x) => x.id === a.seniorId)!;
    const stats = seniorRecord(s.id, state.applications, state.jobs, state.reviews);
    const { phone, ...rest } = s;
    return {
      application: a,
      senior: CONTACT_VISIBLE.includes(a.status) ? { ...rest, phone } : rest,
      record: disclose(stats, planOf(store(job(a.jobId)!.storeId).id)),
    };
  }

  function lateCancelsOf(storeId: string) {
    const since = Date.now() - OWNER_CANCEL_SHOW_DAYS * 86_400_000;
    return (state.ownerCancels ?? []).filter((c) => c.storeId === storeId && c.kind !== 'free' && new Date(c.at).getTime() > since).length;
  }

  function startsAt(jobId: string) {
    const j = job(jobId)!;
    return startOf(j.date, j.start);
  }

  function penaltyOf(seniorId: string) {
    const events: StrikeEvent[] = state.applications
      .filter((a) => a.seniorId === seniorId && (a.status === 'no_show' || (a.status === 'cancelled' && (a.cancelKind === 'late' || a.cancelKind === 'very_late'))))
      .map((a) => ({
        kind: a.status === 'no_show' ? 'no_show' : (a.cancelKind as 'late' | 'very_late'),
        at: a.status === 'no_show' ? startsAt(a.jobId) : new Date(a.cancelledAt ?? Date.now()),
        excused: !!a.excusedAt,
      }));
    return penalty(events);
  }

  function planOf(storeId: string): OwnerPlan {
    return state.plans?.[storeId] ?? 'basic';
  }

  /** 서버 트리거(0017)와 같은 알림을 예시 데이터에서도 만들어요 */
  function note(role: Role, kind: string, title: string, body: string, link: string) {
    state.notes = [{ id: id('note'), role, kind, title, body, link, createdAt: new Date().toISOString() }, ...(state.notes ?? [])].slice(0, 50);
  }
  function noteFor(a: Application, from: ApplicationStatus | 'new') {
    const j = job(a.jobId);
    if (!j) return;
    const place = `${store(j.storeId).name} · ${j.task}`;
    const when = `${j.date.slice(5).replace('-', '/')} ${j.start}`;
    if (a.status === 'confirmed' && (from === 'new' || from === 'applied')) note('senior', 'confirmed', `확정됐어요! ${when}`, `${place}\n출근 전에 내 일정에서 근로계약서에 동의해 주세요.`, '/s/shifts');
    if (a.status === 'applied' && from === 'new') note('owner', 'new_applicant', '새 지원자가 있어요', `${when} ${j.task} 공고에 1명이 신청했어요. 보고 확정해 주세요.`, `/o/jobs/${j.id}`);
    if (a.status === 'applied' && from === 'confirmed') note('senior', 'unconfirmed', '확정이 취소됐어요', `${place} · ${when}\n사장님이 확정을 취소했어요. 다른 일을 찾아보세요.`, '/s/jobs');
    if (a.status === 'checked_in' && from === 'confirmed') note('owner', 'checked_in', '일손이 출근했어요', `${j.task} · 출근`, '/o/today');
    if (a.status === 'checked_out' && from !== 'checked_out') note('owner', 'checked_out', '일손이 퇴근했어요', `${j.task} · 근무 시간을 확인해 주세요.`, `/o/review/${a.id}`);
    if (a.status === 'completed' && from !== 'completed') note('senior', 'completed', '수고하셨어요! 근무 확인이 끝났어요', `${place}\n급여는 사장님이 직접 보내 드려요.`, '/s/me');
    if (a.status === 'no_show' && from !== 'no_show') note('senior', 'no_show', '노쇼(결근)로 기록됐어요', `${place} · ${when}\n30일 안에 2번이면 7일 동안 신청을 못 해요. 사정이 있었다면 눌러서 알려 주세요.`, `/report?t=application&id=${a.id}&k=inquiry`);
    if (a.status === 'cancelled' && from === 'confirmed') note('owner', 'cancelled', '확정된 일손 1명이 못 온대요', `${when} ${j.task}\n공고를 다시 모집 중으로 열었어요.`, `/o/jobs/${j.id}`);
    else if (a.status === 'cancelled' && from !== 'cancelled') note('owner', 'cancelled', '지원이 취소됐어요', `${when} ${j.task} 공고에서 1명이 신청을 취소했어요.`, `/o/jobs/${j.id}`);
  }

  function setStatus(aid: string, status: ApplicationStatus, extra: Partial<Application> = {}) {
    const a = app(aid);
    const from = a.status;
    Object.assign(a, { status }, extra);
    noteFor(a, from);
    save();
    return { ...a };
  }

  const record = (a: Application, who: string): WorkRecord => {
    const j = job(a.jobId)!;
    return { applicationId: a.id, status: a.status, date: j.date, start: j.start, end: j.end, task: j.task, who, pay: jobPay(j), agreedAt: a.contractAgreedAt };
  };
  const upcomingWork = (storeId: string) =>
    state.applications.some((a) => (a.status === 'confirmed' || a.status === 'checked_in') && job(a.jobId)?.storeId === storeId && job(a.jobId)!.date >= today());

  return {
    async myProfile(uid) {
      const s = state.seniors.find((x) => x.id === uid);
      if (!s) return { name: state.owner?.name ?? '최사장', phone: state.owner?.phone ?? '010-1234-5678' };
      return { name: s.name, phone: s.phone, ageBand: s.ageBand, district: s.district, experience: s.experience, wantedTasks: s.wantedTasks ?? [] };
    },
    async updateProfile(uid, p) {
      const s = state.seniors.find((x) => x.id === uid);
      if (s) Object.assign(s, { name: p.name, phone: p.phone, ageBand: p.ageBand ?? s.ageBand, district: p.district ?? s.district, experience: p.experience ?? '', wantedTasks: p.wantedTasks ?? [] });
      else state.owner = { name: p.name, phone: p.phone };
      save();
    },
    async updateStore(storeId, i) {
      const st = store(storeId);
      if (upcomingWork(storeId) && (st.address !== i.address || (st.lat != null && (st.lat !== i.lat || st.lng !== i.lng)))) throw new Error('확정된 근무가 남아 있어서 가게 위치를 바꿀 수 없어요');
      Object.assign(st, { name: i.name, category: i.category, address: i.address, lat: i.lat, lng: i.lng });
      if (i.bizNo) st.bizStatus = 'pending';
      save();
    },
    async hasUpcomingWork(storeId) {
      return upcomingWork(storeId);
    },
    async closeJob(jobId) {
      const j = job(jobId);
      if (!j) throw new Error('공고를 찾을 수 없어요');
      if (state.applications.some((a) => a.jobId === jobId && CONTACT_VISIBLE.includes(a.status))) throw new Error('확정한 분이 있어요. 먼저 확정을 취소해 주세요');
      j.status = 'closed';
      save();
    },
    async myHireProposals(seniorId) {
      return (state.hires ?? []).filter((h) => h.seniorId === seniorId).map((h) => ({ ...h, storeName: store(h.storeId).name })).reverse();
    },
    async respondHire(pid, accept) {
      const h = state.hires?.find((x) => x.id === pid && x.status === 'proposed');
      if (!h) throw new Error('받은 제안을 찾을 수 없어요');
      h.status = accept ? 'accepted' : 'declined';
      note('owner', 'hire_answer', accept ? '정식 채용 제안에 좋다고 답했어요' : '정식 채용 제안에 답이 왔어요', accept ? '전화로 일하는 날과 급여를 정해 주세요.' : '이번에는 어렵다고 하셨어요.', '/o/today');
      save();
    },
    async storeContracts(storeId, month) {
      return state.applications
        .filter((a) => CONTACT_VISIBLE.includes(a.status) && job(a.jobId)?.storeId === storeId && job(a.jobId)!.date.startsWith(month))
        .map((a) => record(a, state.seniors.find((s) => s.id === a.seniorId)!.name))
        .sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start));
    },
    async myHistory(seniorId) {
      return state.applications
        .filter((a) => a.seniorId === seniorId && (a.status === 'completed' || a.status === 'checked_out' || a.status === 'no_show') && job(a.jobId)!.date < today())
        .map((a) => record(a, store(job(a.jobId)!.storeId).name))
        .sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start)).slice(0, 50);
    },
    async listJobs(seniorId, from, to) {
      ensureSeries();
      const worked = workedStores(seniorId);
      const now = new Date().toISOString();
      return state.jobs
        .filter((j) => j.date >= from && j.date <= to && j.status === 'open')
        .filter((j) => !j.priorityUntil || j.priorityUntil < now || worked.has(j.storeId))
        .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
        .map((j) => ({ ...view(j, state.applications.find((a) => a.jobId === j.id && a.seniorId === seniorId)), workedHere: worked.has(j.storeId) }));
    },
    async getJob(seniorId, jobId) {
      const j = job(jobId);
      return j && view(j, state.applications.find((a) => a.jobId === j.id && a.seniorId === seniorId));
    },
    async apply(seniorId, jobId, message) {
      const existing = state.applications.find((a) => a.jobId === jobId && a.seniorId === seniorId && a.status !== 'cancelled');
      if (existing) return existing;
      if (state.applications.some((a) => a.jobId === jobId && a.seniorId === seniorId)) throw new Error('취소한 공고는 다시 신청할 수 없어요');
      if (job(jobId)?.status === 'closed') throw new Error('마감된 공고예요');
      const pen = penaltyOf(seniorId);
      if (pen.blockedUntil) throw new Error(`최근 30일에 노쇼가 쌓여서 ${kstTime(pen.blockedUntil)} 까지 신청할 수 없어요. 사정이 있었다면 고객센터에 알려 주세요`);
      const a: Application = { id: id('app'), jobId, seniorId, status: 'applied', message };
      state.applications.push(a);
      const j = job(jobId)!;
      const st = state.stores.find((x) => x.id === j.storeId)!;
      const taken = state.applications.filter((x) => x.jobId === j.id && CONTACT_VISIBLE.includes(x.status)).length;
      const completedHere = state.applications.filter((x) => x.seniorId === seniorId && x.status === 'completed' && job(x.jobId)?.storeId === st.id).length;
      if (shouldAutoConfirm({ autoFirst: !!st.autoFirst, autoRegulars: !!st.autoRegulars }, { completedHere, taken, headcount: j.headcount })) {
        a.status = 'confirmed';
        if (taken + 1 >= j.headcount) j.status = 'filled';
      }
      noteFor(a, 'new');
      save();
      return a;
    },
    async confirmSettings(storeId) {
      const st = state.stores.find((x) => x.id === storeId);
      return { autoFirst: !!st?.autoFirst, autoRegulars: !!st?.autoRegulars };
    },
    async setConfirmSettings(storeId, cs) {
      const st = state.stores.find((x) => x.id === storeId);
      if (st) Object.assign(st, cs);
      save();
    },
    async ackJobChange(aid) {
      setStatus(aid, app(aid).status, { jobChangedAt: undefined });
    },
    async cancelApplication(aid) {
      const a = app(aid);
      const start = startsAt(a.jobId);
      let kind: CancelKind;
      if (a.status === 'applied' || (a.status === 'confirmed' && a.jobChangedAt)) kind = 'free';
      else if (a.status === 'confirmed') {
        if (start <= new Date()) throw new Error('이미 시작 시간이 지났어요. 사장님께 전화로 알려 주세요');
        kind = cancelKind(start);
      } else throw new Error('이미 출근했거나 끝난 일은 취소할 수 없어요');
      const j = job(a.jobId)!;
      if (j.status === 'filled' && start > new Date()) j.status = 'open';
      setStatus(aid, 'cancelled', { cancelledAt: new Date().toISOString(), cancelKind: kind });
      return kind;
    },
    async myPenalty(seniorId) {
      const p = penaltyOf(seniorId);
      return { strikes: p.strikes, noShows: p.noShows, lateCancels: p.lateCancels, blockedUntil: p.blockedUntil?.toISOString() };
    },
    async submitReport(i) {
      const j = i.target === 'job' ? job(i.targetId ?? '') : i.target === 'application' ? job(app(i.targetId ?? '').jobId) : undefined;
      const label = i.target === 'store' ? store(i.targetId ?? '')?.name : j ? `${store(j.storeId).name} · ${j.task} (${j.date.slice(5).replace('-', '/')})` : undefined;
      const r: MyReport = { id: id('rep'), kind: i.kind, reason: i.reason, detail: i.detail, status: 'received', createdAt: new Date().toISOString(), targetLabel: label };
      state.reports = [r, ...(state.reports ?? [])];
      save();
    },
    async myReports() {
      return state.reports ?? [];
    },
    async updateJob(jobId, input) {
      const j = job(jobId)!;
      const apps = state.applications.filter((a) => a.jobId === jobId);
      const counts = {
        active: apps.filter((a) => a.status === 'applied' || a.status === 'confirmed').length,
        confirmed: apps.filter((a) => CONTACT_VISIBLE.includes(a.status)).length,
        started: apps.filter((a) => ['checked_in', 'checked_out', 'completed', 'no_show'].includes(a.status)).length,
      };
      const after = { ...j, ...input };
      const block = editBlockReason(j, after, counts);
      if (block) throw new Error(block);
      if (isCoreChange(j, after)) {
        const now = new Date().toISOString();
        apps.filter((a) => a.status === 'applied' || a.status === 'confirmed').forEach((a) => {
          a.jobChangedAt = now;
          if (a.status === 'confirmed') a.contractAgreedAt = undefined;
        });
      }
      Object.assign(j, input);
      if (j.status !== 'closed') j.status = counts.confirmed >= j.headcount ? 'filled' : 'open';
      save();
      return { ...j };
    },
    async wasCancelled(seniorId, jobId) {
      return state.applications.some((a) => a.jobId === jobId && a.seniorId === seniorId && a.status === 'cancelled') && !state.applications.some((a) => a.jobId === jobId && a.seniorId === seniorId && a.status !== 'cancelled');
    },
    async myShifts(seniorId) {
      return state.applications
        .filter((a) => a.seniorId === seniorId && a.status !== 'cancelled' && job(a.jobId)!.date >= kstDate(new Date(Date.now() - 86_400_000)))
        .map((a) => ({ application: a, view: view(job(a.jobId)!, a) }));
    },
    async checkIn(aid, method) {
      if (app(aid).status !== 'confirmed') throw new Error('확정된 일만 출근할 수 있어요');
      if (!app(aid).contractAgreedAt) throw new Error('근로계약서에 먼저 동의해 주세요');
      return setStatus(aid, 'checked_in', { checkInAt: new Date().toISOString(), checkInMethod: method });
    },
    async undoCheckIn(aid) {
      return setStatus(aid, 'confirmed', { checkInAt: undefined, checkInMethod: undefined });
    },
    async checkOut(aid) {
      return setStatus(aid, 'checked_out', { checkOutAt: new Date().toISOString() });
    },
    async createJob(storeId, input: NewJobInput) {
      const { priorityHours, ...rest } = input;
      const j: Job = { id: id('job'), storeId, status: 'open', ...rest, fivePlus: !!store(storeId).fivePlus, priorityUntil: priorityHours ? new Date(Date.now() + priorityHours * 3_600_000).toISOString() : undefined };
      state.jobs.push(j);
      save();
      return j;
    },
    async createSeries(storeId, input) {
      const { weekdays, until, priorityHours, ...rest } = input;
      const sr: JobSeries = { id: id('series'), storeId, weekdays, until, priorityHours: priorityHours ?? 0, active: true, todos: rest.todos ?? [], task: rest.task, start: rest.start, end: rest.end, headcount: rest.headcount, hourlyWage: rest.hourlyWage, note: rest.note, workAddress: rest.workAddress, workLat: rest.workLat, workLng: rest.workLng };
      state.series = [...(state.series ?? []), sr];
      ensureSeries();
      save();
      return sr;
    },
    async ownerSeries(storeId) {
      return (state.series ?? []).filter((x) => x.storeId === storeId && x.active);
    },
    async stopSeries(sid) {
      const sr = state.series?.find((x) => x.id === sid);
      if (sr) sr.active = false;
      save();
    },
    async setMarket(storeId, marketId) {
      store(storeId).marketId = marketId ?? undefined;
      save();
    },
    async storeInfo(storeId) {
      return { ...store(storeId) };
    },
    async setFivePlus(storeId, v) {
      store(storeId).fivePlus = v;
      save();
    },
    async ownerProgress(storeId) {
      const mine = state.jobs.filter((j) => j.storeId === storeId);
      const confirmed = state.applications.filter((a) => CONTACT_VISIBLE.includes(a.status) && mine.some((j) => j.id === a.jobId)).length;
      return { jobs: mine.length, confirmed };
    },
    async storeQr(storeId) {
      return `demo-${storeId}`;
    },
    async rotateStoreQr(storeId) {
      return `demo-${storeId}`; // 예시 데이터에서는 그대로
    },
    async checkInByQr(seniorId, storeId, secret) {
      if (secret !== `demo-${storeId}`) throw new Error('QR이 맞지 않아요');
      const a = state.applications.find((x) => x.seniorId === seniorId && x.status === 'confirmed' && job(x.jobId)?.storeId === storeId && job(x.jobId)?.date === today());
      if (!a) throw new Error('오늘 이 가게에서 확정된 일이 없어요');
      if (!a.contractAgreedAt) throw new Error('근로계약서에 먼저 동의해 주세요');
      setStatus(a.id, 'checked_in', { checkInAt: new Date().toISOString(), checkInMethod: 'qr' });
      return a.id;
    },
    async jobCounts(storeId) {
      const ids = new Set(state.jobs.filter((j) => j.storeId === storeId).map((j) => j.id));
      return countByJob(state.applications.filter((a) => ids.has(a.jobId)));
    },
    async ownerJobs(storeId) {
      return state.jobs.filter((j) => j.storeId === storeId);
    },
    async ownerPlan(storeId) {
      return planOf(storeId);
    },
    async setOwnerPlan(storeId, plan) {
      state.plans = { ...(state.plans ?? {}), [storeId]: plan };
      save();
    },
    async applicants(jobId) {
      const st = store(job(jobId)!.storeId);
      return state.applications.filter((a) => a.jobId === jobId && a.status !== 'cancelled').map((a) => ({
        ...applicantView(a),
        marketShifts: st.marketId ? shiftsBy(a.seniorId, (sid) => store(sid)?.marketId === st.marketId) : 0,
        storeShifts: shiftsBy(a.seniorId, (sid) => sid === st.id),
      }));
    },
    async confirm(aid) {
      const a = app(aid);
      const j = job(a.jobId)!;
      const taken = state.applications.filter((x) => x.jobId === j.id && CONTACT_VISIBLE.includes(x.status)).length;
      if (taken >= j.headcount) throw new Error('이미 필요한 인원을 모두 확정했어요');
      const res = setStatus(aid, 'confirmed');
      if (taken + 1 >= j.headcount) {
        j.status = 'filled';
        save();
      }
      return res;
    },
    async unconfirm(aid) {
      const a = app(aid);
      const j = job(a.jobId)!;
      if (a.status === 'confirmed') state.ownerCancels = [...(state.ownerCancels ?? []), { storeId: j.storeId, at: new Date().toISOString(), kind: cancelKind(startsAt(j.id)) }];
      j.status = 'open';
      return setStatus(aid, 'applied');
    },
    async todayShifts(storeId, date) {
      const ids = new Set(state.jobs.filter((j) => j.storeId === storeId && j.date === date).map((j) => j.id));
      return state.applications.filter((a) => ids.has(a.jobId) && CONTACT_VISIBLE.includes(a.status)).map(applicantView);
    },
    async complete(aid) {
      return setStatus(aid, 'completed');
    },
    async markAttended(aid) {
      const j = job(app(aid).jobId)!;
      if (app(aid).status !== 'confirmed') throw new Error('이미 출근했거나 취소된 근무예요');
      if (startOf(j.date, j.end) > new Date()) throw new Error('근무 시간이 끝난 뒤에 누를 수 있어요');
      return setStatus(aid, 'checked_out', { checkInAt: startOf(j.date, j.start).toISOString(), checkOutAt: startOf(j.date, j.end).toISOString() });
    },
    async markNoShow(aid) {
      if (!canMarkNoShow(startsAt(app(aid).jobId))) throw new Error('근무 시작 30분 뒤부터 누를 수 있어요. 먼저 전화해 보세요');
      return setStatus(aid, 'no_show');
    },
    async proposeHire(storeId, seniorId, monthlyWage) {
      const h: HireProposal = { id: id('hire'), storeId, seniorId, monthlyWage, status: 'proposed', createdAt: new Date().toISOString() };
      state.hires = [...(state.hires ?? []), h];
      save();
      return h;
    },
    async hireProposals(storeId) {
      return (state.hires ?? []).filter((h) => h.storeId === storeId).map((h) => ({ ...h, applicationId: state.applications.find((a) => a.seniorId === h.seniorId && a.status === 'completed' && job(a.jobId)?.storeId === storeId)?.id }));
    },
    async contract(aid) {
      const a = app(aid);
      const j = job(a.jobId)!;
      const s = state.seniors.find((x) => x.id === a.seniorId)!;
      return a.contractSnapshot ? contractFrom(a.contractSnapshot) : dailyContract(j, store(j.storeId), s);
    },
    async agreeContract(aid) {
      if (!CONTACT_VISIBLE.includes(app(aid).status)) throw new Error('확정된 일만 계약할 수 있어요');
      return setStatus(aid, app(aid).status, { contractAgreedAt: new Date().toISOString(), contractSnapshot: snapshotOf(job(app(aid).jobId)!, store(job(app(aid).jobId)!.storeId), state.seniors.find((s) => s.id === app(aid).seniorId)!.name) });
    },
    async wageStatement(storeId, month) {
      const shifts = state.applications
        .filter((a) => a.status === 'completed')
        .map((a) => ({ a, j: job(a.jobId)! }))
        .filter(({ j }) => j.storeId === storeId && j.date.startsWith(month))
        .map(({ a, j }) => ({
          seniorId: a.seniorId,
          seniorName: state.seniors.find((s) => s.id === a.seniorId)!.name,
          dailyWage: jobPay(j),
        }));
      return monthlyStatement(shifts);
    },
    async getApplication(aid) {
      const a = state.applications.find((x) => x.id === aid);
      return a && ({ application: a, view: view(job(a.jobId)!, a) } satisfies MyShift);
    },
    async rate(aid, from, rating) {
      state.reviews = state.reviews.filter((r) => !(r.applicationId === aid && r.from === from));
      state.reviews.push({ applicationId: aid, from, rating });
      save();
    },
    async myRating(aid, from) {
      return state.reviews.find((r) => r.applicationId === aid && r.from === from)?.rating;
    },
    async myEarnings(seniorId, month) {
      const done = state.applications.filter((a) => a.seniorId === seniorId && a.status === 'completed' && job(a.jobId)!.date.startsWith(month));
      const total = done.reduce((sum, a) => {
        const j = job(a.jobId)!;
        return sum + jobPay(j);
      }, 0);
      return { count: done.length, total };
    },
    async myRecord(seniorId) {
      return seniorRecord(seniorId, state.applications, state.jobs, state.reviews);
    },
    async notifications(role) {
      return (state.notes ?? []).filter((n) => n.role === role).map(({ role: _r, ...n }) => n);
    },
    async jobAlert() {
      return !!state.jobAlert;
    },
    async setJobAlert(on) {
      state.jobAlert = on;
      save();
    },
    async markNotificationsRead(role, ids) {
      const at = new Date().toISOString();
      for (const n of state.notes ?? []) if (n.role === role && !n.readAt && (!ids || ids.includes(n.id))) n.readAt = at;
      save();
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

export function resetMock(storage: Pick<Storage, 'removeItem'> = localStorage) {
  storage.removeItem(KEY);
}
