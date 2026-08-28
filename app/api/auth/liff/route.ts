/**
 * MINI App 登入：前端把 liff.getIDToken() 的結果送過來，這裡向 LINE 驗證後發 cookie。
 * 前端拿到的 profile 一律不採信（LINE 官方要求），只認這支驗過的 token。
 */
import { NextResponse } from 'next/server';
import { resolveIdentity, upsertLineUser } from '@/lib/db/repositories';
import { SESSION_COOKIE, SESSION_COOKIE_OPTIONS, packSession, verifyIdToken } from '@/lib/miniapp/session';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { id_token?: string };
  if (!body.id_token) {
    return NextResponse.json({ ok: false, error: { code: 'INVALID_INPUT', message: '缺少 id_token' } }, { status: 400 });
  }

  const verified = await verifyIdToken(body.id_token);
  if (!verified) {
    return NextResponse.json(
      { ok: false, error: { code: 'UNAUTHORIZED', message: 'ID token 驗證失敗（檢查 LINE_MINIAPP_ID / LINE_MINIAPP_CHANNEL_ID）' } },
      { status: 401 },
    );
  }

  // ID token 已經帶了 name / picture，不用再打一次 LINE API
  await upsertLineUser({
    line_user_id: verified.sub,
    display_name: verified.name ?? null,
    picture_url: verified.picture ?? null,
    rep_id: process.env.DEMO_REP_ID ?? 'rep_001',
  });

  const identity = await resolveIdentity(verified.sub);
  const res = NextResponse.json({
    ok: true,
    data: {
      line_user_id: identity.line_user_id,
      rep: { id: identity.rep.id, name: identity.rep.name },
      display_name: identity.display_name,
    },
  });
  res.cookies.set(SESSION_COOKIE, packSession(verified.sub), SESSION_COOKIE_OPTIONS);
  return res;
}

/** 登出／切換帳號時清掉。 */
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, '', { ...SESSION_COOKIE_OPTIONS, maxAge: 0 });
  return res;
}
