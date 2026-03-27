const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');

// 确保 data 目录存在
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

/**
 * 基于 JSON 文件的简易数据存储
 * 每个 collection 对应 server/data/ 下的一个 .json 文件
 */
class FileStore {
  constructor(collection) {
    this.filePath = path.join(DATA_DIR, `${collection}.json`);
    this._ensureFile();
  }

  _ensureFile() {
    if (!fs.existsSync(this.filePath)) {
      fs.writeFileSync(this.filePath, '[]', 'utf-8');
    }
  }

  /** 读取全部数据 */
  findAll() {
    const raw = fs.readFileSync(this.filePath, 'utf-8');
    return JSON.parse(raw);
  }

  /** 根据 id 查找 */
  findById(id) {
    const list = this.findAll();
    return list.find((item) => item.id === id) || null;
  }

  /** 新增一条记录，自动生成 id 和时间戳 */
  create(data) {
    const list = this.findAll();
    const record = {
      id: this._generateId(),
      ...data,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    list.push(record);
    this._save(list);
    return record;
  }

  /** 根据 id 更新 */
  updateById(id, data) {
    const list = this.findAll();
    const index = list.findIndex((item) => item.id === id);
    if (index === -1) return null;

    list[index] = {
      ...list[index],
      ...data,
      id, // 防止 id 被覆盖
      updatedAt: new Date().toISOString(),
    };
    this._save(list);
    return list[index];
  }

  /** 根据 id 删除 */
  deleteById(id) {
    const list = this.findAll();
    const index = list.findIndex((item) => item.id === id);
    if (index === -1) return false;

    list.splice(index, 1);
    this._save(list);
    return true;
  }

  /** 条件查询 */
  find(predicate) {
    return this.findAll().filter(predicate);
  }

  _save(data) {
    fs.writeFileSync(this.filePath, JSON.stringify(data, null, 2), 'utf-8');
  }

  _generateId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
}

module.exports = FileStore;
