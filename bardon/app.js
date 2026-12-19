const LANG_LABELS = {
  ko: "한국어 (번역·교열)",
  de: "Deutsch (독일어 원문)",
  en: "English (영문 원문)",
};

const LANG_SHORT = { ko: "한", de: "독", en: "영" };

const state = {
  catalog: null,
  currentGa: null,
  volumeMeta: null,
  currentSectionId: null,
  sectionData: null,
  activeLangs: ["ko", "en"],
  layoutMode: "columns", // 'columns' | 'stacked'
  fontSize: 16,
  searchQuery: "",
  sidebarOpen: window.innerWidth > 920,
};

const $ = (id) => document.getElementById(id);

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function highlightText(str, query) {
  const safe = escapeHtml(str);
  if (!query) return safe;
  const escapedQ = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return safe.replace(new RegExp(`(${escapedQ})`, "gi"), "<mark>$1</mark>");
}

async function fetchJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Failed to load ${path} (${res.status})`);
  return res.json();
}

async function init() {
  // Restore user preferences
  const savedTheme = localStorage.getItem("steiner_theme");
  if (savedTheme === "dark") document.body.classList.add("dark");
  const savedFont = Number(localStorage.getItem("steiner_font"));
  if (savedFont >= 13 && savedFont <= 24) {
    state.fontSize = savedFont;
    document.documentElement.style.setProperty("--font-size", `${savedFont}px`);
  }
  const savedFamily = localStorage.getItem("steiner_font_family") || "serif";
  if (savedFamily === "sans") {
    document.body.classList.add("font-sans");
    if ($("btnFontFamily")) $("btnFontFamily").textContent = "고딕";
  }

  bindControls();
  state.catalog = await fetchJson("data/catalog.json");
  state.roadmap = await fetchJson("data/roadmap.json").catch(() => null);
  renderCatalog();

  window.addEventListener("hashchange", handleRoute);
  handleRoute();
}

function bindControls() {
  $("btnSidebar").addEventListener("click", () => {
    state.sidebarOpen = !state.sidebarOpen;
    updateSidebarVisibility();
  });

  $("btnTheme").addEventListener("click", () => {
    document.body.classList.toggle("dark");
    const isDark = document.body.classList.contains("dark");
    localStorage.setItem("steiner_theme", isDark ? "dark" : "light");
    $("btnTheme").textContent = isDark ? "☀" : "☾";
  });

  if ($("btnFontFamily")) {
    $("btnFontFamily").addEventListener("click", () => {
      document.body.classList.toggle("font-sans");
      const isSans = document.body.classList.contains("font-sans");
      localStorage.setItem("steiner_font_family", isSans ? "sans" : "serif");
      $("btnFontFamily").textContent = isSans ? "고딕" : "명조";
    });
  }
  $("btnFontDec").addEventListener("click", () => adjustFont(-1));
  $("btnFontInc").addEventListener("click", () => adjustFont(1));

  document.querySelectorAll(".lang-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const lang = btn.dataset.lang;
      if (btn.disabled) return;
      if (state.activeLangs.includes(lang)) {
        if (state.activeLangs.length === 1) return; // Keep at least 1 language active
        state.activeLangs = state.activeLangs.filter((l) => l !== lang);
      } else {
        const order = ["ko", "de", "en"];
        state.activeLangs = order.filter((l) => l === lang || state.activeLangs.includes(l));
      }
      updateLangButtons();
      renderSectionContent();
    });
  });

  document.querySelectorAll(".mode-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.layoutMode = btn.dataset.mode;
      document.querySelectorAll(".mode-btn").forEach((b) => b.classList.toggle("active", b === btn));
      renderSectionContent();
    });
  });

  $("searchInput").addEventListener("input", (e) => {
    state.searchQuery = e.target.value.trim();
    renderSectionContent();
  });

  $("lightboxClose").addEventListener("click", closeLightbox);
  $("lightbox").addEventListener("click", (e) => {
    if (e.target === $("lightbox")) closeLightbox();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeLightbox();
  });
}

function adjustFont(delta) {
  state.fontSize = Math.min(24, Math.max(13, state.fontSize + delta));
  document.documentElement.style.setProperty("--font-size", `${state.fontSize}px`);
  localStorage.setItem("steiner_font", String(state.fontSize));
}

function updateSidebarVisibility() {
  const show = Boolean(state.currentGa) && state.sidebarOpen;
  $("sidebar").hidden = !show;
}

function updateLangButtons() {
  const available = state.sectionData?.languages || ["ko", "de", "en"];
  document.querySelectorAll(".lang-btn").forEach((btn) => {
    const lang = btn.dataset.lang;
    const isAvail = available.includes(lang);
    btn.disabled = !isAvail;
    btn.classList.toggle("active", isAvail && state.activeLangs.includes(lang));
  });
}

const THEME_ORDER = [
  { id: "introspection", label: "유니버셜 마스터키", desc: "화·풍·수·지 4원소의 빛으로 마음을 비추어 보는 영혼의 거울" },
  { id: "hermetics", label: "헤르메스학 기본서", desc: "프란츠 바르돈 헤르메스학 입문 및 수행서" },
  { id: "other", label: "기타 저작", desc: "프란츠 바르돈 자료실 수록본" },
];

function getVolumeTheme(v) {
  if (v.theme) return v.theme;
  if (["GA277a", "GA277b", "GA277c", "GA277d", "GA278", "GA279", "GA315"].includes(v.ga)) return "eurythmy";
  if (["GA001", "GA002", "GA003", "GA004", "GA009", "GA010", "GA013"].includes(v.ga)) return "foundations";
  return "other";
}

const CAFE_GA_SET = new Set([]);

let activeThemeFilter = "all";
let activeCatalogTab = "archive"; // "archive" | "roadmap"

function renderVolCard(v) {
  const isCafe = CAFE_GA_SET.has(v.ga);
  const cafeBadge = isCafe ? `<span class="cafe-badge">★ 심상 카페 연재</span>` : "";
  const langBadges = v.languages.map((l) => `<span class="badge">${LANG_SHORT[l] || l}</span>`).join("");
  const docxBtn = v.exports?.docx
    ? `<a class="export-pill" href="${escapeHtml(v.exports.docx)}" download>DOCX</a>`
    : "";
  const pdfBtn = v.exports?.pdf
    ? `<a class="export-pill" href="${escapeHtml(v.exports.pdf)}" target="_blank">PDF</a>`
    : "";
  const coverHtml = v.cover
    ? `<img class="vol-cover" src="${escapeHtml(v.cover)}" alt="${escapeHtml(v.ga)}">`
    : `<div class="vol-cover vol-cover-generated" aria-hidden="true">
         <span class="paper-rule-top"></span>
         <span class="paper-emblem">§</span>
         <span class="paper-lines"><i></i><i></i><i></i></span>
         <span class="paper-rule-bottom"></span>
       </div>`;
  const isMasterKey = v.theme === "introspection";
  const headerHtml = isMasterKey
    ? `<h2 class="vol-title-ko">유니버셜 마스터키</h2>
        <p class="vol-subtitle-ko">${escapeHtml(v.title.ko)}</p>`
    : `<div class="vol-meta-row">
          <span class="vol-ga">${escapeHtml(v.ga)} · ${escapeHtml(v.date_range)}</span>
          ${cafeBadge}
        </div>
        <h2 class="vol-title-ko">${escapeHtml(v.title.ko)}</h2>`;
  return `
    <div class="vol-card${isCafe ? " vol-card-cafe" : ""}">
      ${coverHtml}
      <div class="vol-info">
        ${headerHtml}
        <p class="vol-title-orig">${escapeHtml(v.title.de)}<br>${escapeHtml(v.title.en)}</p>
        <div class="vol-badges">
          ${langBadges}
          <span class="badge">서문 ${v.front_count}편</span>
          <span class="badge">강의 ${v.lecture_count}편</span>
        </div>
        <div class="vol-actions">
          <a class="btn-primary" href="#${escapeHtml(v.ga)}">비교 뷰어 열기</a>
          ${docxBtn}${pdfBtn}
        </div>
      </div>
    </div>
  `;
}

function renderRoadmapView() {
  const rm = state.roadmap;
  if (!rm || !rm.sections) {
    return `<p class="roadmap-empty">전집 로드맵 데이터를 불러올 수 없습니다.</p>`;
  }
  const pctTotal = rm.total_volumes ? ((rm.total_done / rm.total_volumes) * 100).toFixed(1) : "0.0";
  const cards = rm.sections
    .map((sec) => {
      const pct = sec.total ? Math.round((sec.done_count / sec.total) * 100) : 0;
      const isOpen = sec.done_count > 0 ? " open" : "";
      const itemsHtml = sec.items
        .map((it) => {
          const star = CAFE_GA_SET.has(it.ga)
            ? `<span class="rm-cafe-star" title="심상 카페 연재작">★</span>`
            : "";
          if (it.done) {
            return `<li class="rm-item rm-done"><a href="#${escapeHtml(it.ga)}" class="rm-link"><span class="rm-ga">${escapeHtml(it.ga)}</span><span class="rm-label">${star}${escapeHtml(it.label)}</span><span class="rm-badge rm-badge-done">완역</span></a></li>`;
          }
          return `<li class="rm-item rm-pending"><span class="rm-ga">${escapeHtml(it.ga)}</span><span class="rm-label">${star}${escapeHtml(it.label)}</span><span class="rm-badge rm-badge-pending">예정</span></li>`;
        })
        .join("");
      return `
        <details class="rm-section"${isOpen}>
          <summary class="rm-summary">
            <div class="rm-summary-main">
              <span class="rm-num">${String(sec.num).padStart(2, "0")}</span>
              <div class="rm-title-wrap">
                <h3 class="rm-title">${escapeHtml(sec.title)}</h3>
                <p class="rm-desc">${escapeHtml(sec.desc)}</p>
              </div>
            </div>
            <div class="rm-progress-wrap">
              <span class="rm-count">${sec.done_count} / ${sec.total}권</span>
              <div class="rm-bar"><div class="rm-bar-fill" style="width:${pct}%"></div></div>
            </div>
          </summary>
          <ul class="rm-list">${itemsHtml}</ul>
        </details>
      `;
    })
    .join("");

  return `
    <div class="rm-overview">
      <div class="rm-overview-text">
        <strong>루돌프 슈타이너 전집(GA) 12개 주제 섹션</strong>
        <span>전체 ${rm.total_volumes}권 중 <b>${rm.total_done}권 완역</b> (${pctTotal}%) · 완료된 권을 클릭하면 비교 뷰어로 바로 이동합니다.</span>
      </div>
    </div>
    <div class="rm-grid">${cards}</div>
  `;
}

function renderCatalog() {
  const container = $("volumeGrid");
  container.classList.add("themed-catalog");
  const allVols = state.catalog.volumes || [];
  const totalRoadmap = state.roadmap?.total_volumes || 387;

  const topTabsHtml = state.roadmap
    ? `
    <div class="catalog-mode-tabs" role="tablist" aria-label="아카이브 보기 전환">
      <button class="catalog-mode-tab ${activeCatalogTab === "archive" ? "active" : ""}" data-tab="archive" role="tab" aria-selected="${activeCatalogTab === "archive"}">
        완역 아카이브 <small>${allVols.length}권</small>
      </button>
      <button class="catalog-mode-tab ${activeCatalogTab === "roadmap" ? "active" : ""}" data-tab="roadmap" role="tab" aria-selected="${activeCatalogTab === "roadmap"}">
        전집 ${totalRoadmap}권 로드맵 <small>12개 섹션</small>
      </button>
    </div>
  `
    : "";

  if (activeCatalogTab === "roadmap") {
    container.innerHTML = `${topTabsHtml}${renderRoadmapView()}`;
    container.querySelectorAll(".catalog-mode-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeCatalogTab = btn.dataset.tab;
        renderCatalog();
      });
    });
    return;
  }

  const grouped = {};
  for (const v of allVols) {
    const tid = getVolumeTheme(v);
    (grouped[tid] = grouped[tid] || []).push(v);
  }

  const cafeVols = allVols.filter((v) => CAFE_GA_SET.has(v.ga));
  const activeThemes = THEME_ORDER.filter((t) => (grouped[t.id] || []).length > 0);
  const filterBtns = [
    `<button class="theme-filter-btn ${activeThemeFilter === "all" ? "active" : ""}" data-theme="all">전체 <small>${allVols.length}</small></button>`,
    cafeVols.length > 0
      ? `<button class="theme-filter-btn theme-filter-cafe ${activeThemeFilter === "cafe" ? "active" : ""}" data-theme="cafe">★ 심상 카페 연재 <small>${cafeVols.length}</small></button>`
      : "",
    ...activeThemes.map(
      (t) =>
        `<button class="theme-filter-btn ${activeThemeFilter === t.id ? "active" : ""}" data-theme="${t.id}">${escapeHtml(t.label)} <small>${grouped[t.id].length}</small></button>`
    ),
  ].join("");

  const sectionsHtml =
    activeThemeFilter === "cafe"
      ? `
      <section class="theme-section" id="theme-cafe">
        <div class="theme-section-head">
          <h2>★ 심상 카페 연재 <span class="theme-count">${cafeVols.length}권</span></h2>
          <p class="theme-desc">심상 네이버 카페 인지학 게시판에 소개된 핵심 강연·저작을 독일어 원문 대조 완역본으로 모았습니다.</p>
        </div>
        <div class="theme-vol-grid">
          ${cafeVols.map(renderVolCard).join("")}
        </div>
      </section>
    `
      : activeThemes
          .filter((t) => activeThemeFilter === "all" || activeThemeFilter === t.id)
          .map(
            (t) => `
      <section class="theme-section" id="theme-${t.id}">
        <div class="theme-section-head">
          <h2>${escapeHtml(t.label)} <span class="theme-count">${grouped[t.id].length}권</span></h2>
          <p class="theme-desc">${escapeHtml(t.desc)}</p>
        </div>
        <div class="theme-vol-grid">
          ${grouped[t.id].map(renderVolCard).join("")}
        </div>
      </section>
    `
          )
          .join("");

  container.innerHTML = `${topTabsHtml}<div class="theme-filters" role="tablist" aria-label="주제별 필터">${filterBtns}</div>${sectionsHtml}`;
  container.querySelectorAll(".catalog-mode-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeCatalogTab = btn.dataset.tab;
      renderCatalog();
    });
  });
  container.querySelectorAll(".theme-filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeThemeFilter = btn.dataset.theme;
      renderCatalog();
    });
  });
}

async function handleRoute() {
  const rawHash = location.hash.replace(/^#/, "");
  if (!rawHash || rawHash === "catalog") {
    state.currentGa = null;
    state.currentSectionId = null;
    $("catalogView").hidden = false;
    $("readerView").hidden = true;
    $("readerControls").hidden = true;
    updateSidebarVisibility();
    document.title = "프란츠 바르돈 자료실 · 심상 서재";
    return;
  }

  const [ga, secId, itemParam] = rawHash.split("/");
  await openVolumeSection(ga, secId || null, itemParam ? Number(itemParam) : 1);
}

function splitSectionItems(blocks) {
  const items = [];
  let cur = null;
  for (const b of blocks || []) {
    if (b.type === "heading") {
      cur = { heading: b, blocks: [b] };
      items.push(cur);
    } else {
      if (!cur) {
        cur = { heading: null, blocks: [] };
        items.push(cur);
      }
      cur.blocks.push(b);
    }
  }
  return items;
}

async function openVolumeSection(ga, secId, itemNum = 1) {
  $("catalogView").hidden = true;
  $("readerView").hidden = false;
  $("readerControls").hidden = false;

  if (state.currentGa !== ga) {
    state.currentGa = ga;
    state.volumeMeta = await fetchJson(`data/volumes/${ga}/meta.json`);
    state.currentSectionId = null;
    renderSidebar();
  }

  if (!secId) {
    const firstLec = state.volumeMeta.sections.find((s) => s.group === "lecture") || state.volumeMeta.sections[0];
    secId = firstLec.section_id;
  }

  if (state.currentSectionId !== secId || !state.sectionData) {
    state.currentSectionId = secId;
    state.sectionData = await fetchJson(`data/volumes/${ga}/sections/${secId}.json`);
    state.sectionItems = state.sectionData.group === "lecture" ? splitSectionItems(state.sectionData.blocks) : [];
    state.searchQuery = "";
    $("searchInput").value = "";
  }

  const items = state.sectionItems || [];
  if (state.sectionData.group === "lecture" && items.length > 0) {
    const idx = Math.min(Math.max((Number.isFinite(itemNum) ? itemNum : 1) - 1, 0), items.length - 1);
    state.currentItemIndex = idx;
  } else {
    state.currentItemIndex = 0;
  }

  // Ensure at least one available language is active
  const avail = state.sectionData.languages || ["ko", "en"];
  const validActive = state.activeLangs.filter((l) => avail.includes(l));
  if (validActive.length === 0) {
    state.activeLangs = avail.includes("ko") ? ["ko"] : [avail[0]];
  } else {
    state.activeLangs = validActive;
  }

  updateLangButtons();
  updateSidebarVisibility();
  highlightActiveSidebarLink();
  renderSidebarSubItems();
  renderSectionHeader();
  renderSectionContent();
  renderSectionNav();

  const curItem = items[state.currentItemIndex];
  const pageTitle = curItem?.heading?.ko || state.sectionData.title.ko;
  document.title = `${pageTitle} — ${state.volumeMeta.title.ko}`;
  window.scrollTo({ top: 0, behavior: "instant" });
}

function renderSidebar() {
  const meta = state.volumeMeta;
  const fronts = meta.sections.filter((s) => s.group === "front");
  const lecs = meta.sections.filter((s) => s.group === "lecture");

  const makeLinks = (list) =>
    list
      .map(
        (s) => `
      <li data-sec-li="${escapeHtml(s.section_id)}">
        <a class="side-link" data-sec="${escapeHtml(s.section_id)}" href="#${escapeHtml(meta.ga)}/${escapeHtml(s.section_id)}">
          ${escapeHtml(s.title.ko)}
          ${s.date ? `<span class="side-link-date">${escapeHtml(s.date)}</span>` : ""}
        </a>
        <ul class="side-sublist" data-sublist="${escapeHtml(s.section_id)}" hidden></ul>
      </li>`
      )
      .join("");

  const docx = meta.exports?.docx ? `<a class="export-pill" href="${escapeHtml(meta.exports.docx)}" download>⬇ DOCX</a>` : "";
  const pdf = meta.exports?.pdf ? `<a class="export-pill" href="${escapeHtml(meta.exports.pdf)}" target="_blank">📄 PDF</a>` : "";

  $("sidebarContent").innerHTML = `
    <div class="side-vol-header">
      <span class="side-ga-badge">유니버셜 마스터키</span>
      <h2 class="side-vol-title">${escapeHtml(meta.title.ko)}</h2>
      <p class="side-vol-sub">${escapeHtml(meta.title.en)}<br>${escapeHtml(meta.date_range)}</p>
      <div class="export-links">${docx}${pdf}</div>
    </div>
    <div class="side-group-title">1부. 본편 (${lecs.length})</div>
    <ul class="side-list">${makeLinks(lecs)}</ul>
    <div class="side-group-title">2부. 부록 (${fronts.length})</div>
    <ul class="side-list">${makeLinks(fronts)}</ul>
  `;
}

function renderSidebarSubItems() {
  document.querySelectorAll(".side-sublist").forEach((ul) => {
    ul.innerHTML = "";
    ul.hidden = true;
  });
  const sec = state.sectionData;
  if (!sec || sec.group !== "lecture") return;
  const items = state.sectionItems || [];
  if (items.length === 0) return;
  const targetUl = document.querySelector(`.side-sublist[data-sublist="${sec.section_id}"]`);
  if (!targetUl) return;

  targetUl.innerHTML = items
    .map((it, i) => {
      const label = it.heading?.ko || `항목 ${i + 1}`;
      const isAct = i === state.currentItemIndex ? " active" : "";
      return `<li><a class="side-sublink${isAct}" href="#${escapeHtml(state.currentGa)}/${escapeHtml(sec.section_id)}/${i + 1}">${escapeHtml(label)}</a></li>`;
    })
    .join("");
  targetUl.hidden = false;

  const activeLink = targetUl.querySelector(".side-sublink.active");
  if (activeLink) {
    activeLink.scrollIntoView({ block: "nearest" });
  }
}

function renderMarkdown(md, q) {
  const lines = String(md || "").replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let inUl = false;
  let inTable = false;
  let tableHeaderDone = false;

  const fmtInline = (s) => {
    let h = highlightText(s, q);
    h = h.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    h = h.replace(/`([^`]+)`/g, "<code>$1</code>");
    return h;
  };
  const closeLists = () => {
    if (inUl) { out.push("</ul>"); inUl = false; }
    if (inTable) { out.push("</tbody></table></div>"); inTable = false; tableHeaderDone = false; }
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw) {
      closeLists();
      continue;
    }
    if (raw.startsWith("|") && raw.endsWith("|")) {
      const cells = raw.slice(1, -1).split("|").map((c) => c.trim());
      if (cells.every((c) => /^[-:]+$/.test(c))) continue;
      if (!inTable) {
        if (inUl) { out.push("</ul>"); inUl = false; }
        out.push('<div class="md-table-wrap"><table class="block-table"><thead><tr>' +
          cells.map((c) => `<th>${fmtInline(c)}</th>`).join("") +
          "</tr></thead><tbody>");
        inTable = true;
        tableHeaderDone = true;
      } else {
        out.push("<tr>" + cells.map((c) => `<td>${fmtInline(c)}</td>`).join("") + "</tr>");
      }
      continue;
    }
    if (inTable) { out.push("</tbody></table></div>"); inTable = false; tableHeaderDone = false; }

    const hm = raw.match(/^(#{1,4})\s+(.+)$/);
    if (hm) {
      if (inUl) { out.push("</ul>"); inUl = false; }
      const lvl = Math.min(hm[1].length + 2, 6);
      out.push(`<h${lvl} class="md-h md-h${hm[1].length}">${fmtInline(hm[2])}</h${lvl}>`);
      continue;
    }
    const lm = raw.match(/^[-*]\s+(.+)$/);
    if (lm) {
      if (!inUl) { out.push('<ul class="block-list md-list">'); inUl = true; }
      out.push(`<li>${fmtInline(lm[1])}</li>`);
      continue;
    }
    if (inUl) { out.push("</ul>"); inUl = false; }
    out.push(`<p class="md-p">${fmtInline(raw)}</p>`);
  }
  closeLists();
  return `<div class="md-body">${out.join("")}</div>`;
}

function highlightActiveSidebarLink() {
  document.querySelectorAll(".side-link").forEach((a) => {
    a.classList.toggle("active", a.dataset.sec === state.currentSectionId);
  });
}

function renderSectionHeader() {
  const sec = state.sectionData;
  const items = state.sectionItems || [];
  const curItem = sec.group === "lecture" ? items[state.currentItemIndex] : null;

  if (curItem && curItem.heading) {
    const metaLine = `유니버셜 마스터키 · 1부 본편 · ${sec.title.ko} (${state.currentItemIndex + 1} / ${items.length})`;
    const enTitle = curItem.heading.en ? `<span>EN: ${escapeHtml(curItem.heading.en)}</span>` : "";
    $("sectionHeader").innerHTML = `
      <div class="sec-meta">${escapeHtml(metaLine)}</div>
      <h1 class="sec-title-ko">${escapeHtml(curItem.heading.ko)}</h1>
      <div class="sec-title-others">${enTitle}</div>
    `;
    return;
  }

  const metaLine = sec.group === "lecture"
    ? `유니버셜 마스터키 · 1부 본편`
    : `유니버셜 마스터키 · 2부 부록`;

  const otherTitles = [];
  if (sec.title.de) otherTitles.push(`<span>DE: ${escapeHtml(sec.title.de)}</span>`);
  if (sec.title.en) otherTitles.push(`<span>EN: ${escapeHtml(sec.title.en)}</span>`);

  $("sectionHeader").innerHTML = `
    <div class="sec-meta">${escapeHtml(metaLine)}</div>
    <h1 class="sec-title-ko">${escapeHtml(sec.title.ko)}</h1>
    <div class="sec-title-others">${otherTitles.join("")}</div>
  `;
}

function renderSectionContent() {
  const sec = state.sectionData;
  const avail = sec.languages || ["ko", "en"];
  const langs = state.activeLangs.filter((l) => avail.includes(l));
  const isStacked = state.layoutMode === "stacked" || langs.length === 1;

  $("readerView").classList.toggle("single-col", langs.length === 1 || state.layoutMode === "stacked");

  const colHeaders = $("colHeaders");
  if (!isStacked && langs.length > 1) {
    colHeaders.hidden = false;
    colHeaders.style.gridTemplateColumns = `repeat(${langs.length}, minmax(0, 1fr))`;
    colHeaders.innerHTML = langs.map((l) => `<div>${LANG_LABELS[l]}</div>`).join("");
  } else {
    colHeaders.hidden = true;
  }

  const q = state.searchQuery;
  let matchCount = 0;

  let blocksToRender = sec.blocks;
  if (!q && sec.group === "lecture" && state.sectionItems && state.sectionItems.length > 0) {
    const curItem = state.sectionItems[state.currentItemIndex];
    if (curItem) {
      blocksToRender = curItem.blocks.filter((b, bi) => !(bi === 0 && b.type === "heading"));
    }
  }

  const htmlParts = blocksToRender.map((b) => {
    if (b.type === "image") {
      if (q) return "";
      const cap = b.caption?.ko || "";
      return `
        <figure class="block-figure">
          <img src="${escapeHtml(b.src)}" alt="${escapeHtml(cap)}" data-cap="${escapeHtml(cap)}">
          <figcaption>${escapeHtml(cap)} (클릭하여 확대)</figcaption>
        </figure>
      `;
    }

    // Search filtering
    if (q) {
      const hay = [b.ko, b.de, b.en, ...(b.items_ko || []), ...(b.items_en || [])].filter(Boolean).join(" ").toLowerCase();
      if (!hay.includes(q.toLowerCase())) return "";
      matchCount++;
    }

    const cellsHtml = langs
      .map((l) => {
        const tag = isStacked && langs.length > 1 ? `<span class="cell-tag">${LANG_SHORT[l]}</span>` : "";
        const marker = b.marker != null && (l === langs[0] || !isStacked) ? `<span class="marker">[${b.marker}]</span>` : "";

        if (b.type === "list") {
          const items = l === "ko" ? (b.items_ko || []) : (b.items_en || []);
          const listTag = b.ordered ? "ol" : "ul";
          return `<div class="cell cell-${l}">${tag}<${listTag} class="block-list">${items.map((it) => `<li>${highlightText(it, q)}</li>`).join("")}</${listTag}></div>`;
        }
        if (b.type === "table") {
          const rows = l === "ko" ? (b.rows_ko || []) : (b.rows_en || []);
          const trs = rows
            .map((r, ri) => `<tr>${r.map((c) => (ri === 0 ? `<th>${highlightText(c, q)}</th>` : `<td>${highlightText(c, q)}</td>`)).join("")}</tr>`)
            .join("");
          return `<div class="cell cell-${l}">${tag}<table class="block-table">${trs}</table></div>`;
        }

        const txt = b[l] || "";
        const extraClass = b.type === "heading" ? " block-heading" : b.type === "quote" ? " block-quote" : "";
        const contentHtml =
          sec.group === "front" && b.type === "paragraph" && txt
            ? renderMarkdown(txt, q)
            : highlightText(txt, q);
        return `<div class="cell cell-${l}${extraClass}">${tag}${marker}${contentHtml}</div>`;
      })
      .join("");

    const gridStyle = !isStacked ? `style="grid-template-columns: repeat(${langs.length}, minmax(0, 1fr))"` : "";
    const rowClass = isStacked ? "block-row stacked" : "block-row";
    return `<div id="block-${escapeHtml(b.id)}" class="${rowClass}" ${gridStyle}>${cellsHtml}</div>`;
  });

  $("blocksContainer").innerHTML = htmlParts.join("") || `<p style="color:var(--text-muted);text-align:center;padding:40px 0;">검색 결과가 없습니다.</p>`;
  $("searchCount").textContent = q ? `${matchCount}개 문단` : "";

  // Click-to-highlight row & click-to-zoom images
  $("blocksContainer").querySelectorAll(".block-row").forEach((row) => {
    row.addEventListener("click", () => {
      const wasSelected = row.classList.contains("selected");
      $("blocksContainer").querySelectorAll(".block-row.selected").forEach((r) => r.classList.remove("selected"));
      if (!wasSelected) row.classList.add("selected");
    });
  });

  $("blocksContainer").querySelectorAll(".block-figure img").forEach((img) => {
    img.addEventListener("click", () => openLightbox(img.src, img.dataset.cap || ""));
  });
}

function renderSectionNav() {
  const sec = state.sectionData;
  const list = state.volumeMeta.sections;
  const secIdx = list.findIndex((s) => s.section_id === state.currentSectionId);

  if (sec.group === "lecture" && state.sectionItems && state.sectionItems.length > 0) {
    const items = state.sectionItems;
    const i = state.currentItemIndex;
    let prevHtml = "<span></span>";
    let nextHtml = "";

    if (i > 0) {
      const pTitle = items[i - 1].heading?.ko || `항목 ${i}`;
      prevHtml = `<a class="nav-btn prev" href="#${state.currentGa}/${sec.section_id}/${i}"><small>← 이전 항목</small><strong>${escapeHtml(pTitle)}</strong></a>`;
    } else if (secIdx > 0) {
      const pSec = list[secIdx - 1];
      prevHtml = `<a class="nav-btn prev" href="#${state.currentGa}/${pSec.section_id}"><small>← 이전 편</small><strong>${escapeHtml(pSec.title.ko)}</strong></a>`;
    }

    if (i < items.length - 1) {
      const nTitle = items[i + 1].heading?.ko || `항목 ${i + 2}`;
      nextHtml = `<a class="nav-btn next" href="#${state.currentGa}/${sec.section_id}/${i + 2}"><small>다음 항목 →</small><strong>${escapeHtml(nTitle)}</strong></a>`;
    } else if (secIdx >= 0 && secIdx < list.length - 1) {
      const nSec = list[secIdx + 1];
      nextHtml = `<a class="nav-btn next" href="#${state.currentGa}/${nSec.section_id}"><small>다음 편 →</small><strong>${escapeHtml(nSec.title.ko)}</strong></a>`;
    }

    $("sectionNav").innerHTML = `${prevHtml}${nextHtml}`;
    return;
  }

  const prev = secIdx > 0 ? list[secIdx - 1] : null;
  const next = secIdx >= 0 && secIdx < list.length - 1 ? list[secIdx + 1] : null;

  $("sectionNav").innerHTML = `
    ${prev ? `<a class="nav-btn prev" href="#${state.currentGa}/${prev.section_id}"><small>← 이전 글</small><strong>${escapeHtml(prev.title.ko)}</strong></a>` : "<span></span>"}
    ${next ? `<a class="nav-btn next" href="#${state.currentGa}/${next.section_id}"><small>다음 글 →</small><strong>${escapeHtml(next.title.ko)}</strong></a>` : ""}
  `;
}

function openLightbox(src, cap) {
  $("lightboxImg").src = src;
  $("lightboxCap").textContent = cap;
  $("lightbox").hidden = false;
}

function closeLightbox() {
  $("lightbox").hidden = true;
}

init().catch((err) => {
  console.error(err);
  $("main").innerHTML = `<div style="max-width:600px;margin:48px auto;padding:24px;background:var(--surface);border:1px solid var(--border);border-radius:12px;">
    <h2>데이터를 불러오지 못했습니다</h2>
    <p>${escapeHtml(err.message)}</p>
    <p style="font-size:13px;color:var(--text-muted);">로컬에서 보실 때는 <code>python -m http.server 8000</code>으로 로컬 서버를 실행한 뒤 <code>http://localhost:8000</code>으로 접속해 주세요.</p>
  </div>`;
});
