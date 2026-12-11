import { createMockApi } from './mockApi';
import type { Api } from './api';

// TODO(supabase): VITE_SUPABASE_URL 이 있으면 supabaseApi 를 쓰도록 교체
export const api: Api = createMockApi();

// 로그인 붙기 전 임시 사용자
export const session = {
  seniorId: 'sen-1',
  storeId: 'store-1',
};
