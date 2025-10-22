document.addEventListener("DOMContentLoaded", () => {

  /* =================================================================
   #01. 常量与状态 (Constants & State)
  ================================================================= */

  const API_URL = 'http://localhost:3000/api'; // 后端 API 的基础 URL
  const LS_CURRENT_USER_KEY = 'icomic_currentUser'; // localStorage key: 存储当前用户名
  const LS_FAVORITES_KEY = 'icomic_favorites';      // localStorage key: 存储用户收藏的漫画ID列表
  const LS_USER_ROLE_KEY = 'icomic_userRole';       // localStorage key: 存储用户角色 (e.g., 'admin')

  /* =================================================================
   #02. DOM 元素选择器 (DOM Element Selectors)
  ================================================================= */

  // --- UI 容器 ---
  const userStatusContainer = document.getElementById("user-status");
  const importBtn = document.getElementById('openImportBtn');
  
  // --- 模态框与表单 ---
  const authModal = document.getElementById("authModal");
  const closeModalBtn = authModal.querySelector(".close-btn");
  const loginForm = document.getElementById("loginForm");
  const registerForm = document.getElementById("registerForm");
  const switchToRegisterLink = document.getElementById("switchToRegister");
  const switchToLoginLink = document.getElementById("switchToLogin");

  /* =================================================================
   #03. 核心 API 函数 (Core API Functions)
  ================================================================= */

  /**
   * 通过 API 注册新用户。
   * @param {string} username - 用户名。
   * @param {string} password - 密码。
   * @returns {Promise<object>} 返回操作结果对象 {success, message}。
   */
  async function register(username, password) {
    try {
      const response = await fetch(`${API_URL}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      return response.json();
    } catch (error) {
      console.error('注册请求失败:', error);
      return { success: false, message: '无法连接到服务器，请稍后重试。' };
    }
  }

  /**
   * 通过 API 用户登录。
   * @param {string} username - 用户名。
   * @param {string} password - 密码。
   * @returns {Promise<object>} 返回操作结果对象 {success, message, username?, favorites?, role?}。
   */
  async function login(username, password) {
    try {
      const response = await fetch(`${API_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      return response.json();
    } catch (error) {
      console.error('登录请求失败:', error);
      return { success: false, message: '无法连接到服务器，请稍后重试。' };
    }
  }

  /**
   * 用户登出，清除本地存储并刷新页面。
   */
  function logout() {
    localStorage.removeItem(LS_CURRENT_USER_KEY);
    localStorage.removeItem(LS_FAVORITES_KEY);
    localStorage.removeItem(LS_USER_ROLE_KEY);
    alert("您已成功退出。");
    window.location.reload();
  }

  /* =================================================================
   #04. 收藏夹管理函数 (Favorites Management)
  ================================================================= */

  /**
   * 通过 API 添加漫画到用户收藏。
   * @param {number} comicId - 要收藏的漫画 ID。
   * @returns {Promise<boolean>} 操作是否成功。
   */
  async function addFavorite(comicId) {
    const username = getCurrentUser();
    if (!username) return false;

    try {
      const response = await fetch(`${API_URL}/users/${username}/favorites`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ comic_id: comicId })
      });
      if (!response.ok) throw new Error('API 添加收藏失败');
      
      // API 成功后，更新本地存储
      const favorites = getFavorites();
      if (!favorites.includes(comicId)) {
        favorites.push(comicId);
        localStorage.setItem(LS_FAVORITES_KEY, JSON.stringify(favorites));
      }
      return true;
    } catch (error) {
      console.error('添加收藏时出错:', error);
      return false;
    }
  }

  /**
   * 通过 API 从用户收藏中移除漫画。
   * @param {number} comicId - 要移除的漫画 ID。
   * @returns {Promise<boolean>} 操作是否成功。
   */
  async function removeFavorite(comicId) {
    const username = getCurrentUser();
    if (!username) return false;

    try {
      const response = await fetch(`${API_URL}/users/${username}/favorites/${comicId}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('API 取消收藏失败');

      // API 成功后，更新本地存储
      let favorites = getFavorites();
      favorites = favorites.filter(id => id !== comicId);
      localStorage.setItem(LS_FAVORITES_KEY, JSON.stringify(favorites));
      return true;
    } catch (error) {
      console.error('取消收藏时出错:', error);
      return false;
    }
  }

  /* =================================================================
   #05. 本地状态管理 (Local State Management)
  ================================================================= */

  /**
   * 从 localStorage 获取当前登录的用户名。
   * @returns {string|null} 返回用户名，如果未登录则返回 null。
   */
  function getCurrentUser() {
    return localStorage.getItem(LS_CURRENT_USER_KEY);
  }

  /**
   * 从 localStorage 获取当前用户的角色。
   * @returns {string|null} 返回用户角色，如果未登录则返回 null。
   */
  function getUserRole() {
      return localStorage.getItem(LS_USER_ROLE_KEY);
  }

  /**
   * 从 localStorage 获取收藏列表。
   * @returns {Array<number>} 返回收藏的漫画 ID 数组。
   */
  function getFavorites() {
    const favs = localStorage.getItem(LS_FAVORITES_KEY);
    return favs ? JSON.parse(favs) : [];
  }

  /**
   * 检查指定漫画是否已被收藏。
   * @param {number} comicId - 漫画 ID。
   * @returns {boolean} 如果已收藏则返回 true。
   */
  function isFavorited(comicId) {
    return getFavorites().includes(comicId);
  }

  /* =================================================================
   #06. UI 更新与模态框控制 (UI Updates & Modal Control)
  ================================================================= */

  /**
   * 根据当前登录状态，更新页面右上角的用户信息区域。
   */
  function updateHeaderUI() {
    const currentUser = getCurrentUser();
    const userRole = getUserRole();

    if (currentUser) {
      // --- 已登录状态 ---
      userStatusContainer.innerHTML = `
        <span>欢迎, ${currentUser}</span>
        <button id="logoutBtn">退出</button>
      `;
      // 关键：innerHTML 会销毁旧的 DOM 元素，必须在更新后重新获取并绑定事件。
      userStatusContainer.querySelector("#logoutBtn").addEventListener("click", logout);
      
      // 根据角色显示或隐藏“导入”按钮
      if (importBtn) {
        importBtn.style.display = (userRole === 'admin') ? 'inline-flex' : 'none';
      }

    } else {
      // --- 未登录状态 ---
      userStatusContainer.innerHTML = `
        <a href="#" id="loginLink">登录</a>
        <a href="#" id="registerLink">注册</a>
      `;
      // 同样，为新创建的链接绑定事件。
      userStatusContainer.querySelector("#loginLink").addEventListener("click", openLoginModal);
      userStatusContainer.querySelector("#registerLink").addEventListener("click", openRegisterModal);

      if (importBtn) {
        importBtn.style.display = 'none';
      }
    }
  }

  /**
   * 打开认证模态框，并切换到登录视图。
   * @param {Event} [e] - 可选的事件对象，用于阻止默认行为。
   */
  function openLoginModal(e) {
    if (e) e.preventDefault(); // 防止点击 a 标签时页面跳转
    loginForm.style.display = "block";
    registerForm.style.display = "none";
    authModal.style.display = "block";
  }

  /**
   * 打开认证模态框，并切换到注册视图。
   * @param {Event} [e] - 可选的事件对象，用于阻止默认行为。
   */
  function openRegisterModal(e) {
    if (e) e.preventDefault();
    loginForm.style.display = "none";
    registerForm.style.display = "block";
    authModal.style.display = "block";
  }
  
  /**
   * 关闭认证模态框。
   */
  function closeModal() {
    authModal.style.display = "none";
  }

  /* =================================================================
   #07. 事件监听器 (Event Listeners)
  ================================================================= */

  // --- 模态框交互 ---
  closeModalBtn.addEventListener("click", closeModal);
  switchToRegisterLink.addEventListener("click", openRegisterModal);
  switchToLoginLink.addEventListener("click", openLoginModal);

  // 点击模态框背景时关闭
  window.addEventListener("click", (event) => {
    if (event.target == authModal) {
      closeModal();
    }
  });

  // --- 表单提交 ---
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = e.target.username.value;
    const password = e.target.password.value;
    
    const result = await login(username, password);
    alert(result.message);

    if (result.success) {
      // 登录成功后，将用户信息和收藏列表存入本地存储
      localStorage.setItem(LS_CURRENT_USER_KEY, result.username);
      localStorage.setItem(LS_FAVORITES_KEY, JSON.stringify(result.favorites || []));
      localStorage.setItem(LS_USER_ROLE_KEY, result.role);
      
      closeModal();
      window.location.reload(); // 刷新页面以应用所有状态
    }
  });

  registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = e.target.username.value;
    const password = e.target.password.value;

    const result = await register(username, password);
    alert(result.message);

    if (result.success) {
      openLoginModal(); // 注册成功后自动跳转到登录界面
    }
  });

  /* =================================================================
   #08. 初始化与全局暴露 (Initialization & Global Exposure)
  ================================================================= */

  // 获取包含用户身份认证的请求头
  function getAuthHeaders() {
    const username = getCurrentUser();
    return username ? { 'X-User-Username': username } : {};
  }

  // 将需要被其他脚本（如 script.js）调用的函数挂载到 window 对象上，
  // 形成一个全局的 `auth` 模块接口。
  window.auth = {
    getCurrentUser,
    getUserRole,
    getFavorites,
    isFavorited,
    addFavorite,
    removeFavorite,
    openLoginModal,
    getAuthHeaders
  };

  // 页面加载时，立即更新一次头部 UI，以反映当前的登录状态。
  updateHeaderUI();
});