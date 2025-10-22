/* =================================================================
 #01. 全局状态 & 常量 (Global State & Constants)
================================================================= */

const API_URL = 'http://localhost:3000/api'; // 后端 API 的基础 URL

// --- 全局数据 ---
let comics = []; // 存储从服务器获取的所有漫画数据

// --- 阅读器状态 ---
let currentComic = null;      // 当前正在阅读的漫画对象
let currentPageIndex = 0;   // 当前页码
let currentZoom = 1;          // 当前缩放级别
let zoomToFit = 1;            // "适应屏幕" 的缩放级别
let isScrollMode = false;     // 是否为滚动阅读模式
let scrollZoom = 1;           // 滚动模式下的缩放级别
// --- 阅读器平移（拖动）状态 ---
let isDragging = false;
let startPos = { x: 0, y: 0 };
let currentTranslate = { x: 0, y: 0 };

// --- 详情弹窗状态 ---
let currentComicDetail = null; // 当前在详情弹窗中显示的漫画

/**
 * 将 UTC 日期字符串格式化为用户本地时区的易读格式 (例如: "2025/10/21 20:30:05")
 * @param {string} isoString - 从数据库获取的 ISO 格式日期字符串
 * @returns {string} 本地化后的日期时间字符串
 */
function formatLocalDate(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  // 使用 Intl.DateTimeFormat API，它会自动使用浏览器的时区和语言设置
  // 同时我们指定了期望的格式
  return new Intl.DateTimeFormat(navigator.language, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false, // 使用24小时制
    timeZone: 'Asia/Shanghai' // 强制指定时区为 UTC+8
  }).format(date);
}

/* =================================================================
 #02. DOM 元素选择器 (DOM Element Selectors)
================================================================= */

// --- 主要布局与页面 ---
const homePage = document.getElementById("homePage");
const comicList = document.getElementById("comicList");
const allNavLinks = document.querySelectorAll(".nav-bar a");

// --- 搜索栏 ---
const searchInput = document.getElementById("searchInput");
const searchBtn = document.getElementById("searchBtn");

// --- 页面容器 ---
const rankResults = document.getElementById("rankResults");
const categoryTags = document.getElementById("categoryTags");
const statusTags = document.getElementById("statusTags");
const categoryResults = document.getElementById("categoryResults");
const collectionContainer = document.getElementById("collectionContainer");
const freeList = document.getElementById("freeList");
const favoritesList = document.getElementById("favoritesList");

// --- 阅读器 UI ---
const reader = document.getElementById("reader");
const pageContainer = document.getElementById("pageContainer");
const readerTitle = document.getElementById("readerTitle");
const pageIndicator = document.getElementById("pageIndicator");
const zoomDisplay = document.getElementById("zoomDisplay");
const toggleScrollModeBtn = document.getElementById("toggleScrollMode");

// --- 详情弹窗 UI ---
const detailDialog = document.getElementById('detailDialog');
const detailCover = document.getElementById('detailCover');
const detailTitle = document.getElementById('detailTitle');
const detailAuthor = document.getElementById('detailAuthor');
const detailTags = document.getElementById('detailTags');
const detailUpdate = document.getElementById('detailUpdate');
const detailLatest = document.getElementById('detailLatest');
const detailRating = document.getElementById('detailRating');
const chapterList = document.getElementById('chapterList');
const readNowBtn = document.getElementById('readNowBtn');
const reviewForm = document.getElementById('reviewForm');
const reviewList = document.getElementById('reviewList');

// --- 导入/添加章节模态框 ---
const openImportBtn = document.getElementById("openImportBtn");
const importChoiceModal = document.getElementById("importChoiceModal");
const closeChoiceModal = document.getElementById("closeChoiceModal");
const openCreateComicBtn = document.getElementById("openCreateComicBtn");
const openAddChapterBtn = document.getElementById("openAddChapterBtn");

const importModal = document.getElementById("importModal");
const closeImportModal = document.getElementById("closeImportModal");
const importForm = document.getElementById("importForm");

const addChapterModal = document.getElementById("addChapterModal");
const closeAddChapterModal = document.getElementById("closeAddChapterModal");
const addChapterForm = document.getElementById("addChapterForm");
const selectComic = document.getElementById("selectComic");


/* =================================================================
 #03. 初始化与数据加载 (Initialization & Data Loading)
================================================================= */

/**
 * 页面加载完成时执行的初始化函数
 */
async function init() {
  await loadComicsData(); // 首先从服务器加载漫画数据
  hideAllPages();
  homePage.style.display = "block";
  // 设置首页导航为激活状态
  allNavLinks.forEach(a => a.classList.remove("active"));
  document.querySelector('.nav-bar a[data-page="homePage"]').classList.add("active");
  loadHomeRecommendations();
}
document.addEventListener("DOMContentLoaded", init);

/**
 * 从后端 API 获取所有漫画数据并存储在全局变量 `comics` 中
 */
async function loadComicsData() {
  try {
    const response = await fetch(`${API_URL}/comics`);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const data = await response.json();
    
    if (data.success && Array.isArray(data.comics)) {
      comics = data.comics;
    } else {
      console.error('获取漫画数据失败:', data.message);
      comics = []; // 确保 comics 在失败时为空数组
    }
  } catch (error) {
    console.error('请求漫画数据时发生网络错误:', error);
    comicList.innerHTML = "<li>加载漫画失败，请检查后端服务是否已正确启动。</li>";
  }
}

/* =================================================================
 #04. 核心渲染函数 (Core Rendering Function)
================================================================= */

/**
 * 渲染漫画列表到指定的容器中
 * @param {Array} list - 要渲染的漫画对象数组
 * @param {HTMLElement} container - 目标容器元素
 * @param {boolean} showIndex - 是否显示排名索引
 */
function renderComics(list, container, showIndex = false) {
  container.innerHTML = "";
  if (!list || list.length === 0) {
    container.innerHTML = "<li>暂无内容</li>";
    return;
  }
  
  const currentUser = window.auth.getCurrentUser();

  list.forEach((comic, idx) => {
    const li = document.createElement("li");
    li.className = "comic-item";

    // 如果需要显示排名，就给 li 添加一个特殊的 class
    if (showIndex) {
      li.classList.add('is-ranked');
    }
    const isFavorited = currentUser ? window.auth.isFavorited(comic.id) : false;

    li.innerHTML = `
      ${showIndex ? `<div class="book-index">${idx + 1}</div>` : ""}
      <div class="cover-box">
        <img src="${comic.cover}" alt="${comic.title} 封面">
        <span class="badge ${comic.isFree ? 'free' : 'paid'}">${comic.isFree ? '免费' : '付费'}</span>
        ${currentUser ? `
          <button 
            class="favorite-btn ${isFavorited ? 'favorited' : ''}" 
            data-comic-id="${comic.id}" 
            title="${isFavorited ? '取消收藏' : '点击收藏'}">
            ♥
          </button>
        ` : ''}
      </div>
      <div class="comic-title">${comic.title}</div>
      <div class="comic-author">${comic.author}</div>
    `;
    
    // 为漫画卡片添加点击事件，打开详情
    li.addEventListener("click", () => openDetail(comic));

    // 如果已登录，为收藏按钮添加事件
    if (currentUser) {
      const favBtn = li.querySelector('.favorite-btn');
      if (favBtn) {
        favBtn.addEventListener('click', async (e) => {
          e.stopPropagation(); // 阻止事件冒泡，防止触发卡片点击
          
          const comicId = parseInt(favBtn.dataset.comicId, 10);
          const isCurrentlyFavorited = favBtn.classList.contains('favorited');
          
          // 根据当前状态调用添加或移除收藏的 API
          const success = isCurrentlyFavorited
            ? await window.auth.removeFavorite(comicId)
            : await window.auth.addFavorite(comicId);
          
          // API 操作成功后，同步更新 UI
          if (success) {
            // 关键：找出页面上所有这本书的收藏按钮并同步状态
            const allButtonsForThisComic = document.querySelectorAll(`.favorite-btn[data-comic-id="${comicId}"]`);
            allButtonsForThisComic.forEach(button => {
              button.classList.toggle('favorited', !isCurrentlyFavorited);
              button.title = !isCurrentlyFavorited ? '取消收藏' : '点击收藏';
            });
            
            // 如果在收藏夹页面取消收藏，则播放移除动画
            if (isCurrentlyFavorited && container.id === 'favoritesList') {
              const card = favBtn.closest('.comic-item');
              if (card) {
                card.classList.add('removing');
                card.addEventListener('animationend', () => card.remove(), { once: true });
              }
            }
          }
        });
      }
    }
    
    container.appendChild(li);
  });
}


/* =================================================================
 #05. 漫画阅读器逻辑 (Comic Reader Logic)
================================================================= */

// --- 阅读器生命周期 ---

/**
 * 打开漫画阅读器
 * @param {object} comic - 要阅读的漫画对象 (包含 pages 数组)
 */
function openComic(comic) {
  currentComic = comic;
  currentPageIndex = 0;

  // 重置为翻页模式
  isScrollMode = false;
  reader.classList.remove('scroll-mode');
  toggleScrollModeBtn.textContent = '切换滚动模式';

  showReader();
}

/**
 * 显示阅读器并渲染第一页
 */
function showReader() {
  hideAllPages();
  reader.style.display = "flex";
  readerTitle.textContent = `${currentComic.title} · ${currentComic.author}`;
  renderPage();
  pageContainer.onscroll = null; // 清除滚动模式的事件监听
}


/**
 * 应用滚动模式下的缩放
 */
function applyScrollZoom() {
  const BASE_MAX_WIDTH = 800; // 与 CSS 中定义的默认 max-width 保持一致
  const pages = document.querySelectorAll('#pageContainer .scroll-page');
  pages.forEach(img => {
    img.style.maxWidth = `${BASE_MAX_WIDTH * scrollZoom}px`;
  });
}

// --- 页面渲染与变换 ---

/**
 * 渲染当前页码的图片
 */
function renderPage() {
  // 重置状态
  isDragging = false;
  currentTranslate = { x: 0, y: 0 };
  pageContainer.innerHTML = '<div class="loading">正在加载图片...</div>';

  const img = new Image();
  img.src = currentComic.pages[currentPageIndex];
  img.alt = `${currentComic.title} - 第 ${currentPageIndex + 1} 页`;
  
  // 必须在图片加载完成后才能获取尺寸并计算缩放
  img.onload = () => {
    pageContainer.innerHTML = '';
    
    const wrapper = document.createElement('div');
    wrapper.id = 'imageWrapper';
    wrapper.appendChild(img);
    pageContainer.appendChild(wrapper);

    // 计算 "适应屏幕" 的缩放级别
    const containerRatio = pageContainer.clientWidth / pageContainer.clientHeight;
    const imageRatio = img.naturalWidth / img.naturalHeight;
    zoomToFit = (imageRatio > containerRatio)
      ? pageContainer.clientWidth / img.naturalWidth  // 图片更宽，以宽度为准
      : pageContainer.clientHeight / img.naturalHeight; // 图片更高，以高度为准
    
    currentZoom = zoomToFit; // 初始即为适应屏幕

    applyTransform();
    updateUI();
    
    wrapper.addEventListener('mousedown', startPan);
  };

  img.onerror = () => {
    pageContainer.innerHTML = '<div class="error">图片加载失败</div>';
  };
}

/**
 * 应用平移和缩放变换到图片包装器
 */
function applyTransform() {
  const wrapper = document.getElementById('imageWrapper');
  if (!wrapper) return;
  
  wrapper.style.transform = `translate(${currentTranslate.x}px, ${currentTranslate.y}px) scale(${currentZoom})`;

  // 当图片放大到超过 "适应屏幕" 级别时，才允许拖动
  wrapper.classList.toggle('pannable', currentZoom > zoomToFit + 0.01);
}

/**
 * 更新阅读器中的 UI 文本（页码、缩放比例）
 */
function updateUI() {
  pageIndicator.textContent = `${currentPageIndex + 1} / ${currentComic.pages.length}`;
  
  // 根据不同模式更新缩放显示
  if (isScrollMode) {
    zoomDisplay.textContent = `${Math.round(scrollZoom * 100)}%`;
  } else {
    zoomDisplay.textContent = `${Math.round(currentZoom / zoomToFit * 100)}%`;
  }
}

// --- 图像平移 (拖动) ---

function startPan(e) {
  if (!e.currentTarget.classList.contains('pannable')) return;
  e.preventDefault();
  
  isDragging = true;
  e.currentTarget.classList.add('grabbing');
  
  startPos.x = e.clientX - currentTranslate.x;
  startPos.y = e.clientY - currentTranslate.y;
  
  window.addEventListener('mousemove', panMove);
  window.addEventListener('mouseup', endPan, { once: true });
  window.addEventListener('mouseleave', endPan, { once: true });
}

function panMove(e) {
  if (!isDragging) return;
  currentTranslate.x = e.clientX - startPos.x;
  currentTranslate.y = e.clientY - startPos.y;
  applyTransform();
}

function endPan() {
  isDragging = false;
  const wrapper = document.getElementById('imageWrapper');
  if (wrapper) {
    wrapper.classList.remove('grabbing');
  }
  window.removeEventListener('mousemove', panMove);
  window.removeEventListener('mouseup', endPan);
  window.removeEventListener('mouseleave', endPan);
}

// --- 阅读器控件事件 ---

document.getElementById("prevPage").addEventListener("click", () => {
  if (currentComic && currentPageIndex > 0) {
    currentPageIndex--;
    renderPage();
  }
});

document.getElementById("nextPage").addEventListener("click", () => {
  if (currentComic && currentPageIndex < currentComic.pages.length - 1) {
    currentPageIndex++;
    renderPage();
  }
});

document.getElementById("zoomIn").addEventListener("click", () => {
  if (isScrollMode) {
    scrollZoom = Math.min(scrollZoom * 1.25, 5); // 限制最大500%
    applyScrollZoom();
  } else {
    currentZoom *= 1.25;
    currentZoom = Math.min(currentZoom, zoomToFit * 10);
    applyTransform();
  }
  updateUI();
});

document.getElementById("zoomOut").addEventListener("click", () => {
  if (isScrollMode) {
    scrollZoom = Math.max(scrollZoom / 1.25, 0.25); // 限制最小25%
    applyScrollZoom();
  } else {
    currentZoom /= 1.25;
    currentZoom = Math.max(currentZoom, zoomToFit / 4);
    if (currentZoom <= zoomToFit + 0.01) {
      currentTranslate = { x: 0, y: 0 };
    }
    applyTransform();
  }
  updateUI();
});

zoomDisplay.addEventListener("click", () => {
  if (isScrollMode) {
    scrollZoom = 1; // 重置为 100%
    applyScrollZoom();
  } else {
    currentZoom = zoomToFit;
    currentTranslate = { x: 0, y: 0 };
    applyTransform();
  }
  updateUI();
});

document.getElementById("backHome").addEventListener("click", () => {
  hideAllPages();
  homePage.style.display = "block";
  allNavLinks.forEach(a => a.classList.remove("active"));
  document.querySelector('.nav-bar a[data-page="homePage"]').classList.add("active");
});

// --- 键盘快捷键 ---
document.addEventListener("keydown", (e) => {
  if (reader.style.display !== "none") { // 仅在阅读器显示时生效
    if (isScrollMode) return; // 滚动模式下禁用左右翻页
    switch (e.key) {
      case "ArrowLeft":
        document.getElementById("prevPage").click();
        break;
      case "ArrowRight":
        document.getElementById("nextPage").click();
        break;
      case "+":
      case "=":
        document.getElementById("zoomIn").click();
        break;
      case "-":
        document.getElementById("zoomOut").click();
        break;
    }
  }
});


/* =================================================================
 #06. 滚动阅读模式逻辑 (Scroll Mode Logic)
================================================================= */

toggleScrollModeBtn.addEventListener("click", () => {
  isScrollMode = !isScrollMode;
  reader.classList.toggle("scroll-mode", isScrollMode);
  toggleScrollModeBtn.textContent = isScrollMode ? "切换翻页模式" : "切换滚动模式";
  
  if (isScrollMode) {
    scrollZoom = 1; // 进入滚动模式时，重置缩放比例
    renderScrollMode();
    // applyScrollZoom() 会在 renderScrollMode -> loadVisibleAndPreload 中隐式调用
    // 但为确保UI立即更新，在这里也调用一次
    updateUI(); 
  } else {
    const { first } = getVisibleRange();
    currentPageIndex = first;
    renderPage(); // renderPage 内部会重置翻页模式的缩放
  }
});

/**
 * 渲染滚动模式下的所有图片占位符，并设置懒加载
 */
function renderScrollMode() {
  pageContainer.innerHTML = '';
  currentComic.pages.forEach((src, idx) => {
    const img = document.createElement('img');
    img.className = 'scroll-page';
    img.dataset.index = idx;
    img.dataset.src = src;
    img.alt = `${currentComic.title} - 第 ${idx + 1} 页`;
    pageContainer.appendChild(img);
  });
  
  applyScrollZoom(); // 渲染完所有占位符后，立即应用一次当前的缩放
  loadVisibleAndPreload();
  pageContainer.onscroll = loadVisibleAndPreload;
}

const preloadRange = 2; // 向前和向后预加载的图片数量

function loadRealImage(imgElement) {
  if (imgElement && imgElement.dataset.src && !imgElement.src) {
    imgElement.src = imgElement.dataset.src; // 将 data-src 赋值给 src，触发图片加载
    imgElement.removeAttribute('data-src');
  }
}

function getVisibleRange() {
  const pages = [...pageContainer.querySelectorAll('.scroll-page')];
  if (!pages.length) return { first: 0, last: 0 };

  const containerRect = pageContainer.getBoundingClientRect();
  let first = -1, last = -1;

  pages.forEach((img, idx) => {
    const imgRect = img.getBoundingClientRect();
    // 判断图片与容器是否有重叠
    const isIntersecting = !(imgRect.bottom < containerRect.top || imgRect.top > containerRect.bottom);
    if (isIntersecting) {
      if (first === -1) first = idx;
      last = idx;
    }
  });

  return { first: (first === -1 ? 0 : first), last: (last === -1 ? 0 : last) };
}

function loadVisibleAndPreload() {
  const { first, last } = getVisibleRange();
  const pages = [...pageContainer.querySelectorAll('.scroll-page')];

  const start = Math.max(0, first - preloadRange);
  const end   = Math.min(pages.length - 1, last + preloadRange);

  for (let i = start; i <= end; i++) {
    loadRealImage(pages[i]);
  }
}


/* =================================================================
 #07. 页面切换与内容加载 (Page Switching & Content Loading)
================================================================= */

/**
 * 隐藏所有 <main> 页面
 */
function hideAllPages() {
  document.querySelectorAll("main").forEach(m => m.style.display = "none");
}

// 为导航栏链接添加点击事件
allNavLinks.forEach(link => {
  link.addEventListener("click", e => {
    e.preventDefault();
    allNavLinks.forEach(a => a.classList.remove("active"));
    link.classList.add("active");
    
    hideAllPages();
    const pageId = link.dataset.page;
    const page = document.getElementById(pageId);
    if (!page) return;
    
    page.style.display = "block";

    // 根据切换到的页面，加载对应的内容
    switch (pageId) {
      case "rankPage":
        loadRankList("hot"); // 默认加载热度榜
        document.querySelector('.rank-tab[data-rank="hot"]').classList.add('active');
        document.querySelector('.rank-tab[data-rank="new"]').classList.remove('active');
        break;
      case "categoryPage":
        renderTagButtons();
        renderStatusButtons();
        renderCategoryResults();
        break;
      case "collectionPage":
        loadCollections();
        break;
      case "freePage":
        loadFreeList();
        break;
      case "favoritesPage":
        loadFavoritesPage();
        break;
    }
  });
});

// --- 页面内容加载函数 ---

function loadHomeRecommendations() {
  const recs = comics.slice(0, 8); // 简单取前8个作为推荐
  renderComics(recs, comicList);
}

function loadFreeList() {
  const free = comics.filter(c => c.isFree);
  renderComics(free, freeList);
}

function loadFavoritesPage() {
  const currentUser = window.auth.getCurrentUser();
  if (!currentUser) {
    alert("请先登录以查看您的收藏！");
    window.auth.openLoginModal();
    // 未登录时，切换回首页
    document.querySelector('.nav-bar a[data-page="homePage"]').click();
    return;
  }
  
  const favoriteIds = window.auth.getFavorites();
  const favoriteComics = comics.filter(c => favoriteIds.includes(c.id));
  renderComics(favoriteComics, favoritesList);
}

// --- 搜索功能 ---

searchBtn.addEventListener("click", () => {
  const keyword = searchInput.value.trim().toLowerCase();
  if (!keyword) {
    alert("请输入搜索关键词！");
    return;
  }

  const results = comics.filter(c => 
    (c.title && c.title.toLowerCase().includes(keyword)) ||
    (c.author && c.author.toLowerCase().includes(keyword)) ||
    (c.tags && c.tags.join(" ").toLowerCase().includes(keyword))
  );
  
  hideAllPages();
  const searchPage = document.getElementById("searchPage");
  searchPage.style.display = "block";
  document.getElementById("searchTitle").textContent = `关于 “${keyword}” 的搜索结果`;
  renderComics(results, document.getElementById("searchResults"));
  allNavLinks.forEach(a => a.classList.remove("active")); // 清除导航激活状态
});


// --- 排行榜功能 ---

document.querySelectorAll(".rank-tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".rank-tab").forEach(t => t.classList.remove("active"));
    tab.classList.add("active");
    loadRankList(tab.dataset.rank);
  });
});

function loadRankList(type) {
  let list;
  if (type === "hot") {
    // 按阅读量排序
    list = comics.slice().sort((a, b) => (b.viewCount || 0) - (a.viewCount || 0)).slice(0, 12);
  } else {
    // 按ID倒序（假设ID越大越新）
    list = comics.slice().reverse().slice(0, 12); 
  }
  renderComics(list, rankResults, true);
}


// --- 分类筛选功能 ---

let selectedTag = null;
let selectedStatus = "全部";

function renderTagButtons() {
  const allTags = Array.from(new Set(comics.flatMap(c => c.tags || [])));
  categoryTags.innerHTML = allTags.map(t => `<button data-tag="${t}" class="${selectedTag === t ? 'active' : ''}">${t}</button>`).join(" ");
  categoryTags.querySelectorAll("button").forEach(btn => {
    btn.onclick = () => {
      selectedTag = (selectedTag === btn.dataset.tag) ? null : btn.dataset.tag;
      renderTagButtons();
      renderCategoryResults();
    }
  });
}

function renderStatusButtons() {
  const statuses = ["全部", "免费", "付费"];
  statusTags.innerHTML = statuses.map(s => `<button data-status="${s}" class="${selectedStatus === s ? 'active' : ''}">${s}</button>`).join(" ");
  statusTags.querySelectorAll("button").forEach(btn => {
    btn.onclick = () => {
      selectedStatus = btn.dataset.status;
      renderStatusButtons();
      renderCategoryResults();
    }
  });
}

function renderCategoryResults() {
  let list = comics.slice();
  if (selectedTag) list = list.filter(c => c.tags && c.tags.includes(selectedTag));
  if (selectedStatus === "免费") list = list.filter(c => c.isFree);
  if (selectedStatus === "付费") list = list.filter(c => !c.isFree);
  renderComics(list, categoryResults);
}


// --- 专题/书单功能 ---

async function loadCollections() {
  collectionContainer.innerHTML = "<li>正在加载专题...</li>";
  try {
    const response = await fetch(`${API_URL}/collections`);
    const data = await response.json();
    if (!data.success) throw new Error('Failed to load collections');

    collectionContainer.innerHTML = "";
    data.collections.forEach(col => {
      const box = document.createElement("div");
      box.className = "booklist-item";
      box.innerHTML = `<div class="booklist-title">${col.title}</div>`;
      
      const ul = document.createElement("ul");
      ul.className = "comic-list-container";
      
      const listComics = col.comics.map(id => comics.find(c => c.id === id)).filter(Boolean);
      renderComics(listComics, ul);
      
      box.appendChild(ul);
      collectionContainer.appendChild(box);
    });
  } catch(error) {
    collectionContainer.innerHTML = "<li>专题加载失败</li>";
    console.error("加载专题失败:", error);
  }
}


/* =================================================================
 #08. 详情弹窗与章节阅读 (Detail Dialog & Chapter Reading)
================================================================= */

async function openDetail(comic) {
  currentComicDetail = comic;
  
  // 1. 立即使用列表中的基本数据填充弹窗
  detailCover.src = comic.cover;
  detailTitle.textContent = comic.title;
  detailAuthor.textContent = comic.author;
  detailTags.textContent = (comic.tags || []).join(' / ');
  detailUpdate.textContent = comic.updateTime;
  detailLatest.textContent = comic.latestChapter ? `第 ${comic.latestChapter} 话` : '暂无';
  // 使用从列表页传来的数据作为初始值
  detailRating.textContent = comic.rating ? `${comic.rating} / 10` : '暂无评分';
  document.getElementById('detailViewCount').textContent = comic.viewCount || 0;
  document.getElementById('reviewCount').textContent = comic.reviewCount || 0;
  document.getElementById('detailDesc').textContent = comic.desc;
  
  // 2. 显示管理员专属的删除按钮
  const deleteComicBtn = document.getElementById('deleteComicBtn');
  deleteComicBtn.style.display = (window.auth.getUserRole() === 'admin') ? 'inline-flex' : 'none';
  deleteComicBtn.onclick = () => deleteComic(comic.id);

  // 3. 显示弹窗并重置状态
  detailDialog.showModal();
  chapterList.innerHTML = '<li>正在加载章节列表...</li>';
  document.getElementById('reviewList').innerHTML = '<li>正在加载评论...</li>';

  // 4. 控制评论表单的显示
  const reviewForm = document.getElementById('reviewForm');
  const submitReviewBtn = document.getElementById('submitReviewBtn'); // 获取按钮
  if (window.auth.getCurrentUser()) {
    reviewForm.style.display = 'block';
    setupStarRating(); // 初始化星星评分
    submitReviewBtn.onclick = (e) => handleReviewSubmit(e, comic.id); 
  } else {
    reviewForm.style.display = 'none';
  }

  // 5. 异步获取完整的、最新的漫画、章节和评论数据
  // 获取漫画详情和章节
  try {
    const response = await fetch(`${API_URL}/comics/${comic.id}/details`);
    const result = await response.json();
    if (!result.success) throw new Error('获取详情失败');
    
    const fullData = result.data;
    currentComicDetail = { ...comic, ...fullData.comic, chapters: fullData.chapters };

    // 使用最新数据更新评分和阅读量
    detailRating.textContent = currentComicDetail.rating ? `${currentComicDetail.rating} / 10` : '暂无评分';
    document.getElementById('detailViewCount').textContent = currentComicDetail.viewCount || 0;
    document.getElementById('reviewCount').textContent = currentComicDetail.reviewCount || 0;
    
    chapterList.innerHTML = '';
    (currentComicDetail.chapters || []).forEach(ch => {
      const li = document.createElement('li');
      li.innerHTML = `
        <span>第${ch.no}话 ${ch.title}</span>
        <div class="chapter-actions">
          <button data-chapter-id="${ch.id}">阅读本章</button>
          ${window.auth.getUserRole() === 'admin' ? 
            `<button class="btn-delete-chapter" data-chapter-id="${ch.id}" data-comic-id="${comic.id}" title="删除本章">
              <span class="material-icons">delete_outline</span>
            </button>` 
            : ''}
        </div>
      `;
      chapterList.appendChild(li);
    });
  } catch (error) {
    console.error("获取漫画详情失败:", error);
    chapterList.innerHTML = '<li>章节加载失败...</li>';
  }

  // 独立获取评论
  fetchAndRenderReviews(comic.id);
}

// "开始阅读" 按钮阅读第一章
readNowBtn.addEventListener('click', () => {
  if (currentComicDetail && currentComicDetail.chapters && currentComicDetail.chapters.length > 0) {
    const firstChapterId = currentComicDetail.chapters[0].id;
    readChapter(firstChapterId);
  } else {
    alert("没有可阅读的章节！");
  }
});

// 使用事件委托处理章节列表的点击事件
chapterList.addEventListener('click', (e) => {
  const targetButton = e.target.closest('button'); // 确保点到按钮内部也能找到按钮
  if (!targetButton) return;

  const chapterId = parseInt(targetButton.dataset.chapterId, 10);

  // 如果点击的是删除按钮
  if (targetButton.classList.contains('btn-delete-chapter')) {
    e.preventDefault();
    e.stopPropagation();
    
    const comicId = parseInt(targetButton.dataset.comicId, 10);
    const chapterElement = targetButton.closest('li');
    const chapterInfo = chapterElement.querySelector('span').textContent.trim();

    if (confirm(`确定要删除章节 “${chapterInfo}” 吗？\n此操作将删除服务器上的所有相关图片，且不可撤销！`)) {
      deleteChapter(comicId, chapterId, chapterElement);
    }
    return;
  }
  
  // 如果点击的是阅读按钮
  if (targetButton.dataset.chapterId) {
    readChapter(chapterId);
  }
});

/**
 * 处理删除章节的异步函数
 */
async function deleteChapter(comicId, chapterId, chapterElement) {
  try {
    const response = await fetch(`${API_URL}/comics/${comicId}/chapters/${chapterId}`, {
      method: 'DELETE',
      headers: window.auth.getAuthHeaders(),
    });
    const result = await response.json();
    alert(result.message);

    if (result.success) {
      // 从UI上移除该章节
      chapterElement.style.transition = 'all 0.3s ease';
      chapterElement.style.opacity = '0';
      chapterElement.style.transform = 'translateX(-20px)';
      setTimeout(() => chapterElement.remove(), 300);
    }
  } catch (error) {
    alert('删除失败，无法连接到服务器。');
    console.error('删除章节时出错:', error);
  }
}

async function readChapter(chapterId) {
  // 调用API增加阅读量
  try {
    await fetch(`${API_URL}/comics/${currentComicDetail.id}/view`, { method: 'POST' });
    // 更新UI上的阅读量
    const viewCountEl = document.getElementById('detailViewCount');
    if (viewCountEl) {
      viewCountEl.textContent = parseInt(viewCountEl.textContent, 10) + 1;
    }
  } catch (error) {
    console.error("增加阅读量失败:", error);
  }
  
  detailDialog.close();
  
  const chapterToRead = currentComicDetail.chapters.find(ch => ch.id === chapterId);
  // ... (其余代码不变)
  if (!chapterToRead) {
    alert("找不到该章节！");
    return;
  }
  const readerComicObject = {
    ...currentComicDetail,
    pages: chapterToRead.pages
  };
  openComic(readerComicObject);
};

// 点击弹窗背景关闭
detailDialog.addEventListener('click', (e) => {
  if (e.target === detailDialog) detailDialog.close();
});

async function deleteComic(comicId) {
  if (!window.auth.getCurrentUser()) {
    alert('请先登录！');
    return;
  }
  if (!confirm(`确定要删除漫画《${currentComicDetail.title}》吗？此操作不可撤销！`)) {
    return;
  }
  
  try {
    const response = await fetch(`${API_URL}/comics/${comicId}`, {
      method: 'DELETE',
      headers: window.auth.getAuthHeaders(),
    });
    const result = await response.json();
    alert(result.message);

    if (result.success) {
      detailDialog.close();
      window.location.reload(); // 简单起见，直接刷新页面
    }
  } catch (error) {
    alert('删除失败，无法连接到服务器。');
    console.error('删除漫画时出错:', error);
  }
}

/**
 * 设置星星评分交互
 */
function setupStarRating() {
  const container = document.getElementById('starRating');
  const ratingInput = document.getElementById('ratingInput');
  container.innerHTML = ''; // 清空
  ratingInput.value = '';

  for (let i = 10; i >= 1; i--) {
    const star = document.createElement('span');
    star.innerHTML = '&#9733;'; // 星星字符
    star.dataset.value = i;
    container.appendChild(star);
  }

  container.addEventListener('click', e => {
    if (e.target.tagName === 'SPAN') {
      const value = e.target.dataset.value;
      ratingInput.value = value;
      // 更新星星的选中状态
      container.querySelectorAll('span').forEach(s => {
        const shouldBeSelected = parseInt(s.dataset.value, 10) <= parseInt(value, 10);
        s.classList.toggle('selected', shouldBeSelected);
      });
    }
  });
}

/**
 * 获取并渲染评论
 * @param {number} comicId 漫画ID
 */
async function fetchAndRenderReviews(comicId) {
  const reviewList = document.getElementById('reviewList');
  try {
    const response = await fetch(`${API_URL}/comics/${comicId}/reviews`);
    const result = await response.json();
    if (!result.success) throw new Error('获取评论失败');
    
    reviewList.innerHTML = '';
    if (result.reviews.length === 0) {
      reviewList.innerHTML = '<li>暂无评论，快来抢沙发吧！</li>';
      return;
    }

    const currentUserRole = window.auth.getUserRole();
    result.reviews.forEach(review => {
      const li = document.createElement('li');
      li.className = 'review-item';
      li.dataset.reviewId = review.id;
      
      const formattedDate = formatLocalDate(review.created_at);;

      li.innerHTML = `
        <div class="review-avatar">${review.username.charAt(0)}</div>
        <div class="review-content">
          <div class="review-header">
            <div>
              <span class="review-user">
                ${review.username}
                <span class="review-rating">&#9733; ${review.rating}</span>
              </span>
            </div>
            <div class="review-meta">
              <span class="review-date">${formattedDate}</span>
              ${currentUserRole === 'admin' ? 
                `<button class="btn-delete-review" title="删除评论" onclick="deleteReview(${review.id})">
                   <span class="material-icons">delete_outline</span>
                 </button>` : ''}
            </div>
          </div>
          <p class="review-text">${review.comment || ''}</p>
        </div>
      `;
      reviewList.appendChild(li);
    });
  } catch (error) {
    reviewList.innerHTML = '<li>评论加载失败...</li>';
    console.error("加载评论失败:", error);
  }
}

/**
 * 提交新评论
 * @param {Event} e 表单提交事件
 * @param {number} comicId 漫画ID
 */
async function handleReviewSubmit(e, comicId) {
    e.preventDefault();
    const form = document.getElementById('reviewForm'); 
    const rating = form.querySelector('#ratingInput').value;
    const comment = form.querySelector('#commentInput').value;
    const submitBtn = document.getElementById('submitReviewBtn');

    if (!rating) {
        alert("请为漫画打分！");
        return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = '提交中...';

    try {
        const response = await fetch(`${API_URL}/comics/${comicId}/reviews`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...window.auth.getAuthHeaders() // 从 auth.js 获取用户信息
            },
            body: JSON.stringify({ rating: parseInt(rating), comment })
        });
        const result = await response.json();
        alert(result.message);

        if (result.success) {
            form.querySelector('#commentInput').value = ''; // 手动清空
            form.querySelector('#ratingInput').value = '';   // 手动清空
            document.getElementById('starRating').querySelectorAll('span').forEach(s => s.classList.remove('selected')); // 重置星星
            fetchAndRenderReviews(comicId); // 重新加载评论列表
        }
    } catch (error) {
        alert("评论失败，请检查网络连接。");
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = '提交评论';
    }
}

/**
 * 删除评论 (管理员)
 * @param {number} reviewId 评论ID
 */
async function deleteReview(reviewId) {
  if (!confirm('确定要删除这条评论吗？')) return;

  try {
    const response = await fetch(`${API_URL}/reviews/${reviewId}`, {
      method: 'DELETE',
      headers: window.auth.getAuthHeaders()
    });
    const result = await response.json();
    if (result.success) {
      // 从UI上移除
      const reviewElement = document.querySelector(`.review-item[data-review-id="${reviewId}"]`);
      if (reviewElement) {
        reviewElement.style.opacity = '0';
        setTimeout(() => reviewElement.remove(), 300);
      }
    }
    alert(result.message);
  } catch (error) {
    alert("删除失败，请检查网络连接。");
  }
}

/* =================================================================
 #09. 导入与添加章节功能 (Import & Add Chapter)
================================================================= */

// --- 模态框打开与关闭 ---

openImportBtn.addEventListener('click', (e) => {
  e.preventDefault();
  if (!window.auth.getCurrentUser()) {
    alert('请先登录！');
    window.auth.openLoginModal();
    return;
  }
  importChoiceModal.style.display = 'block';
});

function setupModalClose(modal, closeBtn) {
    const close = () => {
        modal.style.display = 'none';
        const form = modal.querySelector('form');
        if (form) form.reset();
    };
    closeBtn.addEventListener('click', close);
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
    return close;
}

const closeChoiceDialog = setupModalClose(importChoiceModal, closeChoiceModal);
const closeImportDialog = setupModalClose(importModal, closeImportModal);
const closeAddChapterDialog = setupModalClose(addChapterModal, closeAddChapterModal);

openCreateComicBtn.addEventListener('click', () => {
  closeChoiceDialog();
  importModal.style.display = 'block';
});

openAddChapterBtn.addEventListener('click', () => {
  closeChoiceDialog();
  addChapterModal.style.display = 'block';
  populateComicSelect(); // 打开时填充漫画下拉列表
});

// --- 功能逻辑 ---

async function populateComicSelect() {
  selectComic.innerHTML = '<option value="">正在加载漫画列表...</option>';
  selectComic.disabled = true;
  try {
    if (comics && comics.length > 0) {
      selectComic.innerHTML = '<option value="">-- 请选择一部漫画 --</option>';
      comics.forEach(comic => {
        const option = document.createElement('option');
        option.value = comic.id;
        option.textContent = comic.title;
        selectComic.appendChild(option);
      });
      selectComic.disabled = false;
    } else {
      selectComic.innerHTML = '<option value="">没有可用的漫画</option>';
    }
  } catch (error) {
    console.error('加载漫画列表到下拉框失败:', error);
    selectComic.innerHTML = '<option value="">加载失败</option>';
  }
}

// "创建新漫画" 表单提交
importForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const submitButton = importForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  submitButton.textContent = '正在创建...';

  try {
    const response = await fetch(`${API_URL}/comics/import`, {
      method: 'POST',
      headers: window.auth.getAuthHeaders(),
      body: new FormData(importForm),
    });
    
    const result = await response.json();
    alert(result.message);

    if (result.success) {
      closeImportDialog();
      window.location.reload();
    }
  } catch (error) {
    alert('创建漫画失败！无法连接到服务器。');
    console.error('创建漫画时出错:', error);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = '确认创建';
  }
});

// "添加新章节" 表单提交
addChapterForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const comicId = selectComic.value;
  if (!comicId) {
    alert('请选择一部漫画！');
    return;
  }
  
  const submitButton = addChapterForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  submitButton.textContent = '正在添加...';

  try {
    const response = await fetch(`${API_URL}/comics/${comicId}/chapters`, {
      method: 'POST',
      headers: window.auth.getAuthHeaders(),
      body: new FormData(addChapterForm),
    });
    
    const result = await response.json();
    alert(result.message);

    if (result.success) {
      closeAddChapterDialog();
      window.location.reload();
    }
  } catch (error) {
    alert('添加章节失败！无法连接到服务器。');
    console.error('添加章节时出错:', error);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = '确认添加';
  }
});