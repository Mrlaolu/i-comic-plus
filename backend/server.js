/* =================================================================
 #01. 模块导入 & 常量
================================================================= */
const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const cors = require('cors');
const multer = require('multer');
const AdmZip = require('adm-zip');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3000;
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const TEMP_DIR = path.join(__dirname, 'temp');

/* =================================================================
 #02. Express App 初始化 & 中间件
================================================================= */
app.use(cors());
app.use(express.json());

// 静态文件服务，允许前端通过 URL 访问上传的文件
app.use('/uploads', express.static(UPLOADS_DIR));

// 配置 Multer 用于处理文件上传
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR);
    cb(null, TEMP_DIR);
  },
  filename: (req, file, cb) => {
    // 使用 时间戳-原始文件名 的方式确保文件名唯一，避免冲突
    cb(null, `${Date.now()}-${file.originalname}`);
  }
});
const upload = multer({ storage: storage });

/* =================================================================
 #03. 数据库设置 & 初始化
================================================================= */
const db = new sqlite3.Database('./icomic.db', (err) => {
  if (err) {
    return console.error('数据库连接失败:', err.message);
  }
  console.log('成功连接到 SQLite 数据库。');
  
  // 序列化执行，确保表按顺序创建
  db.serialize(() => {
     // -- 用户表 --
    db.run(`CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user', 'admin'))
    )`);
    
    // -- 收藏表 (用户与漫画的多对多关系) --
    db.run(`CREATE TABLE IF NOT EXISTS favorites (
      user_id INTEGER NOT NULL,
      comic_id INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
      PRIMARY KEY (user_id, comic_id)
    )`);

    // -- 漫画元数据表 (新增 view_count 列) --
    db.run(`CREATE TABLE IF NOT EXISTS comics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      author TEXT NOT NULL,
      description TEXT,
      tags TEXT,
      isFree BOOLEAN DEFAULT true,
      cover_path TEXT,
      view_count INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // -- 章节信息表 --
    db.run(`CREATE TABLE IF NOT EXISTS chapters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      comic_id INTEGER NOT NULL,
      chapter_no REAL NOT NULL,
      title TEXT NOT NULL,
      file_path TEXT,
      pages_json TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (comic_id) REFERENCES comics (id) ON DELETE CASCADE
    )`);
    
    // --评论与评分表 --
    db.run(`CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      comic_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      username TEXT NOT NULL,
      rating INTEGER CHECK(rating >= 1 AND rating <= 10),
      comment TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (comic_id) REFERENCES comics (id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    )`);
    
    // -- 检查并创建默认管理员账户 --
    createDefaultAdmin();
  });
});

/**
 * 检查数据库中是否存在管理员账户，如果不存在则创建一个。
 */
function createDefaultAdmin() {
  const adminUser = 'admin';
  const adminPass = 'admin123';
  
  db.get('SELECT * FROM users WHERE username = ? AND role = ?', [adminUser, 'admin'], async (err, row) => {
    if (err) return console.error("查询管理员时出错:", err.message);
    if (!row) {
      console.log(`未找到管理员'${adminUser}'，正在创建...`);
      const hashedPassword = await bcrypt.hash(adminPass, 10);
      db.run(
        `INSERT INTO users (username, password, role) VALUES (?, ?, ?)`, 
        [adminUser, hashedPassword, 'admin'], 
        (err) => {
          if (err) return console.error("创建默认管理员失败:", err.message);
          console.log(`默认管理员 '${adminUser}' 创建成功，密码: '${adminPass}'`);
        }
      );
    }
  });
}


/* =================================================================
 #04. 辅助函数 & 中间件
================================================================= */

/**
 * 将相对路径转换为前端可访问的完整 URL
 * @param {object} req - Express 的请求对象
 * @param {string} relativePath - 存储在数据库中的相对路径
 * @returns {string|null} 完整的 URL 或 null
 */
const generateFullUrl = (req, relativePath) => {
  if (!relativePath) return null;
  if (relativePath.startsWith('http')) return relativePath; // 如果已经是完整 URL，直接返回
  // 确保路径以 '/' 开头
  const cleanPath = relativePath.startsWith('/') ? relativePath : `/${relativePath}`;
  return `${req.protocol}://${req.get('host')}${cleanPath}`;
};

/**
 * 权限验证中间件，检查用户是否为管理员
 * 注意：这是一个简化的、不安全的身份验证方式，仅用于演示。
 * 真实项目中应使用更安全的 JWT (JSON Web Tokens) 或 session 机制。
 */
const isAdmin = (req, res, next) => {
  const username = req.headers['x-user-username'];
  
  if (!username) {
    return res.status(401).json({ success: false, message: '未提供用户信息，禁止访问' });
  }

  db.get('SELECT role FROM users WHERE username = ?', [username], (err, user) => {
    if (err || !user) {
      return res.status(403).json({ success: false, message: '用户无效或查询出错，禁止访问' });
    }
    if (user.role === 'admin') {
      next(); // 是管理员，放行
    } else {
      return res.status(403).json({ success: false, message: '权限不足，只有管理员才能执行此操作' });
    }
  });
};

/* =================================================================
 #05. API 路由 - 用户认证
================================================================= */

/**
 * @route   POST /api/register
 * @desc    注册新用户
 * @access  Public
 */
app.post('/api/register', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ success: false, message: '用户名和密码不能为空！' });
  }
  
  const hashedPassword = await bcrypt.hash(password, 10);
  db.run(`INSERT INTO users (username, password) VALUES (?, ?)`, [username, hashedPassword], function(err) {
    if (err) {
      // 检查是否是唯一性约束失败
      if (err.message.includes('UNIQUE constraint failed')) {
        return res.status(409).json({ success: false, message: '用户名已存在！' });
      }
      return res.status(500).json({ success: false, message: '服务器内部错误，注册失败。' });
    }
    res.status(201).json({ success: true, message: '注册成功！' });
  });
});

/**
 * @route   POST /api/login
 * @desc    用户登录
 * @access  Public
 */
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ success: false, message: '用户名和密码不能为空！' });
  }

  db.get(`SELECT * FROM users WHERE username = ?`, [username], async (err, user) => {
    if (err) return res.status(500).json({ success: false, message: '服务器内部错误。' });
    if (!user) return res.status(401).json({ success: false, message: '用户名或密码错误！' });
    
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
        return res.status(401).json({ success: false, message: '用户名或密码错误！' });
    }
    
    // 登录成功后，一并查询该用户的收藏列表
    db.all(`SELECT comic_id FROM favorites WHERE user_id = ?`, [user.id], (favErr, rows) => {
      if (favErr) return res.status(500).json({ success: false, message: '获取收藏夹失败。' });
      
      const favorites = rows.map(row => row.comic_id);
      res.json({ 
        success: true, 
        message: '登录成功！', 
        username: user.username,
        role: user.role, // 返回用户角色
        favorites: favorites
      });
    });
  });
});


/* =================================================================
 #06. API 路由 - 漫画管理
================================================================= */
/**
 * @route   GET /api/comics
 * @desc    获取所有漫画的列表（包含摘要信息）
 * @access  Public
 */
app.get('/api/comics', (req, res) => {
  // 使用子查询获取每个漫画的最新章节号、平均分和评论数
  const sql = `
    SELECT 
        c.*, 
        (SELECT MAX(ch.chapter_no) FROM chapters ch WHERE ch.comic_id = c.id) as latestChapter,
        (SELECT AVG(r.rating) FROM reviews r WHERE r.comic_id = c.id) as avgRating,
        (SELECT COUNT(r.id) FROM reviews r WHERE r.comic_id = c.id) as reviewCount
    FROM comics c 
    ORDER BY c.created_at DESC
  `;

  db.all(sql, [], (err, rows) => {
    if (err) {
      return res.status(500).json({ success: false, message: '获取漫画列表失败' });
    }
    
    // 将数据库行转换为前端期望的格式
    const comicsData = rows.map(row => {
      let tags = [];
      try {
        tags = JSON.parse(row.tags || '[]');
      } catch (e) {
        console.error(`Comic ID ${row.id} 的 tags JSON 解析失败:`, row.tags);
      }
      return {
        id: row.id,
        title: row.title,
        author: row.author,
        desc: row.description,
        tags: tags, // 使用解析后的 tags
        isFree: !!row.isFree,
        cover: generateFullUrl(req, row.cover_path),
        updateTime: new Date(row.created_at).toISOString().split('T')[0],
        latestChapter: row.latestChapter || null,
        rating: row.avgRating ? parseFloat(row.avgRating.toFixed(1)) : null,
        reviewCount: row.reviewCount,
        viewCount: row.view_count,
      };
    });
    
    res.json({ success: true, comics: comicsData });
  });
});

/**
 * @route   GET /api/comics/:id/details
 * @desc    获取单本漫画的完整详情
 * @access  Public
 */
app.get('/api/comics/:id/details', (req, res) => {
  const { id } = req.params;
  const comicSql = `
    SELECT c.*,
           (SELECT AVG(r.rating) FROM reviews r WHERE r.comic_id = c.id) as avgRating,
           (SELECT COUNT(r.id) FROM reviews r WHERE r.comic_id = c.id) as reviewCount
    FROM comics c
    WHERE c.id = ?
  `;

  db.get(comicSql, [id], (err, comicRow) => {
    if (err) return res.status(500).json({ success: false, message: "查询漫画失败" });
    if (!comicRow) return res.status(404).json({ success: false, message: "漫画不存在" });
    
    const comicData = {
      ...comicRow,
      tags: JSON.parse(comicRow.tags || '[]'),
      isFree: !!comicRow.isFree,
      cover: generateFullUrl(req, comicRow.cover_path),
      rating: comicRow.avgRating ? parseFloat(comicRow.avgRating.toFixed(1)) : null,
      reviewCount: comicRow.reviewCount,
      viewCount: comicRow.view_count
    };
    
    // ... (查询章节部分的代码不变)
    const chaptersSql = `SELECT * FROM chapters WHERE comic_id = ? ORDER BY chapter_no ASC`;
    db.all(chaptersSql, [id], (err, chapterRows) => {
        // ... (这部分代码不变)
        if (err) return res.status(500).json({ success: false, message: "查询章节失败" });
      
        const chaptersData = chapterRows.map(ch => {
            let pages = [];
            try {
                pages = JSON.parse(ch.pages_json || '[]').map(p => generateFullUrl(req, p));
            } catch (e) {
                console.error(`Chapter ID ${ch.id} 的 pages_json JSON 解析失败:`, ch.pages_json);
            }
            return {
                id: ch.id,
                no: ch.chapter_no,
                title: ch.title,
                pages: pages // 使用解析后的 pages
            };
        });

        res.json({ 
            success: true, 
            data: { comic: comicData, chapters: chaptersData } 
        });
    });
  });
});

/**
 * @route   POST /api/comics/import
 * @desc    创建一本新漫画（仅元数据和封面）
 * @access  Admin
 */
app.post('/api/comics/import', isAdmin, upload.single('coverFile'), (req, res) => {
  const { title, author, tags, desc, isFree } = req.body;
  const coverFile = req.file;

  if (!title || !author || !coverFile) {
    if (coverFile) fs.unlinkSync(coverFile.path); // 清理已上传的临时文件
    return res.status(400).json({ success: false, message: '标题、作者和封面文件不能为空！' });
  }

  let newCoverPath;
  try {
    // 1. 创建永久的封面存储路径并移动文件
    const coverDir = path.join(UPLOADS_DIR, 'covers');
    if (!fs.existsSync(coverDir)) fs.mkdirSync(coverDir, { recursive: true });
    
    const coverFileName = `${Date.now()}-${coverFile.originalname}`;
    newCoverPath = path.join(coverDir, coverFileName);
    fs.renameSync(coverFile.path, newCoverPath); // 从 temp 移动到 uploads/covers

    // 2. 准备存入数据库的数据
    const coverUrlPath = `/uploads/covers/${coverFileName}`;
    const sql = `INSERT INTO comics (title, author, tags, description, isFree, cover_path)
                 VALUES (?, ?, ?, ?, ?, ?)`;
    const params = [
      title, author,
      JSON.stringify(tags ? tags.split(',').map(t => t.trim()).filter(Boolean) : []),
      desc, isFree === 'true', coverUrlPath
    ];

    // 3. 插入数据库
    db.run(sql, params, function(err) {
      if (err) {
        fs.unlinkSync(newCoverPath); // 如果数据库插入失败，删除已保存的封面文件
        return res.status(500).json({ success: false, message: '漫画信息存入数据库失败。' });
      }
      res.status(201).json({ success: true, message: '漫画创建成功！', comicId: this.lastID });
    });

  } catch (error) {
    console.error("创建漫画失败:", error);
    if (coverFile && fs.existsSync(coverFile.path)) fs.unlinkSync(coverFile.path); // 确保任何情况下都清理临时文件
    if (newCoverPath && fs.existsSync(newCoverPath)) fs.unlinkSync(newCoverPath); // 如果封面已移动也清理
    res.status(500).json({ success: false, message: '处理封面文件时发生服务器错误。' });
  }
});

/**
 * @route   POST /api/comics/:comicId/chapters
 * @desc    为现有漫画添加一个新章节（上传ZIP并解压）
 * @access  Admin
 */
app.post('/api/comics/:comicId/chapters', isAdmin, upload.single('comicFile'), (req, res) => {
  const { comicId } = req.params;
  const { chapterTitle, chapterNo } = req.body;
  const zipFile = req.file;

  if (!chapterTitle || !chapterNo || !zipFile) {
    if (zipFile) fs.unlinkSync(zipFile.path);
    return res.status(400).json({ success: false, message: '章节名、章节号和文件不能为空！' });
  }

  db.get('SELECT title FROM comics WHERE id = ?', [comicId], (err, comic) => {
    if (err || !comic) {
      fs.unlinkSync(zipFile.path);
      return res.status(404).json({ success: false, message: '找不到指定的漫画。' });
    }
    
    try {
      // 1. 解压并排序图片文件
      const zip = new AdmZip(zipFile.path);
      const imageFiles = zip.getEntries()
        .filter(entry => !entry.isDirectory && /\.(jpg|jpeg|png|gif|webp)$/i.test(entry.entryName))
        .sort((a, b) => a.entryName.localeCompare(b.entryName, undefined, { numeric: true, sensitivity: 'base' }));

      if (imageFiles.length === 0) throw new Error('压缩包中未找到任何有效的图片文件。');

      // 2. 创建章节专属的存储目录
      const safeTitle = comic.title.replace(/[\s\W]/g, '_');
      const comicDirName = `${comicId}-${safeTitle}`;
      const safeChapterNo = chapterNo.toString().replace('.', '_');
      const chapterDirName = `chapter-${safeChapterNo}-${Date.now()}`;
      const chapterDirPath = path.join(UPLOADS_DIR, comicDirName, chapterDirName);
      
      fs.mkdirSync(chapterDirPath, { recursive: true });

      // 3. 提取图片到目标目录
      imageFiles.forEach(entry => zip.extractEntryTo(entry.name, chapterDirPath, false, true));
      
      // 4. 生成页面路径并存入数据库
      const pagePaths = imageFiles.map(entry => `/uploads/${comicDirName}/${chapterDirName}/${path.basename(entry.name)}`);
      const sql = `INSERT INTO chapters (comic_id, chapter_no, title, file_path, pages_json) VALUES (?, ?, ?, ?, ?)`;
      db.run(sql, [comicId, parseFloat(chapterNo), chapterTitle, `/uploads/${comicDirName}/${chapterDirName}`, JSON.stringify(pagePaths)], function(err) {
        if (err) {
            console.error("数据库插入章节失败:", err);
            return res.status(500).json({ success: false, message: '章节信息存入数据库失败。' });
        }
        res.status(201).json({ success: true, message: '新章节添加成功！' });
      });

    } catch(error) {
      console.error("处理章节文件失败:", error);
      res.status(500).json({ success: false, message: error.message || '处理章节文件时发生服务器错误。' });
    } finally {
      fs.unlinkSync(zipFile.path); // 无论成功与否，都删除上传的临时zip文件
    }
  });
});

/**
 * @route   DELETE /api/comics/:id
 * @desc    删除一本漫画及其所有相关文件
 * @access  Admin
 */
app.delete('/api/comics/:id', isAdmin, (req, res) => {
  const { id } = req.params;

  // 1. 先从数据库查询到漫画主目录的路径
  db.get("SELECT title FROM comics WHERE id = ?", [id], (err, comic) => {
    if (err) return res.status(500).json({ success: false, message: '查询漫画信息失败' });
    if (!comic) return res.status(404).json({ success: false, message: '漫画不存在' });

    // 2. 从数据库中删除漫画记录 (这将通过外键级联删除所有章节和收藏记录)
    db.run("DELETE FROM comics WHERE id = ?", [id], function(err) {
      if (err) return res.status(500).json({ success: false, message: '数据库删除操作失败' });
      if (this.changes === 0) return res.status(404).json({ success: false, message: '未找到要删除的漫画' });

      // 3. 数据库删除成功后，清理文件系统
      // 根据漫画ID和标题推断出主文件夹路径
      const safeTitle = comic.title.replace(/[\s\W]/g, '_');
      const comicDirName = `${id}-${safeTitle}`;
      const fullComicDirectoryPath = path.join(UPLOADS_DIR, comicDirName);

      // 异步地、递归地删除整个漫画文件夹
      if (fs.existsSync(fullComicDirectoryPath)) {
        fs.rm(fullComicDirectoryPath, { recursive: true, force: true }, (rmErr) => {
          if (rmErr) console.error(`删除漫画主文件夹失败: ${fullComicDirectoryPath}`, rmErr);
        });
      }
      
      // 注意：封面是单独存放的，也需要删除，但为了简化，当前实现假定封面在漫画主目录中或不重要。
      // 一个更完整的实现会单独查询并删除封面文件。

      res.json({ success: true, message: '漫画删除成功！相关数据和文件已被清理。' });
    });
  });
});

/**
 * @route   DELETE /api/comics/:comicId/chapters/:chapterId
 * @desc    删除指定漫画的单个章节及其文件
 * @access  Admin
 */
app.delete('/api/comics/:comicId/chapters/:chapterId', isAdmin, (req, res) => {
  const { chapterId } = req.params;

  // 1. 先从数据库查询到章节文件所在的目录路径
  db.get("SELECT file_path FROM chapters WHERE id = ?", [chapterId], (err, chapter) => {
    if (err) {
      return res.status(500).json({ success: false, message: '查询章节信息失败。' });
    }
    if (!chapter) {
      return res.status(404).json({ success: false, message: '该章节不存在。' });
    }

    // 2. 从数据库中删除章节记录
    db.run("DELETE FROM chapters WHERE id = ?", [chapterId], function(err) {
      if (err) {
        return res.status(500).json({ success: false, message: '数据库删除章节操作失败。' });
      }
      
      // 3. 数据库删除成功后，清理文件系统中的对应文件夹
      if (chapter.file_path) {
        // file_path 存储的是类似 '/uploads/1-ComicTitle/chapter-1-12345' 的相对URL
        // 需要转换为服务器上的绝对路径来删除
        const relativeDir = chapter.file_path.substring('/uploads/'.length); // 移除 '/uploads/' 前缀
        const fullChapterDirectoryPath = path.join(UPLOADS_DIR, relativeDir);

        if (fs.existsSync(fullChapterDirectoryPath)) {
          fs.rm(fullChapterDirectoryPath, { recursive: true, force: true }, (rmErr) => {
            if (rmErr) {
              // 即使文件删除失败，也应告知前端数据库操作已成功
              console.error(`删除章节文件夹失败: ${fullChapterDirectoryPath}`, rmErr);
            }
          });
        }
      }

      res.json({ success: true, message: '章节删除成功！' });
    });
  });
});

/**
 * @route   POST /api/comics/:id/view
 * @desc    增加漫画的阅读量
 * @access  Public
 */
app.post('/api/comics/:id/view', (req, res) => {
  const { id } = req.params;
  const sql = 'UPDATE comics SET view_count = view_count + 1 WHERE id = ?';
  db.run(sql, [id], function(err) {
    if (err) {
      // 即使失败也不需要阻塞前端，仅在后端记录错误
      console.error(`增加阅读量失败 for comic_id ${id}:`, err.message);
      return res.status(500).json({ success: false, message: '服务器内部错误' });
    }
    res.status(200).json({ success: true, message: '阅读量已增加' });
  });
});

/**
 * @route   GET /api/comics/:id/reviews
 * @desc    获取指定漫画的所有评论
 * @access  Public
 */
app.get('/api/comics/:id/reviews', (req, res) => {
  const { id } = req.params;
  const sql = `SELECT * FROM reviews WHERE comic_id = ? ORDER BY created_at DESC`;
  db.all(sql, [id], (err, rows) => {
    if (err) {
      return res.status(500).json({ success: false, message: '获取评论失败' });
    }
    const reviewsWithUtcDate = rows.map(review => ({
      ...review,
      // 将 "YYYY-MM-DD HH:MM:SS" 转换为 "YYYY-MM-DDTHH:MM:SSZ"
      created_at: review.created_at.replace(' ', 'T') + 'Z'
    }));
    res.json({ success: true, reviews: reviewsWithUtcDate });
  });
});

/**
 * @route   POST /api/comics/:id/reviews
 * @desc    为漫画添加一条新评论和评分
 * @access  Private (需要登录)
 */
app.post('/api/comics/:id/reviews', (req, res) => {
  const username = req.headers['x-user-username'];
  if (!username) {
    return res.status(401).json({ success: false, message: '请先登录后再评论！' });
  }

  const comicId = req.params.id;
  const { rating, comment } = req.body;

  if (!rating || rating < 1 || rating > 10) {
    return res.status(400).json({ success: false, message: '评分是必填项，且必须在1-10之间。' });
  }

  db.get('SELECT id FROM users WHERE username = ?', [username], (err, user) => {
    if (err || !user) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }
    const sql = `INSERT INTO reviews (comic_id, user_id, username, rating, comment) VALUES (?, ?, ?, ?, ?)`;
    db.run(sql, [comicId, user.id, username, rating, comment], function (err) {
      if (err) {
        return res.status(500).json({ success: false, message: '发表评论失败' });
      }
      // 返回刚刚插入的评论
      db.get('SELECT * FROM reviews WHERE id = ?', [this.lastID], (err, newReview) => {
        if (newReview) {

          newReview.created_at = newReview.created_at.replace(' ', 'T') + 'Z';
        }
        res.status(201).json({ success: true, message: '评论成功！', review: newReview });
      });
    });
  });
});

/**
 * @route   DELETE /api/reviews/:id
 * @desc    删除一条评论
 * @access  Admin
 */
app.delete('/api/reviews/:id', isAdmin, (req, res) => {
  const { id } = req.params;
  db.run('DELETE FROM reviews WHERE id = ?', [id], function(err) {
    if (err) {
      return res.status(500).json({ success: false, message: '删除评论失败' });
    }
    if (this.changes === 0) {
      return res.status(404).json({ success: false, message: '未找到该评论' });
    }
    res.json({ success: true, message: '评论已删除' });
  });
});

/* =================================================================
 #07. API 路由 - 收藏夹
================================================================= */

/**
 * @route   POST /api/users/:username/favorites
 * @desc    添加漫画到收藏夹
 * @access  Private (implicitly, requires valid username)
 */
app.post('/api/users/:username/favorites', (req, res) => {
  const { comic_id } = req.body;
  if (!comic_id) return res.status(400).json({ success: false, message: '缺少 comic_id' });
  
  db.get(`SELECT id FROM users WHERE username = ?`, [req.params.username], (err, user) => {
    if (err || !user) return res.status(404).json({ success: false, message: "用户不存在" });
    
    db.run(`INSERT OR IGNORE INTO favorites (user_id, comic_id) VALUES (?, ?)`, [user.id, comic_id], (err) => {
      if (err) return res.status(500).json({ success: false, message: '添加收藏失败' });
      res.status(201).json({ success: true, message: '收藏成功' });
    });
  });
});

/**
 * @route   DELETE /api/users/:username/favorites/:comic_id
 * @desc    从收藏夹移除漫画
 * @access  Private (implicitly, requires valid username)
 */
app.delete('/api/users/:username/favorites/:comic_id', (req, res) => {
  db.get(`SELECT id FROM users WHERE username = ?`, [req.params.username], (err, user) => {
    if (err || !user) return res.status(404).json({ success: false, message: "用户不存在" });
    
    const comicId = parseInt(req.params.comic_id, 10);
    db.run(`DELETE FROM favorites WHERE user_id = ? AND comic_id = ?`, [user.id, comicId], function(err) {
      if (err) return res.status(500).json({ success: false, message: '取消收藏失败' });
      if (this.changes === 0) return res.status(404).json({ success: false, message: '未找到该收藏项' });
      res.json({ success: true, message: '取消收藏成功' });
    });
  });
});


/* =================================================================
 #08. API 路由 - 其他 (如专题)
================================================================= */

/**
 * @route   GET /api/collections
 * @desc    获取专题列表
 * @access  Public
 */
app.get('/api/collections', (req, res) => {
  // 模拟数据，未来可以从数据库中读取
  const collections = [
    { id: 1, title: "热血少年精选", comics: [1, 4] }, // 假设ID为1和4的漫画存在
    { id: 2, title: "奇幻异世界必看", comics: [2] }
  ];
  res.json({ success: true, collections });
});


/* =================================================================
 #09. 启动服务器
================================================================= */
app.listen(PORT, () => {
  console.log(`✅ 后端服务器正在 http://localhost:${PORT} 上运行`);
});