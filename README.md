# finderworld-router

Finder World 서브폴더 라우터 (Cloudflare Worker).

- `https://finderworld.org/travel/...` → `https://travel-finderworld.pages.dev/...` 로 `/travel` 접두사를 떼어 프록시
- `https://finderworld.org/bizmatch/...` → `https://company-matching.finderworld.org/...` 로 `/bizmatch` 접두사를 떼어 프록시
- `https://travel.finderworld.org/...` → `https://finderworld.org/travel/...` 301
- `https://www.finderworld.org/...` → `https://finderworld.org/...` 301
- `https://finderworld.org/edu/...` → `https://edu-finderworld.pages.dev/...` 로 `/edu` 접두사를 유지한 채 프록시(keepPrefix)
- `finderworld.org/{dental|politician|interior|edu}` 는 모두 `ready:true`
- `company-matching.finderworld.org` 는 `bizmatch` 의 프록시 origin 이라 Workers 라우트(301)를 얹지 않는다(프록시 서브요청 루프 방지)

라우트는 `wrangler.toml` 참고. `finderworld.org` 루트 허브는 Cloudflare Pages `finderworld-hub` 가 응답한다.
