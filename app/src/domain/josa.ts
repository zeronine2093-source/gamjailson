/** 마지막 글자에 받침이 있는지. 한글이 아니면(괄호·숫자) 앞쪽의 마지막 한글로 봐요 */
const batchim = (word: string) => {
  const last = word.replace(/\([^)]*\)/g, '').match(/[가-힣](?=[^가-힣]*$)/)?.[0];
  return !!last && (last.charCodeAt(0) - 0xac00) % 28 > 0;
};

/** "주방 정리예요" · "설거지예요" · "서빙이에요" */
export const ieyo = (word: string) => word + (batchim(word) ? '이에요' : '예요');
/** "가게와" · "현장과" */
export const wa = (word: string) => word + (batchim(word) ? '과' : '와');
