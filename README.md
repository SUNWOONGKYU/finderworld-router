# finderworld-router

Finder World 서브폴더 라우터 (Cloudflare Worker).

- `https://finderworld.org/travel/...` → `https://travel-finderworld.pages.dev/...` 로 `/travel` 접두사를 떼어 프록시
- `https://finderworld.org/bizmatch/...` → `https://company-matching.finderworld.org/...` 로 `/bizmatch` 접두사를 떼어 프록시
- `https://travel.finderworld.org/...` → `https://finderworld.org/travel/...` 301
- `https://www.finderworld.org/...` → `https://finderworld.org/...` 301
- `https://finderworld.org/edu/...` → `https://edu-finderworld.pages.dev/...` 로 `/edu` 접두사를 유지한 채 프록시(keepPrefix)
- `https://finderworld.org/medspa-esthetic/...` → `https://medspa-finderworld.pages.dev/...` 로 `/medspa-esthetic` 접두사를 유지한 채 프록시(keepPrefix) — Medspa & Esthetic Finder (2026-12-25)
- `https://finderworld.org/medspa` 및 `/medspa/*` → `https://finderworld.org/medspa-esthetic/...` **301** (쿼리 유지, 2026-12-25 주소 변경). 단 구 탭 비콘 `POST /medspa/api/view` 만 origin 미들웨어로 프록시(204 기록)
- `https://finderworld.org/kbeauty/...` → `https://kbeauty-finderworld.pages.dev/...` 로 `/kbeauty` 접두사를 유지한 채 프록시(keepPrefix) — K-Beauty Finder 9호 (2026-12-25)
- `finderworld.org/{dental|politician|interior|edu}` 는 모두 `ready:true`
- `https://finderworld.org/public-institution/...` → `https://public-institution-finderworld.pages.dev/...` 로 `/public-institution` 접두사를 유지한 채 프록시(keepPrefix) — Public Institution Finder 8호 (2026-12-26)
- `https://finderworld.org/senior-care/...` → `https://senior-care-finderworld.pages.dev/...` 로 `/senior-care` 접두사를 유지한 채 프록시(keepPrefix) — Senior Care Finder 13호 (2026-12-26)
- 네이버 로그인 공통 콜백: `https://finderworld.org/api/auth/naver/callback` — 각 포털이 `state="<portal>:<state>"` 로 보내면 해당 포털의 실제 콜백으로 302 (`NAVER_COMMON_CALLBACK_PATHS`). 2026-12-22 edu 전환 완료 · 2026-12-24 talk(한일 비즈톡 → https://waat.community/api/auth/naver/callback) 추가
- `company-matching.finderworld.org` 는 `bizmatch` 의 프록시 origin 이라 Workers 라우트(301)를 얹지 않는다(프록시 서브요청 루프 방지)

라우트는 `wrangler.toml` 참고. `finderworld.org` 루트 허브는 Cloudflare Pages `finderworld-hub` 가 응답한다.
