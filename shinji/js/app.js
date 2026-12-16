/**
 * Application Logic for Shinji Takahashi Luxury Archive Website
 * 
 * Features:
 * 1. 📖 다카하시 신지 이야기 (237편 완역 & 고성능 럭셔리 카드 & 몰입형 풀스크린 뷰어)
 * 2. 📚 정법 도서관 (다카하시 신지 56강 완역 강연록 대전집 + 최후 유고 신·부활 전편 완역)
 *    - 2열 스플릿 프리미엄 전자책 리더 (TOC 사이드바 + Noto Serif 명조 리더)
 *    - 3가지 독서 테마 (시네마 다크 / OLED 트루블랙 / 세피아 페이퍼)
 *    - 읽기 진행률 프로그레스 바 (RAF 가속) & 마지막 읽은 위치 자동 저장
 * 3. 🎬 강연 동영상 아카이브 (47편 노래/DVD/CD & 타임스탬프 목차)
 * 4. ⚡ 초고속 점프 커맨드 팔레트 (Ctrl + K / Cmd + K) - 사전 인덱싱 기반 1ms 탐색
 * 5. 🔍 URL 해시 딥링크 (#story-001, #book-lectures-1, #book-shin_buhwal-1, #video-01)
 * 6. 🚀 60~120 FPS 극강의 부드러움을 위한 IntersectionObserver & Event Delegation 최적화
 */

document.addEventListener('DOMContentLoaded', async () => {
  const initialMode=location.hash.startsWith('#book')?'book':location.hash.startsWith('#video')?'video':'story';
  const storage = {
    getItem(key) { try { return window.localStorage.getItem('simsang-' + key); } catch { return null; } },
    setItem(key, value) { try { window.localStorage.setItem('simsang-' + key, value); return true; } catch { Simsang.warn(); return false; } }
  };
  function readArray(key) { try { const value = JSON.parse(storage.getItem(key) || '[]'); return Array.isArray(value) ? value : []; } catch { return []; } }
  let storySequence = [];
  let restoringBookScroll = false;
  let bookRenderVersion = 0;
  function persistBookScroll() {
    if (!currentReadingBook || restoringBookScroll || bookReaderModal.style.display !== 'flex') return;
    const chapter = currentReadingBook.chapters[currentReadingChapterIndex];
    storage.setItem('shinji_scroll_' + currentReadingBook.id + '_' + chapter.id, String(bookContentCanvas.scrollTop));
  }

  // ==========================================
  // 1. Global State
  // ==========================================
  let currentMode = null; // 'story' | 'book' | 'video'
  let storyChapter = 'all';  // 'all' | '1' | '2' | '3' | '4' | '5' | 'bookmark'
  let videoCategory = 'all'; // 'all' | '노래' | 'DVD' | 'CD'
  let currentBookId = 'lectures'; // 'lectures' | 'shin_buhwal'
  let searchQuery = '';
  
  let activeStories = [...(typeof STORIES_DATA !== 'undefined' ? STORIES_DATA : [])];
  let activeLectures = [...(typeof LECTURE_DATA !== 'undefined' ? LECTURE_DATA : [])];
  let activeBooks = [...(typeof BOOKS_DATA !== 'undefined' ? BOOKS_DATA : [])];

  // Story Viewer State
  let currentStoryIndex = 0;
  let isTranslationDrawerOpen = false;
  let currentFontSizePercent = Number(Simsang.read('simsang-reading-font',18));
  
  // Book Reader State
  let currentReadingBook = null;
  let currentReadingChapterIndex = 0;
  let isBookTocOpen = true;
  let bookReaderTheme = storage.getItem('shinji_book_theme') || 'sepia';
  let bookFontSizePercent = Number(Simsang.read('simsang-reading-font',18));
  let bookmarkedBookChapters = readArray('shinji_book_bookmarks');

  // Bookmarks & Preferences
  let bookmarkedIds = readArray('shinji_bookmarks');
  let currentViewerTheme = storage.getItem('shinji_viewer_theme') || 'sepia';

  // Pagination / Chunk Loading
  const STORY_CHUNK = 16;
  const VIDEO_CHUNK = 12;
  let loadedStoryCount = 0;
  let loadedVideoCount = 0;
  let isStoryLoading = false;
  let isVideoLoading = false;

  // Command Palette Index Cache
  let cmdIndexCache = null;

  // ==========================================
  // 2. DOM Elements
  // ==========================================
  
  // Mode Navigation & Global Headers
  const modeStoryBtn = document.getElementById('modeStoryBtn');
  const modeBookBtn = document.getElementById('modeBookBtn');
  const modeVideoBtn = document.getElementById('modeVideoBtn');
  const storiesSection = document.getElementById('storiesSection');
  const booksSection = document.getElementById('booksSection');
  const videosSection = document.getElementById('videosSection');
  const searchInput = document.getElementById('searchInput');
  const searchClearBtn = document.getElementById('searchClearBtn');
  const btnOpenCommandPalette = document.getElementById('btnOpenCommandPalette');
  const heroTitle = document.getElementById('heroTitle');
  const heroSubtitle = document.getElementById('heroSubtitle');
  const totalCountEl = document.getElementById('totalCount');
  const subStat1 = document.getElementById('subStat1');
  const subStat2 = document.getElementById('subStat2');
  const scrollTopBtn = document.getElementById('scrollTopBtn');
  const toastBox = document.getElementById('toastBox');

  // Continue Reading Banner
  const continueReadingBanner = document.getElementById('continueReadingBanner');
  const continueStoryTitle = document.getElementById('continueStoryTitle');
  const btnContinueStory = document.getElementById('btnContinueStory');

  // Story Elements
  const chapFilterBtns = document.querySelectorAll('.chap-filter-btn');
  const bookmarkCountPill = document.getElementById('bookmarkCountPill');
  const chapterInfoBanner = document.getElementById('chapterInfoBanner');
  const chapBannerBadge = document.getElementById('chapBannerBadge');
  const chapBannerTitle = document.getElementById('chapBannerTitle');
  const chapBannerRange = document.getElementById('chapBannerRange');
  const chapBannerFlow = document.getElementById('chapBannerFlow');
  const storyGrid = document.getElementById('storyGrid');
  const storyLoadingTrigger = document.getElementById('storyLoadingTrigger');

  // Story Viewer Modal
  const storyModalBackdrop = document.getElementById('storyModalBackdrop');
  const storyModalCloseBtn = document.getElementById('storyModalCloseBtn');
  const storyModalChapBadge = document.getElementById('storyModalChapBadge');
  const storyModalNumber = document.getElementById('storyModalNumber');
  const storyModalTitle = document.getElementById('storyModalTitle');
  const storyModalIndex = document.getElementById('storyModalIndex');
  const storyModalBody = document.getElementById('storyModalBody');
  const storyModalImage = document.getElementById('storyModalImage');
  const storyMangaPanel = document.getElementById('storyMangaPanel');
  const storyPrevBtn = document.getElementById('storyPrevBtn');
  const storyNextBtn = document.getElementById('storyNextBtn');
  const btnToggleFullscreen = document.getElementById('btnToggleFullscreen');
  const btnBookmarkStory = document.getElementById('btnBookmarkStory');
  const btnThemeSelector = document.getElementById('btnThemeSelector');
  const themeLabel = document.getElementById('themeLabel');

  // Story Drawer
  const btnToggleTranslation = document.getElementById('btnToggleTranslation');
  const btnCloseDrawer = document.getElementById('btnCloseDrawer');
  const metaOrigTitle = document.getElementById('metaOrigTitle');
  const metaContentType = document.getElementById('metaContentType');
  const rowContentType = document.getElementById('rowContentType');
  const storyModalBodyText = document.getElementById('storyModalBodyText');
  const storyCommentarySection = document.getElementById('storyCommentarySection');
  const storyModalNotes = document.getElementById('storyModalNotes');
  const btnFontDecrease = document.getElementById('btnFontDecrease');
  const btnFontIncrease = document.getElementById('btnFontIncrease');
  const fontIndicator = document.getElementById('fontIndicator');
  const btnCopyStoryText = document.getElementById('btnCopyStoryText');
  const btnShareStory = document.getElementById('btnShareStory');

  // Books Section Elements
  const bookNavTabs = document.getElementById('bookNavTabs');
  const bookSpotlightCard = document.getElementById('bookSpotlightCard');
  const bookChaptersGridTitle = document.getElementById('bookChaptersGridTitle');
  const bookChaptersCountTag = document.getElementById('bookChaptersCountTag');
  const bookChaptersGrid = document.getElementById('bookChaptersGrid');

  // E-Book Reader Modal Elements
  const bookReaderModal = document.getElementById('bookReaderModal');
  const bookReadingProgressBar = document.getElementById('bookReadingProgressBar');
  const btnToggleBookToc = document.getElementById('btnToggleBookToc');
  const readerBookBadge = document.getElementById('readerBookBadge');
  const readerChapterNumber = document.getElementById('readerChapterNumber');
  const readerChapterTitle = document.getElementById('readerChapterTitle');
  const btnBookmarkBookChapter = document.getElementById('btnBookmarkBookChapter');
  const btnBookThemeSelector = document.getElementById('btnBookThemeSelector');
  const bookThemeLabel = document.getElementById('bookThemeLabel');
  const btnBookFontDecrease = document.getElementById('btnBookFontDecrease');
  const bookFontIndicator = document.getElementById('bookFontIndicator');
  const btnBookFontIncrease = document.getElementById('btnBookFontIncrease');
  const btnToggleBookFullscreen = document.getElementById('btnToggleBookFullscreen');
  const btnCopyBookText = document.getElementById('btnCopyBookText');
  const bookReaderCloseBtn = document.getElementById('bookReaderCloseBtn');
  const bookReaderMainStage = document.getElementById('bookReaderMainStage');
  const bookTocSidebar = document.getElementById('bookTocSidebar');
  const tocSidebarBadge = document.getElementById('tocSidebarBadge');
  const tocSidebarBookTitle = document.getElementById('tocSidebarBookTitle');
  const btnCloseTocMobile = document.getElementById('btnCloseTocMobile');
  const bookTocItemsList = document.getElementById('bookTocItemsList');
  const bookContentCanvas = document.getElementById('bookContentCanvas');
  const artChapterNumber = document.getElementById('artChapterNumber');
  const artPageRange = document.getElementById('artPageRange');
  const artReadingTime = document.getElementById('artReadingTime');
  const artChapterTitle = document.getElementById('artChapterTitle');
  const artOrigTitle = document.getElementById('artOrigTitle');
  const artTagsBar = document.getElementById('artTagsBar');
  const artGuideBox = document.getElementById('artGuideBox');
  const artGuideText = document.getElementById('artGuideText');
  const artSummaryBox = document.getElementById('artSummaryBox');
  const artSummaryText = document.getElementById('artSummaryText');
  const artParagraphsContainer = document.getElementById('artParagraphsContainer');
  const btnBookPrevChapter = document.getElementById('btnBookPrevChapter');
  const btnBookPrevTitle = document.getElementById('btnBookPrevTitle');
  const btnBookOpenToc = document.getElementById('btnBookOpenToc');
  const btnBookNextChapter = document.getElementById('btnBookNextChapter');
  const btnBookNextTitle = document.getElementById('btnBookNextTitle');

  // Command Palette Elements
  const cmdPaletteModal = document.getElementById('cmdPaletteModal');
  const cmdPaletteInput = document.getElementById('cmdPaletteInput');
  const cmdResultsList = document.getElementById('cmdResultsList');
  let cmdActiveIndex = 0;
  let cmdFilteredItems = [];

  // Video Section Elements
  const filterBtns = document.querySelectorAll('.filter-btn');
  const videoGrid = document.getElementById('videoGrid');
  const videoLoadingTrigger = document.getElementById('videoLoadingTrigger');
  const videoModalBackdrop = document.getElementById('modalBackdrop');
  const videoModalCloseBtn = document.getElementById('modalCloseBtn');
  const videoModalTitle = document.getElementById('modalTitle');
  const videoModalJpTitle = document.getElementById('modalJpTitle');
  const playerFrame = document.getElementById('playerFrame');
  const timestampList = document.getElementById('timestampList');
  const transcriptText = document.getElementById('transcriptText');

  // ==========================================
  // 3. Performance Utilities (Debounce & RAF)
  // ==========================================
  function debounce(func, wait) {
    let timeout;
    return function(...args) {
      clearTimeout(timeout);
      timeout = setTimeout(() => func.apply(this, args), wait);
    };
  }

  // ==========================================
  // 4. Initialization
  // ==========================================
  let modeRequest=0;
  init();

  async function init() {
    applyViewerTheme(currentViewerTheme);
    applyBookReaderTheme(bookReaderTheme);
    applyBookFontSize(bookFontSizePercent);
    updateBookmarkCountPill();
    checkContinueReading();
    setupEventListeners();
    setupIntersectionObservers();
    if (await switchMode(initialMode)) await checkUrlHash();
  }

  function setupEventListeners() {
    const setStoryView = view => {
      document.getElementById('storyGrid').classList.toggle('list-view', view === 'list');
      document.getElementById('viewGallery').setAttribute('aria-pressed', view !== 'list');
      document.getElementById('viewList').setAttribute('aria-pressed', view === 'list');
      storage.setItem('story_view', view);
    };
    setStoryView(storage.getItem('story_view') || 'gallery');
    document.getElementById('viewGallery').addEventListener('click', () => setStoryView('gallery'));
    document.getElementById('viewList').addEventListener('click', () => setStoryView('list'));

    document.getElementById('savedBooksOnly')?.addEventListener('change', renderBooksSection);
    window.addEventListener('pagehide', persistBookScroll);
    // Mode Switcher Buttons
    modeStoryBtn.addEventListener('click', () => switchMode('story'));
    if (modeBookBtn) modeBookBtn.addEventListener('click', () => switchMode('book'));
    modeVideoBtn.addEventListener('click', () => switchMode('video'));

    // Debounced Search Input (140ms avoids IME input lag)
    const performSearch = debounce(() => {
      if (currentMode === 'story') {
        updateStoriesData();
      } else if (currentMode === 'book') {
        renderBooksSection();
      } else {
        updateVideosData();
      }
    }, 140);

    searchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value.trim();
      if (searchClearBtn) {
        searchClearBtn.style.display = searchQuery ? 'flex' : 'none';
      }
      performSearch();
    });

    if (searchClearBtn) {
      searchClearBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        searchClearBtn.style.display = 'none';
        searchInput.focus();
        if (currentMode === 'story') {
          updateStoriesData();
        } else if (currentMode === 'book') {
          renderBooksSection();
        } else {
          updateVideosData();
        }
      });
    }

    // Command Palette Trigger
    if (btnOpenCommandPalette) {
      btnOpenCommandPalette.addEventListener('click', openCommandPalette);
    }

    // Continue Reading Banner
    if (btnContinueStory) {
      btnContinueStory.addEventListener('click', () => {
        if (currentMode === 'story') {
          const lastId = parseInt(storage.getItem('shinji_last_story'), 10);
          const story = (typeof STORIES_DATA !== 'undefined' ? STORIES_DATA : []).find(s => s.id === lastId);
          if (story) openStoryModal(story);
        } else if (currentMode === 'book') {
          const lastBookJson = storage.getItem('shinji_last_read_book');
          if (lastBookJson) {
            try {
              const lastInfo = JSON.parse(lastBookJson);
              openBookReader(lastInfo.bookId, lastInfo.chapterIndex);
            } catch (err) {}
          } else {
            openBookReader('lectures', 0);
          }
        } else {
          const lastVidId = parseInt(storage.getItem('shinji_last_video'), 10);
          const video = (typeof LECTURE_DATA !== 'undefined' ? LECTURE_DATA : []).find(v => v.id === lastVidId);
          if (video) openVideoModal(video);
        }
      });
    }

    // Story Chapter Filters
    chapFilterBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const targetBtn = e.currentTarget;
        chapFilterBtns.forEach(b => b.classList.remove('active'));
        targetBtn.classList.add('active');
        storyChapter = targetBtn.dataset.chapter;
        updateStoriesData();
      });
    });

    // Video Category Filters
    filterBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        filterBtns.forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        videoCategory = e.target.dataset.category;
        updateVideosData();
      });
    });

    // 🚀 Event Delegation on Story Grid
    if (storyGrid) {
      storyGrid.addEventListener('click', (e) => {
        const starBtn = e.target.closest('.card-star-btn');
        if (starBtn) {
          e.stopPropagation();
          const storyId = parseInt(starBtn.dataset.id, 10);
          if (storyId) toggleBookmark(storyId);
          return;
        }
        const card = e.target.closest('.story-card');
        if (card) {
          const storyId = parseInt(card.dataset.id, 10);
          const story = (typeof STORIES_DATA !== 'undefined' ? STORIES_DATA : []).find(s => s.id === storyId);
          if (story) openStoryModal(story);
        }
      });
    }

    // 🚀 Event Delegation on Book Chapters Grid
    if (bookChaptersGrid) {
      bookChaptersGrid.addEventListener('click', (e) => {
        const card = e.target.closest('.book-chapter-card');
        if (card) {
          const bookId = card.dataset.bookId;
          const chapIndex = parseInt(card.dataset.chapIndex, 10);
          openBookReader(bookId, chapIndex);
        }
      });
    }

    // 🚀 Event Delegation on Video Grid
    if (videoGrid) {
      videoGrid.addEventListener('click', (e) => {
        const card = e.target.closest('.card');
        if (card) {
          const vidId = parseInt(card.dataset.id, 10);
          const video = (typeof LECTURE_DATA !== 'undefined' ? LECTURE_DATA : []).find(v => v.id === vidId);
          if (video) openVideoModal(video);
        }
      });
    }

    // Story Viewer Events
    if (storyModalCloseBtn) storyModalCloseBtn.addEventListener('click', closeStoryModal);
    if (storyPrevBtn) storyPrevBtn.addEventListener('click', () => navigateStory(-1));
    if (storyNextBtn) storyNextBtn.addEventListener('click', () => navigateStory(1));
    if (btnBookmarkStory) btnBookmarkStory.addEventListener('click', toggleCurrentStoryBookmark);
    if (btnThemeSelector) btnThemeSelector.addEventListener('click', cycleViewerTheme);
    if (btnToggleFullscreen) btnToggleFullscreen.addEventListener('click', toggleFullscreen);
    if (storyModalImage) storyModalImage.addEventListener('dblclick', toggleFullscreen);
    if (btnToggleTranslation) btnToggleTranslation.addEventListener('click', toggleTranslationDrawer);
    if (btnCloseDrawer) btnCloseDrawer.addEventListener('click', closeTranslationDrawer);
    if (btnFontDecrease) btnFontDecrease.addEventListener('click', () => adjustFontSize(-15));
    if (btnFontIncrease) btnFontIncrease.addEventListener('click', () => adjustFontSize(15));
    if (btnCopyStoryText) btnCopyStoryText.addEventListener('click', copyCurrentStoryText);
    if (btnShareStory) btnShareStory.addEventListener('click', shareCurrentStoryLink);

    // E-Book Reader Modal Events
    if (bookReaderCloseBtn) bookReaderCloseBtn.addEventListener('click', closeBookReader);
    if (btnToggleBookToc) btnToggleBookToc.addEventListener('click', toggleBookToc);
    if (btnCloseTocMobile) btnCloseTocMobile.addEventListener('click', () => {
      if (bookTocSidebar) bookTocSidebar.classList.remove('toc-open');
    });
    if (btnBookOpenToc) btnBookOpenToc.addEventListener('click', toggleBookToc);
    if (btnBookPrevChapter) btnBookPrevChapter.addEventListener('click', () => navigateBookChapter(-1));
    if (btnBookNextChapter) btnBookNextChapter.addEventListener('click', () => navigateBookChapter(1));
    if (btnBookmarkBookChapter) btnBookmarkBookChapter.addEventListener('click', toggleCurrentBookBookmark);
    if (btnBookThemeSelector) btnBookThemeSelector.addEventListener('click', cycleBookTheme);
    if (btnBookFontDecrease) btnBookFontDecrease.addEventListener('click', () => adjustBookFontSize(-10));
    if (btnBookFontIncrease) btnBookFontIncrease.addEventListener('click', () => adjustBookFontSize(10));
    if (btnToggleBookFullscreen) btnToggleBookFullscreen.addEventListener('click', toggleBookFullscreen);
    if (btnCopyBookText) btnCopyBookText.addEventListener('click', copyCurrentBookText);

    // Reading Progress Listener on E-Book Content Canvas (RAF Throttled)
    if (bookContentCanvas) {
      bookContentCanvas.addEventListener('scroll', updateReadingProgress, { passive: true });
      bookContentCanvas.addEventListener('scroll', persistBookScroll, { passive: true });
    }

    // Video Modal Events
    if (videoModalCloseBtn) videoModalCloseBtn.addEventListener('click', closeVideoModal);
    if (videoModalBackdrop) {
      videoModalBackdrop.addEventListener('click', (e) => {
        if (e.target === videoModalBackdrop) closeVideoModal();
      });
    }

    // Global Keydown Shortcut Handler
    document.addEventListener('keydown', handleGlobalKeydown);

    // Scroll-to-Top Button (RAF Throttled)
    let scrollRafPending = false;
    window.addEventListener('scroll', () => {
      if (!scrollRafPending) {
        scrollRafPending = true;
        requestAnimationFrame(() => {
          if (window.scrollY > 400) {
            scrollTopBtn.classList.add('visible');
          } else {
            scrollTopBtn.classList.remove('visible');
          }
          scrollRafPending = false;
        });
      }
    }, { passive: true });

    if (scrollTopBtn) {
      scrollTopBtn.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }
  }

  // ==========================================
  // 5. IntersectionObserver for Infinite Scroll
  // ==========================================
  function setupIntersectionObservers() {
    if ('IntersectionObserver' in window) {
      const observerOptions = {
        root: null,
        rootMargin: '400px 0px',
        threshold: 0.01
      };

      const storyObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting && currentMode === 'story' && !isStoryLoading) {
            renderNextStoryChunk();
          }
        });
      }, observerOptions);

      if (storyLoadingTrigger) storyObserver.observe(storyLoadingTrigger);

      const videoObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting && currentMode === 'video' && !isVideoLoading) {
            renderNextVideoChunk();
          }
        });
      }, observerOptions);

      if (videoLoadingTrigger) videoObserver.observe(videoLoadingTrigger);
    }
  }

  // ==========================================
  // 6. Mode Switching Logic
  // ==========================================
  async function switchMode(mode) {
    const request = ++modeRequest;
    if (currentMode === mode) return true;
    try {
      const rows = await window.loadShinjiData(mode);
      if (request !== modeRequest) return false;
      if (mode === 'book') activeBooks = rows;
    } catch {
      if (request === modeRequest) {
        const message = '자료를 불러오지 못했어요. 메뉴를 다시 선택해주세요.';
        heroSubtitle.textContent = message;
        Simsang.announce(message);
      }
      return false;
    }
    currentMode = mode;

    modeStoryBtn.classList.toggle('active', mode === 'story');
    if (modeBookBtn) modeBookBtn.classList.toggle('active', mode === 'book');
    modeVideoBtn.classList.toggle('active', mode === 'video');

    storiesSection.style.display = mode === 'story' ? 'block' : 'none';
    if (booksSection) booksSection.style.display = mode === 'book' ? 'block' : 'none';
    videosSection.style.display = mode === 'video' ? 'block' : 'none';

    // Update Hero Banner
    if (mode === 'story') {
      heroTitle.textContent = '다카하시 신지';
      heroSubtitle.textContent = '이야기를 읽고, 책을 펼치고, 목소리를 듣는 공간.';
      totalCountEl.textContent = '237';
      subStat1.textContent = '5개 장 체계';
      subStat2.textContent = '237편 만화 요약 & 번역 전문 1:1';
      searchInput.placeholder = '이야기 번호, 제목, 키워드 검색...';
    } else if (mode === 'book') {
      heroTitle.textContent = '책을 펼치다';
      heroSubtitle.textContent = '강연록 대전집, 강연집, 신·부활. 세 권의 책에서 이어지는 사유.';
      totalCountEl.textContent = `${activeBooks.length}`;
      subStat1.textContent = '대전집 56항목 · 강연집 11항목 · 신·부활 13항목 (총 80항목)';
      subStat2.textContent = '목차 · 본문 검색 · 책갈피';
      searchInput.placeholder = '서적 챕터, 강연 제목, 신리 키워드 검색...';
      renderBooksSection();
    } else {
      heroTitle.textContent = '목소리로 만나다';
      heroSubtitle.textContent = '47개의 영상과 음원. 회차를 선택하고 제공된 목차를 따라 들어보세요.';
      totalCountEl.textContent = '47';
      subStat1.textContent = '노래 · DVD · CD 전편';
      subStat2.textContent = '초단위 타임스탬프 목차 지원';
      searchInput.placeholder = '강연 번호, 제목, 강연 주제 검색...';
    }

    if (mode === 'story') updateStoriesData();
    if (mode === 'video') updateVideosData();
    checkContinueReading();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return true;
  }

  // ==========================================
  // 7. Books Library Section Logic
  // ==========================================
  function renderBooksSection() {
    if (!booksSection || activeBooks.length === 0) return;

    // 1. Render Book Tabs
    if (bookNavTabs) {
      bookNavTabs.innerHTML = '';
      const tabsFragment = document.createDocumentFragment();
      activeBooks.forEach(book => {
        const icon = book.id === 'lectures' ? '📜' : book.id === 'lectures_10' ? '📖' : '✨';
        const btn = document.createElement('button');
        btn.className = `book-tab-btn ${book.id === currentBookId ? 'active' : ''}`;
        btn.innerHTML = `
          <span class="book-tab-icon">${icon}</span>
          <div class="book-tab-text">
            <span class="book-tab-title">${book.title}</span>
            <span class="book-tab-meta">${book.badge} · ${book.totalChapters}개 챕터</span>
          </div>
        `;
        btn.addEventListener('click', () => {
          currentBookId = book.id;
          renderBooksSection();
        });
        tabsFragment.appendChild(btn);
      });
      bookNavTabs.appendChild(tabsFragment);
    }

    const currentBook = activeBooks.find(b => b.id === currentBookId) || activeBooks[0];

    // 2. Render Spotlight Hero Card
    if (bookSpotlightCard) {
      bookSpotlightCard.innerHTML = `
        <div class="book-spotlight-inner">
          <div class="book-cover-graphic" style="background: ${currentBook.coverGradient}; border-color: ${currentBook.accentColor};">
            <span class="cover-badge">${currentBook.badge}</span>
            <div class="cover-title-group">
              <h4 class="cover-title">${currentBook.title}</h4>
              <p class="cover-author">${currentBook.author}</p>
            </div>
          </div>
          <div class="book-spotlight-info">
            <div class="spotlight-badge-row">
              <span class="spotlight-badge">${currentBook.badge}</span>
              <span class="spotlight-pages">📄 총 ${currentBook.totalPages}쪽 · ${currentBook.totalChapters}개 챕터 완역</span>
            </div>
            <h2 class="spotlight-title">${currentBook.title}</h2>
            <p class="spotlight-subtitle">${currentBook.subtitle || currentBook.origTitle}</p>
            <p class="spotlight-desc">${currentBook.description}</p>
            <div class="spotlight-cta-row">
              <button class="btn-read-start" id="btnSpotlightReadStart">
                <span>처음부터 읽기 →</span>
              </button>
            </div>
          </div>
        </div>
      `;

      const readStartBtn = document.getElementById('btnSpotlightReadStart');
      if (readStartBtn) {
        readStartBtn.addEventListener('click', () => {
          openBookReader(currentBook.id, 0);
        });
      }
    }

    // 3. Render Chapter Cards
    if (bookChaptersGrid) {
      bookChaptersGrid.innerHTML = '';
      let chapters = currentBook.chapters;
      if (document.getElementById('savedBooksOnly')?.checked) chapters = chapters.filter(c => bookmarkedBookChapters.includes(`${currentBook.id}-${c.id}`));

      // Filter by search query if present
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        chapters = chapters.filter(c => 
          c.title.toLowerCase().includes(q) ||
          c.number.toLowerCase().includes(q) ||
          (c.origTitle && c.origTitle.toLowerCase().includes(q)) ||
          (c.summary && c.summary.toLowerCase().includes(q)) ||
          (c.paragraphs || []).some(p => p.toLowerCase().includes(q)) ||
          (c.tags && c.tags.some(t => t.toLowerCase().includes(q)))
        );
      }

      if (bookChaptersGridTitle) {
        bookChaptersGridTitle.textContent = `『${currentBook.title}』 수록 챕터`;
      }
      if (bookChaptersCountTag) {
        bookChaptersCountTag.textContent = `총 ${chapters.length}개 챕터`;
      }

      if (chapters.length === 0) {
        bookChaptersGrid.innerHTML = `
          <div class="empty-state-card">
            <div class="empty-state-icon">🔍</div>
            <h3 class="empty-state-title">검색된 챕터가 없습니다</h3>
            <p class="empty-state-desc">‘${escapeHtml(searchQuery)}’ 키워드와 일치하는 서적 챕터를 찾을 수 없습니다.</p>
          </div>
        `;
        return;
      }

      const chapterFragment = document.createDocumentFragment();
      const BOOK_THEMES = [
        { id: 'mind', label: '마음·팔정도·반성', desc: '마음의 구조, 팔정도, 반성과 자기 정화', re: /마음|팔정도|반성|상념|의식|조화|사랑|자비|평화|기도|수행/ },
        { id: 'spirit', label: '영혼·전생·사후세계', desc: '영혼의 영원성, 전생, 천상계와 저승의 세계', re: /영혼|전생|사후|저승|천상|영계|죽음|부활|수호령|지도령|천사|빛의/ },
        { id: 'truth', label: '신리·우주·예언', desc: '우주의 법칙, 신리, 인류와 지구의 사명', re: /신리|우주|법칙|진리|창조|신|메시아|석가|예수|모세|예언|인류|지구|정법/ },
        { id: 'life', label: '가정·일상 실천', desc: '가정, 부부, 부모자식, 직장, 인간관계 속의 정법', re: /가정|부부|부모|자녀|아이|가족|일상|사회|직장|인간관계|행복|삶|인생/ },
        { id: 'healing', label: '치유·조화', desc: '병의 원인과 마음의 치유, 영적 각성', re: /병|치유|건강|고통|괴로움|악령|빙의|기적|치병|조화/ },
      ];
      function classifyBookChapter(c) {
        const hay = `${c.title || ''} ${c.summary || ''} ${(c.tags || []).join(' ')}`;
        for (const t of BOOK_THEMES) {
          if (t.re.test(hay)) return t.id;
        }
        return 'truth';
      }
      if (!window._shinjiBookTheme) window._shinjiBookTheme = 'order';
      const themeBar = document.getElementById('bookThemeFilters');
      if (themeBar) {
        const counts = {};
        chapters.forEach(c => { const tid = classifyBookChapter(c); counts[tid] = (counts[tid] || 0) + 1; });
        const pills = [
          `<button type="button" class="shinji-theme-btn ${window._shinjiBookTheme === 'order' ? 'active' : ''}" data-btheme="order">목차순 <small>${chapters.length}</small></button>`,
          `<button type="button" class="shinji-theme-btn ${window._shinjiBookTheme === 'all' ? 'active' : ''}" data-btheme="all">주제별 전체 <small>${chapters.length}</small></button>`,
          ...BOOK_THEMES.filter(t => counts[t.id]).map(t =>
            `<button type="button" class="shinji-theme-btn ${window._shinjiBookTheme === t.id ? 'active' : ''}" data-btheme="${t.id}">${t.label} <small>${counts[t.id]}</small></button>`
          ),
        ].join('');
        themeBar.innerHTML = pills;
        themeBar.querySelectorAll('.shinji-theme-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            window._shinjiBookTheme = btn.dataset.btheme;
            renderBooksMode();
          });
        });
      }
      if (window._shinjiBookTheme === 'order') {
        chapters.forEach(chap => {
          const originalIndex = currentBook.chapters.findIndex(c => c.id === chap.id);
          chapterFragment.appendChild(createChapterCard(currentBook, chap, originalIndex));
        });
      } else {
        const activeThemes = BOOK_THEMES.filter(t => window._shinjiBookTheme === 'all' || window._shinjiBookTheme === t.id);
        activeThemes.forEach(t => {
          const group = chapters.filter(c => classifyBookChapter(c) === t.id);
          if (!group.length) return;
          const hdr = document.createElement('div');
          hdr.className = 'shinji-section-divider';
          hdr.innerHTML = `<h4>${t.label} <span class="sec-count">${group.length}편</span></h4><p>${t.desc}</p>`;
          chapterFragment.appendChild(hdr);
          group.forEach(chap => {
            const originalIndex = currentBook.chapters.findIndex(c => c.id === chap.id);
            chapterFragment.appendChild(createChapterCard(currentBook, chap, originalIndex));
          });
        });
      }
      bookChaptersGrid.appendChild(chapterFragment);
    }
  }

  function createChapterCard(book, chap, index) {
    const card = document.createElement('div');
    card.className = 'book-chapter-card';
    card.dataset.bookId = book.id;
    card.dataset.chapIndex = index;
    card.tabIndex = 0; card.setAttribute('role', 'button');
    card.setAttribute('aria-label', chap.title);
    card.addEventListener('keydown', e => { if (e.target === card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openBookReader(book.id, index); } });

    const tagsHtml = (chap.tags || []).map(t => `<span class="chap-tag-pill">#${t}</span>`).join('');

    card.innerHTML = `
      <div>
        <div class="chap-card-top">
          <span class="chap-card-num">${chap.number}</span>
          <span class="chap-card-time">⏱️ ${chap.readingTime || '약 15분'}</span>
        </div>
        <h3 class="chap-card-title">${chap.title}</h3>
        ${chap.origTitle ? `<p class="chap-card-orig-title">${chap.origTitle}</p>` : ''}
        <p class="chap-card-summary">${chap.summary || ''}</p>
        <div class="chap-card-tags">${tagsHtml}</div>
      </div>
      <div class="chap-card-footer">
        <span class="chap-card-pages">${chap.origPages || chap.pageRange || ''}</span>
        <button class="chap-card-read-btn" aria-label="전문 읽기">
          <span>전문 읽기</span>
          <span>➔</span>
        </button>
      </div>
    `;
    return card;
  }

  // ==========================================
  // 8. Premium E-Book Reader Modal Logic
  // ==========================================
  function openBookReader(bookId, chapterIndex = 0) {
    const book = activeBooks.find(b => b.id === bookId) || activeBooks[0];
    if (!book || !book.chapters || book.chapters.length === 0) return;

    persistBookScroll();
    currentReadingBook = book;
    currentReadingChapterIndex = Math.max(0, Math.min(chapterIndex, book.chapters.length - 1));

    if (!bookReaderModal) return;

    // Set theme and font
    applyBookReaderTheme(bookReaderTheme);
    applyBookFontSize(bookFontSizePercent);

    // Update modal top bar info
    if (readerBookBadge) readerBookBadge.textContent = book.title;
    if (tocSidebarBookTitle) tocSidebarBookTitle.textContent = book.title;
    if (tocSidebarBadge) tocSidebarBadge.textContent = book.badge;

    // Render TOC Sidebar items
    renderBookTocItems();

    // Render Chapter Content
    renderBookReaderChapter(currentReadingChapterIndex);

    // Show Reader Modal
    bookReaderModal.style.display = 'flex';
    Simsang.highlightReading(artParagraphsContainer);
    document.body.style.overflow = 'hidden';

    // Save last read info
    storage.setItem('shinji_last_read_book', JSON.stringify({
      bookId: book.id,
      bookTitle: book.title,
      chapterIndex: currentReadingChapterIndex,
      chapterTitle: book.chapters[currentReadingChapterIndex].title
    }));
    checkContinueReading();

    // Deep link URL Hash
    if (history.replaceState) {
      Simsang.navigate(`#book-${book.id}-${book.chapters[currentReadingChapterIndex].id}`);Simsang.visit('신지 도서 · '+document.getElementById('artChapterTitle').textContent);
    }
  }

  function renderBookTocItems() {
    if (!bookTocItemsList || !currentReadingBook) return;
    bookTocItemsList.innerHTML = '';
    const fragment = document.createDocumentFragment();

    currentReadingBook.chapters.forEach((chap, idx) => {
      const btn = document.createElement('button');
      btn.className = `toc-item-btn ${idx === currentReadingChapterIndex ? 'active' : ''}`;
      btn.innerHTML = `
        <span class="toc-item-num">${chap.number}</span>
        <span class="toc-item-title">${chap.title}</span>
        <span class="toc-item-meta">${chap.origPages || chap.pageRange || ''} · ${chap.readingTime || ''}</span>
      `;
      btn.addEventListener('click', () => {
        persistBookScroll();
        currentReadingChapterIndex = idx;
        renderBookReaderChapter(idx);
        renderBookTocItems();
        // On mobile, close TOC after selecting
        if (window.innerWidth <= 1024 && bookTocSidebar) {
          bookTocSidebar.classList.remove('toc-open');
        }
      });
      fragment.appendChild(btn);
    });
    bookTocItemsList.appendChild(fragment);
  }

  function renderBookReaderChapter(index) {
    if (!currentReadingBook) return;
    const chapter = currentReadingBook.chapters[index];
    if (!chapter) return;

    // Top Bar Meta
    if (readerChapterNumber) readerChapterNumber.textContent = chapter.number;
    if (readerChapterTitle) readerChapterTitle.textContent = chapter.title;

    // Bookmark Button state
    updateBookBookmarkUI(chapter);

    // Article Header
    if (artChapterNumber) artChapterNumber.textContent = chapter.number;
    if (artPageRange) artPageRange.textContent = chapter.origPages || chapter.pageRange || '';
    if (artReadingTime) artReadingTime.textContent = `⏱️ ${chapter.readingTime || '약 15분'}`;
    if (artChapterTitle) artChapterTitle.textContent = chapter.title;
    if (artOrigTitle) {
      artOrigTitle.textContent = chapter.origTitle || '';
      artOrigTitle.style.display = chapter.origTitle ? 'block' : 'none';
    }

    // Tags
    if (artTagsBar) {
      artTagsBar.innerHTML = (chapter.tags || []).map(t => `<span class="chap-tag-pill">#${t}</span>`).join('');
    }

    // Guide Box
    if (artGuideBox && artGuideText) {
      if (chapter.guideNote) {
        artGuideText.textContent = chapter.guideNote;
        artGuideBox.style.display = 'block';
      } else {
        artGuideBox.style.display = 'none';
      }
    }

    // Summary Box
    if (artSummaryBox && artSummaryText) {
      if (chapter.summary) {
        artSummaryText.textContent = chapter.summary;
        artSummaryBox.style.display = 'block';
      } else {
        artSummaryBox.style.display = 'none';
      }
    }

    // Body Paragraphs via Fragment
    if (artParagraphsContainer) {
      artParagraphsContainer.innerHTML = '';
      const pFragment = document.createDocumentFragment();
      (chapter.paragraphs || []).forEach(pText => {
        const p = document.createElement('p');
        if (pText.startsWith('“') || pText.startsWith('"') || pText.startsWith('‘')) {
          p.classList.add('dialogue-para');
        }
        p.textContent = pText;
        pFragment.appendChild(p);
      });
      artParagraphsContainer.appendChild(pFragment);
    }

    // Bottom Navigation
    const prevChap = index > 0 ? currentReadingBook.chapters[index - 1] : null;
    const nextChap = index < currentReadingBook.chapters.length - 1 ? currentReadingBook.chapters[index + 1] : null;

    if (btnBookPrevChapter && btnBookPrevTitle) {
      btnBookPrevChapter.disabled = !prevChap;
      btnBookPrevTitle.textContent = prevChap ? `${prevChap.number} ${prevChap.title}` : '첫 챕터입니다';
    }
    if (btnBookNextChapter && btnBookNextTitle) {
      btnBookNextChapter.disabled = !nextChap;
      btnBookNextTitle.textContent = nextChap ? `${nextChap.number} ${nextChap.title}` : '마지막 챕터입니다';
    }

    // Reset scroll & progress
    if (bookContentCanvas) {
      restoringBookScroll = true;
      const version = ++bookRenderVersion;
      const savedTop = Number(storage.getItem('shinji_scroll_' + currentReadingBook.id + '_' + chapter.id)) || 0;
      requestAnimationFrame(() => {
        if (version !== bookRenderVersion) return;
        bookContentCanvas.scrollTop = Math.max(0, savedTop);
        restoringBookScroll = false;
        updateReadingProgress();
      });
    }
    if (bookReadingProgressBar) {
      bookReadingProgressBar.style.width = '0%';
    }

    Simsang.navigate(`#book-${currentReadingBook.id}-${chapter.id}`);Simsang.visit('신지 도서 · '+document.getElementById('artChapterTitle').textContent);

    // Highlight active in sidebar
    renderBookTocItems();

    // Save Last Read
    storage.setItem('shinji_last_read_book', JSON.stringify({
      bookId: currentReadingBook.id,
      bookTitle: currentReadingBook.title,
      chapterIndex: index,
      chapterTitle: chapter.title
    }));
  }

  function closeBookReader() {
    persistBookScroll();
    checkContinueReading();
    renderBooksSection();
    if (bookReaderModal) {
      bookReaderModal.style.display = 'none';
    }
    document.body.style.overflow = '';
    if (history.replaceState && window.location.hash.startsWith('#book-')) {
      history.replaceState(null, '', window.location.pathname + window.location.search+'#books');
    }
  }

  function navigateBookChapter(direction) {
    if (!currentReadingBook) return;
    const newIdx = currentReadingChapterIndex + direction;
    if (newIdx >= 0 && newIdx < currentReadingBook.chapters.length) {
      persistBookScroll();
      currentReadingChapterIndex = newIdx;
      renderBookReaderChapter(newIdx);
    }
  }

  let progressRafPending = false;
  function updateReadingProgress() {
    if (!bookContentCanvas || !bookReadingProgressBar || progressRafPending) return;
    progressRafPending = true;
    requestAnimationFrame(() => {
      const scrollTop = bookContentCanvas.scrollTop;
      const scrollHeight = bookContentCanvas.scrollHeight - bookContentCanvas.clientHeight;
      if (scrollHeight > 0) {
        const progress = Math.min(100, Math.max(0, Math.round((scrollTop / scrollHeight) * 100)));
        bookReadingProgressBar.style.width = `${progress}%`;
      }
      progressRafPending = false;
    });
  }

  function toggleBookToc() {
    if (!bookTocSidebar) return;
    if (window.innerWidth <= 1024) {
      bookTocSidebar.classList.toggle('toc-open');
    } else {
      isBookTocOpen = !isBookTocOpen;
      bookTocSidebar.classList.toggle('collapsed', !isBookTocOpen);
      if (btnToggleBookToc) {
        btnToggleBookToc.classList.toggle('active', isBookTocOpen);
      }
    }
  }

  function cycleBookTheme() {
    const themes = ['cinema', 'oled', 'sepia'];
    const currentIdx = themes.indexOf(bookReaderTheme);
    const nextTheme = themes[(currentIdx + 1) % themes.length];
    applyBookReaderTheme(nextTheme);
  }

  function applyBookReaderTheme(theme) {
    bookReaderTheme = theme;
    storage.setItem('shinji_book_theme', theme);
    if (bookReaderModal) {
      bookReaderModal.setAttribute('data-theme', theme);
    }
    if (bookThemeLabel) {
      const labels = { cinema: '저녁', oled: '어둡게', sepia: '종이' };
      bookThemeLabel.textContent = labels[theme] || '시네마';
    }
  }

  function adjustBookFontSize(delta) {
    const validSizes = [18, 20, 22, 24];
    let currentIdx = validSizes.indexOf(bookFontSizePercent);
    if (currentIdx === -1) currentIdx = 0; // default 100

    if (delta > 0 && currentIdx < validSizes.length - 1) {
      applyBookFontSize(validSizes[currentIdx + 1]);
    } else if (delta < 0 && currentIdx > 0) {
      applyBookFontSize(validSizes[currentIdx - 1]);
    }
  }

  function applyBookFontSize(size) {
    if(![18,20,22,24].includes(size))size=18;
    bookFontSizePercent = size;
    if(!Simsang.write('simsang-reading-font',size))Simsang.warn();
    if (artParagraphsContainer) {
      artParagraphsContainer.style.fontSize = `${size}px`;
    }
    if (bookFontIndicator) {
      bookFontIndicator.textContent = `${size}px`;
    }
  }

  function toggleBookFullscreen() {
    if (!document.fullscreenElement) {
      if (bookReaderModal.requestFullscreen) {
        bookReaderModal.requestFullscreen();
      } else if (bookReaderModal.webkitRequestFullscreen) {
        bookReaderModal.webkitRequestFullscreen();
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    }
  }

  async function toggleCurrentBookBookmark() {
    if (!currentReadingBook) return;
    const chap = currentReadingBook.chapters[currentReadingChapterIndex];
    const itemKey = `${currentReadingBook.id}-${chap.id}`;

    const result=await Simsang.toggle('simsang-shinji_book_bookmarks',itemKey);if(!result)return;bookmarkedBookChapters=result.rows;showToast(result.added?'책갈피에 저장했어요.':'책갈피를 해제했어요.');
    updateBookBookmarkUI(chap);
  }

  function updateBookBookmarkUI(chapter) {
    if (!btnBookmarkBookChapter || !currentReadingBook) return;
    const itemKey = `${currentReadingBook.id}-${chapter.id}`;
    const isBookmarked = bookmarkedBookChapters.includes(itemKey);
    const starIcon = btnBookmarkBookChapter.querySelector('.btn-star-icon');
    const label = btnBookmarkBookChapter.querySelector('.btn-tool-label');

    if (starIcon) starIcon.textContent = isBookmarked ? '★' : '☆';
    if (label) label.textContent = isBookmarked ? '보관됨' : '보관';
    btnBookmarkBookChapter.classList.toggle('active', isBookmarked);
  }

  function copyCurrentBookText() {
    if (!currentReadingBook) return;
    const chap = currentReadingBook.chapters[currentReadingChapterIndex];
    const textToCopy = `[${currentReadingBook.title}] ${chap.number} ${chap.title}\n\n${(chap.paragraphs || []).join('\n\n')}\n\n- 다카하시 신지 아카이브`;
    
    navigator.clipboard.writeText(textToCopy).then(() => {
      showToast('📋 본문 전문이 클립보드에 복사되었습니다.');
    }).catch(() => {
      showToast('복사에 실패했습니다.');
    });
  }

  // ==========================================
  // 9. Story Archive & Modal Logic
  // ==========================================
  function updateStoriesData() {
    let filtered = (typeof STORIES_DATA !== 'undefined' ? STORIES_DATA : []);

    if (storyChapter === 'bookmark') {
      filtered = filtered.filter(s => bookmarkedIds.includes(s.id));
    } else if (storyChapter !== 'all') {
      filtered = filtered.filter(s => s.chapter === parseInt(storyChapter, 10));
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(s => 
        s.number.toLowerCase().includes(q) ||
        s.title.toLowerCase().includes(q) ||
        (s.origTitle && s.origTitle.toLowerCase().includes(q)) ||
        (s.body && s.body.toLowerCase().includes(q)) ||
        (s.keywords && s.keywords.some(k => k.toLowerCase().includes(q)))
      );
    }

    activeStories = filtered;
    loadedStoryCount = 0;
    storyGrid.innerHTML = '';

    if (chapterInfoBanner) {
      if (storyChapter !== 'all' && storyChapter !== 'bookmark') {
        const chapInfo = getChapterInfo(parseInt(storyChapter, 10));
        chapBannerBadge.textContent = chapInfo.badge;
        chapBannerTitle.textContent = chapInfo.title;
        chapBannerRange.textContent = `${chapInfo.range} (총 ${chapInfo.count}편)`;
        chapBannerFlow.textContent = chapInfo.flow;
        chapterInfoBanner.style.display = 'block';
      } else {
        chapterInfoBanner.style.display = 'none';
      }
    }

    if (activeStories.length === 0) {
      storyGrid.innerHTML = `
        <div class="empty-state-card">
          <div class="empty-state-icon">${storyChapter === 'bookmark' ? '⭐' : '🔍'}</div>
          <h3 class="empty-state-title">${storyChapter === 'bookmark' ? '보관된 이야기가 없습니다' : '검색 결과가 없습니다'}</h3>
          <p class="empty-state-desc">${storyChapter === 'bookmark' ? '이야기 리더에서 별(☆) 아이콘을 눌러 즐겨찾기에 추가해 보세요.' : `‘${escapeHtml(searchQuery)}’ 에 해당하는 이야기를 찾을 수 없습니다.`}</p>
        </div>
      `;
      if (storyLoadingTrigger) storyLoadingTrigger.style.display = 'none';
      return;
    }

    renderNextStoryChunk();
  }

  function renderNextStoryChunk() {
    if (isStoryLoading || loadedStoryCount >= activeStories.length) return;
    isStoryLoading = true;

    const nextChunk = activeStories.slice(loadedStoryCount, loadedStoryCount + STORY_CHUNK);
    const fragment = document.createDocumentFragment();
    let lastChap = loadedStoryCount > 0 ? activeStories[loadedStoryCount - 1].chapter : null;
    nextChunk.forEach(story => {
      if (storyChapter === 'all' && !searchQuery && story.chapter !== lastChap) {
        const ci = getChapterInfo(story.chapter);
        const hdr = document.createElement('div');
        hdr.className = 'shinji-section-divider';
        hdr.innerHTML = `<h4>${ci.badge} · ${ci.title} <span class="sec-count">${ci.range}</span></h4><p>${ci.flow}</p>`;
        fragment.appendChild(hdr);
        lastChap = story.chapter;
      }
      fragment.appendChild(createStoryCard(story));
    });
    storyGrid.appendChild(fragment);

    loadedStoryCount += nextChunk.length;
    isStoryLoading = false;

    if (storyLoadingTrigger) {
      storyLoadingTrigger.style.display = loadedStoryCount < activeStories.length ? 'block' : 'none';
    }
  }

  function createStoryCard(story) {
    const card = document.createElement('div');
    card.className = `story-card chap-${story.chapter}`;
    card.dataset.id = story.id;
    card.tabIndex = 0; card.setAttribute('role', 'button');
    card.setAttribute('aria-label', story.title);
    card.addEventListener('keydown', e => { if (e.target === card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openStoryModal(story); } });

    const isBookmarked = bookmarkedIds.includes(story.id);
    const storyNumStr = story.num || String(story.id).padStart(3, '0');
    const thumbUrl = story.thumb || story.thumbImage || `images/stories/thumbs/${storyNumStr}.webp`;
    const fullUrl = story.image || story.fullImage || `images/stories/${storyNumStr}.webp`;

    card.innerHTML = `
      <div class="story-card-thumb-wrap">
        <img src="${thumbUrl}" alt="${escapeHtml(story.title)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${fullUrl}'">
        <div class="story-card-badges">
          <span class="story-num-pill">${story.number}</span>
          <span class="story-chap-pill chap-${story.chapter}">제${story.chapter}장</span>
        </div>
        <button class="card-star-btn ${isBookmarked ? 'active' : ''}" data-id="${story.id}" title="보관함 저장" aria-label="보관함 저장">
          ${isBookmarked ? '★' : '☆'}
        </button>
        <span class="story-media-tag">만화 요약</span>
      </div>
      <div class="story-card-content">
        <h3 class="story-card-title">${story.title}</h3>
        ${story.origTitle ? `<p class="story-card-orig-title">${story.origTitle}</p>` : ''}
        <p class="story-card-summary">${story.body ? story.body.substring(0, 95) + '...' : ''}</p>
        <div class="story-card-footer">
          <span class="chap-card-time">한국어 번역</span>
          <span class="story-card-read-btn">
            <span>읽기</span>
            <span>➔</span>
          </span>
        </div>
      </div>
    `;
    return card;
  }

  function openStoryModal(story) {
    storySequence = activeStories.some(s => s.id === story.id) ? [...activeStories] : [...STORIES_DATA];
    currentStoryIndex = storySequence.findIndex(s => s.id === story.id);
    renderStoryModalContent(story);

    storyModalBackdrop.classList.add('active');
    document.body.style.overflow = 'hidden';

    // Save last read story
    storage.setItem('shinji_last_story', story.id);
    checkContinueReading();

    if (history.replaceState) {
      Simsang.navigate(`#story-${String(story.id).padStart(3, '0')}`);Simsang.visit('신지 이야기 · '+story.title);
    }
  }

  function renderStoryModalContent(story) {
    const storyNumStr = story.num || String(story.id).padStart(3, '0');
    const fullUrl = story.image || story.fullImage || `images/stories/${storyNumStr}.webp`;
    const thumbUrl = story.thumb || story.thumbImage || `images/stories/thumbs/${storyNumStr}.webp`;

    storyModalChapBadge.textContent = `제${story.chapter}장`;
    storyModalNumber.textContent = story.number;
    storyModalTitle.textContent = story.title;
    storyModalIndex.textContent = `${storyNumStr} / 237`;
    storyModalImage.src = fullUrl;
    storyModalImage.alt = `${story.number} ${story.title} 요약 만화`;
    storyModalImage.onerror = function() {
      this.onerror = null;
      this.src = thumbUrl;
    };

    if (metaOrigTitle) metaOrigTitle.textContent = story.origTitle || '';
    if (metaContentType) metaContentType.textContent = story.contentType || '-';
    if (storyModalBodyText) {
      storyModalBodyText.innerHTML = (story.paragraphs || [story.body]).map(p => `<p>${p}</p>`).join('');
      adjustFontSize(0);
      Simsang.highlightReading(storyModalBodyText);
    }

    if (storyModalNotes && storyCommentarySection) {
      if (story.notes) {
        let notesArr = [];
        if (Array.isArray(story.notes)) {
          notesArr = story.notes;
        } else if (typeof story.notes === 'string' && story.notes.trim()) {
          notesArr = story.notes.split('\n').map(n => n.trim()).filter(n => n.length > 0);
        }
        if (notesArr.length > 0) {
          storyModalNotes.innerHTML = notesArr.map(n => `<li>${n.replace(/^[•\-\*]\s*/, '')}</li>`).join('');
          storyCommentarySection.style.display = 'block';
        } else {
          storyCommentarySection.style.display = 'none';
        }
      } else {
        storyCommentarySection.style.display = 'none';
      }
    }

    updateStoryBookmarkButton(story.id);
    storage.setItem('shinji_last_story', String(story.id));
    Simsang.navigate(`#story-${String(story.id).padStart(3, '0')}`);Simsang.visit('신지 이야기 · '+story.title);
    checkContinueReading();
    storyPrevBtn.disabled = currentStoryIndex <= 0;
    storyNextBtn.disabled = currentStoryIndex >= storySequence.length - 1;
  }

  function closeStoryModal() {
    storyModalBackdrop.classList.remove('active');
    document.body.style.overflow = '';
    closeTranslationDrawer();
    if (history.replaceState && window.location.hash.startsWith('#story-')) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }

  function navigateStory(direction) {
    const newIdx = currentStoryIndex + direction;
    if (newIdx >= 0 && newIdx < storySequence.length) {
      currentStoryIndex = newIdx;
      renderStoryModalContent(storySequence[newIdx]);
    }
  }

  function toggleTranslationDrawer() {
    isTranslationDrawerOpen = !isTranslationDrawerOpen;
    storyModalBody.classList.toggle('drawer-open', isTranslationDrawerOpen);
    btnToggleTranslation.classList.toggle('active', isTranslationDrawerOpen);
  }

  function closeTranslationDrawer() {
    isTranslationDrawerOpen = false;
    storyModalBody.classList.remove('drawer-open');
    btnToggleTranslation.classList.remove('active');
  }

  function adjustFontSize(delta) {
    const validSizes = [18, 20, 22, 24];
    let currentIdx = validSizes.indexOf(currentFontSizePercent);
    if (currentIdx === -1) currentIdx = 0;

    if (delta > 0 && currentIdx < validSizes.length - 1) {
      currentFontSizePercent = validSizes[currentIdx + 1];
    } else if (delta < 0 && currentIdx > 0) {
      currentFontSizePercent = validSizes[currentIdx - 1];
    }

    if(![18,20,22,24].includes(currentFontSizePercent))currentFontSizePercent=18;
    if(!Simsang.write('simsang-reading-font',currentFontSizePercent))Simsang.warn();
    if (storyModalBodyText) {
      storyModalBodyText.style.fontSize = `${currentFontSizePercent}px`;
    }
    if (fontIndicator) {
      fontIndicator.textContent = `${currentFontSizePercent}px`;
    }
  }

  function copyCurrentStoryText() {
    const currentStory = storySequence[currentStoryIndex];
    if (!currentStory) return;
    const textToCopy = `[다카하시 신지 이야기 ${currentStory.number}] ${currentStory.title}\n\n${currentStory.body}\n\n- 다카하시 신지 웹 아카이브`;
    navigator.clipboard.writeText(textToCopy).then(() => {
      showToast('📋 번역 전문이 복사되었습니다.');
    });
  }

  function shareCurrentStoryLink() {
    const currentStory = storySequence[currentStoryIndex];
    if (!currentStory) return;
    const url = `${window.location.origin}${window.location.pathname}#story-${String(currentStory.id).padStart(3, '0')}`;
    navigator.clipboard.writeText(url).then(() => {
      showToast('🔗 이야기 공유 링크가 복사되었습니다.');
    });
  }

  // ==========================================
  // 10. Story Bookmarks & Themes
  // ==========================================
  window.addEventListener('storage',e=>{if(e.key==='simsang-shinji_bookmarks'){bookmarkedIds=readArray('shinji_bookmarks');updateBookmarkCountPill();if(currentMode==='story')updateStoriesData();}if(e.key==='simsang-shinji_book_bookmarks'){bookmarkedBookChapters=readArray('shinji_book_bookmarks');if(currentReadingBook)updateBookBookmarkUI(currentReadingBook.chapters[currentReadingChapterIndex]);}});
  async function toggleBookmark(storyId) {
    const result=await Simsang.toggle('simsang-shinji_bookmarks',storyId);if(!result)return;const idx=result.added?-1:0;bookmarkedIds=result.rows;showToast(result.added?'책갈피에 저장했어요.':'책갈피를 해제했어요.');
    updateBookmarkCountPill();
    if (currentMode === 'story' && storyChapter === 'bookmark') {
      updateStoriesData();
    } else {
      document.querySelectorAll(`.card-star-btn[data-id="${storyId}"]`).forEach(btn => {
        btn.classList.toggle('active', idx === -1);
        btn.textContent = idx === -1 ? '★' : '☆';
      });
    }
  }

  function toggleCurrentStoryBookmark() {
    const currentStory = storySequence[currentStoryIndex];
    if (currentStory) toggleBookmark(currentStory.id);
  }

  function updateStoryBookmarkButton(storyId) {
    if (!btnBookmarkStory) return;
    const isBookmarked = bookmarkedIds.includes(storyId);
    const starIcon = btnBookmarkStory.querySelector('.btn-star-icon');
    const label = btnBookmarkStory.querySelector('.btn-tool-label');
    if (starIcon) starIcon.textContent = isBookmarked ? '★' : '☆';
    if (label) label.textContent = isBookmarked ? '보관됨' : '보관';
    btnBookmarkStory.classList.toggle('active', isBookmarked);
  }

  function updateBookmarkCountPill() {
    if (bookmarkCountPill) {
      bookmarkCountPill.textContent = bookmarkedIds.length.toString();
    }
  }

  function cycleViewerTheme() {
    const themes = ['cinema', 'oled', 'sepia'];
    const currentIdx = themes.indexOf(currentViewerTheme);
    const nextTheme = themes[(currentIdx + 1) % themes.length];
    applyViewerTheme(nextTheme);
  }

  function applyViewerTheme(theme) {
    currentViewerTheme = theme;
    storage.setItem('shinji_viewer_theme', theme);
    if (storyModalBackdrop) {
      storyModalBackdrop.setAttribute('data-theme', theme);
    }
    if (themeLabel) {
      const labels = { cinema: '저녁', oled: '어둡게', sepia: '종이' };
      themeLabel.textContent = labels[theme] || '시네마';
    }
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      if (storyModalBackdrop.requestFullscreen) {
        storyModalBackdrop.requestFullscreen();
      } else if (storyModalBackdrop.webkitRequestFullscreen) {
        storyModalBackdrop.webkitRequestFullscreen();
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    }
  }

  // ==========================================
  // 11. Video Lectures Section Logic
  // ==========================================
  function updateVideosData() {
    let filtered = (typeof LECTURE_DATA !== 'undefined' ? LECTURE_DATA : []);

    if (videoCategory !== 'all') {
      filtered = filtered.filter(v => v.category === videoCategory);
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(v => 
        v.number.toLowerCase().includes(q) ||
        v.title.toLowerCase().includes(q) ||
        (v.titleJp && v.titleJp.toLowerCase().includes(q)) ||
        (v.summary && v.summary.toLowerCase().includes(q)) ||
        (v.tags && v.tags.some(t => t.toLowerCase().includes(q)))
      );
    }

    activeLectures = filtered;
    loadedVideoCount = 0;
    videoGrid.innerHTML = '';

    if (activeLectures.length === 0) {
      videoGrid.innerHTML = `
        <div class="empty-state-card">
          <div class="empty-state-icon">🎬</div>
          <h3 class="empty-state-title">검색된 강연이 없습니다</h3>
          <p class="empty-state-desc">‘${escapeHtml(searchQuery)}’ 에 해당하는 강연 영상을 찾을 수 없습니다.</p>
        </div>
      `;
      if (videoLoadingTrigger) videoLoadingTrigger.style.display = 'none';
      return;
    }

    renderNextVideoChunk();
  }

  function renderNextVideoChunk() {
    if (isVideoLoading || loadedVideoCount >= activeLectures.length) return;
    isVideoLoading = true;

    const nextChunk = activeLectures.slice(loadedVideoCount, loadedVideoCount + VIDEO_CHUNK);
    const fragment = document.createDocumentFragment();
    nextChunk.forEach(lecture => {
      fragment.appendChild(createVideoCard(lecture));
    });
    videoGrid.appendChild(fragment);

    loadedVideoCount += nextChunk.length;
    isVideoLoading = false;

    if (videoLoadingTrigger) {
      videoLoadingTrigger.style.display = loadedVideoCount < activeLectures.length ? 'block' : 'none';
    }
  }

  function createVideoCard(item) {
    const card = document.createElement('div');
    card.className = 'card';
    card.dataset.id = item.id;
    card.tabIndex = 0; card.setAttribute('role', 'button');
    card.setAttribute('aria-label', item.title);
    card.addEventListener('keydown', e => { if (e.target === card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openVideoModal(item); } });

    const tagsHtml = (item.tags || []).map(tag => `<span class="tag">${tag}</span>`).join('');

    card.innerHTML = `
      <div class="card-thumb-wrap">
        <img class="card-thumb" src="${item.thumbnail}" alt="${escapeHtml(item.title)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='https://img.youtube.com/vi/${item.youtubeId}/hqdefault.jpg'">
        <div class="play-overlay">
          <div class="play-circle">
            <div class="play-triangle"></div>
          </div>
        </div>
        <span class="video-duration">${item.duration}</span>
        <span class="card-badge">${item.category}</span>
      </div>
      <div class="card-content">
        <div class="card-number">${item.number}</div>
        <h3 class="card-title">${item.title}</h3>
        <p class="card-summary">${item.summary}</p>
        <div class="card-tags">${tagsHtml}</div>
      </div>
    `;
    return card;
  }

  function openVideoModal(item) {
    videoModalTitle.textContent = item.title;
    videoModalJpTitle.textContent = item.titleJp;
    playerFrame.src = `https://www.youtube.com/embed/${item.youtubeId}?autoplay=1&enablejsapi=1&rel=0`;

    // Render timestamps
    timestampList.innerHTML = '';
    if (item.timestamps && item.timestamps.length > 0) {
      const tsFragment = document.createDocumentFragment();
      item.timestamps.forEach(ts => {
        const row = document.createElement('div');
        row.className = 'timestamp-item';
        row.innerHTML = `
          <span class="timestamp-time">${ts.time}</span>
          <span class="timestamp-desc">${ts.title}</span>
        `;
        row.addEventListener('click', () => {
          const allRows = timestampList.querySelectorAll('.timestamp-item');
          allRows.forEach(r => r.classList.remove('active'));
          row.classList.add('active');
          playerFrame.src = `https://www.youtube.com/embed/${item.youtubeId}?autoplay=1&start=${ts.seconds}&enablejsapi=1&rel=0`;
        });
        tsFragment.appendChild(row);
      });
      timestampList.appendChild(tsFragment);
    }

    transcriptText.innerHTML = `
      <p style="margin-bottom: 12px; font-weight: 500;">${item.summary}</p>
      <p style="color: var(--text-dim); font-size: 0.82rem;">관련 서적은 책 메뉴에서 읽을 수 있습니다. 영상과 책의 개별 장 사이 대응 관계는 확인 중입니다.</p>
    `;

    videoModalBackdrop.classList.add('active');
    document.body.style.overflow = 'hidden';

    // Save Last Video
    storage.setItem('shinji_last_video', item.id);
    checkContinueReading();

    if (history.replaceState) {
      Simsang.navigate(`#video-${item.id}`);Simsang.visit('신지 영상 · '+item.title);
    }
  }

  function closeVideoModal() {
    videoModalBackdrop.classList.remove('active');
    playerFrame.src = '';
    document.body.style.overflow = '';
    if (history.replaceState && window.location.hash.startsWith('#video-')) {
      history.replaceState(null, '', window.location.pathname + window.location.search+'#videos');
    }
  }

  // ==========================================
  // 12. Universal Command Palette (Ctrl + K)
  // Pre-indexed for sub-millisecond filtering
  // ==========================================
  function buildCmdIndex() {
    if (cmdIndexCache) return cmdIndexCache;
    const index = [];

    // 1. Stories (237)
    (typeof STORIES_DATA !== 'undefined' ? STORIES_DATA : []).forEach(s => {
      index.push({
        type: 'story',
        searchStr: `${s.number} ${s.title} ${s.origTitle || ''} ${(s.keywords || []).join(' ')}`.toLowerCase(),
        categoryLabel: `📖 이야기 #${s.id}`,
        title: `${s.number} ${s.title}`,
        meta: `제${s.chapter}장`,
        action: () => {
          switchMode('story');
          openStoryModal(s);
        }
      });
    });

    // 2. Books & Chapters
    activeBooks.forEach(b => {
      (b.chapters || []).forEach((c, idx) => {
        index.push({
          type: 'book',
          searchStr: `${b.title} ${c.number} ${c.title} ${c.origTitle || ''} ${(c.tags || []).join(' ')}`.toLowerCase(),
          categoryLabel: `📚 ${b.title}`,
          title: `${c.number} ${c.title}`,
          meta: c.origPages || c.pageRange || '',
          action: () => {
            switchMode('book');
            openBookReader(b.id, idx);
          }
        });
      });
    });

    // 3. Videos (47)
    (typeof LECTURE_DATA !== 'undefined' ? LECTURE_DATA : []).forEach(v => {
      index.push({
        type: 'video',
        searchStr: `${v.number} ${v.title} ${v.titleJp || ''} ${v.category} ${(v.tags || []).join(' ')}`.toLowerCase(),
        categoryLabel: `🎬 영상 ${v.category}`,
        title: `${v.number} ${v.title}`,
        meta: v.duration,
        action: () => {
          switchMode('video');
          openVideoModal(v);
        }
      });
    });

    cmdIndexCache = index;
    return cmdIndexCache;
  }

  async function openCommandPalette() {
    try { const rows=await Promise.all(['story','book','video'].map(window.loadShinjiData)); activeBooks=rows[1]; } catch { Simsang.announce('검색 자료를 불러오지 못했어요. 다시 시도해주세요.');return; }
    if (!cmdPaletteModal) return;
    cmdPaletteModal.classList.add('active');
    cmdPaletteInput.value = '';
    cmdPaletteInput.focus();
    renderCmdResults('');
  }

  function closeCommandPalette() {
    if (cmdPaletteModal) cmdPaletteModal.classList.remove('active');
  }

  function renderCmdResults(query) {
    if (!cmdResultsList) return;
    cmdResultsList.innerHTML = '';
    const q = query.toLowerCase().trim();
    const allItems = buildCmdIndex();

    let results = [];
    if (!q) {
      results = allItems.slice(0, 15);
    } else {
      for (let i = 0; i < allItems.length && results.length < 15; i++) {
        if (allItems[i].searchStr.includes(q)) {
          results.push(allItems[i]);
        }
      }
    }

    cmdFilteredItems = results;
    cmdActiveIndex = 0;

    if (cmdFilteredItems.length === 0) {
      cmdResultsList.innerHTML = `
        <div style="padding: 24px; text-align: center; color: var(--text-dim);">
          일치하는 항목이 없습니다.
        </div>
      `;
      return;
    }

    const fragment = document.createDocumentFragment();
    cmdFilteredItems.forEach((item, idx) => {
      const itemEl = document.createElement('div');
      itemEl.className = `cmd-result-item ${idx === 0 ? 'active' : ''}`;
      itemEl.innerHTML = `
        <div class="cmd-item-left">
          <span class="cmd-item-badge">${item.categoryLabel}</span>
          <span class="cmd-item-title">${item.title}</span>
        </div>
        <span class="cmd-item-meta">${item.meta}</span>
      `;
      itemEl.addEventListener('click', () => {
        closeCommandPalette();
        item.action();
      });
      fragment.appendChild(itemEl);
    });
    cmdResultsList.appendChild(fragment);
  }

  const handleCmdInput = debounce((val) => {
    renderCmdResults(val);
  }, 60);

  if (cmdPaletteInput) {
    cmdPaletteInput.addEventListener('input', (e) => {
      handleCmdInput(e.target.value);
    });

    cmdPaletteInput.addEventListener('keydown', (e) => {
      if (cmdFilteredItems.length === 0) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        cmdActiveIndex = (cmdActiveIndex + 1) % cmdFilteredItems.length;
        updateCmdActiveItem();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        cmdActiveIndex = (cmdActiveIndex - 1 + cmdFilteredItems.length) % cmdFilteredItems.length;
        updateCmdActiveItem();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (cmdFilteredItems[cmdActiveIndex]) {
          closeCommandPalette();
          cmdFilteredItems[cmdActiveIndex].action();
        }
      } else if (e.key === 'Escape') {
        closeCommandPalette();
      }
    });
  }

  function updateCmdActiveItem() {
    const items = cmdResultsList.querySelectorAll('.cmd-result-item');
    items.forEach((item, idx) => {
      item.classList.toggle('active', idx === cmdActiveIndex);
      if (idx === cmdActiveIndex) item.scrollIntoView({ block: 'nearest' });
    });
  }

  if (cmdPaletteModal) {
    cmdPaletteModal.addEventListener('click', (e) => {
      if (e.target === cmdPaletteModal) closeCommandPalette();
    });
  }

  // ==========================================
  // 13. Helper Functions & Key Shortcuts
  // ==========================================
  function handleGlobalKeydown(e) {
    if (e.target?.closest('input, textarea, select, [contenteditable="true"]') && !(e.ctrlKey || e.metaKey) && e.key !== 'Escape') return;
    // Ctrl + K or Cmd + K
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openCommandPalette();
      return;
    }

    // If Command Palette Open
    if (cmdPaletteModal && cmdPaletteModal.classList.contains('active')) {
      return;
    }

    // If E-Book Reader Modal Open
    if (bookReaderModal && bookReaderModal.style.display === 'flex') {
      if (e.key === 'Escape') {
        closeBookReader();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        navigateBookChapter(-1);
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        navigateBookChapter(1);
      } else if (e.key.toLowerCase() === 'm') {
        toggleBookToc();
      } else if (e.key.toLowerCase() === 'b') {
        toggleCurrentBookBookmark();
      } else if (e.key.toLowerCase() === 'f') {
        toggleBookFullscreen();
      }
      return;
    }

    // If Story Viewer Open
    if (storyModalBackdrop && storyModalBackdrop.classList.contains('active')) {
      if (e.key === 'Escape') {
        closeStoryModal();
      } else if (e.key === 'ArrowLeft') {
        navigateStory(-1);
      } else if (e.key === 'ArrowRight') {
        navigateStory(1);
      } else if (e.key.toLowerCase() === 't') {
        toggleTranslationDrawer();
      } else if (e.key.toLowerCase() === 'b') {
        toggleCurrentStoryBookmark();
      } else if (e.key.toLowerCase() === 'f') {
        toggleFullscreen();
      }
      return;
    }

    // If Video Modal Open
    if (videoModalBackdrop && videoModalBackdrop.classList.contains('active')) {
      if (e.key === 'Escape') {
        closeVideoModal();
      }
      return;
    }
  }

  function checkContinueReading() {
    if (!continueReadingBanner || !continueStoryTitle) return;

    if (currentMode === 'story') {
      const lastId = parseInt(storage.getItem('shinji_last_story'), 10);
      if (lastId) {
        const story = (typeof STORIES_DATA !== 'undefined' ? STORIES_DATA : []).find(s => s.id === lastId);
        if (story) {
          continueStoryTitle.textContent = `${story.number} ${story.title}`;
          continueReadingBanner.style.display = 'flex';
          return;
        }
      }
    } else if (currentMode === 'book') {
      const lastBookJson = storage.getItem('shinji_last_read_book');
      if (lastBookJson) {
        try {
          const lastInfo = JSON.parse(lastBookJson);
          continueStoryTitle.textContent = `『${lastInfo.bookTitle}』 ${lastInfo.chapterTitle}`;
          continueReadingBanner.style.display = 'flex';
          return;
        } catch (err) {}
      }
    } else {
      const lastVidId = parseInt(storage.getItem('shinji_last_video'), 10);
      if (lastVidId) {
        const video = (typeof LECTURE_DATA !== 'undefined' ? LECTURE_DATA : []).find(v => v.id === lastVidId);
        if (video) {
          continueStoryTitle.textContent = `${video.number} ${video.title}`;
          continueReadingBanner.style.display = 'flex';
          return;
        }
      }
    }

    continueReadingBanner.style.display = 'none';
  }

  async function checkUrlHash() {
    const hash = window.location.hash;
    if (!hash) return;
    if (hash === '#books') { await switchMode('book'); return; }
    if (hash === '#videos') { await switchMode('video'); return; }

    // 1. Story Deep Link: #story-001
    const storyMatch = hash.match(/^#story-(\d+)$/i);
    if (storyMatch) {
      const storyId = parseInt(storyMatch[1], 10);
      const story = (typeof STORIES_DATA !== 'undefined' ? STORIES_DATA : []).find(s => s.id === storyId);
      if (story) {
        switchMode('story');
        openStoryModal(story);
        return;
      }
    }

    // 2. Book Deep Link: #book-lectures-1 or #book-shin_buhwal-1
    const bookMatch = hash.match(/^#book-([a-z0-9_]+)-(\d+)$/i);
    if (bookMatch) {
      const bId = bookMatch[1];
      const chId = parseInt(bookMatch[2], 10);
      const book = activeBooks.find(b => b.id === bId);
      if (book) {
        const chIdx = book.chapters.findIndex(c => c.id === chId);
        await switchMode('book');
        openBookReader(bId, chIdx !== -1 ? chIdx : 0);
        return;
      }
    }

    // 3. Video Deep Link: #video-01
    const videoMatch = hash.match(/^#video-(\d+)$/i);
    if (videoMatch) {
      const vidId = parseInt(videoMatch[1], 10);
      const video = (typeof LECTURE_DATA !== 'undefined' ? LECTURE_DATA : []).find(v => v.id === vidId);
      if (video) {
        await switchMode('video');
        openVideoModal(video);
        return;
      }
    }
  }

  function showToast(msg) {
    if (!toastBox) return;
    const toast = document.createElement('div');
    toast.className = 'toast-message';
    toast.textContent = msg;
    toastBox.appendChild(toast);
    setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 2600);
  }

  function getChapterInfo(chapNum) {
    const chapters = {
      1: { badge: '제1장', title: '탄생과 전생, 그리고 참된 메시아의 출현', range: '001–050', count: 50, flow: '출생·가족·전생 → 어린 시절 체험 → 영적 각성 → 신지의 사명과 정법' },
      2: { badge: '제2장', title: '영혼의 세계와 정법의 실천', range: '051–100', count: 50, flow: '영혼·수호령·지도령 → 윤회 → 빙의·영적 현상 → 마음과 생활의 조화' },
      3: { badge: '제3장', title: '마음의 본질과 인간의 목적·사명', range: '101–150', count: 50, flow: '마음의 구조 → 신리와 과학 → 인간의 목적 → 윤회와 사명 → 사후세계와 현증' },
      4: { badge: '제4장', title: '정법의 전개와 삶에서 드러나는 현증', range: '151–200', count: 50, flow: '정법의 유전 → 사회·종교 비판 → 다양한 체험·현증 → 인생의 의미와 실천' },
      5: { badge: '제5장', title: '신리의 완성과 인류·지구의 미래', range: '201–237', count: 37, flow: '새로운 부활 → 태양계의 천사들 → 지구와 인류 → 마지막 기록 및 후기' }
    };
    return chapters[chapNum] || { badge: '', title: '', range: '', count: 0, flow: '' };
  }

  function escapeHtml(str) {
    if (!str) return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
});

