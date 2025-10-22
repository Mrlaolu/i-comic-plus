// iComic-main/backend/seed.js

const sqlite3 = require('sqlite3').verbose();
const path = require('path');

// 关键：我们从前端的 comics.js 文件中导入初始数据
// 注意这里的路径是 '../comics.js'，因为 seed.js 在 backend 文件夹里
const { initialComics } = require('../comics.js');

// 连接到在 server.js 中创建的同一个数据库文件
const dbPath = path.join(__dirname, 'icomic.db');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    return console.error('无法连接到数据库:', err.message);
  }
  console.log('已连接到 icomic.db 数据库。');
});

db.serialize(() => {
  // 检查 comics 表是否已经有数据，防止重复填充
  db.get("SELECT COUNT(*) as count FROM comics", (err, row) => {
    if (err) {
      return console.error('检查 comics 表失败:', err.message);
    }

    if (row.count > 0) {
      console.log('comics 表中已有数据，无需填充。');
      db.close();
      return;
    }

    console.log('comics 表为空，开始填充初始数据...');
    
    // 准备 SQL 插入语句
    const stmt = db.prepare(`
      INSERT INTO comics 
        (id, title, author, description, tags, isFree, cover_path, pages_json, file_path) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // 遍历 initialComics 数组中的每一本漫画
    initialComics.forEach(comic => {
      console.log(`正在插入: 《${comic.title}》`);
      stmt.run(
        comic.id, // 使用原始 ID
        comic.title,
        comic.author,
        comic.desc, // 注意字段名映射
        JSON.stringify(comic.tags), // 数组转为 JSON 字符串
        comic.isFree,
        comic.cover, // 直接使用原始相对路径
        JSON.stringify(comic.pages), // 页面数组转为 JSON 字符串
        null // 初始数据没有对应的文件目录，设为 null
      );
    });

    // 完成所有插入
    stmt.finalize((err) => {
      if (err) {
        console.error('数据填充失败:', err.message);
      } else {
        console.log(`成功填充了 ${initialComics.length} 本初始漫画！`);
      }
      
      // 关闭数据库连接
      db.close((err) => {
        if (err) {
          return console.error(err.message);
        }
        console.log('数据库连接已关闭。');
      });
    });
  });
});