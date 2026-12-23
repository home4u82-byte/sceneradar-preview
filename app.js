/* 📡 씬레이더(SceneRadar) 프론트엔드 — API_CONTRACT.md v1.1 와 1:1 정합
 * 원칙: 코멘트 위젯 없음 · 모든 외부 문자열은 esc() 로 이스케이프 · 미측정 값은 「미측정」으로 정직 표기
 */
(() => {
  "use strict";

  // ───────────────────────── 공통 도구 ─────────────────────────
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const enc = encodeURIComponent;
  const TONES = ["밝음·코미디", "로맨스·멜로", "감동·휴먼·가족", "사극", "케이퍼·사이다", "액션·범죄", "스릴러·미스터리·공포"];
  // v2(2026-12-20 마스터 확정): 안전/위험 2분류 · 공용 모드(window.SCENERADAR_PUBLIC)에서는 관리 기능을 렌더링하지 않는다
  const PUBLIC = window.SCENERADAR_PUBLIC === true;
  const SAFE_LABEL = { safe: "🟢 안전", caution: "🔴·⛔ 위험", danger: "🔴·⛔ 위험", unverified: "⛔ 확인불가", risk: "🔴·⛔ 위험" };
  const PLATFORM_ICON = { "넷플릭스": "●", "디즈니+": "●", "TVING·tvN": "●", "웨이브": "●", "쿠팡": "●" };
  const PLATFORM_LABEL = { "디즈니+": "디즈니+(시리즈)" };
  const TONE_COLOR = { "밝음·코미디": ["#FDE68A", "#F59E0B"], "로맨스·멜로": ["#FBCFE8", "#DB2777"], "감동·휴먼·가족": ["#BBF7D0", "#059669"], "사극": ["#FED7AA", "#B45309"],
    "케이퍼·사이다": ["#BAE6FD", "#0284C7"], "액션·범죄": ["#C7D2FE", "#4338CA"], "스릴러·미스터리·공포": ["#E9D5FF", "#6D28D9"] };
  const KIND_LABEL = { drama: "📺 드라마", movie: "🎬 영화" };
  // 2026-12-23 마스터 「kr 차단이 저작권이라는 뜻이야?」 → KR차단(저작권) + 툴팁
  const EVK = { vanished: "삭제", private: "비공개", region_blocked_kr: "KR차단(저작권)", channel_terminated: "채널폭파" };
  const KR_TIP = "유튜브 Content ID 저작권으로 한국 시청 차단";
  // 2026-12-23 미확인 삭제 사건 판별: 작품 미매칭이어도 영상 텍스트에 적힌 작품명을 Jev 가 확신(≥0.85)하면 「🔎 추정」으로 보여 준다(로컬 전용 · DB 미등록 → 권리 확인불가)
  const unkTitle = (e, fallback) => (e.guess_title
    ? `🔎 추정: ${esc(e.guess_title)} <span class="tag" title="영상 제목·설명에 적힌 작품명을 Jev 1.14 가 ${e.resolve_p != null ? Math.round(e.resolve_p * 100) + "% " : ""}확신 · 씬레이더 DB 미등록 → 권리사 확인불가(안전 추정 금지)">DB 미등록 · ⛔ 확인불가</span>`
    : fallback);
  const jevTag = (e) => (e.resolve_method === "jev_resolved" ? ` <span class="tag" title="규칙 매칭 실패 → Jev 1.14 가 영상 텍스트로 ${e.resolve_p != null ? Math.round(e.resolve_p * 100) + "% " : ""}확신해 연결">🤖 Jev 판별</span>` : "");
  // 2026-12-23 조교 SBS 채널(로컬 8810 전용 · 공용판에는 행 자체가 없다)
  const taBadge = (c) => (!PUBLIC && c && c.is_internal_ta ? '<span class="tag ta" title="조교 SBS 채널 · 로컬 전용(공용판·외부 시트 미노출)">🎓 조교(SBS · 로컬전용)</span>' : "");
  const evTip = (k) => (k === "region_blocked_kr" ? ` title="${KR_TIP}"` : "");

  const nf = (n) => {
    if (n === null || n === undefined || n === "") return "미측정";
    n = Number(n);
    if (!isFinite(n)) return "미측정";
    const a = Math.abs(n), s = n < 0 ? "-" : "";
    if (a >= 1e8) return s + (a / 1e8).toFixed(a >= 1e9 ? 0 : 1).replace(/\.0$/, "") + "억";
    if (a >= 1e4) return s + (a / 1e4).toFixed(a >= 1e5 ? 0 : 1).replace(/\.0$/, "") + "만";
    return s + a.toLocaleString("ko-KR");
  };
  const kst = (iso, withTime = true) => {
    if (!iso) return "미측정";
    const d = new Date(iso);
    if (isNaN(d)) return esc(iso);
    const p = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "2-digit", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d);
    const g = (t) => (p.find((x) => x.type === t) || {}).value || "";
    return withTime ? `${g("year")}.${g("month")}.${g("day")} ${g("hour")}:${g("minute")}` : `${g("year")}.${g("month")}.${g("day")}`;
  };
  const ago = (iso) => {
    if (!iso) return "";
    const s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (!isFinite(s)) return "";
    if (s < 3600) return `${Math.max(1, Math.round(s / 60))}분 전`;
    if (s < 86400) return `${Math.round(s / 3600)}시간 전`;
    return `${Math.round(s / 86400)}일 전`;
  };
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  async function api(path, opts = {}) {
    const init = { method: opts.method || "GET", headers: { Accept: "application/json" } };
    if (opts.body !== undefined) { init.method = opts.method || "POST"; init.headers["Content-Type"] = "application/json"; init.body = JSON.stringify(opts.body); }
    let res;
    try { res = await fetch(path, init); }
    catch (e) { showConn(true); throw new Error(PUBLIC ? "데이터를 불러올 수 없습니다" : "씬레이더 서버에 연결할 수 없습니다"); }
    showConn(false);
    let data = null;
    try { data = await res.json(); } catch (e) { throw new Error(`응답 해석 실패(HTTP ${res.status})`); }
    if (!res.ok || data.ok === false) throw new Error(data && data.error ? data.error : `HTTP ${res.status}`);
    return data;
  }
  function showConn(bad) {
    const c = $("#conn");
    if (!c) return;
    if (bad) { c.hidden = false; c.innerHTML = `⚠️ 데이터 연결이 끊겼습니다. 잠시 뒤 자동으로 이어집니다. <button type="button" class="btn sm" data-act="retry">다시 시도</button>`; }
    else if (!c.hidden) c.hidden = true;
  }
  let toastT;
  function toast(msg, ms = 2600) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove("show"), ms);
  }
  function toastAction(msg, label, fn, ms = 7000) {
    const t = $("#toast");
    t.textContent = msg + " ";
    const b = document.createElement("button");
    b.type = "button"; b.className = "toast-act"; b.textContent = label;
    b.addEventListener("click", () => { t.classList.remove("show"); fn(); }, { once: true });
    t.appendChild(b);
    t.classList.add("show");
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove("show"), ms);
  }
  const avatar = (c, size = 40) => {
    const name = (c && (c.title || c.channel_id)) || "?";
    const ini = esc(Array.from(name.replace(/^[@\s]+/, ""))[0] || "?");
    return c && c.avatar_url
      ? `<img class="av" src="${esc(c.avatar_url)}" alt="" width="${size}" height="${size}" loading="lazy" referrerpolicy="no-referrer" data-ini="${ini}" style="width:${size}px;height:${size}px">`
      : `<span class="av ini" style="width:${size}px;height:${size}px" aria-hidden="true">${ini}</span>`;
  };
  const exBtn = (cid, title) => `<button type="button" class="mini-btn ex" data-exclude="${esc(cid)}" data-title="${esc(title || "")}" title="영드 리뷰 채널이 아니면 수집·노출에서 영구 제외(제외 채널 관리에서 복원)">🚫 제외</button>`;
  const driveBtns = (cid) => `<button type="button" class="btn sm" data-drive="${esc(cid)}" data-min="0" title="안전·위험 무관 · 이 채널 영상 전체">☁️ 이 채널 영상 전부 구글드라이브 저장</button>
    <button type="button" class="btn sm" data-drive="${esc(cid)}" data-min="100000" title="안전·위험 무관 · 조회수 10만 이상만">🔥 10만+ 영상만 구글드라이브 저장</button>`;
  // 6차: 영상 길이 구간 배지 · 채널 길이 성향 배지 · 작품 제외 버튼
  const LEN_BAND = { short_lt60: ["⚡", "쇼츠", "len-s"], midform: ["⏱️", "미드폼", "len-m"], long_gt180: ["🎞️", "3분+", "len-l"] };
  const lenBadge = (v) => {
    const b = LEN_BAND[v.length_band];
    return b ? `<span class="tag ${b[2]}">${b[0]} ${esc(v.duration_label)} ${b[1]}</span>` : `<span class="tag">길이 미측정</span>`;
  };
  const dur = (sec) => (sec === null || sec === undefined ? "-" : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`);
  const styleBadge = (c) => {
    if (!c || !c.length_style || c.length_style === "unknown") return `<span class="tag" title="길이 측정 영상 3편 미만">⏳ 길이 표본 부족</span>`;
    const avg = ` · 평균 ${dur(c.avg_duration_sec)}`;
    if (c.length_style === "midform_only") return `<span class="tag len-m" title="1~3분 영상 비중 70% 이상">⏱️ 미드폼 ${c.midform_pct}%${avg}</span>`;
    if (c.length_style === "shorts_only") return `<span class="tag len-s" title="1분 미만 영상 비중 70% 이상">⚡ 1분미만 ${c.short_lt60_pct}%${avg}</span>`;
    if (c.length_style === "long_gt180") return `<span class="tag len-l" title="3분 초과 영상 비중 70% 이상">🎞️ 3분+${avg}</span>`;
    return `<span class="tag" title="쇼츠 ${c.short_lt60_pct ?? "-"}% · 미드폼 ${c.midform_pct ?? "-"}%">🔀 혼합${avg}</span>`;
  };
  // 7차: 치빠 배지 · ⭐ 관심 감시 토글
  const chippaBadge = (c) => {
    if (!c || !c.chippa_status || c.chippa_status === "none") return "";
    const lbl = c.chippa_status === "confirmed" ? "⚡ 치빠 확정" : "⚡ 치빠 의심";
    return `<span class="tag ${c.chippa_status === "confirmed" ? "red" : "amber"}" title="${esc(c.chippa_reason || "")}">${lbl} · ${esc((c.chippa_reason || "").split(" · ")[0])}</span>`;
  };
  const prioBtn = (c, cls = "mini-btn") => c.is_our_channel ? "" : `<button type="button" class="${cls} ${c.is_watch_priority ? "on" : ""}" data-prio="${esc(c.channel_id)}" data-title="${esc(c.title || "")}" aria-pressed="${c.is_watch_priority ? "true" : "false"}" title="⭐ 관심 감시: 업로드를 공식 API로 1시간마다 확인 · 위험작 진입 감지">${c.is_watch_priority ? "⭐ 관심 감시 중" : "☆ 관심 감시"}</button>`;
  // 채널 총조회수 · 7일 추정(월 환산) 수익 — 미측정이면 생략(가짜 숫자 금지) · 2026-12-21 마스터 확정 공식(조회수 × 0.15원)
  const won = (n) => n >= 1e8 ? (n / 1e8).toFixed(1).replace(/\.0$/, "") + "억" : n >= 1e4 ? Math.round(n / 1e4).toLocaleString("ko-KR") + "만" : n.toLocaleString("ko-KR");
  const revTag = (c) => {
    const parts = [];
    if (c.total_view_count !== null && c.total_view_count !== undefined) parts.push(`누적 ${nf(c.total_view_count)}`);
    if (c.est_month_won) parts.push(`월 추정 ~${won(c.est_month_won)}`);
    if (!parts.length) return "";
    return `<span class="tag rev" title="${esc(c.est_month_won ? (c.revenue_tip || "최근 7일 조회수 · 유효 50% × 300원/천회 · 월 환산 추정") + ` · 7일 추정 ${won(c.est_7d_won)}원` : "채널 총조회수(측정 시각 기준) · 7일 순증 확정 전이라 수익 추정 생략")}">${esc(parts.join(" · "))}</span>`;
  };
  const wxBtn = (w, cls = "mini-btn ex") => `<button type="button" class="${cls}" data-wexclude="${esc(w.work_id)}" data-title="${esc(w.title)}" title="이 작품을 목록·집계·추천에서 제외(🚫 제외 작품 관리에서 복원)">🚫 제외</button>`;
  const errBox = (e) => `<div class="err">⚠️ ${esc(e.message || e)}</div>`;
  // v2: 공식 포스터(TVMaze·KOBIS 외부 URL) · 실패·없음이면 7대 결 색 + 작품명·연도 미니 포스터(로컬 이미지 0)
  const fallbackPoster = (w, cls = "") => {
    const [bg, fg] = TONE_COLOR[w.tone] || ["#E2E8F0", "#475569"];
    return `<span class="poster fb ${cls}" style="--pbg:${bg};--pfg:${fg}" aria-hidden="true"><b>${esc(Array.from(w.title || "?").slice(0, 8).join(""))}</b><small>${esc(w.year || "")}</small></span>`;
  };
  const poster = (w, cls = "") => w && w.poster_url
    ? `<img class="poster ${cls}" src="${esc(w.poster_url)}" alt="${esc(w.title)} 포스터" loading="lazy" referrerpolicy="no-referrer" data-fb="${esc(JSON.stringify({ t: w.title, y: w.year || "", tone: w.tone || "" }))}">`
    : fallbackPoster(w || {}, cls);
  const platTags = (w) => (w.platform_buckets || []).map((b) => `<span class="tag plat">${esc(PLATFORM_LABEL[b] || b)}</span>`).join("");
  // 30일 정책: 공용판에서 만료된 숫자는 「만료」로(어댑터가 null 로 가림)
  const vnum = (n, measured) => (n === null || n === undefined) && measured ? "만료" : nf(n);
  // 영상은 씬레이더 안에서 열지 않는다(2026-12-21 마스터): 유튜브 새 탭 바로가기만 — 쇼츠는 /shorts/, 그 밖은 /watch?v=
  const ytUrl = (vid, isShort) => isShort ? `https://www.youtube.com/shorts/${enc(vid)}` : `https://www.youtube.com/watch?v=${enc(vid)}`;
  const NEWTAB = 'target="_blank" rel="noopener noreferrer"';
  // 작품 카드·표의 「최고 조회수」 숫자 → 살아 있는 최고조회수 1위 영상 새 탭(카드 클릭으로 드로어가 같이 열리지 않음)
  const topVid = (w) => {
    if (!w.top_video_id) return nf(w.max_views);
    const alt = w.top_video_views !== null && w.top_video_views !== undefined && w.top_video_views !== w.max_views;
    const tip = alt ? `최고조회수 영상 새 탭으로 보기 · 최고 기록 영상이 삭제·비공개라 살아 있는 1위(${nf(w.top_video_views)})로 연결` : "최고조회수 영상 새 탭으로 보기";
    return `<a class="top-vid-link" data-ext="1" href="${ytUrl(w.top_video_id, w.top_video_is_short)}" ${NEWTAB} title="${esc(tip)}">${nf(w.max_views)} ↗</a>`;
  };
  const skel = (n = 3) => Array.from({ length: n }, () => `<div class="skel"></div>`).join("");

  // ───────────────────────── 상태 ─────────────────────────
  const S = {
    fmt: "shorts",  // 마스터 지시(12-20 「롱폼 기능 빼봐」): 화면은 쇼츠 기준 고정 · 판정 엔진·API 의 format 은 호환용으로 유지
    tab: "works", q: "", summary: null,
    works: { safety: "all", kind: "all", genre: "all", tone: "all", family: "all", group: "all", sort: "recent", view: localStorage.getItem("sr_view") === "table" ? "table" : "card", offset: 0, items: [], total: 0, loading: false },
    plat: { bucket: "all", sub: "all" },
    noSbs: (() => { const u = new URLSearchParams(location.search).get("exclude_sbs"); return u !== null ? u === "1" : localStorage.getItem("sr_exclude_sbs") === "1"; })(),
    ch: { safety: "all", sort: "recent_uploads", showExcluded: false, length: "all", chippa: false, priority: false, ta: false },
    rank: { kind: "shorts", length: "all" },
    mm: { center: null, safeOnly: false, tone: "ALL", trail: [], data: null },
    ott: { ott: "all" },
    ev: { track: "all", family: "all" },
    bridge: { start: null, target: null },
  };
  const fmtKey = () => (S.fmt === "shorts" ? "shorts_safety" : "longform_safety");

  // ───────────────────────── 배지 조각 ─────────────────────────
  const sb = (safety, tag) => `<span class="sb ${esc(safety)}" title="${esc(SAFE_LABEL[safety] || safety)}">${esc(tag || SAFE_LABEL[safety] || safety)}</span>`;
  function workTags(w) {
    const t = [];
    if (w.rights_family) t.push(`<span class="tag rights" title="권리사 세부: ${esc(w.rights_group)}">🏢 ${esc(w.rights_family === w.rights_group ? w.rights_family : `${w.rights_family} · ${w.rights_group}`)}</span>`);
    if (w.competition_badge) t.push(`<span class="tag">${esc(w.competition_badge)}</span>`);
    if (w.vanish_30d_count) t.push(`<span class="tag red">🚨 30일 타채널 삭제 ${w.vanish_30d_count}건</span>`);
    return t.join("");
  }
  // 동명작(괴물·보이스·터널 등)이 섞이지 않게 연도·종류를 항상 맨 앞에(마스터 합의 1-2)
  const metaLine = (w) => [w.year || "연도 미상", KIND_LABEL[w.kind] || w.kind, w.country || "국가 미상", (w.ott_platforms || []).join("·"), w.tone ? "결 " + w.tone : "결 미분류"].filter(Boolean).map(esc).join(" · ");

  // ───────────────────────── 헤더 · 상태칩 ─────────────────────────
  function renderChips() {
    const h = (S.summary && S.summary.system_health) || {};
    const chips = [];
    if (h.public_mode) {  // 공용판: 마지막 갱신 시각 · 6시간 넘으면 주의 배지(브라우저 시계 기준)
      const hrs = h.generated_at ? (Date.now() - Date.parse(h.generated_at)) / 3600000 : null;
      chips.push(`<span class="chip ${hrs !== null && hrs > 6 ? "warn" : "ok"}" title="YouTube 숫자는 측정 시각 기준 · 30일 넘은 숫자는 만료 처리">🕒 마지막 갱신 ${esc(kst(h.generated_at))}${hrs !== null && hrs > 6 ? " · 갱신 지연" : ""}</span>`);
      chips.push(`<span class="chip">📡 공용 대시보드</span>`);
      $("#sysChips").innerHTML = chips.join("");
      return;
    }
    chips.push(h.yt_api_configured ? `<span class="chip ok">🔑 전용 API 키</span>` : `<span class="chip warn" title="⚙️ 설정에서 등록">🔑 API 키 미설정 · RSS 전용</span>`);
    chips.push(h.telegram_radar_configured ? `<span class="chip ok">📨 새 텔레그램 창</span>` : `<span class="chip warn">📨 텔레그램 미설정</span>`);
    if (h.quota_limit) chips.push(`<span class="chip ${h.quota_pct >= 85 ? "bad" : h.quota_pct >= 70 ? "warn" : ""}" title="${esc(h.quota_note)} · 리셋 ${esc(kst(h.quota_reset_kst))}">⛽ 쿼터 ${nf(h.quota_used)}/${nf(h.quota_limit)}</span>`);
    chips.push(h.last_scan_at ? `<span class="chip" title="${esc(h.watch_mode)}">📡 수집 ${esc(ago(h.last_scan_at))}</span>` : `<span class="chip warn" title="${esc(h.last_scan_error || "")}">📡 수집 대기</span>`);
    $("#sysChips").innerHTML = chips.join("");
  }

  async function loadSummary() {
    try {
      S.summary = await api(`/api/summary?format=${S.fmt}&exclude_sbs=${S.noSbs ? 1 : 0}`);
      renderChips();
      renderPlatformBar();
      renderTree();
      const ex = $("#exWorksN"); if (ex) ex.textContent = nf((S.summary.counts || {}).excluded_works || 0);
      const uv = $("#safetySeg [data-v=unverified]"); if (uv) uv.hidden = !((S.summary.counts || {}).unverified_works > 0);  // 확인불가 1편+ 일 때만 보조 칩
    } catch (e) {
      $("#folderTree").innerHTML = errBox(e);
    }
  }

  // ── v2: 마스터 이미지 그대로 8+1 플랫폼 분류 바 + 2단 세부 칩 + SBS 제외 토글(전체 탭 적용 · URL·localStorage 동기화) ──
  function renderPlatformBar() {
    const s = S.summary || {};
    const bars = s.platform_bars || [];
    const P = S.plat;
    const chip = (b) => `<button type="button" class="pchip ${P.bucket === b.bucket ? "on" : ""} ${PLATFORM_ICON[b.bucket] ? "ott" : ""}" data-plat="${esc(b.bucket)}">${PLATFORM_ICON[b.bucket] ? '<i aria-hidden="true">●</i> ' : ""}${esc(PLATFORM_LABEL[b.bucket] || b.bucket)} <small>${nf(b.count)}</small></button>`;
    $("#platformBar").innerHTML = `<button type="button" class="pchip ${P.bucket === "all" ? "on" : ""}" data-plat="all">전체 OTT·방송사 <small>${nf(s.platform_total)}</small></button>`
      + bars.filter((b) => b.count > 0 || b.bucket !== "기타·중소").map(chip).join("")
      + `<span class="psep" aria-hidden="true">|</span><button type="button" class="pchip sbs ${S.noSbs ? "on" : ""}" data-nosbs="1" aria-pressed="${S.noSbs ? "true" : "false"}">SBS 제외${S.noSbs ? ` <small>−${nf(s.sbs_works)}</small>` : ""}</button>`;
    const cur = bars.find((b) => b.bucket === P.bucket);
    const sub = $("#platformSub");
    sub.hidden = !(cur && cur.subs.length > 1);
    sub.innerHTML = cur && cur.subs.length > 1
      ? `<button type="button" class="pchip sm ${P.sub === "all" ? "on" : ""}" data-psub="all">${esc(PLATFORM_LABEL[cur.bucket] || cur.bucket)} 전체</button>` + cur.subs.map((x) => `<button type="button" class="pchip sm ${P.sub === x.sub ? "on" : ""}" data-psub="${esc(x.sub)}">${esc(x.sub)} <small>${nf(x.count)}</small></button>`).join("")
      : "";
  }
  function syncSbsUrl() {
    localStorage.setItem("sr_exclude_sbs", S.noSbs ? "1" : "0");
    const u = new URL(location.href);
    if (S.noSbs) u.searchParams.set("exclude_sbs", "1"); else u.searchParams.delete("exclude_sbs");
    history.replaceState(null, "", u.pathname + u.search + u.hash);
  }

  // ───────────────────────── 탭 전환 · 라우팅 ─────────────────────────
  const TAB_LOAD = { works: () => loadWorks(true), channels: loadChannels, rankings: loadRankings, mindmap: () => loadMindmap(), ott: loadOtt, vanish: loadVanish };
  if (!PUBLIC) TAB_LOAD.admin = () => loadAdmin();
  // 2026-12-23 로컬 전용 확장 탭 훅(확장 스크립트는 index.html ADMIN 블록에서만 불러온다 → 공용 번들엔 파일·탭 모두 없음)
  if (!PUBLIC) window.__SR = { TAB_LOAD, api, esc, nf, kst, avatar, toast, NEWTAB, ytUrl };
  function setTab(tab, push = true) {
    if (!TAB_LOAD[tab]) tab = "works";
    S.tab = tab;
    $$(".tabs button").forEach((b) => { const on = b.dataset.tab === tab; b.classList.toggle("on", on); b.setAttribute("aria-selected", on ? "true" : "false"); });
    $$("section.tab").forEach((s) => (s.hidden = s.dataset.tab !== tab));
    if (push) {
      const h = tab === "mindmap" && S.mm.center ? `#mindmap/${S.mm.center}` : `#${tab}`;
      if (location.hash !== h) history.replaceState(null, "", h);
    }
    TAB_LOAD[tab]();
  }
  function fromHash() {
    const h = decodeURIComponent(location.hash.replace(/^#/, ""));
    const [tab, arg] = h.split("/");
    if (tab === "mindmap" && arg) S.mm.center = arg;
    setTab(tab || "works", false);
  }

  // ───────────────────────── ① 작품 · 안전폴더 ─────────────────────────
  function renderTree() {
    const s = S.summary;
    if (!s) return;
    const ft = s.folder_tree || {};
    const c = s.counts || {};
    // v2 2분류 폴더: 01_안전 / 02_위험(🔴·⛔ — 확인불가 포함)
    const cntOf = { safe: c.safe_works, risk: (c.risk_works ?? ((c.danger_works || 0) + (c.unverified_works || 0) + (c.caution_works || 0))) };
    const W = S.works;
    let html = `<button type="button" class="leaf ${W.safety === "all" && W.kind === "all" && W.genre === "all" ? "on" : ""}" data-tree="all|all|all"><span>📁 전체 작품</span><span class="cnt">${nf(c.total_works)}</span></button>`;
    for (const sf of ["safe", "risk"]) {
      const node = ft[sf === "risk" ? "danger" : sf] || {};
      const open = W.safety === sf ? " open" : "";
      html += `<details${open}><summary class="${W.safety === sf && W.kind === "all" ? "on" : ""}" data-tree="${sf}|all|all"><span class="lbl">${sf === "safe" ? "📂 01_안전" : "📂 02_위험"} ${esc(SAFE_LABEL[sf])}</span><span class="cnt">${nf(cntOf[sf] || 0)}</span></summary>`;
      for (const k of ["drama", "movie"]) {
        const leaves = node[k] || [];
        const tot = leaves.reduce((a, b) => a + b.count, 0);
        if (!tot) continue;
        html += `<div class="lvl2"><details${W.safety === sf && W.kind === k ? " open" : ""}><summary class="${W.safety === sf && W.kind === k && W.genre === "all" ? "on" : ""}" data-tree="${sf}|${k}|all"><span class="lbl">${esc(KIND_LABEL[k])}</span><span class="cnt">${nf(tot)}</span></summary>`;
        for (const lf of leaves) {
          const on = W.safety === sf && W.kind === k && W.genre === lf.genre;
          html += `<button type="button" class="leaf ${on ? "on" : ""}" data-tree="${sf}|${k}|${esc(lf.genre)}"><span>${esc(lf.genre)}</span><span class="cnt">${nf(lf.count)}</span></button>`;
        }
        html += `</details></div>`;
      }
      html += `</details>`;
    }
    $("#folderTree").innerHTML = html;
    const fams = s.rights_families || [];
    $("#rightsChips").innerHTML = `<button type="button" class="pill ${W.family === "all" ? "on" : ""}" data-rfam="all">전체</button>`
      + fams.map((f) => `<button type="button" class="pill ${W.family === f.family ? "on" : ""}" data-rfam="${esc(f.family)}">${esc(f.family)} <small>${nf(f.count)}</small></button>`).join("");
    const cur = fams.find((f) => f.family === W.family);
    const sub = $("#rightsSub");
    sub.hidden = !(cur && cur.groups.length > 1);
    sub.innerHTML = cur && cur.groups.length > 1
      ? `<button type="button" class="pill ${W.group === "all" ? "on" : ""}" data-rgrp="all">${esc(cur.family)} 전체</button>`
        + cur.groups.map((g) => `<button type="button" class="pill ${W.group === g.group ? "on" : ""}" data-rgrp="${esc(g.group)}">${esc(g.group)} <small>${nf(g.count)}</small></button>`).join("")
      : "";
    $("#toneChips").innerHTML = ["all", ...TONES, "미분류"].map((t) => `<button type="button" class="pill ${W.tone === t ? "on" : ""}" data-tone="${esc(t)}">${t === "all" ? "전체 결" : esc(t)}</button>`).join("");
  }

  function syncWorkControls() {
    const W = S.works;
    $$("#safetySeg button").forEach((b) => b.classList.toggle("on", b.dataset.v === W.safety));
    $$("#kindSeg button").forEach((b) => b.classList.toggle("on", b.dataset.v === W.kind));
    $$("#viewSeg button").forEach((b) => b.classList.toggle("on", b.dataset.v === W.view));
    $("#sortSel").value = W.sort;
    const af = [];
    if (S.q) af.push(["q", `🔍 「${S.q}」`]);
    if (W.safety !== "all") af.push(["safety", SAFE_LABEL[W.safety]]);
    if (W.kind !== "all") af.push(["kind", KIND_LABEL[W.kind]]);
    if (W.genre !== "all") af.push(["genre", "📁 " + W.genre]);
    if (W.tone !== "all") af.push(["tone", "🎨 " + W.tone]);
    if (W.family !== "all") af.push(["family", "🏢 " + W.family]);
    if (W.group !== "all") af.push(["group", "🏢 " + W.group]);
    if (S.plat.bucket !== "all") af.push(["plat", "📺 " + (PLATFORM_LABEL[S.plat.bucket] || S.plat.bucket) + (S.plat.sub !== "all" ? " · " + S.plat.sub : "")]);
    if (S.noSbs) af.push(["sbs", "SBS 제외"]);
    $("#activeFilters").innerHTML = af.map(([k, l]) => `<span class="af">${esc(l)}<button type="button" data-unf="${k}" aria-label="필터 해제">✕</button></span>`).join("");
  }

  async function loadWorks(reset) {
    const W = S.works;
    if (reset) { W.offset = 0; W.items = []; }
    syncWorkControls();
    renderTree();
    const list = $("#worksList");
    if (reset) list.innerHTML = skel(6);
    W.loading = true;
    const qs = new URLSearchParams({ format: S.fmt, safety: W.safety, kind: W.kind, genre: W.genre, tone: W.tone, rights_family: W.family, rights_group: W.group,
      platform: S.plat.bucket, platform_sub: S.plat.sub, exclude_sbs: S.noSbs ? "1" : "0", q: S.q, sort: W.sort, offset: String(W.offset), limit: "60" });
    try {
      const my = ++wkSeq;
      const d = await api(`/api/works?${qs}`);
      if (my !== wkSeq) return;
      W.total = d.total;
      W.items = W.items.concat(d.items);
      W.offset = W.items.length;
      renderWorks();
    } catch (e) {
      list.innerHTML = errBox(e);
    } finally { W.loading = false; }
  }

  function renderWorks() {
    const W = S.works;
    const list = $("#worksList");
    $("#worksMore").hidden = W.items.length >= W.total;
    $("#worksMore").textContent = `더 보기 (${nf(W.items.length)} / ${nf(W.total)})`;
    if (!W.items.length) { list.className = "cards"; list.innerHTML = `<div class="empty">조건에 맞는 작품이 없습니다. 필터를 줄여 보세요.</div>`; return; }
    if (W.view === "table") {
      list.className = "";
      list.innerHTML = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>작품</th><th>안전 판정</th><th>결</th><th>다룬 채널</th><th>영상</th><th>최고 조회수</th><th>14일 신규 채널</th><th>플랫폼</th><th>권리 계열</th><th></th></tr></thead><tbody>`
        + W.items.map((w) => `<tr data-work="${esc(w.work_id)}"><td><b>${esc(w.title)}</b><br><small class="nm">${metaLine(w)}</small></td><td>${sb(w.safety, w.reason_tag)}</td><td>${esc(w.tone || "미분류")}</td><td class="num">${nf(w.channel_count)}</td><td class="num">${nf(w.video_count)}</td><td class="num">${topVid(w)}</td><td class="num">${nf(w.recent_14d_channels)}</td><td>${platTags(w)}</td><td><small>${esc(w.rights_family)}</small></td><td>${PUBLIC ? "" : wxBtn(w)}</td></tr>`).join("")
        + `</tbody></table></div>`;
      return;
    }
    list.className = "cards";
    list.innerHTML = W.items.map((w) => `
      <article class="wcard" data-work="${esc(w.work_id)}" tabindex="0">
        <div class="wbody">
          ${poster(w, "wp")}
          <div class="winfo">
            <div class="row wtop">${sb(w.safety, w.reason_tag)}${PUBLIC ? "" : wxBtn(w)}</div>
            <div class="t">${esc(w.title)}</div>
            <div class="meta">${metaLine(w)}</div>
            <div class="row">${platTags(w)}</div>
          </div>
        </div>
        ${(w.actors || []).length ? `<div class="actors">👤 ${esc(w.actors.slice(0, 5).join(" · "))}${(w.character_names || []).length ? ` <span class="nm">/ 배역 ${esc(w.character_names.slice(0, 4).join("·"))}</span>` : ""}</div>` : ""}
        <div class="row">${workTags(w)}</div>
        <div class="stats"><div>다룬 채널<b>${nf(w.channel_count)}</b></div><div>최고 조회수<b>${topVid(w)}</b></div><div>14일 신규 채널<b>${nf(w.recent_14d_channels)}</b></div></div>
      </article>`).join("");
  }

  // ── 작품 상세 드로어 ──
  async function openWork(id) {
    openDrawer(`<span>작품 불러오는 중…</span>`, skel(4));
    try {
      const d = await api(`/api/works/${enc(id)}?format=${S.fmt}`);
      const w = d.work;
      const rd = (w.rule_detail || []);
      const ruleList = (fmt) => rd.filter((r) => r.fmt === fmt).map((r) => `<li>${sb(r.level, r.tag)} <small>${esc(r.rule)}</small></li>`).join("") || `<li class="nm">걸린 규칙 없음 → 출처 미확인 Fail-Closed</li>`;
      const srcs = (w.sources || []).map((s) => `<div class="li"><div class="l"><b>${esc(s.type)}</b><small>${s.ref && /^https:\/\//.test(s.ref) ? `<a href="${esc(s.ref)}" target="_blank" rel="noopener noreferrer">${esc(s.ref.slice(0, 80))}</a>` : esc(s.ref || "")}${s.at ? " · " + esc(kst(s.at)) : ""}</small></div></div>`).join("") || `<div class="empty">판정 출처 없음 → ⛔ 확인불가 보류(추정 금지)</div>`;
      const chs = d.channels.filter((c) => !PUBLIC || !c.is_our_channel).map((c) => `<div class="li click" data-channel="${esc(c.channel_id)}">${avatar(c, 36)}<div class="l"><b>${esc(c.title || c.channel_id)} ${!PUBLIC && c.is_our_channel ? '<span class="tag blue">🏠 내 채널</span>' : ""}${taBadge(c)}${c.is_official ? '<span class="tag">공식</span>' : ""}</b><small>구독 ${nf(c.subscriber_count)} · 이 작품 ${c.work_video_count}편 · 최근 ${esc(kst(c.last_uploaded_at, false))}</small></div><div class="r">${c.top_video_id ? `<a class="tag top-vid-link" data-ext="1" href="${ytUrl(c.top_video_id, c.top_video_is_short)}" ${NEWTAB} title="이 채널의 이 작품 최고조회수 영상 새 탭으로 보기">최고 ${nf(c.work_max_views)} ↗</a>` : `<span class="tag">최고 ${nf(c.work_max_views)}</span>`}${c.work_total_views !== null && c.work_total_views !== undefined ? `<span class="tag">합계 ${nf(c.work_total_views)}</span>` : ""}${c.vanished_count ? `<span class="tag red">소멸 ${c.vanished_count}</span>` : ""}${PUBLIC || c.is_our_channel ? "" : exBtn(c.channel_id, c.title)}</div></div>`).join("") || `<div class="empty">확정 매칭된 영드 리뷰 채널 영상 없음</div>`;
      const vids = d.videos.filter((v) => !PUBLIC || !v.is_ours).slice(0, 120).map((v) => `<a class="li click vlink" data-video="${esc(v.video_id)}" data-short="${v.is_short ? 1 : 0}" href="${ytUrl(v.video_id, v.is_short)}" ${NEWTAB} title="유튜브 새 탭으로 보기"><div class="l"><b>${esc(v.title)}</b><small>${esc(v.channel_title || v.channel_id || "")} · ${esc(kst(v.published_at, false))}${v.published_approx ? "(추정)" : ""}</small></div><div class="r">${lenBadge(v)}<span class="tag" title="측정 ${esc(kst(v.view_measured_at))}">${vnum(v.view_count, v.view_measured_at)}</span>${v.status !== "alive" ? `<span class="tag red">${esc(v.status)}</span>` : ""}${!PUBLIC && v.is_ours ? '<span class="tag blue">내 영상</span>' : ""}<span class="tag ext">↗</span></div></a>`).join("") || `<div class="empty">확정 영상 없음</div>`;
      // 대표 영상(16:9 · 살아 있는 영상만 · 포스터 칸 아님): 회색 기본 그림(120×90)이면 숨김
      const fv = d.featured_video || (d.videos || []).filter((v) => v.status === "alive" && !v.is_ours).sort((a, b) => (b.view_count ?? -1) - (a.view_count ?? -1))[0];
      const fvHtml = fv ? `<section class="dsec"><h4>🏆 최고조회수 대표 영상 ↗ 새 탭 <small class="nm">YouTube · ${esc(fv.channel_title || "")}</small></h4><a class="fv" data-video="${esc(fv.video_id)}" data-short="${fv.is_short ? 1 : 0}" href="${ytUrl(fv.video_id, fv.is_short)}" ${NEWTAB} title="유튜브 새 탭으로 보기"><img class="ytthumb" src="https://i.ytimg.com/vi/${enc(fv.video_id)}/hqdefault.jpg" alt="" loading="lazy" referrerpolicy="no-referrer"><span>${esc(fv.title)} · ${vnum(fv.view_count, fv.view_measured_at)} ↗</span></a></section>` : "";
      const fvBtn = fv ? `<a class="btn fv-btn" data-ext="1" href="${ytUrl(fv.video_id, fv.is_short)}" ${NEWTAB} title="${esc(fv.title)}">▶ 최고조회수 영상 ↗</a>` : "";
      const terms = (d.related_terms || []).map((t) => `<span class="tag">${esc(t)}</span>`).join(" ");
      const body = `
        <div class="drawer-hero">${poster(w, "dp")}<div><div class="row">${sb(w.safety, w.reason_tag)}${platTags(w)}</div><p class="hint">${esc(w.basis || `${w.rights_family}${w.rights_group && w.rights_group !== w.rights_family ? " · " + w.rights_group : ""}`)}</p>${w.poster_source ? `<small class="nm">포스터: ${w.poster_ref ? `<a href="${esc(w.poster_ref)}" target="_blank" rel="noopener noreferrer">${esc(w.poster_source)}</a>` : esc(w.poster_source)}</small>` : ""}</div></div>
        ${PUBLIC ? "" : `<div class="act-row">
          ${fvBtn}
          ${(() => { const ta = d.tagless_auto_status || {}; return ta.enabled
            ? `<span class="tag green" title="${esc(ta.next_cadence || "")}">🤖 자동 무태그 추적 중 · 마지막 ${esc(ta.last_run ? ago(ta.last_run) : "첫 실행 대기")}</span><button type="button" class="btn sm" data-act="tagless" data-id="${esc(w.work_id)}">🔄 지금 다시 탐색</button>`
            : `<button type="button" class="btn" data-act="tagless" data-id="${esc(w.work_id)}" title="${esc(ta.note || "")}">🔎 무태그 신작 지금 탐색</button>`; })()}
          <button type="button" class="btn" data-act="mm" data-id="${esc(w.work_id)}">🕸️ 결 마인드맵</button>
          ${w.is_excluded ? `<button type="button" class="btn" data-wrestore="${esc(w.work_id)}" data-title="${esc(w.title)}">↩️ 제외 해제(복원)</button>` : wxBtn(w, "btn ex")}
          <label class="tg">🎨 결 지정 <select data-act="tone" data-id="${esc(w.work_id)}"><option value="">미분류</option>${TONES.map((t) => `<option ${w.tone === t ? "selected" : ""}>${t}</option>`).join("")}</select></label>
        </div>`}
        ${PUBLIC ? `<div class="act-row">${fvBtn}<button type="button" class="btn" data-act="mm" data-id="${esc(w.work_id)}">🕸️ 결 마인드맵</button></div>` : ""}
        <div id="taglessOut"></div>
        ${fvHtml}
        ${PUBLIC ? "" : `<section class="dsec"><h4>판정 ${sb(w.safety, w.reason_tag)}</h4>
          <dl class="kv"><dt>적용 규칙</dt><dd><ul style="margin:0;padding-left:16px">${ruleList("shorts")}</ul></dd><dt>판정 규칙</dt><dd>${esc(w.rule_ref)}</dd><dt>확인 시각</dt><dd>${esc(kst(w.checked_at))}</dd></dl>
        </section>`}
        <section class="dsec"><h4>📚 판정 출처 (${(w.sources || []).length})</h4><div class="list">${srcs}</div></section>
        <section class="dsec"><h4>기본 정보</h4><dl class="kv">
          <dt>원제</dt><dd>${esc(w.orig_title || "출처 없음")}</dd><dt>연도·공개</dt><dd>${esc(w.year || "미상")} · ${esc(w.release_date || "공개일 출처 없음")}</dd>
          <dt>권리사</dt><dd>🏢 ${esc(w.rights_family)} · ${esc(w.rights_group)}</dd>
          <dt>방송·OTT</dt><dd>${esc([w.broadcaster, (w.ott_platforms || []).join(" · ")].filter(Boolean).join(" · ") || "출처 없음")}</dd>
          ${PUBLIC ? "" : `<dt>배급 원문</dt><dd>${esc(w.distributor_raw || "출처 없음")}</dd>`}
          ${PUBLIC ? "" : `<dt>영화사(KOBIS)</dt><dd>${Object.keys(w.companies || {}).length ? Object.entries(w.companies).map(([k, v]) => `${esc(k)}: ${esc(v.join(", "))}`).join("<br>") : "조회 기록 없음"}</dd>`}
          <dt>OTT</dt><dd>${esc((w.ott_platforms || []).join(" · ") || "출처 없음")}</dd>
          <dt>배우</dt><dd>${esc((w.actors || []).join(" · ") || "출처 없음")}</dd><dt>배역</dt><dd>${esc((w.character_names || []).join(" · ") || "출처 없음")}</dd>
          <dt>장르·결</dt><dd>${esc((w.genres || []).join(", ") || "장르 출처 없음")} → ${esc(w.tone || "결 미분류")} <small class="nm">${esc(w.tone_basis || "")}</small></dd>
          <dt>별칭</dt><dd>${esc((w.aliases || []).join(" · ") || "-")}${w.ambiguous ? ' <span class="tag amber">모호 제목 · 독립증거 2개+ 필요</span>' : ""}</dd>
          ${!PUBLIC && w.storage ? `<dt>보관</dt><dd>${esc(w.storage.label)}<br><span class="path">${esc(w.storage.virtual_archive_path)}</span></dd>` : ""}
          ${PUBLIC ? "" : `<dt>연관 검색어</dt><dd>${terms || '<span class="nm">아직 없음(무태그 탐색 시 수집)</span>'}</dd>`}
        </dl></section>
        <section class="dsec"><h4>📺 이 작품을 다룬 채널 ${d.channels.length}곳</h4><div class="list">${chs}</div></section>
        <section class="dsec"><h4>🎞️ 확정 매칭 영상 ${d.videos.length}편 <small class="nm">(조회수는 YouTube 측정 시각 기준${PUBLIC ? " · 30일 넘은 숫자는 만료" : ` · 보류 ${nf(d.hold_count)}편 제외`})</small></h4><div class="list">${vids}</div></section>`;
      setDrawer(`${esc(w.title)}<small>${metaLine(w)}</small>`, body);
    } catch (e) { setDrawer("작품", errBox(e)); }
  }

  // ───────────────────────── ② 채널 ─────────────────────────
  let chSeq = 0, wkSeq = 0;  // 필터를 빠르게 바꿀 때 늦게 온 옛 응답이 새 목록을 덮지 않게
  async function loadChannels() {
    const my = ++chSeq;
    $$("#chSafetySeg button").forEach((b) => b.classList.toggle("on", b.dataset.v === S.ch.safety));
    $("#chSort").value = S.ch.sort;
    if ($("#chShowExcluded")) $("#chShowExcluded").checked = S.ch.showExcluded;
    const box = $("#chList");
    box.innerHTML = skel(6);
    try {
      $$("#chLenSeg button").forEach((b) => b.classList.toggle("on", b.dataset.v === S.ch.length));
      const d = await api(`/api/channels?${new URLSearchParams({ format: S.fmt, safety: S.ch.safety, sort: S.ch.sort, q: S.q, limit: "150", length: S.ch.length,
        chippa: S.ch.chippa ? "suspect_or_confirmed" : "all", priority_only: S.ch.priority ? "1" : "0", include_excluded: S.ch.showExcluded ? "1" : "0",
        ...(PUBLIC ? {} : { ta: S.ch.ta ? "1" : "0" }) })}`);
      if (my !== chSeq) return;
      if (!PUBLIC) {
        $("#chChippaLabel").textContent = `⚡ 치빠 의심/확정 ${nf((d.chippa_counts || {}).confirmed + (d.chippa_counts || {}).suspect || 0)}곳`;
        $("#chPriorityLabel").textContent = `⭐ 관심 감시 채널 ${nf(d.priority_count || 0)}곳`;
        if ($("#chTaLabel")) $("#chTaLabel").textContent = `🎓 조교(SBS) ${nf(d.ta_count || 0)}곳`;
        $("#chExclLabel").textContent = `제외된 비-영드 채널 ${nf(d.excluded_count)}곳 보기`;
      }
      if (!d.items.length) { box.innerHTML = `<div class="empty">조건에 맞는 채널이 없습니다.</div>`; return; }
      const head = S.ch.showExcluded
        ? `🚫 제외된 채널(뉴스·공식·가십·예능·수동) · ${nf(d.total)}곳 — 잘못 제외됐으면 「↩ 영드로 복원」`
        : `✅ 영화·드라마 리뷰 전문 채널 ${nf(d.total)}곳 · 상위 ${d.items.length}곳 표시`;
      box.innerHTML = `<div class="nm" style="grid-column:1/-1">${esc(head)}</div>` + d.items.map((c) => `
        <article class="ccard" data-channel="${esc(c.channel_id)}" tabindex="0">
          <div class="ch-head">${avatar(c, 44)}<div class="ch-name"><div class="t">${esc(c.title || "(이름 미수집)")}</div>
            <div class="id">${esc(c.handle || c.channel_id)}${(c.prev_names || []).length ? ` · 이전 이름 ${esc(c.prev_names.join(", "))}` : ""}</div></div>
            ${PUBLIC || c.is_our_channel ? "" : (S.ch.showExcluded ? `<button type="button" class="mini-btn" data-restore="${esc(c.channel_id)}">↩ 영드로 복원</button>` : exBtn(c.channel_id, c.title))}</div>
          <div class="row" style="display:flex;gap:6px;flex-wrap:wrap">${!PUBLIC && c.is_our_channel ? '<span class="tag blue">🏠 내 채널</span>' : ""}${taBadge(c)}${!PUBLIC && c.is_watch_priority ? '<span class="tag gold">⭐ 관심 감시</span>' : ""}${chippaBadge(c)}${!PUBLIC && c.added_by === "manual" ? '<span class="tag">➕ 직접 추가</span>' : ""}${c.vanish_30d_count ? `<span class="tag red">🚨 30일 소멸 ${c.vanish_30d_count}</span>` : ""}${c.status && c.status !== "alive" ? `<span class="tag red">${esc(c.status)}</span>` : ""}</div>
          <div class="row" style="display:flex;gap:6px;flex-wrap:wrap">${styleBadge(c)}${revTag(c)}<small class="nm">측정 ${nf(c.n_duration_measured)}편 · ⚡${nf(c.n_short_lt60)} ⏱️${nf(c.n_midform)} 🎞️${nf(c.n_long_gt180)}</small></div>
          ${PUBLIC ? "" : `<div class="note">${esc(c.classify_reason || c.youtube_category_note || "판별 대기")}</div>`}
          <div class="ratio" title="안전 작품 비중 ${c.safe_ratio_pct ?? "-"}%"><i style="width:${Math.max(0, Math.min(100, c.safe_ratio_pct || 0))}%"></i></div>
          <div class="kpis"><div>🟢 안전<b>${nf(c.safe_work_count)}</b></div><div>🔴 위험<b>${nf((c.danger_work_count || 0) + (c.unverified_work_count || 0) + (c.caution_work_count || 0))}</b></div><div>7일 업로드<b>${nf(c.weekly_new_videos ?? c.n7)}</b></div></div>
          <div class="kpis"><div>구독자<b>${vnum(c.subscriber_count, c.subscriber_expired)}</b></div><div>다룬 작품<b>${nf(c.total_work_count)}</b></div><div>평균 길이<b>${dur(c.avg_duration_sec)}</b></div></div>
          <div class="row" style="display:flex;gap:5px;flex-wrap:wrap">${(c.top_works_preview || []).map((t) => `<span class="sb ${esc(t.safety)}">${esc(t.title)}</span>`).join("")}</div>
          ${PUBLIC || S.ch.showExcluded ? "" : `<div class="act-row">${prioBtn(c)}${driveBtns(c.channel_id)}</div>`}
        </article>`).join("");
    } catch (e) { box.innerHTML = errBox(e); }
  }

  async function openChannel(cid) {
    openDrawer("채널 불러오는 중…", skel(4));
    try {
      const d = await api(`/api/channels/${enc(cid)}?format=${S.fmt}`);
      const c = d.channel;
      const rows = d.works.map((w) => `<tr data-work="${esc(w.work_id)}"><td><b>${esc(w.title)}</b>${!PUBLIC && w.is_vip_watched ? ' <span class="tag blue">🛡️</span>' : ""}<br><small class="nm">${esc(w.year || "")} · ${esc(KIND_LABEL[w.kind] || "")}</small></td><td>${sb(w.safety, w.short_reason_tag)}</td><td class="num">${w.video_count}</td><td class="num">${nf(w.max_views)}</td>${PUBLIC ? "" : `<td class="num">${nf(w.total_views)}</td><td><small>${esc(w.storage.label)}</small></td>`}</tr>`).join("");
      const hist = (d.name_history || []).map((h) => `<span class="tag">${esc(h.title || "")}${h.handle ? " " + esc(h.handle) : ""} · ${esc(kst(h.seen_at, false))}</span>`).join(" ");
      const vids = d.videos.slice(0, 40).map((v) => `<a class="li click vlink" data-video="${esc(v.video_id)}" data-short="${v.is_short ? 1 : 0}" href="${ytUrl(v.video_id, v.is_short)}" ${NEWTAB} title="유튜브 새 탭으로 보기"><div class="l"><b>${esc(v.title)}</b><small>${esc(kst(v.published_at, false))} · ${esc(v.match_status === "confirmed" ? "작품 확정" : v.match_status === "hold" ? "보류" : "미매칭")}</small></div><div class="r">${lenBadge(v)}<span class="tag" title="측정 ${esc(kst(v.view_measured_at))}">${vnum(v.view_count, v.view_measured_at)}</span>${v.status !== "alive" ? `<span class="tag red">${esc(v.status)}</span>` : ""}<span class="tag ext">↗</span></div></a>`).join("");
      const excluded = (c.channel_type || "").startsWith("excluded");
      setDrawer(`<span class="ch-head">${avatar(c, 44)}<span>${esc(c.title || c.channel_id)} ${taBadge(c)}<small>${esc(c.handle || c.channel_id)} · 구독 ${vnum(c.subscriber_count, c.subscriber_expired)}</small></span></span>`, `
        ${PUBLIC ? "" : `<p class="hint">${excluded ? "🚫 " : "✅ "}${esc(c.classify_reason || "판별 대기")}</p>`}
        <div class="row" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">${!PUBLIC && c.is_watch_priority ? '<span class="tag gold">⭐ 관심 감시</span>' : ""}${chippaBadge(c)}${styleBadge(c)}${revTag(c)}<span class="tag">길이 측정 ${nf(c.n_duration_measured)}편 · ⚡ 1분미만 ${nf(c.n_short_lt60)} · ⏱️ 미드폼 ${nf(c.n_midform)} · 🎞️ 3분+ ${nf(c.n_long_gt180)}</span></div>
        <div class="act-row">
          <a class="btn" href="https://www.youtube.com/channel/${enc(c.channel_id)}" target="_blank" rel="noopener noreferrer">▶ 유튜브에서 열기</a>
          ${PUBLIC ? "" : `${prioBtn(c, "btn sm")}${driveBtns(c.channel_id)}${c.is_our_channel ? "" : (excluded ? `<button type="button" class="btn sm" data-restore="${esc(c.channel_id)}">↩ 영드로 복원</button>` : exBtn(c.channel_id, c.title))}`}
        </div>
        ${PUBLIC ? "" : `<p class="hint">☁️ 저장 = 안전·위험 무관 · DB 가 아는 영상 ${nf(c.db_video_count)}편(10만+ ${nf(c.db_100k_count)}편) · 실제 전체 목록은 수동 실행 때 수집 도구가 확인(전역 쿨다운·단일 창구 규칙 준수)
          <br>구글드라이브 보관 완료 ${nf((c.gdrive_archived || {}).count || 0)}편${(c.gdrive_archived || {}).count ? ` · 마지막 ${esc(kst(c.gdrive_archived.last))}` : ""} · <span class="path">${esc((c.gdrive_archived || {}).folder || "")}</span></p>`}
        <section class="dsec"><h4>요약</h4><div class="kpis"><div>🟢 안전<b>${nf(c.safe_work_count)}</b></div><div>🔴 위험<b>${nf((c.danger_work_count || 0) + (c.unverified_work_count || 0) + (c.caution_work_count || 0))}</b></div><div>다룬 작품<b>${nf(c.total_work_count ?? d.works.length)}</b></div></div>
          <p class="hint">${esc(d.note)}${!PUBLIC && d.dna_note ? " · " + esc(d.dna_note) : ""}</p>${hist ? `<div>🪪 이름·핸들 이력(UC 불변 키 추적): ${hist}</div>` : ""}</section>
        <section class="dsec"><h4>🎬 이 채널이 다룬 작품 전수 ${d.works.length}편</h4>${d.works.length ? `<div class="tbl-wrap"><table class="tbl" style="min-width:${PUBLIC ? 480 : 640}px"><thead><tr><th>작품</th><th>안전 판정</th><th>편수</th><th>최고</th>${PUBLIC ? "" : "<th>합계</th><th>보관</th>"}</tr></thead><tbody>${rows}</tbody></table></div>` : `<div class="empty">확정 매칭 작품 없음</div>`}</section>
        <section class="dsec"><h4>🎞️ 최근 영상</h4><div class="list">${vids || '<div class="empty">수집 영상 없음</div>'}</div></section>`);
    } catch (e) { setDrawer("채널", errBox(e)); }
  }

  async function queueAdd(body) {
    try {
      const d = await api("/api/archive-queue", { body: { format: S.fmt, only_safe: true, ...body } });
      toast(`📦 ${d.added.length}편 담음 · 건너뜀 ${d.skipped.length}편 · 큐 총 ${d.count}편`, 3800);
      return d;
    } catch (e) { toast("⚠️ " + e.message, 4000); }
  }

  async function driveQueue(cid, minViews) {
    try {
      const d = await api("/api/archive-queue", { body: { mode: "channel_videos", channel_id: cid, min_views: Number(minViews) || 0, only_safe: false } });
      const a = d.added[0];
      toast(a ? `☁️ 큐 적재: ${a.title} · ${Number(minViews) ? "10만+" : "전체"} · 아는 영상 ${a.db_known_target}편 → ${a.gdrive_dest}` : `이미 큐에 있음`, 5000);
    } catch (e) { toast("⚠️ " + e.message, 5000); }
  }

  let queueFilter = "all";
  async function openQueue() {
    openModal("☁️ 구글드라이브 수집 큐", skel(2));
    try {
      const d = await api("/api/archive-queue");
      const g = d.gdrive || {};
      const gb = (x) => (x === undefined || x === null ? "미측정" : (x / 1e9).toFixed(1) + "GB");
      const items = d.items.slice().reverse().filter((it) => queueFilter === "all" || (queueFilter === "100k" ? Number(it.min_views) >= 100000 : !Number(it.min_views)));
      setModal("☁️ 구글드라이브 수집 큐", `
        <div class="guide"><b>구글드라이브</b> ${g.state === "ok" ? `여유 ${gb(g.free)} / 전체 ${gb(g.total)} · 사용 ${gb(g.used)} · 확인 ${esc(kst(g.checked_at))}` : esc(g.state || "조회 중") + (g.error ? " · " + esc(g.error) : "")}
          <br>저장 위치: <span class="path">${esc(d.gdrive_root)}/&lt;채널명_UC…&gt;/&lt;연월&gt;/&lt;게시일&gt;_&lt;영상ID&gt;_&lt;제목&gt;.mp4</span> · 서버 MD5 대조 통과 누적 ${nf(d.archived_total)}편
          <br>${esc(d.policy)}
          <div class="act-row" style="margin-top:6px"><span class="path">${esc(d.run_command)}</span><button type="button" class="btn sm" data-copy="${esc(d.run_command)}">📋 실행 명령 복사</button><button type="button" class="btn sm ghost" data-copy="${esc(d.dry_run_command)}">미리보기 명령 복사</button></div></div>
        <div class="pills" style="margin:10px 0">${[["all", "전체 항목"], ["0", "채널 전체"], ["100k", "10만+"]].map(([v, l]) => `<button type="button" class="pill ${queueFilter === v ? "on" : ""}" data-qf="${v}">${l}</button>`).join("")}</div>
        <div class="list">${items.map((it) => it.mode === "channel_videos"
          ? `<div class="li"><div class="l"><b>${esc(it.title || it.channel_id)} · ${Number(it.min_views) ? "🔥 10만+" : "☁️ 전체"}</b><small class="path">${esc(it.gdrive_dest)}</small><small>아는 영상 ${nf(it.db_known_target)}편 · 예상 약 ${esc(it.est_size_gb)}GB(추정) · ${esc(kst(it.queued_at))}${it.downloaded_total ? ` · 누적 ${it.downloaded_total}편 저장` : ""}</small></div><div class="r"><span class="tag amber">${esc(it.status)}</span><button type="button" class="mini-btn" data-qdel="${esc(it.id)}">빼기</button></div></div>`
          : `<div class="li"><div class="l"><b>📦 ${esc(it.title)}</b><small class="path">${esc(it.virtual_archive_path || "")}</small><small>원작 수집 · ${esc(it.reason_tag || "")} · ${esc(kst(it.queued_at))}</small></div><div class="r"><span class="tag amber">${esc(it.status)}</span><button type="button" class="mini-btn" data-qdel="${esc(it.id || it.work_id)}">빼기</button></div></div>`).join("")
          || '<div class="empty">큐가 비어 있습니다. 채널 카드의 「☁️ 이 채널 영상 전부 구글드라이브 저장」을 눌러 보세요.</div>'}</div>`);
    } catch (e) { setModal("☁️ 수집 큐", errBox(e)); }
  }

  function openAddChannel() {
    openModal("＋ 채널 추가", `
      <form class="form" id="addChModal" autocomplete="off">
        <label>유튜브 채널 URL · @핸들 · UC… ID · 또는 발견한 쇼츠/영상 URL 그대로 붙여넣기!
          <input type="text" name="v" placeholder="https://youtube.com/shorts/… · https://youtu.be/… · @핸들 · UC…" autofocus></label>
        <div class="act-row"><button type="submit" class="btn primary">추가하고 바로 수집</button></div>
        <div id="addChOut"></div>
      </form>`);
    $("#addChModal").addEventListener("submit", async (e) => {
      e.preventDefault();
      const v = new FormData(e.target).get("v").trim();
      if (!v) return;
      $("#addChOut").innerHTML = skel(1);
      try {
        const r = await api("/api/channels/add", { body: { url_or_handle: v } });
        if (r.ok === false) { $("#addChOut").innerHTML = `<div class="err">${esc(r.message)}</div>`; return; }
        closeModal();
        toast(r.message || "추가됨", 5000);
        if (r.channel_id) openChannel(r.channel_id);
        if (S.tab === "channels") loadChannels();
      } catch (err) { $("#addChOut").innerHTML = errBox(err); }
    });
  }

  async function openExcluded() {
    openModal("🚫 제외 채널 관리", skel(2));
    try {
      const d = await api("/api/channels/excluded?limit=400");
      const TY = { excluded_official: "공식(방송·언론·배급·소속사)", excluded_news_media: "뉴스·시사", excluded_gossip: "연예가십", excluded_variety_vlog: "예능·브이로그·기타", excluded_manual: "마스터 수동 제외", excluded_longform: "3분+ 롱폼 전문" };
      setModal("🚫 제외 채널 관리", `<p class="hint">수집·노출에서 빠진 채널 ${nf(d.total)}곳 · ${Object.entries(d.by_type).map(([k, n]) => `${esc(TY[k] || k)} ${n}`).join(" · ")}<br>잘못 제외됐으면 「↩ 영드로 복원」(마스터 지정은 재시딩에도 유지)</p>
        <div class="list">${d.items.map((c) => `<div class="li">${avatar(c, 36)}<div class="l"><b>${esc(c.title || c.channel_id)}</b><small>${esc(TY[c.channel_type] || c.channel_type)} · ${esc(c.classify_reason || "")}${c.classify_source === "manual" ? " · 마스터 지정" : ""}</small></div><div class="r"><a class="mini-btn" href="${esc(c.channel_url)}" target="_blank" rel="noopener noreferrer">▶</a><button type="button" class="mini-btn" data-restore="${esc(c.channel_id)}">↩ 영드로 복원</button></div></div>`).join("") || '<div class="empty">제외된 채널 없음</div>'}</div>`);
    } catch (e) { setModal("🚫 제외 채널 관리", errBox(e)); }
  }

  // ───────────────────────── ③ 랭킹 ─────────────────────────
  async function loadRankings() {
    $("#rankA").innerHTML = skel(3);
    $("#rankB").innerHTML = "";
    try {
      $$("#rankLenSeg button").forEach((b) => b.classList.toggle("on", b.dataset.v === S.rank.length));
      const d = await api(`/api/rankings/weekly?${new URLSearchParams({ kind: S.rank.kind, length: S.rank.length })}`);
      if (d.mode === "activity") {  // 공용판 기본(PUBLIC_INCLUDE_RANKINGS=False): 조회수 순위 대신 최근 활발한 채널
        $("#rankAH").innerHTML = `🔥 최근 7일 활발한 영드 리뷰 채널 <small>업로드 편수·다룬 작품</small>`;
        $("#rankADesc").textContent = "최근 7일 새 영상을 올린 편수 순(조회수 순위 아님)";
        $("#rankBCol").hidden = true;
        $("#rankLenSeg").hidden = true;
        const items = (d.activity || []).filter((r) => S.rank.length === "all" || r.length_style === S.rank.length);
        $("#rankA").innerHTML = items.length ? items.map((r) => `
          <li class="rk"><span class="n">·</span><span class="l"><span class="ch-head">${avatar(r, 38)}<b data-channel="${esc(r.channel_id)}">${esc(r.title || r.channel_id)}</b></span>
            <small>${styleBadge(r)}</small><small>${r.works.map((w) => `<span class="sb ${esc(w.safety)}" data-work="${esc(w.work_id)}">${esc(w.title)}</span>`).join(" ")}</small></span>
            <span class="v">${nf(r.new_7d_videos)}편<small>최근 7일 업로드</small></span></li>`).join("") : `<div class="empty">최근 7일 업로드가 확인된 채널이 없습니다.</div>`;
        $("#rankNote").textContent = d.note || "";
        return;
      }
      $("#rankAH").innerHTML = `🔥 최근 7일 신작 타격 TOP <small>7일 안에 올린 영상 조회수 합(측정 시각 기준)</small>`;
      $("#rankADesc").textContent = d.ranking_a_desc || "";
      $("#rankBDesc").textContent = d.ranking_b_desc || "";
      $("#rankBCol").hidden = PUBLIC;
      $("#rankLenSeg").hidden = false;
      $("#rankNote").textContent = PUBLIC ? "조회수는 YouTube 측정 시각 기준" : "";
      $("#rankA").innerHTML = (d.ranking_a_new_7d.length ? d.ranking_a_new_7d.map((r, i) => `
        <li class="rk"><span class="n">${i + 1}</span><span class="l"><span class="ch-head">${avatar(r, 38)}<b data-channel="${esc(r.channel_id)}">${esc(r.title || r.channel_id)}${!PUBLIC && r.is_our_channel ? " 🏠" : ""}</b>${PUBLIC || r.is_our_channel ? "" : exBtn(r.channel_id, r.title)}</span>
          <small>${styleBadge(r)}${revTag(r)}</small>
          <small>${r.new_7d_videos}편${r.median_views !== null && r.median_views !== undefined ? ` · 중앙값 ${nf(r.median_views)}` : ""}${r.hits_100k !== null && r.hits_100k !== undefined ? ` · 10만+ ${r.hits_100k}편` : ""}${r.main_work ? ` · 주력 「${esc(r.main_work.title)}」` : ""}${r.safe_ratio_pct !== null ? ` · 안전 ${r.safe_ratio_pct}%` : ""}</small>
          ${r.top_video ? `<small>🥇 <a href="https://www.youtube.com/watch?v=${enc(r.top_video.video_id)}" target="_blank" rel="noopener noreferrer">${esc(r.top_video.title)}</a> ${nf(r.top_video.view_count)}</small>` : ""}</span>
          <span class="v">${nf(r.new_7d_views)}<small>측정 ${esc(ago(r.measured_latest))}</small></span></li>`).join("") : `<div class="empty">최근 7일 업로드 · 측정된 조회수가 아직 없습니다.</div>`)
        + `<p class="hint">${esc(d.ranking_a_note || "")}</p>`;
      $("#rankB").innerHTML = (d.ranking_b_delta_7d || []).length ? d.ranking_b_delta_7d.map((r, i) => `
        <li class="rk"><span class="n">${i + 1}</span><span class="l"><span class="ch-head">${avatar(r, 38)}<b data-channel="${esc(r.channel_id)}">${esc(r.title || r.channel_id)}${r.is_our_channel ? " 🏠" : ""}</b>${r.is_our_channel ? "" : exBtn(r.channel_id, r.title)}</span><small>${styleBadge(r)}${revTag(r)} ${r.flag ? esc(r.flag) : "7일 확정"}${r.mass_delete_suspect ? " · ⚠️ 음수 → 대량 삭제 의심" : ""}</small></span><span class="v">${r.delta_7d >= 0 ? "+" : ""}${nf(r.delta_7d)}<small>${r.collected_days}일 누적</small></span></li>`).join("")
        : `<div class="empty">${esc(d.ranking_b_note || "데이터 없음")}</div>`;
    } catch (e) { $("#rankA").innerHTML = errBox(e); }
  }

  // ───────────────────────── 작품 검색 드롭다운(마인드맵·징검다리 공용) ─────────────────────────
  function attachPicker(input, onPick) {
    const drop = input.parentElement.querySelector(".dropdown");
    let items = [], hl = -1;
    const render = () => {
      drop.innerHTML = items.map((w, i) => `<button type="button" class="${i === hl ? "hl" : ""}" data-i="${i}"><span><b>${esc(w.title)}</b> <small class="nm">${esc(w.year || "")} ${esc(KIND_LABEL[w.kind] || "")}</small></span>${sb(w.safety, w.reason_tag)}</button>`).join("") || `<div class="empty">검색 결과 없음</div>`;
      drop.hidden = false;
    };
    const search = debounce(async () => {
      const q = input.value.trim();
      if (!q) { drop.hidden = true; return; }
      try {
        const d = await api(`/api/works?${new URLSearchParams({ format: S.fmt, q, limit: "10", sort: "views", exclude_sbs: S.noSbs ? "1" : "0" })}`);
        items = d.items; hl = -1; render();
      } catch (e) { drop.innerHTML = errBox(e); drop.hidden = false; }
    }, 200);
    input.addEventListener("input", search);
    input.addEventListener("keydown", (e) => {
      if (drop.hidden) return;
      if (e.key === "ArrowDown") { hl = Math.min(items.length - 1, hl + 1); render(); e.preventDefault(); }
      else if (e.key === "ArrowUp") { hl = Math.max(0, hl - 1); render(); e.preventDefault(); }
      else if (e.key === "Enter" && items[hl >= 0 ? hl : 0]) { e.preventDefault(); pick(items[hl >= 0 ? hl : 0]); }
      else if (e.key === "Escape") drop.hidden = true;
    });
    drop.addEventListener("mousedown", (e) => { const b = e.target.closest("button[data-i]"); if (b) { e.preventDefault(); pick(items[+b.dataset.i]); } });
    input.addEventListener("blur", () => setTimeout(() => (drop.hidden = true), 150));
    function pick(w) { drop.hidden = true; input.value = w.title; onPick(w); }
  }

  // ───────────────────────── ④ 결 마인드맵 ─────────────────────────
  async function loadMindmap(id) {
    if (id) {
      if (S.mm.center !== id) {
        const at = S.mm.trail.findIndex((t) => t.id === id);
        if (at >= 0) S.mm.trail = S.mm.trail.slice(0, at + 1);
      }
      S.mm.center = id;
      history.replaceState(null, "", `#mindmap/${id}`);
    }
    $("#mmSafeOnly").checked = S.mm.safeOnly;
    $("#mmTones").innerHTML = ["ALL", ...TONES].map((t) => `<button type="button" class="pill ${S.mm.tone === t ? "on" : ""}" data-mmtone="${esc(t)}">${t === "ALL" ? "기준 작품 결" : esc(t)}</button>`).join("");
    if (!S.mm.center) {
      $("#mmLeft").innerHTML = ""; $("#mmRight").innerHTML = ""; $("#mmSvg").innerHTML = "";
      $("#mmCenter").innerHTML = `<div class="empty">위 검색창에서 기준 작품을 고르면 양날개 결 지도가 펼쳐집니다.<br>왼쪽 = 같은 결 추천 + 🔴 함정 경고 · 오른쪽 = 배우 구작 파묘</div>`;
      $("#mmTrail").innerHTML = "";
      return;
    }
    $("#mmCenter").innerHTML = skel(1);
    try {
      const d = await api(`/api/mindmap/${enc(S.mm.center)}?${new URLSearchParams({ tone: S.mm.tone, safe_only: S.mm.safeOnly ? "1" : "0", format: S.fmt, exclude_sbs: S.noSbs ? "1" : "0" })}`);
      S.mm.data = d;
      const c = d.center;
      if (!S.mm.trail.length || S.mm.trail[S.mm.trail.length - 1].id !== c.work_id) S.mm.trail.push({ id: c.work_id, title: c.title });
      if (S.mm.trail.length > 12) S.mm.trail = S.mm.trail.slice(-12);
      $("#mmTrail").innerHTML = S.mm.trail.map((t, i) => `${i ? '<span class="sep">›</span>' : ""}<button type="button" class="${t.id === c.work_id ? "cur" : ""}" data-mmgo="${esc(t.id)}">${esc(t.title)}</button>`).join("");
      $("#mmSearch").value = "";
      $("#mmCenter").innerHTML = `
        <div class="hub" id="mmHub"><div class="hub-top">${poster(c, "hp")}<div><div class="row">${sb(c.safety, c.reason_tag)}${platTags(c)}</div>
          <div class="t">${esc(c.title)}</div><div class="sub">${metaLine(c)}</div></div></div>
          <dl class="kv"><dt>배우</dt><dd>${esc((c.actors || []).join(" · ") || "출처 없음")}</dd><dt>다룬 채널</dt><dd>${nf(c.channel_count)}곳 · 최고 ${nf(c.max_views)}</dd><dt>경쟁</dt><dd>${esc(c.competition_badge)}</dd></dl>
          <div class="row"><button type="button" class="mini-btn" data-work="${esc(c.work_id)}">📄 상세</button><button type="button" class="mini-btn" data-jumpch="${esc(c.title)}">📺 다룬 채널 ${nf(c.channel_count)}곳 점프</button></div>
          ${d.note ? `<p class="hint">${esc(d.note)}</p>` : ""}</div>`;
      const node = (w, reason, extra = "") => `<div class="node" data-mmnode="${esc(w.work_id)}" tabindex="0"><div class="node-in">${poster(w, "np")}<div class="node-tx"><div class="t">${esc(w.title)} <small class="nm">${esc(w.year || "")}</small></div><div class="rs">${esc(reason)}</div><div class="row">${sb(w.safety, w.reason_tag)}${extra}<button type="button" class="mini-btn" data-jumpch="${esc(w.title)}">📺 ${nf(w.channel_count)}곳</button></div></div></div></div>`;
      $("#mmLeft").innerHTML = `<h4>🎨 같은 결 추천 (${esc(d.tone_used || "결 미분류")})</h4>`
        + (d.left_same_vibe.map((x) => node(x.work, x.reason)).join("") || `<div class="empty">같은 결 작품 없음</div>`)
        + (d.left_traps.length ? `<h4>🔴 함정 경고</h4>` + d.left_traps.map((t) => `<div class="node trap" data-mmnode="${esc(t.work_id)}" tabindex="0"><div class="t">⚠️ ${esc(t.title)}</div><div class="rs">${esc(t.reason)}</div></div>`).join("") : "");
      $("#mmRight").innerHTML = `<h4>👤 배우 구작 파묘</h4>` + (d.right_actors.map((a) => `<div class="actor" data-actor="${esc(a.actor)}"><div class="h">${esc(a.actor)} <small>${a.role ? "배역 " + esc(a.role) : esc(a.role_note || "")}</small></div>${a.works.map((x) => node(x.work, x.relation)).join("") || '<div class="nm" style="font-size:12.5px">카탈로그에 다른 출연작 출처 없음</div>'}</div>`).join("") || `<div class="empty">배우 출처 없음</div>`);
      requestAnimationFrame(drawCurves);
    } catch (e) { $("#mmCenter").innerHTML = errBox(e); }
  }

  function drawCurves() {
    const stage = $("#mmStage"), svg = $("#mmSvg"), hub = $("#mmHub");
    if (!stage || !hub || S.tab !== "mindmap" || getComputedStyle(svg).display === "none") { if (svg) svg.innerHTML = ""; return; }
    const sr = stage.getBoundingClientRect(), hr = hub.getBoundingClientRect();
    const rel = (r) => ({ l: r.left - sr.left, r: r.right - sr.left, t: r.top - sr.top, b: r.bottom - sr.top, cy: r.top - sr.top + r.height / 2, cx: r.left - sr.left + r.width / 2 });
    const H = rel(hr);
    const side = window.innerWidth <= 1180; // 위아래 배치일 때는 허브 아래에서 출발
    const paths = [];
    const curve = (x1, y1, x2, y2, cls) => {
      const dx = Math.max(40, Math.abs(x2 - x1) * 0.5);
      const sx = x2 < x1 ? -dx : dx;
      paths.push(`<path d="M${x1.toFixed(1)},${y1.toFixed(1)} C${(x1 + sx).toFixed(1)},${y1.toFixed(1)} ${(x2 - sx).toFixed(1)},${y2.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}" ${cls}/>`);
    };
    $$("#mmLeft .node").forEach((n) => {
      const r = rel(n.getBoundingClientRect());
      const trap = n.classList.contains("trap");
      const style = trap ? `fill="none" stroke="#EF4444" stroke-width="1.8" stroke-dasharray="6 5" opacity=".85"` : `fill="none" stroke="#60A5FA" stroke-width="2" opacity=".75"`;
      if (side) curve(H.cx - 20, H.b, r.cx, r.t, style); else curve(H.l, H.cy, r.r, r.cy, style);
    });
    $$("#mmRight .actor").forEach((n) => {
      const r = rel(n.getBoundingClientRect());
      const style = `fill="none" stroke="#A78BFA" stroke-width="2" opacity=".75"`;
      if (side) curve(H.cx + 20, H.b, r.cx, r.t, style); else curve(H.r, H.cy, r.l, r.t + 18, style);
    });
    svg.setAttribute("viewBox", `0 0 ${sr.width.toFixed(0)} ${sr.height.toFixed(0)}`);
    svg.innerHTML = paths.join("");
  }

  // ───────────────────────── ⑤ OTT 레이더 · 징검다리 ─────────────────────────
  async function loadOtt() {
    const ottPills = ["all", "넷플릭스", "디즈니+", "티빙", "웨이브", "애플TV+", "아마존", "쿠팡플레이"];
    $("#ottFilter").innerHTML = ottPills.map((o) => `<button type="button" class="pill ${S.ott.ott === o ? "on" : ""}" data-ott="${esc(o)}">${o === "all" ? "전체 OTT" : esc(o)}</button>`).join("");
    $("#ottRecent").innerHTML = skel(2);
    try {
      const d = await api(`/api/ott-radar?${new URLSearchParams({ ott: S.ott.ott, format: S.fmt, exclude_sbs: S.noSbs ? "1" : "0" })}`);
      const item = (w, right) => `<div class="li click" data-work="${esc(w.work_id)}"><div class="l"><b>${esc(w.title)}</b><small>${esc((w.ott_platforms || []).join("·"))} · ${esc(w.release_date)} · ${esc((w.actors || []).slice(0, 4).join("·") || "배우 출처 없음")}</small>
        <small>${(w.actor_old_works || []).filter((a) => a.count).map((a) => `<button type="button" class="mini-btn" data-mmgo="${esc(w.work_id)}">${esc(a.actor)} 구작 ${a.count}</button>`).join(" ")}</small></div><div class="r">${right}${sb(w.safety, w.reason_tag)}</div></div>`;
      $("#ottRecent").innerHTML = d.upcoming_and_recent.recent.map((w) => item(w, `<span class="tag blue">공개 ${w.days_since}일째</span><span class="tag ${w.vanguard_channels ? "green" : ""}">선발대 ${w.vanguard_channels}곳</span>`)).join("") || `<div class="empty">최근 90일 공개 신작(출처 있는 공개일) 없음</div>`;
      $("#ottUpcoming").innerHTML = d.upcoming_and_recent.upcoming.map((w) => item(w, `<span class="dd ${w.d_day <= 1 ? "d1" : w.d_day <= 7 ? "d7" : w.d_day <= 14 ? "d14" : "dn"}">D-${w.d_day}</span>`)).join("") || `<div class="empty">출처가 확인된 공개 예정작이 아직 없습니다.</div>`;
      $("#ottExpiring").innerHTML = d.expiring_soon.map((x) => `<div class="li click" data-work="${esc(x.work_id)}"><div class="l"><b>${esc(x.title)}</b><small>${esc(x.ott)} · 종료 ${esc(x.end_date)} · ${esc(x.warning)} · 출처 ${esc(x.source)}</small></div><div class="r"><span class="dd ${x.d_day <= 1 ? "d1" : x.d_day <= 7 ? "d7" : x.d_day <= 14 ? "d14" : "dn"}">D-${x.d_day}</span></div></div>`).join("")
        || `<div class="empty">${esc(d.expiring_note)}</div>`;
    } catch (e) { $("#ottRecent").innerHTML = errBox(e); }
  }

  async function runBridge(e) {
    e.preventDefault();
    const out = $("#bridgeOut");
    if (!S.bridge.start || !S.bridge.target) { out.innerHTML = `<div class="err">출발 작품 A 와 목표 신작 B 를 검색해서 골라 주세요.</div>`; return; }
    out.innerHTML = skel(1);
    try {
      const d = await api(`/api/bridge?${new URLSearchParams({ start_work_id: S.bridge.start, target_work_id: S.bridge.target, weeks: $("#brWeeks").value, safe_only: $("#brSafe").checked ? "1" : "0", format: S.fmt, exclude_sbs: S.noSbs ? "1" : "0" })}`);
      const roleName = { start: "출발", keep: "결 유지", pivot: "톤 피벗", warm: "주연 구작 예열", goal: "목표 신작" };
      out.innerHTML = `<div class="br-path">${d.path.map((s) => `
        <div class="br-step"><div class="wk">${s.week === 0 ? "지금" : `${s.week}주차`}</div><span class="role ${s.role === "pivot" ? "pivot" : s.role === "warm" ? "warm" : s.role === "goal" ? "goal" : ""}">${esc(roleName[s.role] || s.role)}</span>
          ${s.work ? `<div class="t" data-work="${esc(s.work.work_id)}" style="cursor:pointer">${esc(s.work.title)}</div><div>${sb(s.work.safety, s.work.reason_tag)}</div><small>${esc(s.why)} · 다룬 채널 ${nf(s.work.channel_count)}곳</small>` : `<small>${esc(s.why)}</small>`}</div>`).join("")}</div>${d.note ? `<p class="hint">${esc(d.note)}</p>` : ""}`;
    } catch (err) { out.innerHTML = errBox(err); }
  }

  // ───────────────────────── ⑥ 삭제·비공개 레이더 ─────────────────────────
  async function loadVanish() {
    $("#rightsBoard").innerHTML = skel(2);
    try {
      const d = await api(`/api/vanish-radar?${new URLSearchParams({ track: "all", format: S.fmt, rights_family: S.ev.family, exclude_sbs: S.noSbs ? "1" : "0" })}`);
      $("#rfAll").hidden = S.ev.family === "all";
      const em = d.emergency || [];
      // 2026-12-21: KR 지역차단은 영상 1건마다가 아니라 방송사·권리사별 1묶음(서버 label) — 배너 도배 차단
      $("#emergencyBar").innerHTML = em.length ? `<div class="emer">🚨 대대적 단속 비상: ${em.map((x) => esc(x.label || (x.kind === "family" ? `${x.key} 삭제 급증(${x.events}건)` : x.kind === "terminated" ? "영드 리뷰 채널 폭파" : `${x.key} KR차단(저작권) ${x.events}건`))).join(" · ")}</div>` : "";
      $("#rightsBoard").innerHTML = (d.by_rights_family || []).map((f) => `
        <button type="button" class="rcard ${S.ev.family === f.family ? "on" : ""} ${/^(tvN|티빙|OCN|CJ ENM)$/.test(f.family) ? "cj" : ""}" data-rffilter="${esc(f.family)}">
          <div class="t">🏢 ${esc(f.family)}</div>
          <div class="nums"><span>삭제·비공개<b>${nf(f.events_30d)}</b></span><span>작품<b>${nf(f.works_count)}</b></span><span>채널<b>${nf(f.channels_count)}</b></span></div>
          <small class="nm">${f.groups.map((g) => `${esc(g.group)} ${g.events}`).join(" · ")}</small>
          <small>${f.works.slice(0, 4).map((w) => `${esc(w.title)}(${w.events})`).join(" · ")}</small>
          <span class="more">채널·작품 자세히 보기 →</span>
        </button>`).join("") || `<div class="empty">최근 30일 재확인된 삭제·비공개가 없습니다(재업로드·오탐 제외).</div>`;
      $("#hotWorks").innerHTML = (d.hot_works || []).map((h, i) => `
        <div class="hot" data-work="${esc(h.work_id)}" tabindex="0">${poster(h, "hp2")}<div class="hot-tx"><b>${i + 1}. ${esc(h.title)}</b> <small class="nm">${esc(h.year || "")} · ${esc(KIND_LABEL[h.kind] || "")}</small>
          <div class="row">${sb(h.safety, h.reason_tag)}<span class="tag rights">🏢 ${esc(h.rights_family)}</span></div>
          <small>24시간 ${nf(h.channels_24h)}채널 · 30일 ${nf(h.channels_count)}채널 · 사건 ${nf(h.events)}건</small></div></div>`).join("")
        || `<div class="empty">최근 30일 삭제가 몰린 작품이 없습니다.</div>`;
      $("#dangerEntries").innerHTML = (d.danger_entries || []).map((x) => `
        <div class="li">${avatar({ title: x.channel_title, avatar_url: x.avatar_url }, 36)}<div class="l"><b>${esc(x.channel_title || x.channel_id)} → ${esc(x.inferred_title || "작품 미상")} <span class="tag rights">🏢 ${esc(x.rights_family)}</span></b>
          <small>${esc({ matched: "작품 확정 매칭", jev: "무태그 제목 판정", "jev+comment": "무태그 판정 + 댓글 교차확인" }[x.method] || x.method)} · 감지 ${esc(kst(x.detected_at))}</small></div>
          <div class="r"><a class="mini-btn" href="${esc(x.channel_link)}" target="_blank" rel="noopener noreferrer">▶ 채널</a><button type="button" class="mini-btn" data-work="${esc(x.work_id)}">📄 작품</button></div></div>`).join("")
        || `<div class="empty">최근 감지된 위험작 신규 진입이 없습니다.</div>`;
      $("#evList").innerHTML = d.events.filter((e) => e.track !== "VIP_OUR_IP" || !PUBLIC).map((e) => `
        <li class="ev ${esc(e.severity)}"><span class="sev"${evTip(e.kind)}>${esc(EVK[e.kind] || e.kind)}</span>
          <div class="l"><b>${e.work_title ? esc(e.work_title) + jevTag(e) : unkTitle(e, "작품 미상")} <span class="tag rights">🏢 ${esc(e.rights_family)}</span> ${e.short_reason_tag ? sb(e.short_reason_tag.startsWith("🟢") ? "safe" : "danger", e.short_reason_tag) : ""}</b>
            <small><a href="${esc(e.channel_link)}" target="_blank" rel="noopener noreferrer">${esc(e.channel_title || e.channel_id || "")}</a>${e.video_title ? " · " + esc(e.video_title) : ""}</small>
            <small>${e.verified_2strike ? "재확인 완료" : `⏳ 재확인 ${esc(kst(e.strike2_due_at))}`}${!PUBLIC && e.track === "VIP_OUR_IP" ? " · 옛 VIP 기록" : ""}</small></div>
          <span class="when">${esc(kst(e.detected_at || e.first_detected_at))}</span></li>`).join("") || `<div class="empty">아직 재확인된 삭제·비공개·KR 차단 사건이 없습니다.</div>`;
    } catch (e) { $("#rightsBoard").innerHTML = errBox(e); }
  }

  // ───────────────────────── 🔧 관리(로컬 8810 전용) ─────────────────────────
  async function loadAdmin() {
    if (PUBLIC) return;
    $("#adminBuild").innerHTML = skel(1);
    try {
      const d = await api("/api/admin/overview");
      const pb = d.public_build;
      const sw = d.public_switches || {};
      $("#adminBuild").innerHTML = `
        <p class="hint">공용 대시보드는 허용 목록 빌더(<code>python3 -m backend.public_view</code>)가 만든 정적 번들입니다 · 개인 운영 데이터(VIP·업로드 장부·보관·수집 큐)는 공용 화면에 나가지 않습니다.</p>
        <div class="kv2">마지막 빌드: ${pb ? `${pb.ok ? "✅" : "⛔"} ${esc(kst(pb.generated_at))} · 작품 ${nf(pb.works)} · 채널 ${nf(pb.channels)} · 영상 ${nf(pb.videos)} · ${nf(Math.round((pb.bytes || 0) / 1024))}KB · 누출 ${nf(pb.hits)}건` : "아직 없음"}</div>
        <div class="act-row">
          <label class="tg"><input type="checkbox" data-adminsw="PUBLIC_INCLUDE_RANKINGS" ${sw.PUBLIC_INCLUDE_RANKINGS ? "checked" : ""}><span>공용판에 조회수 랭킹 표시(약관 위험 · 기본 끔)</span></label>
          <label class="tg"><input type="checkbox" data-adminsw="PUBLIC_INCLUDE_CHIPPA" ${sw.PUBLIC_INCLUDE_CHIPPA ? "checked" : ""}><span>공용판에 치빠 배지 표시(기본 끔)</span></label>
        </div>
        <form class="form" id="adminUrlForm"><label>공용 대시보드 주소(텔레그램 그룹방 링크로 쓰는 유일한 주소)<input type="url" name="u" value="${esc(d.public_dashboard_url)}" placeholder="https://…"></label><button type="submit" class="btn sm">저장</button></form>`;
      const pa = d.public_accounts || { accounts: [], planned: [], logs: [] };
      $("#adminAccounts").innerHTML = `<p class="hint">${esc(pa.note || "")}${pa.initialized ? "" : " · 아직 계정 미생성(초기화: <code>python3 -m backend.public_accounts init --password-stdin</code> — 비밀번호는 해시로만 저장)"}</p>
        <div class="list">${(pa.initialized ? pa.accounts : pa.planned.map((u) => ({ username: u, display: u, planned: true, ips: [], max_ips: pa.max_ips }))).map((a) => `
          <div class="li acct" data-acct="${esc(a.username)}"><div class="l"><b>👤 ${esc(a.display || a.username)} ${a.blocked ? '<span class="tag red">⛔ 차단</span>' : a.planned ? '<span class="tag">생성 대기</span>' : '<span class="tag green">사용 중</span>'}${a.must_change ? ' <span class="tag amber">비번 변경 필요</span>' : ""}</b>
            <small>IP ${nf(a.ips.length)}/${nf(a.max_ips)}${a.ips.length ? " · " + esc(a.ips.map((x) => x.ip).join(", ")) : ""} · 마지막 접속 ${esc(a.last_login_at ? kst(a.last_login_at) : "-")}</small></div>
            <div class="r">${a.planned ? "" : `<button type="button" class="mini-btn ${a.blocked ? "" : "ex"}" data-acctact="${a.blocked ? "unblock" : "block"}" data-user="${esc(a.username)}">${a.blocked ? "↩ 차단 해제" : "⛔ 1클릭 차단"}</button><button type="button" class="mini-btn" data-acctact="reset-ips" data-user="${esc(a.username)}">IP 초기화</button>`}</div></div>`).join("")}</div>
        <details><summary>접속 로그 ${nf((pa.logs || []).length)}건</summary><div class="list">${(pa.logs || []).map((l) => `<div class="li"><div class="l"><b>${esc(l.username)} · ${esc(l.result)}</b><small>${esc(l.ip)} · ${esc(kst(l.at))}</small></div></div>`).join("") || '<div class="empty">접속 기록 없음</div>'}</div></details>`;
      $("#adminStorage").innerHTML = (d.storage_profiles || []).map((p) => `<div class="li"><div class="l"><b>${p.enabled ? "✅" : "⏸️"} ${esc(p.label)}</b><small>${esc(p.remote || "경로 미지정")}${p.note ? " · " + esc(p.note) : ""}</small></div></div>`).join("") || '<div class="empty">프로필 없음</div>';
      $("#adminUploads").innerHTML = (d.our_uploads || []).map((u) => `<div class="li"><div class="l"><b>${esc(u.channel)}</b><small>업로드 ${nf(u.n)} · 공개 ${nf(u.public)} · 예약 ${nf(u.scheduled)} · 마지막 ${esc(kst(u.last, false))}</small></div></div>`).join("") || `<div class="empty">장부 없음</div>`;
      const t = d.telegram || {};
      $("#adminTg").innerHTML = `<p class="hint">${t.configured ? "✅ 텔레그램 연결" : "⚠️ 텔레그램 미설정"} · 야간 무음 ${esc((t.quiet_hours || []).join("~"))} · 정정 대기 ${nf(t.pending_corrections)}건<br>${esc(t.policy || "")}</p>`;
      $("#adminEvents").innerHTML = (d.recent_events || []).map((e) => `<div class="li"><div class="l"><b>${e.work_title ? esc(e.work_title) + jevTag(e) : unkTitle(e, "작품 미상")} · ${esc(e.kind)} · ${esc(e.channel_title || e.channel_id)}</b><small>${esc(e.severity)} · ${esc(kst(e.detected_at || e.first_detected_at))}${e.false_positive ? " · 오탐 처리됨" : ""}${e.telegram_sent ? " · 요약 발송됨" : ""}</small></div><div class="r">${e.false_positive ? "" : `<button type="button" class="mini-btn" data-fp="${esc(e.id)}">오탐 처리</button>`}</div></div>`).join("") || `<div class="empty">사건 없음</div>`;
      const q = d.queue || {}, c = d.chippa || {}, st = d.storage || {};
      $("#adminMisc").innerHTML = `<p class="hint">치빠 확정 ${nf(c.confirmed)} · 의심 ${nf(c.suspect)} · 보관 색인 ${esc(st.entries ?? "미측정")}건(${st.nas_mounted ? "NAS 연결" : "NAS 끊김"}) · 30일 정책 마지막 실행 ${esc(d.retention ? JSON.stringify(d.retention).slice(0, 160) : "아직 없음")}</p>`;
    } catch (e) { $("#adminBuild").innerHTML = errBox(e); }
  }

  // ───────────────────────── 🚫 작품 제외 · 되돌리기 · 관리(6차) ─────────────────────────
  async function setWorkExcluded(id, title, excluded) {
    await api(`/api/works/${enc(id)}/exclude`, { body: { excluded, reason: excluded ? "마스터 제외(🚫)" : "마스터 복원" } });
    S.works.items = S.works.items.filter((w) => w.work_id !== id || !excluded);
    if (excluded) S.works.total = Math.max(0, S.works.total - 1);
    await loadSummary();
    if (S.tab === "works") { if (excluded) renderWorks(); else loadWorks(true); }
  }
  async function excludeWork(id, title) {
    try {
      await setWorkExcluded(id, title, true);
      $$(`[data-work="${CSS.escape(id)}"]`).forEach((el) => { if (el.closest("#worksList")) el.remove(); });
      toastAction(`🚫 「${title}」 제외됨`, "되돌리기", async () => {
        try { await setWorkExcluded(id, title, false); toast(`↩️ 「${title}」 복원`); } catch (err) { toast("⚠️ " + err.message); }
      });
    } catch (err) { toast("⚠️ " + err.message, 4000); }
  }
  async function openExcludedWorks() {
    openModal("🚫 제외 작품 관리", skel(2));
    try {
      const d = await api(`/api/works?${new URLSearchParams({ excluded_only: "1", limit: "200", format: S.fmt })}`);
      setModal("🚫 제외 작품 관리", `<p class="hint">마스터가 제외한 작품 ${nf(d.total)}편 — 목록·안전폴더·권리사 집계·결 마인드맵·징검다리·OTT 레이더에서 빠집니다(재시딩해도 유지).</p>
        <div class="list">${d.items.map((w) => `<div class="li"><div class="l"><b>${esc(w.title)}</b><small>${metaLine(w)} · 🏢 ${esc(w.rights_family)} · 제외 ${esc(kst(w.excluded_at))}</small></div><div class="r">${sb(w.safety, w.reason_tag)}<button type="button" class="mini-btn" data-wrestore="${esc(w.work_id)}" data-title="${esc(w.title)}">↩️ 복원</button></div></div>`).join("")
          || '<div class="empty">제외한 작품이 없습니다. 작품 카드의 「🚫 제외」로 뺄 수 있습니다.</div>'}</div>`);
    } catch (e) { setModal("🚫 제외 작품 관리", errBox(e)); }
  }

  // ───────────────────────── 설정 모달 ─────────────────────────
  async function openSettings() {
    openModal("⚙️ 전용 API 키 · 새 텔레그램 알림 창", skel(2));
    try {
      const s = await api("/api/settings");
      setModal("⚙️ 전용 API 키 · 새 텔레그램 알림 창", `
        <form class="form" id="setForm" autocomplete="off">
          <fieldset class="fs"><legend>🔑 YouTube Data API (전용 키 1개)</legend>
            <p class="hint">상태: ${s.yt_api_key.configured ? `✅ 등록됨(${esc(s.yt_api_key.masked)})` : "⚠️ 미설정 — 지금은 공개 RSS(0 unit)만으로 감시 중"} · 키체인 <span class="path">${esc(s.yt_api_key.keychain)}</span></p>
            <label>새 API 키<input type="password" name="yt_api_key" placeholder="AIza… (이 시스템 전용 Google Cloud 프로젝트 키)" autocomplete="new-password"></label>
            <div class="act-row"><button type="button" class="btn sm" data-act="test-yt">🔎 키 검증(1단위)</button>${s.yt_api_key.configured ? '<button type="button" class="btn sm ghost" data-act="clear-yt">키 지우기</button>' : ""}</div>
            <p class="hint">쿼터 ${nf(s.quota.quota_used)}/${nf(s.quota.quota_limit)} · search ${s.quota.search_used}/${s.quota.search_limit} · ${esc(s.quota.degrade_note)} · 리셋 ${esc(kst(s.quota.quota_reset_kst))}(태평양 자정)</p>
          </fieldset>
          <fieldset class="fs"><legend>📨 씬레이더 전용 「새 텔레그램 알림 창」</legend>
            <p class="hint">상태: ${s.telegram.configured ? `✅ 연결(토큰 ${esc(s.telegram.token_masked)} · chat ${esc(s.telegram.chat_id_masked)})` : "⚠️ 미설정"}</p>
            <div class="row2"><label>봇 토큰<input type="password" name="tg_token" placeholder="123456:ABC…" autocomplete="new-password"></label><label>chat_id<input type="text" name="tg_chat_id" placeholder="예: 123456789 / -100…"></label></div>
            <div class="row2"><label>야간 무음 시작<input type="time" name="quiet_start" value="${esc(s.quiet_start)}"></label><label>야간 무음 끝<input type="time" name="quiet_end" value="${esc(s.quiet_end)}"></label></div>
            <div class="act-row"><button type="button" class="btn sm" data-act="test-tg">📨 테스트 알림 발송</button></div>
            <div class="guide"><b>새 알림 창 만드는 법</b><ol><li>텔레그램에서 <code>@BotFather</code> → <code>/newbot</code> 으로 씬레이더 전용 봇 생성 → 토큰 복사</li><li>그 봇에게 아무 메시지 1번 보내기(그룹이면 봇 초대)</li><li><code>https://api.telegram.org/bot&lt;토큰&gt;/getUpdates</code> 의 <code>chat.id</code> 를 위 칸에 입력</li><li>저장 후 「테스트 알림 발송」</li></ol></div>
          </fieldset>
          <p class="hint">${esc(s.policy)}</p>
          <div class="act-row"><button type="submit" class="btn primary">💾 저장(맥 키체인)</button></div>
          <div id="setOut"></div>
        </form>`);
      $("#setForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const body = {};
        for (const [k, v] of fd.entries()) if (String(v).trim()) body[k] = String(v).trim();
        try { const r = await api("/api/settings", { body }); toast(`💾 저장: ${r.changed.join(", ") || "변경 없음"}`); await loadSummary(); openSettings(); }
        catch (err) { $("#setOut").innerHTML = errBox(err); }
      });
    } catch (e) { setModal("⚙️ 설정", errBox(e)); }
  }

  // ── 권리사 카드 → 삭제·단속 상세 드로어(2026-12-23) ──
  const kindBadges = (bk, cls = "") => ["vanished", "private", "region_blocked_kr", "channel_terminated"]
    .map((k) => `<span class="tag kb ${cls} ${bk[k] ? "hit" : ""}"${evTip(k)}>${esc(EVK[k])} ${nf(bk[k] || 0)}</span>`).join("");
  async function openRights(family) {
    openDrawer(`🏢 ${esc(family)} — 최근 30일 삭제·단속 상세`, skel(4));
    try {
      const d = await api(`/api/vanish-radar/rights/${enc(family)}?${new URLSearchParams({ format: S.fmt, days: "30", exclude_sbs: S.noSbs ? "1" : "0" })}`);
      const s = d.summary;
      const head = `<div class="rd-sum"><span class="tag big">총 ${nf(s.events_30d)}건</span><span class="tag big">채널 ${nf(s.channels_count)}곳</span><span class="tag big">작품 ${nf(s.works_count)}편</span></div>
        <div class="rd-sum">${kindBadges(s.by_kind)}</div>
        ${s.by_kind.region_blocked_kr ? `<p class="hint">💡 KR차단(저작권)은 유튜브 Content ID 저작권 감지로 한국 시청이 막힌 상태입니다.</p>` : ""}
        <button type="button" class="btn sm ghost" data-rdfilter="${esc(family)}">🕒 하단 기록 이 권리사만 필터</button>
        <div class="rd-jump" role="navigation" aria-label="섹션 바로가기"><button type="button" class="pchip" data-rdjump="rdCh">📺 채널 ${nf(d.channels.length)}</button><button type="button" class="pchip" data-rdjump="rdWk">🎬 작품 ${nf(d.works.length)}</button><button type="button" class="pchip" data-rdjump="rdEv">🕒 영상 ${nf(d.events.length)}</button></div>`;
      const chs = d.channels.map((c) => `<div class="li click rd-row" data-channel="${esc(c.channel_id)}">${avatar(c, 36)}<div class="l"><b>${esc(c.title)}</b>
          <small>${kindBadges(c.by_kind, "sm")} · 최고 ${nf(c.max_views)}</small>
          <small>${c.works.slice(0, 3).map((w) => `<span class="tag">${esc(w.title)} ${w.events}</span>`).join(" ")}${c.works.length > 3 ? ` 외 ${c.works.length - 3}편` : ""}</small></div>
          <div class="r"><span class="tag red">${nf(c.events)}건</span><a class="mini-btn" data-ext="1" href="${esc(c.channel_link)}" ${NEWTAB}>▶ 유튜브 ↗</a></div></div>`).join("")
        || `<div class="empty">채널 없음</div>`;
      const wks = d.works.length ? d.works.map((w) => `<div class="li click rd-row" data-work="${esc(w.work_id)}">${poster(w, "hp2")}<div class="l"><b>${esc(w.title)}</b> <small class="nm">${esc(w.year || "")} · ${esc(KIND_LABEL[w.kind] || "")}</small>
          <small>${w.safety ? sb(w.safety, w.reason_tag) : ""} ${nf(w.events)}건 · ${nf(w.channels_count)}개 채널</small><small>${kindBadges(w.by_kind, "sm")}</small></div></div>`).join("")
        : (d.unmatched_events_count ? `<div class="empty">작품 미매칭 사건 ${nf(d.unmatched_events_count)}건 — 위 채널 목록과 아래 영상 제목에서 확인하세요.</div>` : `<div class="empty">작품 없음</div>`);
      const evs = d.events.map((e) => `<li class="ev ${esc(e.severity)}"><span class="sev"${evTip(e.kind)}>${esc(EVK[e.kind] || e.kind)}</span>
          <div class="l"><b>${e.work_id ? `<span class="lnk" data-work="${esc(e.work_id)}">${esc(e.work_title || "작품 미상")}</span>${jevTag(e)}` : unkTitle(e, "작품 미매칭")}</b>
            <small><span class="lnk" data-channel="${esc(e.channel_id)}">${esc(e.channel_title || e.channel_id)}</span> <a data-ext="1" href="${esc(e.channel_link)}" ${NEWTAB} title="채널 유튜브 새 탭">↗</a>${e.video_title ? " · " + esc(e.video_title) : ""}</small>
            <small>당시 조회수 ${nf(e.view_count)}</small></div><span class="when">${esc(kst(e.detected_at))}</span></li>`).join("") || `<div class="empty">영상 기록 없음</div>`;
      setDrawer(`🏢 ${esc(family)} — 최근 30일 삭제·단속 상세`, `${head}
        <h4 class="rd-h" id="rdCh">📺 삭제·단속된 채널 (${nf(d.channels.length)}곳)</h4><div class="list">${chs}</div>
        <h4 class="rd-h" id="rdWk">🎬 삭제·단속된 작품 (${nf(d.works.length)}편)</h4><div class="list">${wks}</div>
        <h4 class="rd-h" id="rdEv">🕒 개별 삭제·비공개·KR차단(저작권) 영상 (${nf(d.events.length)}건)</h4><ol class="timeline">${evs}</ol>`);
    } catch (err) { setDrawer(`🏢 ${esc(family)}`, errBox(err)); }
  }

  // ───────────────────────── 드로어 · 모달 ─────────────────────────
  let lastFocus = null;
  function openDrawer(title, body) {
    lastFocus = document.activeElement;
    $("#scrim").hidden = false;
    const d = $("#drawer");
    d.classList.add("open");
    d.setAttribute("aria-hidden", "false");
    setDrawer(title, body);
    setTimeout(() => $("#drawerClose").focus(), 50);
  }
  function setDrawer(title, body) { $("#drawerTitle").innerHTML = title; $("#drawerBody").innerHTML = body; $("#drawerBody").scrollTop = 0; }
  function closeDrawer() {
    $("#drawer").classList.remove("open");
    $("#drawer").setAttribute("aria-hidden", "true");
    if ($("#modal").hidden) $("#scrim").hidden = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function openModal(title, body) { $("#modal").hidden = false; setModal(title, body); }
  function setModal(title, body) { $("#modalTitle").innerHTML = esc(title); $("#modalBody").innerHTML = body; }
  function closeModal() { $("#modal").hidden = true; $("#modalBody").innerHTML = ""; }
  // (2026-12-21) 내부 임베드 플레이어 모달 폐지 — 영상은 전부 유튜브 새 탭(ytUrl)으로만 연다
  function openYouTube(vid, isShort) { window.open(ytUrl(vid, isShort), "_blank", "noopener,noreferrer"); }

  // ───────────────────────── 이벤트 위임 ─────────────────────────
  const on = (sel, ev, fn) => { const el = $(sel); if (el) el.addEventListener(ev, fn); };
  function bind() {
    if (PUBLIC) $$("[data-admin]").forEach((el) => el.remove());  // 공용 번들은 빌드 때 빠지지만, 남아 있어도 렌더링하지 않는다
    document.body.classList.toggle("public", PUBLIC);
    $$(".tabs button").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
    // v2: 8+1 분류 바 · 2단 세부 · SBS 제외(전체 탭)
    $("#platformBar").addEventListener("click", (e) => {
      const nb = e.target.closest("[data-nosbs]");
      if (nb) { S.noSbs = !S.noSbs; syncSbsUrl(); loadSummary(); TAB_LOAD[S.tab](); return; }
      const b = e.target.closest("[data-plat]"); if (!b) return;
      S.plat.bucket = S.plat.bucket === b.dataset.plat && b.dataset.plat !== "all" ? "all" : b.dataset.plat; S.plat.sub = "all";
      renderPlatformBar();
      if (S.tab !== "works") setTab("works"); else loadWorks(true);
    });
    $("#platformSub").addEventListener("click", (e) => { const b = e.target.closest("[data-psub]"); if (!b) return; S.plat.sub = b.dataset.psub; renderPlatformBar(); loadWorks(true); });
    // 통합 검색
    const onQ = debounce(() => {
      S.q = $("#q").value.trim();
      if (S.tab === "channels") loadChannels();
      else { if (S.tab !== "works") setTab("works"); else loadWorks(true); }
    }, 260);
    $("#q").addEventListener("input", onQ);
    document.addEventListener("keydown", (e) => {
      if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); $("#q").focus(); }
      if (e.key === "Escape") { if (!$("#modal").hidden) closeModal(); else if ($("#drawer").classList.contains("open")) closeDrawer(); }
      if (e.key === "Enter" && document.activeElement && document.activeElement.matches(".wcard,.ccard,.node,.hot,[data-mmnode]")) document.activeElement.click();
    });
    // 작품 탭 컨트롤
    $("#safetySeg").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; S.works.safety = b.dataset.v; S.works.genre = "all"; loadWorks(true); });
    $("#kindSeg").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; S.works.kind = b.dataset.v; loadWorks(true); });
    $("#viewSeg").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; S.works.view = b.dataset.v; localStorage.setItem("sr_view", b.dataset.v); syncWorkControls(); renderWorks(); });
    $("#sortSel").addEventListener("change", (e) => { S.works.sort = e.target.value; loadWorks(true); });
    $("#worksMore").addEventListener("click", () => loadWorks(false));
    $("#folderTree").addEventListener("click", (e) => {
      const t = e.target.closest("[data-tree]");
      if (!t) return;
      if (t.tagName === "SUMMARY") e.preventDefault();
      const [sf, k, g] = t.dataset.tree.split("|");
      Object.assign(S.works, { safety: sf, kind: k, genre: g });
      loadWorks(true);
    });
    $("#toneChips").addEventListener("click", (e) => { const b = e.target.closest("[data-tone]"); if (!b) return; S.works.tone = b.dataset.tone; loadWorks(true); });
    $("#rightsChips").addEventListener("click", (e) => { const b = e.target.closest("[data-rfam]"); if (!b) return; S.works.family = b.dataset.rfam; S.works.group = "all"; loadWorks(true); });
    $("#rightsSub").addEventListener("click", (e) => { const b = e.target.closest("[data-rgrp]"); if (!b) return; S.works.group = b.dataset.rgrp; loadWorks(true); });
    on("#openExcludedWorks", "click", openExcludedWorks);
    $("#activeFilters").addEventListener("click", (e) => {
      const b = e.target.closest("[data-unf]"); if (!b) return;
      const k = b.dataset.unf;
      if (k === "q") { S.q = ""; $("#q").value = ""; }
      else if (k === "plat") { S.plat = { bucket: "all", sub: "all" }; renderPlatformBar(); }
      else if (k === "sbs") { S.noSbs = false; syncSbsUrl(); loadSummary(); }
      else if (k === "family") { S.works.family = "all"; S.works.group = "all"; }
      else S.works[k] = "all";
      loadWorks(true);
    });
    // 채널 탭
    $("#chSafetySeg").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; S.ch.safety = b.dataset.v; loadChannels(); });
    $("#chSort").addEventListener("change", (e) => { S.ch.sort = e.target.value; loadChannels(); });
    on("#chChippa", "change", (e) => { S.ch.chippa = e.target.checked; loadChannels(); });
    on("#chPriority", "change", (e) => { S.ch.priority = e.target.checked; loadChannels(); });
    on("#chTa", "change", (e) => { S.ch.ta = e.target.checked; loadChannels(); });
    $("#chLenSeg").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; S.ch.length = b.dataset.v; loadChannels(); });
    $("#rankLenSeg").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; S.rank.length = b.dataset.v; loadRankings(); });
    $("#rightsBoard").addEventListener("click", (e) => {
      const b = e.target.closest("[data-rffilter]"); if (!b) return;
      S.ev.family = b.dataset.rffilter; loadVanish();   // 하단 기록 필터 동기화
      openRights(b.dataset.rffilter);                    // 2026-12-23 마스터: 삭제된 채널·작품 상세를 바로
    });
    $("#rfAll").addEventListener("click", () => { S.ev.family = "all"; loadVanish(); });
    on("#openAddCh", "click", openAddChannel);
    on("#openExcluded", "click", openExcluded);
    on("#chShowExcluded", "change", (e) => { S.ch.showExcluded = e.target.checked; loadChannels(); });
    // 프로필 사진 로드 실패 → 이니셜 원형
    const posterFail = (im) => {
      let m = {}; try { m = JSON.parse(im.dataset.fb || "{}"); } catch (err) { m = {}; }
      const tmp = document.createElement("span");
      tmp.innerHTML = fallbackPoster({ title: m.t, year: m.y, tone: m.tone }, [...im.classList].filter((c) => c !== "poster").join(" "));
      im.replaceWith(tmp.firstChild);
    };
    document.addEventListener("load", (e) => {
      const im = e.target;
      if (im && im.tagName === "IMG" && im.classList.contains("ytthumb") && im.naturalWidth <= 120) { const b = im.closest(".dsec"); if (b) b.remove(); }
      if (im && im.tagName === "IMG" && im.classList.contains("poster") && im.naturalWidth > 0 && im.naturalWidth <= 120) posterFail(im);
    }, true);
    document.addEventListener("error", (e) => {
      const im = e.target;
      if (im && im.tagName === "IMG" && im.classList.contains("poster")) { posterFail(im); return; }
      if (im && im.tagName === "IMG" && im.classList.contains("ytthumb")) { const b = im.closest(".dsec"); if (b) b.remove(); return; }
      if (im && im.tagName === "IMG" && im.classList.contains("av")) {
        const sp = document.createElement("span");
        sp.className = "av ini"; sp.style.width = im.style.width; sp.style.height = im.style.height; sp.textContent = im.dataset.ini || "?";
        im.replaceWith(sp);
      }
    }, true);
    on("#addChForm", "submit", async (e) => {
      e.preventDefault();
      const v = $("#addChInput").value.trim();
      if (!v) return;
      try {
        const r = await api("/api/channels/add", { body: { url_or_handle: v } });
        if (r.ok === false) { toast("⚠️ " + r.message, 5000); return; }
        toast(r.message || "추가됨", 5000); $("#addChInput").value = ""; loadChannels();
        if (r.channel_id) openChannel(r.channel_id);  // 이미 추적 중이면 그 채널 드로어로 바로 이동
      }
      catch (err) { toast("⚠️ " + err.message, 5000); }
    });
    // 랭킹
    // 마인드맵
    attachPicker($("#mmSearch"), (w) => { S.mm.trail = []; loadMindmap(w.work_id); });
    $("#mmSafeOnly").addEventListener("change", (e) => { S.mm.safeOnly = e.target.checked; loadMindmap(); });
    $("#mmTones").addEventListener("click", (e) => { const b = e.target.closest("[data-mmtone]"); if (!b) return; S.mm.tone = b.dataset.mmtone; loadMindmap(); });
    window.addEventListener("resize", debounce(drawCurves, 120));
    // OTT · 징검다리
    $("#ottFilter").addEventListener("click", (e) => { const b = e.target.closest("[data-ott]"); if (!b) return; S.ott.ott = b.dataset.ott; loadOtt(); });
    attachPicker($("#brStart"), (w) => (S.bridge.start = w.work_id));
    attachPicker($("#brTarget"), (w) => (S.bridge.target = w.work_id));
    $("#bridgeForm").addEventListener("submit", runBridge);
    // 🔧 관리: 공용판 스위치 · 대시보드 주소 · 오탐 처리(로컬 전용)
    document.addEventListener("change", async (e) => {
      const sw = e.target.closest("[data-adminsw]"); if (!sw || PUBLIC) return;
      try { await api("/api/admin/settings", { body: { [sw.dataset.adminsw]: sw.checked } }); toast(`💾 ${sw.dataset.adminsw} = ${sw.checked ? "켬" : "끔"} · 다음 공용 빌드부터 반영`); }
      catch (err) { toast("⚠️ " + err.message); sw.checked = !sw.checked; }
    });
    document.addEventListener("submit", async (e) => {
      if (!e.target.matches("#adminUrlForm")) return;
      e.preventDefault();
      try { await api("/api/admin/settings", { body: { public_dashboard_url: new FormData(e.target).get("u").trim() } }); toast("💾 공용 대시보드 주소 저장"); }
      catch (err) { toast("⚠️ " + err.message, 5000); }
    });
    // 레이더
    on("#openQueue", "click", openQueue);
    on("#checkNow", "click", async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true; btn.textContent = "⏳ 점검 중…(VIP 채널 RSS)";
      try { const r = await api("/api/vanish-radar/check-now", { body: {} }); toast(`⚡ RSS ${r.rss.ok}/${r.rss.polled}채널 · 신규 ${r.rss.new_videos}편 · 1차 감지 ${r.rss.strike1}건 · ${r.note}`, 6000); loadVanish(); loadSummary(); }
      catch (err) { toast("⚠️ " + err.message, 5000); }
      finally { btn.disabled = false; btn.textContent = "⚡ 지금 즉시 생존 점검"; }
    });
    // 드로어·모달·설정
    on("#openSettings", "click", openSettings);
    $("#drawerClose").addEventListener("click", closeDrawer);
    $("#modalClose").addEventListener("click", closeModal);
    $("#scrim").addEventListener("click", () => { closeModal(); closeDrawer(); });
    $("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });

    // 전역 위임: 작품·채널·영상·마인드맵 노드·액션 버튼
    document.addEventListener("click", async (e) => {
      const t = e.target;
      // 유튜브 새 탭 링크(최고조회수 숫자·배지·대표 영상·영상 행): 브라우저 기본 동작(새 탭)만 — 카드·채널 행 드로어가 같이 열리지 않게 여기서 끝낸다
      const ext = t.closest('a[target="_blank"]');
      if (ext) { e.stopPropagation(); return; }
      const act = t.closest("[data-act]");
      if (act && act.tagName !== "SELECT") {
        const a = act.dataset.act, id = act.dataset.id;
        if (a === "retry") { loadSummary(); TAB_LOAD[S.tab](); return; }
        if (a === "vip") { try { const r = await api(`/api/works/${enc(id)}/toggle-vip`, { body: {} }); toast(r.is_vip_watched ? "🛡️ VIP 감시에 추가" : "VIP 감시 해제"); openWork(id); loadSummary(); } catch (err) { toast("⚠️ " + err.message); } return; }
        if (a === "tagless") {
          act.disabled = true; act.textContent = "⏳ 4중 추적 중…";
          try {
            const r = await api(`/api/works/${enc(id)}/scan-tagless`, { body: {} });
            $("#taglessOut").innerHTML = `<div class="guide"><b>🔎 무태그 4중 추적 결과</b><ol>${Object.entries(r.steps).map(([k, v]) => `<li><b>${esc(k)}</b> — ${esc(JSON.stringify(v).slice(0, 400))}</li>`).join("")}</ol></div>`;
          } catch (err) { $("#taglessOut").innerHTML = errBox(err); }
          finally { act.disabled = false; act.textContent = "🔄 지금 다시 탐색"; }
          return;
        }
        if (a === "mm") { closeDrawer(); S.mm.trail = []; S.mm.center = id; setTab("mindmap"); return; }
        if (a === "test-tg") { try { const r = await api("/api/settings/test-telegram", { body: {} }); toast((r.sent ? "✅ " : "⚠️ ") + r.result, 5000); } catch (err) { toast("⚠️ " + err.message, 5000); } return; }
        if (a === "test-yt") { try { const r = await api("/api/settings/test-youtube", { body: {} }); toast((r.ok ? "✅ " : "⚠️ ") + r.result, 5000); } catch (err) { toast("⚠️ " + err.message, 5000); } return; }
        if (a === "clear-yt") { try { await api("/api/settings", { body: { clear_yt_api_key: true } }); toast("키 삭제"); loadSummary(); openSettings(); } catch (err) { toast("⚠️ " + err.message); } return; }
      }
      const ac = t.closest("[data-acctact]");
      if (ac && !PUBLIC) {
        const act = ac.dataset.acctact, u = ac.dataset.user;
        try { await api(`/api/admin/accounts/${enc(u)}/${enc(act)}`, { body: {} }); toast(act === "block" ? `⛔ ${u} 차단` : act === "unblock" ? `↩ ${u} 차단 해제` : `🔄 ${u} IP 초기화`); loadAdmin(); }
        catch (err) { toast("⚠️ " + err.message); }
        return;
      }
      const fp = t.closest("[data-fp]");
      if (fp && !PUBLIC) {
        try { const r = await api(`/api/vanish-events/${enc(fp.dataset.fp)}/false-positive`, { body: {} }); toast(r.correction_queued ? "✏️ 오탐 처리 · 다음 요약에 「정정」 1줄" : "✏️ 오탐 처리(공용방 미발송 사건)"); loadAdmin(); }
        catch (err) { toast("⚠️ " + err.message); }
        return;
      }
      const pr = t.closest("[data-prio]");
      if (pr) {
        e.stopPropagation(); e.preventDefault();
        try {
          const r = await api(`/api/channels/${enc(pr.dataset.prio)}/toggle-priority`, { body: {} });
          toast(r.is_watch_priority ? `⭐ 「${pr.dataset.title}」 관심 감시 시작(업로드 1시간마다 공식 API 확인)` : `☆ 「${pr.dataset.title}」 관심 감시 해제`);
          $$(`[data-prio="${CSS.escape(pr.dataset.prio)}"]`).forEach((b) => { b.classList.toggle("on", r.is_watch_priority); b.setAttribute("aria-pressed", r.is_watch_priority ? "true" : "false"); b.textContent = r.is_watch_priority ? "⭐ 관심 감시 중" : "☆ 관심 감시"; });
        } catch (err) { toast("⚠️ " + err.message); }
        return;
      }
      const wx = t.closest("[data-wexclude]");
      if (wx) { e.stopPropagation(); e.preventDefault(); const inDrawer = !!wx.closest("#drawer"); await excludeWork(wx.dataset.wexclude, wx.dataset.title); if (inDrawer) closeDrawer(); return; }
      const wr = t.closest("[data-wrestore]");
      if (wr) {
        e.stopPropagation(); e.preventDefault();
        try {
          await setWorkExcluded(wr.dataset.wrestore, wr.dataset.title, false);
          toast(`↩️ 「${wr.dataset.title}」 복원`);
          const li = wr.closest("#modalBody .li"); if (li) li.remove();
          if (wr.closest("#drawer")) openWork(wr.dataset.wrestore);
        } catch (err) { toast("⚠️ " + err.message); }
        return;
      }
      const ex = t.closest("[data-exclude]");
      if (ex) {
        e.stopPropagation();
        try {
          await api(`/api/channels/${enc(ex.dataset.exclude)}/classify`, { body: { channel_type: "excluded_manual", reason: "마스터 수동 제외(🚫)" } });
          toast(`🚫 「${ex.dataset.title || ex.dataset.exclude}」 제외 · 수집·노출 중단(제외 채널 관리에서 복원)`, 4000);
          const card = ex.closest(".ccard, .rk, .li"); if (card) card.remove();
          loadSummary();
        } catch (err) { toast("⚠️ " + err.message); }
        return;
      }
      const rs = t.closest("[data-restore]");
      if (rs) {
        e.stopPropagation();
        try {
          await api(`/api/channels/${enc(rs.dataset.restore)}/classify`, { body: { channel_type: "drama_review", reason: "마스터 복원: 영드 리뷰 채널" } });
          toast("↩ 영드 리뷰 채널로 복원"); const row = rs.closest(".ccard, .li"); if (row) row.remove();
        } catch (err) { toast("⚠️ " + err.message); }
        return;
      }
      const dv = t.closest("[data-drive]");
      if (dv) { e.stopPropagation(); await driveQueue(dv.dataset.drive, dv.dataset.min); return; }
      const qd = t.closest("[data-qdel]");
      if (qd) { try { await api("/api/archive-queue/remove", { body: { id: qd.dataset.qdel } }); openQueue(); } catch (err) { toast("⚠️ " + err.message); } return; }
      const qf = t.closest("[data-qf]");
      if (qf) { queueFilter = qf.dataset.qf; openQueue(); return; }
      const cp = t.closest("[data-copy]");
      if (cp) { try { await navigator.clipboard.writeText(cp.dataset.copy); toast("📋 복사됨"); } catch (err) { toast("복사 실패 — 직접 선택해 복사하세요"); } return; }
      const rdj = t.closest("[data-rdjump]");
      if (rdj) { const h = document.getElementById(rdj.dataset.rdjump); if (h) h.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
      const rdf = t.closest("[data-rdfilter]");
      if (rdf) { S.ev.family = rdf.dataset.rdfilter; closeDrawer(); await loadVanish(); $("#evList").scrollIntoView({ behavior: "smooth", block: "start" }); return; }
      const jump = t.closest("[data-jumpch]");
      if (jump) { e.stopPropagation(); S.q = jump.dataset.jumpch; $("#q").value = S.q; S.ch.safety = "all"; setTab("channels"); return; }
      const go = t.closest("[data-mmgo]");
      if (go) { if (S.tab !== "mindmap") { S.mm.trail = []; S.mm.center = go.dataset.mmgo; setTab("mindmap"); } else loadMindmap(go.dataset.mmgo); return; }
      const mmn = t.closest("[data-mmnode]");
      if (mmn) { loadMindmap(mmn.dataset.mmnode); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
      const vid = t.closest("[data-video]");
      if (vid) { e.preventDefault(); openYouTube(vid.dataset.video, vid.dataset.short === "1"); return; }
      const ch = t.closest("[data-channel]");
      if (ch) { openChannel(ch.dataset.channel); return; }
      const wk = t.closest("[data-work]");
      if (wk && !t.closest("a")) { openWork(wk.dataset.work); return; }
    });
    document.addEventListener("change", async (e) => {
      const s = e.target.closest("select[data-act='tone']");
      if (!s) return;
      try { await api(`/api/works/${enc(s.dataset.id)}/set-tone`, { body: { tone: s.value || null } }); toast(`🎨 결 지정: ${s.value || "미분류"} (마스터 지정)`); loadSummary(); }
      catch (err) { toast("⚠️ " + err.message); }
    });
    window.addEventListener("hashchange", fromHash);
  }

  // ───────────────────────── 시작 ─────────────────────────
  function init() {
    bind();
    loadSummary().then(fromHash);
    setInterval(() => { if (!document.hidden) loadSummary(); }, 120000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
