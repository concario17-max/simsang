/* Steiner-twin unified catalog overview & RIDIBatang/Pretendard font switcher for shinji/ */
(function () {
  function initFontSwitcher() {
    const saved = localStorage.getItem('shinji_font_family') || 'serif';
    const apply = (mode) => {
      document.body.classList.toggle('font-sans', mode === 'sans');
      document.querySelectorAll('.shinji-font-family-btn').forEach((btn) => {
        btn.textContent = mode === 'sans' ? '고딕' : '명조';
      });
    };
    apply(saved);
    document.querySelectorAll('.shinji-font-family-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = document.body.classList.contains('font-sans') ? 'serif' : 'sans';
        localStorage.setItem('shinji_font_family', next);
        apply(next);
      });
    });
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function monographCover() {
    return `
      <div class="sh-vol-cover" aria-hidden="true">
        <span class="paper-rule-top"></span>
        <span class="paper-emblem">§</span>
        <span class="paper-lines"><i></i><i></i><i></i></span>
        <span class="paper-rule-bottom"></span>
      </div>`;
  }

  function initCatalogOverview() {
    const root = document.getElementById('shinjiCatalogView');
    const modeHomeBtn = document.getElementById('modeHomeBtn');
    const heroBanner = document.getElementById('heroBanner');
    const storyModeSection = document.getElementById('storyModeSection');
    const bookModeSection = document.getElementById('bookModeSection');
    const videoModeSection = document.getElementById('videoModeSection');
    if (!root || !modeHomeBtn) return;

    const books = (typeof BOOKS_DATA !== 'undefined' && Array.isArray(BOOKS_DATA)) ? BOOKS_DATA : [];
    const storyChapters = (typeof STORY_CHAPTERS !== 'undefined' && Array.isArray(STORY_CHAPTERS)) ? STORY_CHAPTERS : [];
    const lectures = (typeof LECTURE_DATA !== 'undefined' && Array.isArray(LECTURE_DATA)) ? LECTURE_DATA : [];

    const videoCats = ['노래', 'DVD', 'CD'].map((cat) => ({
      cat,
      count: lectures.filter((l) => l.category === cat).length,
      desc: cat === '노래' ? '마음의 찬가 및 명상 음원' : cat === 'DVD' ? '다카하시 신지 강연 실황 영상' : '강연 녹음 음원 아카이브',
    })).filter((c) => c.count > 0);

    let activeFilter = 'all';

    function showCatalog(show) {
      root.hidden = !show;
      modeHomeBtn.classList.toggle('active', show);
      if (show) {
        if (heroBanner) heroBanner.style.display = 'none';
        if (storyModeSection) storyModeSection.style.display = 'none';
        if (bookModeSection) bookModeSection.style.display = 'none';
        if (videoModeSection) videoModeSection.style.display = 'none';
        document.querySelectorAll('.main-mode-nav .mode-nav-btn:not(#modeHomeBtn)').forEach((b) => b.classList.remove('active'));
      } else {
        if (heroBanner) heroBanner.style.display = '';
      }
    }

    function openBook(bookId) {
      showCatalog(false);
      document.getElementById('modeBookBtn')?.click();
      setTimeout(() => {
        document.querySelector(`.book-tab-btn[data-book="${bookId}"]`)?.click();
      }, 30);
    }

    function openStoryChapter(chapId) {
      showCatalog(false);
      document.getElementById('modeStoryBtn')?.click();
      setTimeout(() => {
        document.querySelector(`.chap-filter-btn[data-chapter="${chapId}"]`)?.click();
      }, 30);
    }

    function openVideoCat(cat) {
      showCatalog(false);
      document.getElementById('modeVideoBtn')?.click();
      setTimeout(() => {
        document.querySelector(`.filter-btn[data-category="${cat}"]`)?.click();
      }, 30);
    }

    function render() {
      const totalCards = books.length + storyChapters.length + videoCats.length;
      const filtersHtml = [
        `<button type="button" class="shinji-theme-btn ${activeFilter === 'all' ? 'active' : ''}" data-cf="all">전체 <small>${totalCards}</small></button>`,
        `<button type="button" class="shinji-theme-btn ${activeFilter === 'books' ? 'active' : ''}" data-cf="books">강연록 <small>${books.length}</small></button>`,
        `<button type="button" class="shinji-theme-btn ${activeFilter === 'stories' ? 'active' : ''}" data-cf="stories">일대기 <small>${storyChapters.length}</small></button>`,
        `<button type="button" class="shinji-theme-btn ${activeFilter === 'videos' ? 'active' : ''}" data-cf="videos">영상·음원 <small>${videoCats.length}</small></button>`,
      ].join('');

      let sectionsHtml = '';

      if (activeFilter === 'all' || activeFilter === 'books') {
        sectionsHtml += `
          <section class="sh-cat-section">
            <div class="sh-cat-head">
              <h2>강연록 <span class="sh-cat-count">${books.length}권</span></h2>
              <p>다카하시 신지 선생님의 핵심 강연록 및 유고 완역본 (총 80편)</p>
            </div>
            <div class="sh-vol-grid">
              ${books.map((b) => `
                <div class="sh-vol-card">
                  ${monographCover()}
                  <div class="sh-vol-info">
                    <span class="sh-vol-meta">${escapeHtml(b.badge || '강연록')}</span>
                    <h3 class="sh-vol-title">${escapeHtml(b.title)}</h3>
                    <p class="sh-vol-orig">${escapeHtml(b.origTitle || b.subtitle || '')}</p>
                    <div class="sh-vol-badges">
                      <span class="sh-badge">한</span>
                      <span class="sh-badge">강연 ${(b.chapters || []).length}편</span>
                    </div>
                    <div class="sh-vol-actions">
                      <button type="button" class="sh-btn-primary" data-open-book="${escapeHtml(b.id)}">강연록 열기</button>
                    </div>
                  </div>
                </div>
              `).join('')}
            </div>
          </section>`;
      }

      if (activeFilter === 'all' || activeFilter === 'stories') {
        sectionsHtml += `
          <section class="sh-cat-section">
            <div class="sh-cat-head">
              <h2>일대기 <span class="sh-cat-count">${storyChapters.length}개 장 · 237편</span></h2>
              <p>후학이 기록한 다카하시 신지 선생님의 생애와 일화 (만화 1:1 매핑)</p>
            </div>
            <div class="sh-vol-grid">
              ${storyChapters.map((c) => `
                <div class="sh-vol-card">
                  ${monographCover()}
                  <div class="sh-vol-info">
                    <span class="sh-vol-meta">${escapeHtml(c.name)} · ${escapeHtml(c.range || '')}</span>
                    <h3 class="sh-vol-title">${escapeHtml(c.title)}</h3>
                    <p class="sh-vol-orig">${escapeHtml(c.flow || '')}</p>
                    <div class="sh-vol-badges">
                      <span class="sh-badge">한</span>
                      <span class="sh-badge">만화 원문</span>
                    </div>
                    <div class="sh-vol-actions">
                      <button type="button" class="sh-btn-primary" data-open-chap="${escapeHtml(c.id)}">일대기 열기</button>
                    </div>
                  </div>
                </div>
              `).join('')}
            </div>
          </section>`;
      }

      if (activeFilter === 'all' || activeFilter === 'videos') {
        sectionsHtml += `
          <section class="sh-cat-section">
            <div class="sh-cat-head">
              <h2>영상·음원 <span class="sh-cat-count">${lectures.length}편</span></h2>
              <p>다카하시 신지 강연 실황 영상 및 녹음 음원 아카이브</p>
            </div>
            <div class="sh-vol-grid">
              ${videoCats.map((vc) => `
                <div class="sh-vol-card">
                  ${monographCover()}
                  <div class="sh-vol-info">
                    <span class="sh-vol-meta">MEDIA · ${escapeHtml(vc.cat)}</span>
                    <h3 class="sh-vol-title">${escapeHtml(vc.cat)} 아카이브</h3>
                    <p class="sh-vol-orig">${escapeHtml(vc.desc)}</p>
                    <div class="sh-vol-badges">
                      <span class="sh-badge">${vc.count}편</span>
                    </div>
                    <div class="sh-vol-actions">
                      <button type="button" class="sh-btn-primary" data-open-video="${escapeHtml(vc.cat)}">영상·음원 열기</button>
                    </div>
                  </div>
                </div>
              `).join('')}
            </div>
          </section>`;
      }

      root.innerHTML = `
        <div class="sh-cat-hero">
          <p class="sh-cat-eyebrow">SHINJI TAKAHASHI ARCHIVE</p>
          <h1>다카하시 신지 아카이브</h1>
          <p class="sh-cat-desc">다카하시 신지 선생님의 강연록, 후학이 기록한 일대기, 강연 영상을 주제별로 정리한 아카이브입니다.</p>
        </div>
        <div class="shinji-theme-filters sh-cat-filters">${filtersHtml}</div>
        ${sectionsHtml}
      `;

      root.querySelectorAll('[data-cf]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeFilter = btn.dataset.cf;
          render();
        });
      });
      root.querySelectorAll('[data-open-book]').forEach((btn) => {
        btn.addEventListener('click', () => openBook(btn.dataset.openBook));
      });
      root.querySelectorAll('[data-open-chap]').forEach((btn) => {
        btn.addEventListener('click', () => openStoryChapter(btn.dataset.openChap));
      });
      root.querySelectorAll('[data-open-video]').forEach((btn) => {
        btn.addEventListener('click', () => openVideoCat(btn.dataset.openVideo));
      });
    }

    modeHomeBtn.addEventListener('click', () => {
      showCatalog(true);
      window.scrollTo({ top: 0, behavior: 'instant' });
    });

    ['modeStoryBtn', 'modeBookBtn', 'modeVideoBtn'].forEach((id) => {
      document.getElementById(id)?.addEventListener('click', () => {
        showCatalog(false);
      });
    });

    render();

    // Default to unified catalog overview unless a specific hash deep-link is present
    const h = (location.hash || '').replace(/^#/, '');
    if (!h) {
      showCatalog(true);
    } else {
      showCatalog(false);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      initFontSwitcher();
      initCatalogOverview();
    });
  } else {
    initFontSwitcher();
    initCatalogOverview();
  }
})();
