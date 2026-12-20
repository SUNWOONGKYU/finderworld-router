# finderworld-router

Finder World 서브폴더 라우터 (Cloudflare Worker).

- `https://finderworld.org/travel/...` → `https://travel-finderworld.pages.dev/...` 로 `/travel` 접두사를 떼어 프록시
- `https://finderworld.org/bizmatch/...` → `https://company-matching.finderworld.org/...` 로 `/bizmatch` 접두사를 떼어 프록시
- `https://travel.finderworld.org/...` → `https://finderworld.org/travel/...` 301
- `https://www.finderworld.org/...` → `https://finderworld.org/...` 301
- `finderworld.org/{dental|politician|interior}` 는 포털 준비 전까지 `ready:false` (dental 은 네이버 로그인 재검수 전까지 현행 유지)
- `company-matching.finderworld.org` 는 `bizmatch` 의 프록시 origin 이라 Workers 라우트(301)를 얹지 않는다(프록시 서브요청 루프 방지)

라우트는 `wrangler.toml` 참고. `finderworld.org` 루트 허브는 Cloudflare Pages `finderworld-hub` 가 응답한다.
