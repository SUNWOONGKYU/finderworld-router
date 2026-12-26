/**
 * Finder World 서브폴더 라우터 (Cloudflare Worker) — 2026-12-20 개통판
 *
 * 목적
 *   https://finderworld.org/{travel|dental|politician|bizmatch|interior}/... 요청을
 *   각 포털의 실제 배포지(Cloudflare Pages · Vercel)로 접두어를 떼어 넘긴다.
 *   루트(/)와 그 밖의 경로는 이 Worker 가 맡지 않는다 — 루트 허브는 Pages 프로젝트
 *   `finderworld-hub`(커스텀 도메인 finderworld.org)가 그대로 응답한다.
 *
 * 네이버 로그인 공통 콜백 (2026-12-22)
 *   네이버 개발자센터 Callback URL 은 앱당 5개가 한도라, 모든 포털이 공통 콜백
 *   https://finderworld.org/api/auth/naver/callback 하나를 쓴다.
 *   포털은 authorize 요청에 redirect_uri=https://finderworld.org/api/auth/naver/callback,
 *   state="<portal>:<포털 state>" 를 실어 보내고, 이 Worker 가 state 의 prefix 를 떼어
 *   code·error·나머지 쿼리와 함께 그 포털의 실제 콜백 경로로 302 한다.
 *   (매핑: NAVER_COMMON_CALLBACK_PATHS — edu·travel·interior·bizmatch·politician·dental·talk)
 *   쿠키 도메인이 모두 finderworld.org 라서 302 전달 뒤에도 각 포털의 state 검증·세션 쿠키 발급이 그대로 동작한다.
 *   현재 전환 완료: edu (/edu/api/auth/naver/callback, state="edu:<state>").
 *   2026-12-24: talk (한일 비즈톡 — https://waat.community/api/auth/naver/callback, state="talk:<state>").
 *   talk 은 다른 origin(waat.community)이라 state 쿠키는 waat 쪽 /api/auth/naver 경로에 있어 302 전달 뒤에도 그대로 검증된다.
 *
 * 현재 켠 포털 (2026-12-20 23:xx KST)
 *   - dental: ready=true. origin https://dental-finder.pages.dev (내부 링크·자산 /dental/ 기준으로 빌드·후처리,
 *     파일은 Pages 프로젝트 루트 배치 → 여기서 /dental 접두사를 떼고 넘긴다).
 *     옛 주소 dental.finderworld.org 는 https://finderworld.org/dental/... 로 301.
 *     단, 소셜 로그인(OAuth) 시작·콜백 /api/auth/* 는 네이버·카카오에 등록된 주소
 *     https://dental.finderworld.org/api/auth/... 그대로 Pages 로 넘긴다(redirect_uri·state 쿠키 경로 유지).
 *     finderworld.org/dental/api/auth/* 로 들어오면 https://dental.finderworld.org/api/auth/* 로 302.
 *   - travel: ready=true. origin https://travel-finderworld.pages.dev (v2, 내부 링크·자산 /travel/ 기준,
 *     파일은 Pages 프로젝트 루트 배치 → 여기서 /travel 접두사를 떼고 넘긴다).
 *   - bizmatch: ready=true. origin https://company-matching.finderworld.org (Vercel `company-matching`,
 *     내부 링크·fetch 가 상대경로 → 여기서 /bizmatch 접두사를 떼고 넘긴다).
 *     단, company-matching.finderworld.org 는 이 Worker 의 origin 자체라서 301 라우트를 얹으면
 *     프록시 서브요청이 다시 Worker 로 들어와 루프가 난다 → 구 주소 301 없음(origin 현행 유지).
 *   - interior: ready=true. origin https://interior-finderworld.pages.dev (내부 링크·자산·Functions 경로가 모두 /interior/ 접두사 기준 →
 *     접두사를 떼지 않고 그대로 넘긴다(keepPrefix). 파일은 Pages 프로젝트 루트의 interior/ 아래에 있다).
 *   - politician: ready=true. origin https://politician-finderworld.pages.dev (내부 링크·자산·Functions 경로가 모두 상대경로 →
 *     여기서 /politician 접두사를 떼고 넘긴다. 파일은 Pages 프로젝트 루트에 있다).
 *   - edu: ready=true. origin https://edu-finderworld.pages.dev (내부 링크·자산·Functions 경로가 모두 /edu/ 접두사 기준 →
 *     접두사를 떼지 않고 그대로 넘긴다(keepPrefix). 파일은 Pages 프로젝트 루트의 edu/ 아래에 있다).
 *   - medical-aesthetics: ready=true (2026-12-25). 10호 Medical Aesthetics Finder(미용의료 파인더 — 피부과·성형외과).
 *     origin https://medical-aesthetics-finderworld.pages.dev (파일은 Pages 프로젝트 루트의 medical-aesthetics/ 아래,
 *     keepPrefix — 접두사를 유지한 채 넘긴다). 시범 포털·noindex.
 *   - medspa-esthetic: ready=true (2026-12-25). origin https://medspa-finderworld.pages.dev (파일은 Pages 프로젝트 루트의
 *     medspa-esthetic/ 아래, 단일 파일 medspa-esthetic/index.html → 접두사를 떼지 않고 그대로 넘긴다(keepPrefix)).
 *     옛 주소 /medspa 및 /medspa/* 는 https://finderworld.org/medspa-esthetic/... 로 301 (쿼리 유지).
 *     단, 구 탭(캐시된 medspa/index.html)이 보내는 비콘 POST /medspa/api/view 만 origin 미들웨어로 프록시(204 기록).
 *     (2026-12-25 주소 변경: Medspa Finder → Medspa & Esthetic Finder, /medspa/ → /medspa-esthetic/)
 *   - kbeauty: ready=true (2026-12-25, 9호 K-Beauty Finder). origin https://kbeauty-finderworld.pages.dev (파일은 Pages 프로젝트 루트의
 *     kbeauty/ 아래: kbeauty/index.html · kbeauty/data/products.json → 접두사를 떼지 않고 그대로 넘긴다(keepPrefix)).
 *     페이지가 fetch("data/products.json") 상대경로라 /kbeauty/data/products.json 이 그대로 전달돼야 한다.
 *   - global-study: ready=true (2026-12-25, 11호 Global Study Finder — 유학기관 포털). origin https://global-study-finderworld.pages.dev
 *     (파일은 Pages 프로젝트 루트의 global-study/ 아래: global-study/index.html · global-study/i/<id>.html → 접두사를 떼지 않고
 *     그대로 넘긴다(keepPrefix)). 내부 링크가 상대경로(../ · ./i/<id>.html)라 /global-study/ 접두사 유지 필요.
 *   - public-institution: ready=true (2026-12-26, 8호 Public Institution Finder — 공공기관 포털). origin https://public-institution-finderworld.pages.dev
 *     (파일은 Pages 프로젝트 루트의 public-institution/ 아래: public-institution/index.html · institutions.html · institution/<slug>.html →
 *     접두사를 떼지 않고 그대로 넘긴다(keepPrefix)). 내부 링크가 상대경로라 /public-institution/ 접두사 유지 필요.
 *   - senior-care: ready=true (2026-12-26, 13호 Senior Care Finder — 요양원·요양병원 포털). origin https://senior-care-finderworld.pages.dev
 *     (파일은 Pages 프로젝트 루트의 senior-care/ 아래: senior-care/index.html · about/index.html · report/index.html →
 *     접두사를 떼지 않고 그대로 넘긴다(keepPrefix)). 내부 링크가 상대경로라 /senior-care/ 접두사 유지 필요.
 *   - pet-care: ready=true (2026-12-26, 12호 Pet Care Finder — 반려동물병원 및 위탁소 포털). origin https://pet-care-finderworld.pages.dev
 *     (파일은 Pages 프로젝트 루트의 pet-care/ 아래: pet-care/index.html · report/<관리번호>.html · browse/ · agent/ · webtalk/ →
 *     접두사를 떼지 않고 그대로 넘긴다(keepPrefix)). 내부 링크가 상대경로라 /pet-care/ 접두사 유지 필요.
 *
 * 호스트 처리
 *   - dental.finderworld.org/... → https://finderworld.org/dental/... 301 (경로·쿼리 유지, /api/auth/* 는 예외 프록시)
 *   - travel.finderworld.org/... → https://finderworld.org/travel/... 301 (경로·쿼리 유지)
 *   - www.finderworld.org/...    → https://finderworld.org/... 301
 *   - finderworld.org/{key}      → finderworld.org/{key}/ 301
 *   - finderworld.org/medspa[/...] → https://finderworld.org/medspa-esthetic/... 301 (POST /medspa/api/view 만 origin 프록시)
 *   - finderworld.org/{key}/...  → origin 으로 프록시(접두어 제거, 3xx Location 접두어 복원)
 *   - finderworld.org/api/auth/naver/callback → 네이버 로그인 공통 콜백(state prefix 로 포털 콜백에 302)
 *
 * 클라이언트 ASN 전달 (2026-12-25)
 *   프록시 서브요청에서는 origin Pages 의 request.cf.asn 이 13335(Cloudflare, Inc.)로 덮인다.
 *   → 원 요청의 request.cf.asn · asOrganization 을 x-fw-asn · x-fw-asorg 헤더로 넘긴다(applyClientAsnHeaders).
 *   → 외부에서 보낸 x-fw-asn · x-fw-asorg 는 무조건 지우고 request.cf 값으로만 다시 채운다(스푸핑 방지).
 *   → 포털 functions/_middleware.js 는 이 두 헤더가 유효하면 우선 사용하고, 없으면 request.cf 로 폴백한다.
 *
 * ASN HMAC 서명 (2026-12-25, Meta Muse #2388 합의 규격)
 *   Vercel(company-matching) 런타임에는 req.cf 가 없어 헤더 신뢰 갈래에 들어가지 못하므로,
 *   Worker 비밀값 FW_ROUTER_SECRET(32바이트 이상)으로 서명한 헤더를 함께 넘긴다.
 *   - x-fw-asn: ASN 십진수(선행 0 없음)
 *   - x-fw-asorg: 공백 1칸 축약·앞뒤 제거·80자 이하(없으면 헤더 생략)
 *   - x-fw-ts: Unix 초(정수)
 *   - x-fw-sig: HMAC-SHA256 hex 소문자 64자, 대상 문자열 "v1\n" + ts + "\n" + asn + "\n" + asorg
 *   외부에서 보낸 x-fw-ts · x-fw-sig 도 무조건 지우고 Worker 가 새로 계산해 넣는다.
 *   비밀값이 없거나 16자 미만이면 서명 헤더를 넣지 않는다(asn·asorg 헤더는 그대로).
 *
 * 라우트 (Zone: finderworld.org → Workers 경로, Worker: finderworld-router)
 *   finderworld.org/dental/*      → finderworld-router
 *   finderworld.org/dental        → finderworld-router
 *   finderworld.org/dental*       → finderworld-router
 *   dental.finderworld.org/*      → finderworld-router (301 전용, /api/auth/* 는 origin 프록시)
 *   finderworld.org/travel/*      → finderworld-router
 *   finderworld.org/travel        → finderworld-router
 *   finderworld.org/travel*       → finderworld-router
 *   finderworld.org/bizmatch/*    → finderworld-router
 *   finderworld.org/bizmatch      → finderworld-router
 *   finderworld.org/bizmatch*     → finderworld-router
 *   finderworld.org/politician/*  → finderworld-router
 *   finderworld.org/politician    → finderworld-router
 *   finderworld.org/politician*   → finderworld-router
 *   finderworld.org/api/auth/naver/* → finderworld-router (네이버 로그인 공통 콜백 — 쿼리 포함 매칭을 위해 끝 별표)
 *   travel.finderworld.org/*      → finderworld-router (301 전용)
 *   www.finderworld.org/*         → finderworld-router (301 전용)
 *   (company-matching.finderworld.org/* 는 origin 이라 라우트 없음)
 *   (그 밖의 키는 포털 준비 후 위와 같은 패턴으로 추가)
 *
 * 주의
 *   - travel.finderworld.org · dental.finderworld.org · www.finderworld.org 는 Pages 커스텀 도메인 위에 라우트를 얹은 것이라,
 *     Pages 쪽 TLS 인증서 갱신(/.well-known/acme-challenge/*)이 Worker 로 오지 않도록
 *     같은 호스트에 `{host}/.well-known/acme-challenge/*` 무-Worker 라우트를 함께 둔다.
 */

const APEX = "finderworld.org";

/** @type {Record<string, {brand: string, subtitle: string, origin: string|null, ready: boolean, keepPrefix?: boolean}>} */
const PORTALS = {
  dental: { brand: "Dental Finder", subtitle: "치과의원·병원 포털", origin: "https://dental-finder.pages.dev", ready: true },
  politician: { brand: "Politician Finder", subtitle: "정치인 포털", origin: "https://politician-finderworld.pages.dev", ready: true },
  travel: { brand: "Travel Finder", subtitle: "먹·자·놀 여행 포털", origin: "https://travel-finderworld.pages.dev", ready: true },
  bizmatch: { brand: "BizMatch Finder", subtitle: "기업 매칭 포털", origin: "https://company-matching.finderworld.org", ready: true },
  interior: { brand: "Interior Finder", subtitle: "인테리어·리모델링 업체 포털", origin: "https://interior-finderworld.pages.dev", ready: true, keepPrefix: true },
  edu: { brand: "Edu Finder", subtitle: "보습·입시 학원 포털", origin: "https://edu-finderworld.pages.dev", ready: true, keepPrefix: true },
  "medspa-esthetic": { brand: "Medspa & Esthetic Finder", subtitle: "미국 메드스파·에스테틱 포털", origin: "https://medspa-finderworld.pages.dev", ready: true, keepPrefix: true },
  "medical-aesthetics": { brand: "Medical Aesthetics Finder", subtitle: "미용의료 파인더 — 피부과·성형외과", origin: "https://medical-aesthetics-finderworld.pages.dev", ready: true, keepPrefix: true },
  kbeauty: { brand: "K-Beauty Finder", subtitle: "K-beauty 상품 포털", origin: "https://kbeauty-finderworld.pages.dev", ready: true, keepPrefix: true },
  "global-study": { brand: "Global Study Finder", subtitle: "유학기관 포털", origin: "https://global-study-finderworld.pages.dev", ready: true, keepPrefix: true },
  "public-institution": { brand: "Public Institution Finder", subtitle: "공공기관 포털", origin: "https://public-institution-finderworld.pages.dev", ready: true, keepPrefix: true },
 "senior-care": { brand: "Senior Care Finder", subtitle: "요양원·요양병원 포털", origin: "https://senior-care-finderworld.pages.dev", ready: true, keepPrefix: true },
  "pet-care": { brand: "Pet Care Finder", subtitle: "반려동물병원 및 위탁소 포털", origin: "https://pet-care-finderworld.pages.dev", ready: true, keepPrefix: true },
};

/* 네이버 로그인 공통 콜백 (2026-12-22)
   포털이 state 앞에 "<portal>:" 를 붙여 보내면 prefix 를 떼고 code·error 와 함께
   그 포털의 실제 콜백 주소로 302 한다. 목적지는 이 화이트리스트에서만 나온다(오픈 리다이렉트 방지). */
const NAVER_COMMON_CALLBACK_PATHS = {
  edu: "/edu/api/auth/naver/callback",
  travel: "/travel/api/auth/callback/naver",
  interior: "/interior/api/members/oauth/naver",
  bizmatch: "/bizmatch/api/members/oauth/naver",
  politician: "/politician/auth/callback.html",
  dental: "https://dental.finderworld.org/api/auth/naver/callback", // dental 콜백은 dental.finderworld.org 에 등록돼 있다
  talk: "https://waat.community/api/auth/naver/callback", // 2026-12-24 한일 비즈톡(/talk) — waat.community origin
};

function naverCommonCallback(request, url) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405, headers: { allow: "GET", "cache-control": "no-store" } });
  }
  const rawState = url.searchParams.get("state") || "";
  const sep = rawState.indexOf(":");
  const prefix = sep > 0 ? rawState.slice(0, sep) : "";
  const portalState = sep > 0 ? rawState.slice(sep + 1) : "";
  const dest = Object.prototype.hasOwnProperty.call(NAVER_COMMON_CALLBACK_PATHS, prefix)
    ? NAVER_COMMON_CALLBACK_PATHS[prefix] : null;
  if (!dest || !portalState) {
    return htmlResponse(
      "네이버 로그인",
      "로그인 요청을 확인할 수 없습니다",
      "네이버 로그인을 포털 화면에서 다시 시작해 주세요.",
      400
    );
  }
  const params = new URLSearchParams(url.search);
  params.set("state", portalState);
  const target = (dest.startsWith("/") ? `https://${APEX}${dest}` : dest) + "?" + params.toString();
  return new Response(null, {
    status: 302,
    headers: { location: target, "cache-control": "no-store" },
  });
}

/* 2026-12-25: 이 Worker 가 origin(Pages)으로 fetch 하는 서브요청에서는 원 클라이언트의
   request.cf.asn · request.cf.asOrganization 이 13335 / "Cloudflare, Inc." 로 덮인다.
   원래 값이 있을 때만 x-fw-asn · x-fw-asorg 헤더로 넘겨 포털 미들웨어가 우선 읽게 한다.
   - IP · 쿠키 · User-Agent 는 넣지 않는다. x-fw-asn 은 숫자만, x-fw-asorg 는 제어문자 제거 · 120자 이하.
   - 외부 클라이언트가 같은 이름 헤더를 보내도 무조건 지우고, request.cf 에서 나온 값으로만 다시 채운다(스푸핑 방지). */
const ASN_SIG_HEX = /^[0-9a-f]{64}$/;

function normalizeAsOrg(org) {
  if (typeof org !== "string") return "";
  return org.replace(/[\u0000-\u001f\u007f]/g, "").replace(/[^\x20-\x7E]/g, "").replace(/\s+/g, " ").trim().slice(0, 80);
}

async function hmacSha256Hex(secret, message) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const buf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  let hex = "";
  for (const b of new Uint8Array(buf)) hex += b.toString(16).padStart(2, "0");
  return hex;
}

/* 서명 대상: "v1\n" + ts + "\n" + asn + "\n" + asorg (끝 줄바꿈 없음) */
function asnSignatureMessage(ts, asnStr, asorg) {
  return "v1\n" + ts + "\n" + asnStr + "\n" + asorg;
}

async function applyClientAsnHeaders(request, headers, env, nowSec) {
  headers.delete("x-fw-asn");
  headers.delete("x-fw-asorg");
  headers.delete("x-fw-ts");
  headers.delete("x-fw-sig");
  try {
    const cf = request.cf || {};
    const asn = cf.asn;
    let asnStr = "";
    if (typeof asn === "number" && Number.isFinite(asn) && Number.isInteger(asn) && asn > 0 && asn <= 4294967295) {
      asnStr = String(asn);
      headers.set("x-fw-asn", asnStr);
    }
    const org = normalizeAsOrg(cf.asOrganization);
    if (org) headers.set("x-fw-asorg", org);
    const secret = env && typeof env.FW_ROUTER_SECRET === "string" ? env.FW_ROUTER_SECRET : "";
    if (asnStr && secret.length >= 16) {
      const ts = String(typeof nowSec === "number" ? Math.floor(nowSec) : Math.floor(Date.now() / 1000));
      const sig = await hmacSha256Hex(secret, asnSignatureMessage(ts, asnStr, org));
      headers.set("x-fw-ts", ts);
      headers.set("x-fw-sig", sig);
    }
  } catch (e) { /* 무시 */ }
  return headers;
}

/* 소셜 로그인 시작·콜백(/api/auth/*) — 등록 주소 호스트 그대로 origin 으로 넘긴다.
   origin 함수는 x-forwarded-host 를 origin 으로 보므로 redirect_uri·state 쿠키 Path 가 그대로 맞는다. */
async function proxyWithHost(request, url, origin, host, env) {
  const target = new URL(origin);
  target.pathname = url.pathname;
  target.search = url.search;
  const headers = new Headers(request.headers);
  headers.delete("host");
  headers.set("x-forwarded-host", host);
  headers.set("x-forwarded-proto", "https");
  await applyClientAsnHeaders(request, headers, env);
  try {
    return await fetch(new Request(target.toString(), {
      method: request.method,
      headers,
      body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
      redirect: "manual",
    }));
  } catch (e) {
    return htmlResponse(PORTALS.dental.brand, "일시적인 연결 오류", "잠시 후 다시 시도해 주세요.", 502);
  }
}

function htmlResponse(title, heading, message, status) {
  const body = `<!doctype html><html lang="ko"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta name="robots" content="noindex">` +
    `<title>${title} — Finder World</title>` +
    `<style>body{margin:0;font-family:system-ui,-apple-system,'Pretendard','Noto Sans KR','Malgun Gothic',sans-serif;` +
    `color:#16211f;background:#f6f8f7}.box{max-width:520px;margin:18vh auto 0;padding:0 20px}` +
    `h1{font-size:24px;letter-spacing:-.02em;margin:0 0 8px}p{color:#66736f;margin:0 0 18px}` +
    `a{display:inline-block;padding:10px 16px;border-radius:8px;background:#0e6b5f;color:#fff;text-decoration:none;font-weight:700}</style>` +
    `</head><body><div class="box"><h1>${heading}</h1><p>${message}</p>` +
    `<a href="https://${APEX}/">Finder World 첫 화면으로</a></div></body></html>`;
  return new Response(body, {
    status: status || 200,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const host = url.hostname.toLowerCase();

    // 2026-12-20: Dental Finder 서브폴더 통일 — 옛 서브도메인 dental.finderworld.org
    if (host === "dental." + APEX) {
      // 소셜 로그인 시작·콜백(/api/auth/*)은 등록 주소 그대로 origin 으로 넘긴다(redirect_uri·state 쿠키 경로 유지)
      if (url.pathname.startsWith("/api/auth/")) {
        return proxyWithHost(request, url, PORTALS.dental.origin, host, env);
      }
      const p = url.pathname;
      const to = (p === "/dental" || p.startsWith("/dental/"))
        ? p
        : "/dental" + (p === "/" ? "/" : p);
      return Response.redirect(`https://${APEX}${to}${url.search}`, 301);
    }

    // 옛 Travel Finder 서브도메인 → https://finderworld.org/travel/... 301
    if (host === "travel." + APEX) {
      const p = url.pathname;
      const to = (p === "/travel" || p.startsWith("/travel/"))
        ? p
        : "/travel" + (p === "/" ? "/" : p);
      return Response.redirect(`https://${APEX}${to}${url.search}`, 301);
    }

    // www 는 apex 로 301
    if (host === "www." + APEX) {
      return Response.redirect(`https://${APEX}${url.pathname}${url.search}`, 301);
    }
    if (host !== APEX) {
      return new Response("Not Found", { status: 404 });
    }

    // http → https
    if (url.protocol === "http:") {
      const to = new URL(url.toString());
      to.protocol = "https:";
      return Response.redirect(to.toString(), 301);
    }

    // 2026-12-22: 네이버 로그인 공통 콜백 — https://finderworld.org/api/auth/naver/callback
    if (url.pathname === "/api/auth/naver/callback" || url.pathname === "/api/auth/naver/callback/") {
      return naverCommonCallback(request, url);
    }

    // 2026-12-25: medspa-esthetic 을 medspa 보다 먼저 매칭한다(정규식 왼쪽 우선).
    const m = url.pathname.match(/^\/(medical-aesthetics|medspa-esthetic|global-study|public-institution|senior-care|pet-care|dental|travel|politician|bizmatch|interior|edu|medspa|kbeauty)(\/.*)?$/);
    if (!m) {
      return new Response("Not Found", { status: 404 });
    }
    const key = m[1];
    const rest = m[2] || "";

    // 옛 Medspa Finder 주소(/medspa, /medspa/*) → https://finderworld.org/medspa-esthetic/... 301 (쿼리 유지)
    if (key === "medspa") {
      // 구 탭(캐시된 medspa/index.html)의 업체 열람 비콘만 origin 미들웨어로 그대로 넘겨 204 로 기록한다.
      if (request.method === "POST" && rest === "/api/view") {
        const beacon = new URL(PORTALS["medspa-esthetic"].origin);
        beacon.pathname = "/medspa-esthetic/api/view";
        beacon.search = url.search;
        const bh = new Headers(request.headers);
        bh.delete("host");
        bh.set("x-forwarded-host", host);
        bh.set("x-forwarded-prefix", "/medspa-esthetic");
        await applyClientAsnHeaders(request, bh, env);
        try {
          const up = await fetch(new Request(beacon.toString(), { method: "POST", headers: bh, body: request.body, redirect: "manual" }));
          return new Response(up.body, { status: up.status, headers: up.headers });
        } catch (e) {
          return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
        }
      }
      return Response.redirect(`https://${APEX}/medspa-esthetic${rest || "/"}${url.search}`, 301);
    }

    const portal = PORTALS[key];

    // /travel → /travel/ 301
    if (!rest) {
      return Response.redirect(`https://${APEX}/${key}/${url.search}`, 301);
    }

    if (!portal.ready || !portal.origin) {
      return htmlResponse(
        portal.brand,
        `${portal.brand} — 준비 중`,
        `${portal.subtitle} · <b>finderworld.org/${key}</b> 주소는 곧 열립니다.`,
        200
      );
    }

    // 2026-12-20 dental: 로그인(OAuth) 시작·콜백은 네이버·카카오에 등록된 주소(dental.finderworld.org)에서 처리한다
    if (key === "dental" && rest.startsWith("/api/auth/")) {
      return Response.redirect(`https://dental.${APEX}${rest}${url.search}`, 302);
    }

    // 접두어를 떼고 포털 배포지로 넘긴다.
    const target = new URL(portal.origin);
    target.pathname = portal.keepPrefix ? "/" + key + rest : rest;
    target.search = url.search;

    const headers = new Headers(request.headers);
    headers.delete("host");
    headers.set("x-forwarded-host", host);
    headers.set("x-forwarded-prefix", "/" + key);
    await applyClientAsnHeaders(request, headers, env);

    let upstream;
    try {
      upstream = await fetch(new Request(target.toString(), {
        method: request.method,
        headers,
        body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
        redirect: "manual",
      }));
    } catch (e) {
      return htmlResponse(portal.brand, "일시적인 연결 오류", "잠시 후 다시 시도해 주세요.", 502);
    }

    // 3xx Location 이 사이트 안 절대경로면 /{key} 접두어를 붙여 돌려준다.
    const loc = upstream.headers.get("location");
    if (upstream.status >= 300 && upstream.status < 400 && loc && loc.startsWith("/") && !loc.startsWith("/" + key + "/")) {
      const out = new Headers(upstream.headers);
      out.set("location", "/" + key + loc);
      return new Response(upstream.body, { status: upstream.status, headers: out });
    }
    return upstream;
  },
};
