// 📡 공용 씬레이더 v2 어댑터 — 백엔드 없이 /api/* 를 public_data.json(허용 목록 스냅샷)으로 브라우저에서 응답한다.
// · public_view.py 가 만든 배열 형식을 되살린다(개인 운영 데이터는 애초에 들어 있지 않다).
// · 30일 정책(III.E.4.b·d): 측정 시각이 30일 넘은 YouTube 숫자는 「만료」(null)로 가린다 — 배포가 멈춰도 오래된 숫자가 남지 않게.
// · 쓰기 요청(POST)은 하지 않는다(공용 화면에는 쓰기 버튼 자체가 없다).
(() => {
  "use strict";
  const realFetch = window.fetch.bind(window);
  const DAY = 86400000;
  let loading = null;

  const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
  const nospace = (s) => String(s || "").normalize("NFC").replace(/\s+/g, "").toLowerCase();
  const isCho = (q) => { const n = nospace(q); return !!n && [...n].every((c) => CHO.includes(c)); };
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const byKeys = (f) => (a, b) => { const x = f(a), y = f(b); for (let i = 0; i < x.length; i++) { const c = cmp(x[i], y[i]); if (c) return c; } return 0; };
  const uniq = (a) => [...new Set(a || [])];
  const truthy = (v) => v === "1" || v === "true";
  const json = (status, obj) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json; charset=utf-8" } });
  const ok = (o) => json(200, { ok: true, ...o });
  const nf404 = (m) => json(404, { ok: false, error: m });
  const RISK = (s) => s !== "safe";
  const KIND_KO = { drama: "드라마", movie: "영화" };

  function prep(d) {
    const now = Date.now();
    const fresh = (iso) => !!iso && now - Date.parse(iso) <= (d.meta.expire_after_days || 30) * DAY;
    d.now = now;
    d.works.forEach((w, i) => {
      w._i = i;
      w.safety = w.shorts_safety;
      w.reason_tag = w.short_reason_tag;
      w.genres = w.genres || []; w.actors = w.actors || []; w.character_names = w.character_names || []; w.ott_platforms = w.ott_platforms || [];
      w.platform_buckets = w.platform_buckets || []; w.platform_sub = w.platform_sub || []; w.aliases = w.aliases || [];
      w.is_sbs = !!w.is_sbs;
      w.storage = null;
      w.ch = new Map(); w.vids = []; w.ev = [];
    });
    d.channels.forEach((c, i) => {
      c._i = i;
      if (!fresh(c.subscriber_measured_at)) { c.subscriber_count = null; c.subscriber_expired = !!c.subscriber_measured_at; }
      c.wk = new Map(); c.vids = [];
      c.channel_url = `https://www.youtube.com/channel/${c.channel_id}`;
    });
    for (const [wi, ci, n, mx, last, gone, m, tv, tsh, tvv] of d.pairs) {
      // tv = 이 채널이 올린 이 작품의 살아 있는 최고조회수 영상 ID(새 탭 바로가기) · tvv 는 고르기용(표시는 측정 30일 안만)
      const p = { n, mx: fresh(m) ? mx : null, last, gone, m, tv: tv || null, tsh: tsh === null || tsh === undefined ? null : !!tsh, tvv: tvv ?? null };
      d.works[wi].ch.set(ci, p); d.channels[ci].wk.set(wi, p);
    }
    d.videos = d.videos.map(([vid, ci, wi, title, pub, dur, sh, views, m, st]) => {
      const c = d.channels[ci];
      const v = { video_id: vid, channel_id: c.channel_id, channel_title: c.title, work_id: d.works[wi].work_id, title, published_at: pub,
        published_approx: false, duration_sec: dur, is_short: sh === null ? null : !!sh, view_count: fresh(m) ? views : null,
        view_measured_at: m, view_expired: !!m && !fresh(m), status: st, is_ours: false, match_status: "confirmed", match_method: "확정 매칭",
        length_band: dur == null ? null : dur < 60 ? "short_lt60" : dur <= 180 ? "midform" : "long_gt180",
        duration_label: dur == null ? null : `${Math.floor(dur / 60)}:${String(dur % 60).padStart(2, "0")}` };
      d.works[wi].vids.push(v); c.vids.push(v);
      return v;
    });
    const fam = (w) => (w ? w.rights_family || "미확인" : "미확인");
    d.events = d.vanish.events.map(([id, kind, wi, ci, at, views, vid, vt]) => {
      const w = wi === null || wi === undefined ? null : d.works[wi];
      const c = d.channels[ci];
      const e = { id, kind, work_id: w ? w.work_id : null, work_title: w ? w.title : null, rights_family: fam(w), rights_group: w ? w.rights_group || "미확인" : "미확인",
        short_reason_tag: w ? w.short_reason_tag : null, channel_id: c.channel_id, channel_title: c.title, detected_at: at, video_id: vid,
        video_title: fresh(at) ? vt : null, view_count: fresh(at) ? views : null, verified_2strike: true, severity: "확정", track: "GENERAL",
        channel_link: c.handle ? `https://youtube.com/${c.handle.startsWith("@") ? c.handle : "@" + c.handle}` : c.channel_url, _sbs: w ? w.is_sbs : false };
      if (w) w.ev.push(e);
      return e;
    });
    d.danger = d.vanish.danger_entries.map(([ci, wi, rf, at, method]) => {
      const c = d.channels[ci], w = d.works[wi];
      return { channel_id: c.channel_id, channel_title: c.title, avatar_url: c.avatar_url, work_id: w.work_id, inferred_title: w.title, rights_family: rf,
        detected_at: at, method, evidence: null, telegram_sent: false, channel_link: c.channel_url, _sbs: w.is_sbs };
    });
    const d14 = now - 14 * DAY, d30 = now - 30 * DAY;
    for (const w of d.works) {
      let vc = 0, mx = null, r14 = 0;
      for (const p of w.ch.values()) { vc += p.n; if (p.mx !== null && (mx === null || p.mx > mx)) mx = p.mx; if (p.last && Date.parse(p.last) >= d14) r14++; }
      w.channel_count = w.ch.size; w.video_count = vc; w.max_views = mx; w.recent_14d_channels = r14;
      const top = [...w.ch.values()].filter((p) => p.tv).sort(byKeys((p) => [-p.tvv, p.tv]))[0];  // 본진 api.work_stats 와 같은 규칙(조회수↓ · video_id↑)
      w.top_video_id = top ? top.tv : null; w.top_video_is_short = top ? top.tsh : null; w.top_video_views = top && fresh(top.m) ? top.tvv : null;
      w.vanish_30d_count = w.ev.filter((e) => Date.parse(e.detected_at || 0) >= d30).length;
      w.competition_badge = !vc ? "🆕 미개척(수집 영상 0)" : r14 >= 4 ? "⚔️ 신작 현역" : r14 >= 1 ? "🟠 경쟁 보통" : "💤 심정지(14일 신규 0)";
    }
    const d7 = now - 7 * DAY;
    for (const c of d.channels) {
      const ws = [...c.wk.keys()].map((i) => d.works[i]);
      c.total_work_count = ws.length;
      c.safe_work_count = ws.filter((w) => w.shorts_safety === "safe").length;
      c.danger_work_count = ws.length - c.safe_work_count; c.caution_work_count = 0; c.unverified_work_count = 0;
      c.safe_ratio_pct = ws.length ? Math.round((100 * c.safe_work_count) / ws.length) : null;
      c.top_works_preview = [...c.wk.entries()].sort(byKeys(([, p]) => [-(p.mx ?? -1)])).slice(0, 4).map(([i]) => ({ work_id: d.works[i].work_id, title: d.works[i].title, safety: d.works[i].shorts_safety }));
      c.n7 = c.vids.filter((v) => v.published_at && Date.parse(v.published_at) >= d7).length;
      c._wt = ws.map((w) => w.title);
    }
    d.W = new Map(d.works.map((w) => [w.work_id, w]));
    d.C = new Map(d.channels.map((c) => [c.channel_id, c]));
    return d;
  }
  const load = () => loading || (loading = realFetch(new URL("public_data.json", document.baseURI).href, { cache: "no-cache" })
    .then((r) => { if (!r.ok) throw new Error(`공용 데이터 로딩 실패(HTTP ${r.status})`); return r.json(); }).then(prep));

  const BRIEF = ["sources", "aliases", "ch", "vids", "ev", "_s", "_c", "_i"];
  const brief = (w) => { const r = {}; for (const k in w) if (!BRIEF.includes(k)) r[k] = w[k]; return r; };
  const full = (w) => { const r = brief(w); r.sources = w.sources || []; r.aliases = w.aliases; r.rule_detail = []; r.companies = {}; return r; };
  const noSbs = (q) => truthy(q.get("exclude_sbs"));
  const visibleWorks = (d, q) => (noSbs(q) ? d.works.filter((w) => !w.is_sbs) : d.works);

  // ── 요약 ──
  function summary(d, q) {
    const ws = visibleWorks(d, q);
    const cnt = { safe: 0, risk: 0, unverified: 0 };
    const tree = { safe: { drama: {}, movie: {} }, danger: { drama: {}, movie: {} } };
    for (const w of ws) {
      const s = w.shorts_safety === "safe" ? "safe" : "danger";
      if (w.shorts_safety === "safe") cnt.safe++; else cnt.risk++;
      if (w.shorts_safety === "unverified") cnt.unverified++;
      const t = w.tone || "미분류";
      tree[s][w.kind][t] = (tree[s][w.kind][t] || 0) + 1;
    }
    const TONES = ["밝음·코미디", "로맨스·멜로", "감동·휴먼·가족", "사극", "케이퍼·사이다", "액션·범죄", "스릴러·미스터리·공포", "미분류"];
    const ft = {};
    for (const s of ["safe", "danger"]) { ft[s] = {}; for (const k of ["drama", "movie"]) ft[s][k] = TONES.filter((t) => tree[s][k][t]).map((t) => ({ genre: t, count: tree[s][k][t] })); }
    const order = d.meta.platform_order, subOrd = d.meta.platform_sub_order || {};
    const bars = order.map((b) => {
      const subs = {};
      let n = 0;
      for (const w of ws) {
        if (w.platform_buckets.includes(b)) n++;
        for (const s of w.platform_sub) { const i = s.indexOf("/"); const bb = s.slice(0, i), ss = s.slice(i + 1); if (bb === b) subs[ss] = (subs[ss] || 0) + 1; }  // 세부 이름에 「/」가 있을 수 있다(디즈니/폭스 영화) → 첫 「/」만
      }
      const so = subOrd[b] || [];
      return { bucket: b, count: n, subs: Object.entries(subs).sort((x, y) => ((so.indexOf(x[0]) + 1 || 99) - (so.indexOf(y[0]) + 1 || 99)) || y[1] - x[1]).map(([sub, count]) => ({ sub, count })) };
    });
    const fams = {};
    for (const w of ws) { const f = w.rights_family || "미확인"; (fams[f] = fams[f] || { family: f, count: 0, groups: {} }).count++; fams[f].groups[w.rights_group || "미확인"] = (fams[f].groups[w.rights_group || "미확인"] || 0) + 1; }
    return {
      format: "shorts",
      counts: { total_works: ws.length, safe_works: cnt.safe, caution_works: 0, danger_works: cnt.risk - cnt.unverified, unverified_works: cnt.unverified,
        risk_works: cnt.risk, tracked_channels: d.channels.length, vanish_30d: d.events.length, excluded_works: 0 },
      folder_tree: ft, platform_bars: bars, platform_total: ws.length, sbs_works: d.works.filter((w) => w.is_sbs).length, exclude_sbs: noSbs(q),
      rights_families: Object.values(fams).sort((a, b) => b.count - a.count).map((f) => ({ family: f.family, count: f.count, groups: Object.entries(f.groups).map(([group, count]) => ({ group, count })) })),
      tones: TONES.slice(0, 7),
      system_health: { public_mode: true, generated_at: d.meta.generated_at, source_label: d.meta.source_label, expire_after_days: d.meta.expire_after_days, switches: d.meta.switches },
    };
  }

  // ── 작품 ──
  function matchQ(w, q) {
    if (!q) return true;
    if (isCho(q)) return (w._c || "").includes(nospace(q));
    return (w._s || "").includes(nospace(q)) || nospace(w.basis).includes(nospace(q));
  }
  function works(d, q) {
    const safety = q.get("safety") || "all", kind = q.get("kind") || "all", genre = q.get("genre") || "all", tone = q.get("tone") || "all";
    const plat = q.get("platform") || "all", psub = q.get("platform_sub") || "all", text = (q.get("q") || "").trim(), sort = q.get("sort") || "recent";
    const offset = Math.max(0, parseInt(q.get("offset") || "0", 10) || 0), limit = Math.min(200, Math.max(1, parseInt(q.get("limit") || "60", 10) || 60));
    let items = visibleWorks(d, q).filter((w) => {
      if (safety === "risk" ? !RISK(w.shorts_safety) : safety !== "all" && w.shorts_safety !== safety) return false;
      if (kind !== "all" && w.kind !== kind) return false;
      if (genre !== "all" && genre !== (w.tone || "미분류") && !w.genres.includes(genre)) return false;
      if (tone !== "all" && (w.tone || "미분류") !== tone) return false;
      if (plat !== "all" && !w.platform_buckets.includes(plat)) return false;
      if (psub !== "all" && !w.platform_sub.includes(`${plat}/${psub}`)) return false;
      return matchQ(w, text);
    });
    const so = {
      recent: byKeys((w) => [-(w.video_count || 0), w.title]),
      views: byKeys((w) => [-(w.max_views ?? -1), w.title]),
      flatline: byKeys((w) => [-(w.video_count ? 1 : 0), w.recent_14d_channels || 0, -(w.max_views || 0), w.title]),
      year: byKeys((w) => [-(w.year || 0), w.title]),
    };
    items = items.slice().sort(so[sort] || so.recent);
    return { format: "shorts", total: items.length, offset, limit, items: items.slice(offset, offset + limit).map(brief) };
  }
  function featured(w) {
    // 대표 영상: 살아 있는(alive) 확정 영상 중 측정 조회수 최고 1편 — 썸네일은 i.ytimg 16:9(포스터 칸 아님)
    const v = (w.top_video_id && w.vids.find((x) => x.video_id === w.top_video_id)) || w.vids.filter((x) => x.status === "alive").sort(byKeys((x) => [-(x.view_count ?? -1)]))[0];
    return v ? { video_id: v.video_id, title: v.title, channel_title: v.channel_title, view_count: v.view_count, view_measured_at: v.view_measured_at, is_short: v.is_short } : null;
  }
  function workDetail(d, id) {
    const w = d.W.get(id);
    if (!w) return null;
    const chs = [...w.ch.entries()].sort(byKeys(([, p]) => [-(p.mx ?? -1)])).map(([ci, p]) => {
      const c = d.channels[ci];
      return { channel_id: c.channel_id, title: c.title, handle: c.handle, subscriber_count: c.subscriber_count, avatar_url: c.avatar_url,
        work_video_count: p.n, work_total_views: null, work_max_views: p.mx, last_uploaded_at: p.last, vanished_count: p.gone, is_our_channel: false, is_official: false,
        top_video_id: p.tv, top_video_is_short: p.tsh };
    });
    const vids = w.vids.slice().sort(byKeys((v) => [-(v.view_count ?? -1)]));
    return { work: full(w), channels: chs, videos: vids, hold_count: 0, related_terms: [], vanish_events: w.ev.slice(0, 30), featured_video: featured(w),
      note: "공용판: 작품·채널 쌍마다 대표 영상만 담았습니다 · 조회수는 측정 시각 기준" };
  }

  // ── 채널 ──
  function channels(d, q) {
    const safety = q.get("safety") || "all", text = (q.get("q") || "").trim(), sort = q.get("sort") || "recent_uploads", length = q.get("length") || "all";
    let items = d.channels.filter((c) => {
      if (safety === "safe" && !(c.safe_work_count && c.safe_work_count * 2 >= c.total_work_count)) return false;
      if (safety === "danger" && !c.danger_work_count) return false;
      if (length !== "all" && (c.length_style || "unknown") !== length) return false;
      if (text) { const qn = nospace(text); if (!nospace(c.title).includes(qn) && !nospace(c.handle).includes(qn) && !c._wt.some((t) => nospace(t).includes(qn))) return false; }
      return true;
    });
    const key = { works_count: (c) => -c.total_work_count, midform_pct: (c) => -(c.midform_pct ?? -1), avg_duration: (c) => -(c.avg_duration_sec ?? -1) }[sort] || ((c) => -c.n7);
    items = items.slice().sort(byKeys((c) => [key(c), -c.total_work_count, c.title || ""]));
    const lim = Math.min(300, parseInt(q.get("limit") || "150", 10) || 150);
    return { format: "shorts", total: items.length, excluded_count: 0, items: items.slice(0, lim).map((c) => { const r = { ...c }; delete r.wk; delete r.vids; delete r._wt; return r; }) };
  }
  function channelDetail(d, cid, q) {
    const c = d.C.get(cid);
    if (!c) return null;
    const ws = [...c.wk.entries()].map(([i, p]) => [d.works[i], p]).filter(([w]) => !(noSbs(q) && w.is_sbs)).sort(byKeys(([, p]) => [-(p.mx ?? -1)]))
      .map(([w, p]) => ({ work_id: w.work_id, title: w.title, kind: w.kind, year: w.year, safety: w.shorts_safety, short_reason_tag: w.short_reason_tag,
        video_count: p.n, max_views: p.mx, total_views: null, last_uploaded_at: p.last, poster_url: w.poster_url }));
    const r = { ...c }; delete r.wk; delete r.vids; delete r._wt;
    return { channel: r, works: ws, videos: c.vids.slice().sort(byKeys((v) => [-(Date.parse(v.published_at || "") || 0)])).slice(0, 60), name_history: [],
      note: "이 채널에서 확정 매칭된 작품 전수 · 공용판은 작품별 대표 영상만" };
  }

  // ── 주간 동향(랭킹은 스위치) ──
  function rankings(d) {
    const a = d.activity || { mode: "activity", items: [] };
    if (a.mode === "rankings") {
      return { kind: "shorts", mode: "rankings", ranking_a_new_7d: a.items.map(([ci, n, wis, views, m]) => { const c = d.channels[ci]; return { channel_id: c.channel_id, title: c.title, avatar_url: c.avatar_url,
        new_7d_videos: n, new_7d_views: views, median_views: null, hits_100k: null, main_work: wis.length ? { title: d.works[wis[0]].title } : null, safe_ratio_pct: c.safe_ratio_pct,
        measured_latest: m, length_style: c.length_style, midform_pct: c.midform_pct, short_lt60_pct: c.short_lt60_pct, avg_duration_sec: c.avg_duration_sec }; }),
        ranking_a_note: "최근 7일 업로드 · 측정 조회수 합(측정 시각 기준)", ranking_b_delta_7d: [], ranking_b_note: "공용판은 순증 랭킹을 싣지 않습니다" };
    }
    return { kind: "shorts", mode: "activity", activity: a.items.map(([ci, n, wis]) => { const c = d.channels[ci]; return { channel_id: c.channel_id, title: c.title, handle: c.handle,
      avatar_url: c.avatar_url, new_7d_videos: n, works: wis.map((i) => ({ work_id: d.works[i].work_id, title: d.works[i].title, safety: d.works[i].shorts_safety })),
      length_style: c.length_style, midform_pct: c.midform_pct, short_lt60_pct: c.short_lt60_pct, avg_duration_sec: c.avg_duration_sec }; }),
      note: "최근 7일 업로드가 활발한 영드 리뷰 채널(업로드 편수·다룬 작품 기준 · 조회수 순위는 공용판에 싣지 않습니다)" };
  }

  // ── 결 마인드맵 · 징검다리 ──
  const inter = (a, setB) => uniq(a).filter((x) => setB.has(x)).sort();
  function mindmap(d, id, q) {
    const c = d.W.get(id);
    if (!c) return null;
    const pool = visibleWorks(d, q);
    const safeOnly = truthy(q.get("safe_only")), toneF = q.get("tone") || "ALL";
    const ctone = c.tone, cgen = new Set(c.genres), cact = new Set(c.actors);
    const want = toneF === "ALL" || !toneF ? ctone : toneF;
    const same = [], traps = [];
    for (const w of pool) {
      if (w.work_id === id) continue;
      if (want && w.tone === want) {
        if (safeOnly && w.shorts_safety !== "safe") { if (traps.length < 12) traps.push({ work_id: w.work_id, title: w.title, safety: w.shorts_safety, reason: `같은 ${want} 결이지만 ${w.short_reason_tag} — 안전 아님` }); continue; }
        const score = inter(w.genres, cgen).length * 3 + (w.kind === c.kind ? 2 : 0) + Math.min(5, w.channel_count) + (w.shorts_safety === "safe" ? 3 : 0) + (Math.abs((w.year || 0) - (c.year || 0)) <= 5 ? 2 : 0);
        same.push([score, w]);
      }
      const shared = inter(w.actors, cact);
      if (shared.length && ctone && w.tone && w.tone !== ctone) traps.push({ work_id: w.work_id, title: w.title, safety: w.shorts_safety, reason: `같은 배우(${shared.join(", ").slice(0, 20)})지만 결 불일치(${w.tone}) — 시청자 이탈 주의` });
    }
    same.sort((a, b) => b[0] - a[0]);
    const left = same.slice(0, 8).map(([, w]) => { const g = inter(w.genres, cgen); return { work: brief(w), reason: `같은 ${want} 결` + (g.length ? ` + 장르 겹침(${g.join(", ").slice(0, 24)})` : ""), channel_count: w.channel_count }; });
    for (const [, w] of same.slice(8, 40)) { if (traps.length >= 8) break; if (w.shorts_safety !== "safe" && !safeOnly) traps.push({ work_id: w.work_id, title: w.title, safety: w.shorts_safety, reason: `결은 같지만 ${w.short_reason_tag} 금지 배급` }); }
    const right = c.actors.slice(0, 6).map((a, i) => {
      const role = i < c.character_names.length && c.character_names.length === c.actors.length ? c.character_names[i] : null;
      const lst = pool.filter((w) => w.work_id !== id && w.actors.includes(a) && (!safeOnly || w.shorts_safety === "safe")).sort(byKeys((w) => [-(w.max_views || 0), -(w.year || 0)]));
      return { actor: a, role, role_note: role ? null : "배역 대응 출처 없음", works: lst.slice(0, 5).map((w) => ({ work: brief(w), relation: (w.year || 9999) < (c.year || 0) ? "구작 파묘" : "출연작" })) };
    });
    return { center: brief(c), left_same_vibe: left, left_traps: traps.slice(0, 10), right_actors: right, bridge_presets: [], tone_used: want ?? null,
      note: ctone ? null : "기준 작품의 결(장르)이 출처에 없어 같은 결 추천을 만들 수 없습니다." };
  }
  function bridge(d, q) {
    const a = d.W.get(q.get("start_work_id") || ""), b = d.W.get(q.get("target_work_id") || "");
    if (!a || !b) return null;
    let weeks = parseInt(q.get("weeks") || "3", 10); weeks = Number.isNaN(weeks) ? 3 : Math.max(2, Math.min(8, weeks));
    const sv = q.get("safe_only"), safeOnly = sv === null || truthy(sv);
    const pool = visibleWorks(d, q).filter((w) => w.work_id !== a.work_id && w.work_id !== b.work_id && (w.shorts_safety === "safe" || !safeOnly));
    const used = new Set();
    const best = (cands, why) => { const c = cands.filter((w) => !used.has(w.work_id)).sort(byKeys((w) => [-(w.channel_count || 0), -(w.max_views || 0)])); if (!c.length) return null; used.add(c[0].work_id); return [c[0], why]; };
    const nMid = weeks - 1, bAct = new Set(b.actors);
    const plan = [];
    if (nMid >= 1) plan.push(["keep", a.tone]);
    for (let i = 0; i < Math.max(0, nMid - 2); i++) plan.push(["pivot", b.tone]);
    if (nMid >= 2) plan.push(["warm", null]);
    const steps = plan.map(([role, tone]) => {
      let r = null;
      if (role === "warm") { r = best(pool.filter((w) => w.actors.some((x) => bAct.has(x))), `신작 B 주연(${[...bAct].sort().join(", ").slice(0, 20)}) 구작 예열`); if (!r) r = best(pool.filter((w) => b.tone && w.tone === b.tone), "B 주연 구작 출처 없음 → B 결 작품으로 대체"); }
      else if (role === "keep") r = tone ? best(pool.filter((w) => w.tone === tone), `A 결(${tone}) 유지`) : null;
      else r = tone ? best(pool.filter((w) => w.tone === tone), `B 결(${tone})로 톤 피벗`) : null;
      return r ? { role, work: brief(r[0]), why: r[1] } : { role, work: null, why: "조건에 맞는 출처 있는 작품 없음(결 미분류 또는 안전작 부족)" };
    });
    const path = [{ week: 0, role: "start", work: brief(a), why: "출발 · 작품 A" }, ...steps.map((s, i) => ({ week: i + 1, ...s })), { week: steps.length + 1, role: "goal", work: brief(b), why: "목표 · 신작 B" }];
    return { weeks, safe_only: safeOnly, path, note: a.tone && b.tone ? null : "A 또는 B 의 결이 미분류라 일부 칸을 채우지 못할 수 있습니다" };
  }

  // ── OTT 신작 ──
  function ott(d, q) {
    const o = q.get("ott") || "all";
    const recent = [], upcoming = [];
    const actIdx = new Map();
    for (const w of d.works) for (const a of w.actors) actIdx.set(a, (actIdx.get(a) || 0) + 1);
    for (const i of d.ott_recent || []) {
      const w = d.works[i];
      if (noSbs(q) && w.is_sbs) continue;
      if (!w.ott_platforms.length || (o !== "all" && !w.ott_platforms.includes(o))) continue;
      const diff = Math.floor((d.now - Date.parse(w.release_date + "T00:00:00+09:00")) / DAY);
      const obj = { ...brief(w), vanguard_channels: w.channel_count, actor_old_works: w.actors.slice(0, 5).map((a) => ({ actor: a, count: (actIdx.get(a) || 1) - 1 })) };
      if (diff >= 0 && diff <= 90) recent.push({ ...obj, days_since: diff + 1 });
      else if (diff < 0 && diff >= -120) upcoming.push({ ...obj, d_day: -diff });
    }
    recent.sort((a, b) => a.days_since - b.days_since); upcoming.sort((a, b) => a.d_day - b.d_day);
    return { upcoming_and_recent: { recent: recent.slice(0, 60), upcoming: upcoming.slice(0, 60) }, expiring_soon: [],
      expiring_note: "확인된 공개 종료 일정 0건 — 공식 출처가 있는 일정만 표시합니다(추정 금지)." };
  }

  // ── 삭제·단속 레이더 ──
  function vanish(d, q) {
    const fam = q.get("rights_family") || "all";
    const evAll = d.events.filter((e) => !(noSbs(q) && e._sbs));
    const ev = fam === "all" ? evAll : evAll.filter((e) => e.rights_family === fam);
    const famAgg = {};
    for (const e of evAll) {
      const f = (famAgg[e.rights_family] = famAgg[e.rights_family] || { family: e.rights_family, events_30d: 0, works: {}, channels: new Set(), groups: {} });
      f.events_30d++; f.channels.add(e.channel_id); f.groups[e.rights_group] = (f.groups[e.rights_group] || 0) + 1;
      if (e.work_id) (f.works[e.work_id] = f.works[e.work_id] || { work_id: e.work_id, title: e.work_title, events: 0 }).events++;
    }
    const byFam = Object.values(famAgg).sort((a, b) => b.events_30d - a.events_30d).map((f) => ({ family: f.family, events_30d: f.events_30d, works_count: Object.keys(f.works).length,
      channels_count: f.channels.size, groups: Object.entries(f.groups).sort((a, b) => b[1] - a[1]).map(([group, events]) => ({ group, events })),
      works: Object.values(f.works).sort((a, b) => b.events - a.events).slice(0, 8) }));
    const d1 = d.now - DAY, hot = {};
    for (const e of evAll) {
      if (!e.work_id) continue;
      const w = d.W.get(e.work_id);
      const h = (hot[e.work_id] = hot[e.work_id] || { work_id: w.work_id, title: w.title, year: w.year, kind: w.kind, rights_family: e.rights_family, rights_group: e.rights_group,
        safety: w.shorts_safety, reason_tag: w.short_reason_tag, poster_url: w.poster_url, events: 0, ch: new Set(), ch24: new Set(), last: "" });
      h.events++; h.ch.add(e.channel_id); if (Date.parse(e.detected_at || 0) >= d1) h.ch24.add(e.channel_id); if ((e.detected_at || "") > h.last) h.last = e.detected_at;
    }
    const hotWorks = Object.values(hot).map((h) => { const r = { ...h, channels_count: h.ch.size, channels_24h: h.ch24.size }; delete r.ch; delete r.ch24; return r; })
      .sort(byKeys((h) => [-h.channels_24h, -h.channels_count, -h.events, h.title])).slice(0, 12);
    return { events: ev.slice(0, 200), rights_family: fam, by_rights_family: byFam, hot_works: hotWorks, emergency: [],
      danger_entries: d.danger.filter((x) => !(noSbs(q) && x._sbs)).slice(0, 40),
      watch_mode: "공용판 스냅샷(재확인 2-Strike 통과 사건만)", telegram_configured: false, quiet_hours: ["00:30", "08:00"],
      digest: { slots_kst: [8, 11, 14, 17, 20, 23], pending: 0 }, vip_watched_works: [] };
  }

  // 2026-12-23 권리사 카드 → 상세 드로어(본진 api.rights_detail 과 같은 스키마 · 카드와 같은 evAll 기준 → 숫자 1:1)
  const RK = ["vanished", "private", "region_blocked_kr", "channel_terminated"];
  const zeroK = () => Object.fromEntries(RK.map((k) => [k, 0]));
  function rightsDetail(d, family, q) {
    const evAll = d.events.filter((e) => !(noSbs(q) && e._sbs));
    const rows = evAll.filter((e) => e.rights_family === family)
      .sort((a, b) => ((b.detected_at || "") < (a.detected_at || "") ? -1 : (b.detected_at || "") > (a.detected_at || "") ? 1 : b.id - a.id));
    const chs = new Map(), wks = new Map(), byKind = zeroK();
    for (const e of rows) {
      const k = RK.includes(e.kind) ? e.kind : null;
      if (k) byKind[k]++;
      const cc = d.channels.find((x) => x.channel_id === e.channel_id) || {};
      let c = chs.get(e.channel_id);
      if (!c) { c = { channel_id: e.channel_id, title: cc.title || e.channel_title || e.channel_id, handle: cc.handle || null, avatar_url: cc.avatar_url || null,
        channel_link: e.channel_link, events: 0, by_kind: zeroK(), max_views: null, _w: new Map(), last_detected_at: e.detected_at }; chs.set(e.channel_id, c); }
      c.events++; if (k) c.by_kind[k]++;
      if (e.view_count !== null && e.view_count !== undefined && (c.max_views === null || e.view_count > c.max_views)) c.max_views = e.view_count;
      if ((e.detected_at || "") > (c.last_detected_at || "")) c.last_detected_at = e.detected_at;
      if (e.work_id) {
        const cw = c._w.get(e.work_id) || { work_id: e.work_id, title: e.work_title || "작품 미상", events: 0 }; cw.events++; c._w.set(e.work_id, cw);
        const ww = d.W.get(e.work_id) || {};
        let w = wks.get(e.work_id);
        if (!w) { w = { work_id: e.work_id, title: e.work_title || "작품 미상", year: ww.year || null, kind: ww.kind || null, safety: ww.shorts_safety || null,
          reason_tag: ww.short_reason_tag || null, poster_url: ww.poster_url || null, events: 0, _ch: new Set(), by_kind: zeroK(), last_detected_at: e.detected_at }; wks.set(e.work_id, w); }
        w.events++; w._ch.add(e.channel_id); if (k) w.by_kind[k]++;
        if ((e.detected_at || "") > (w.last_detected_at || "")) w.last_detected_at = e.detected_at;
      }
    }
    const channels = [...chs.values()].map((c) => { const { _w, ...r } = c; return { ...r, works: [..._w.values()].sort(byKeys((x) => [-x.events, x.title])) }; })
      .sort(byKeys((c) => [-c.events, -(c.max_views || 0), c.title || ""]));
    const works = [...wks.values()].map((w) => { const { _ch, ...r } = w; return { ...r, channels_count: _ch.size }; })
      .sort(byKeys((w) => [-w.events, -w.channels_count, w.title]));
    const events = rows.slice(0, 200).map((e) => ({ id: e.id, kind: e.kind, severity: e.severity, work_id: e.work_id, work_title: e.work_title,
      short_reason_tag: e.short_reason_tag, channel_id: e.channel_id, channel_title: e.channel_title, channel_link: e.channel_link, video_id: e.video_id,
      video_title: e.video_title, view_count: e.view_count, detected_at: e.detected_at, verified_2strike: true }));
    return { family, days: 30, summary: { events_30d: rows.length, channels_count: channels.length, works_count: works.length, by_kind: byKind },
      channels, works, unmatched_events_count: rows.filter((e) => !e.work_id).length, events };
  }

  function route(d, path, q) {
    const p = path.split("/").filter(Boolean).map((s) => decodeURIComponent(s));
    const [a, b] = p;
    if (a === "summary") return ok(summary(d, q));
    if (a === "health") return ok({ service: "SceneRadar 공용", public: true, works: d.works.length, generated_at: d.meta.generated_at });
    if (a === "works" && !b) return ok(works(d, q));
    if (a === "works" && b && p.length === 2) { const r = workDetail(d, b); return r ? ok(r) : nf404("작품 없음"); }
    if (a === "channels" && !b) return ok(channels(d, q));
    if (a === "channels" && b && p.length === 2) { const r = channelDetail(d, b, q); return r ? ok(r) : nf404("채널 없음"); }
    if (a === "rankings") return ok(rankings(d));
    if (a === "mindmap" && b) { const r = mindmap(d, b, q); return r ? ok(r) : nf404("작품 없음"); }
    if (a === "bridge") { const r = bridge(d, q); return r ? ok(r) : nf404("작품 없음"); }
    if (a === "ott-radar") return ok(ott(d, q));
    if (a === "vanish-radar" && b === "rights" && p.length === 3) return ok(rightsDetail(d, p[2], q));
    if (a === "vanish-radar") return ok(vanish(d, q));
    return nf404("공용판에 없는 기능");
  }

  window.fetch = async (input, init) => {
    const raw = typeof input === "string" ? input : (input && input.url) || String(input);
    const url = new URL(raw, location.href);
    const m = url.origin === location.origin ? url.pathname.match(/\/api\/(.*)$/) : null;
    if (!m) return realFetch(input, init);
    const method = String((init && init.method) || (input && input.method) || "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD") return json(403, { ok: false, read_only: true, error: "공용 대시보드는 읽기 전용입니다." });
    try { return route(await load(), "/" + m[1], url.searchParams); }
    catch (e) { return json(500, { ok: false, error: "공용판 오류: " + (e && e.message ? e.message : e) }); }
  };
  load().catch(() => { /* 첫 API 호출에서 오류 응답으로 안내 */ });
})();
