// 스토어용 앱(Capacitor)에서만 쓰는 기능. 웹에서는 아무 일도 안 해요.
import { Capacitor } from '@capacitor/core';

export const isNative = () => Capacitor.isNativePlatform();

/** 카카오 로그인 후 앱으로 돌아오는 주소. Supabase Redirect URLs 에도 등록해야 해요. */
export const NATIVE_LOGIN_URL = 'com.gamjailson.app://login';

/** 앱에서: 파일을 저장한 뒤 공유 창(카톡·메일·드라이브 등)을 띄워요. */
export async function shareTextFile(name: string, text: string) {
  const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
  const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
  await Share.share({ title: name, files: [uri] });
}
