const crypto = require('crypto');
const { TOKEN_EXPIRE_SECONDS, REFRESH_TOKEN_EXPIRE_SECONDS } = require('../config');
const FileStore = require('./fileStore');

// 两个存储桶：一个装短牌，一个装长牌
const tokenStore = new FileStore('tokens');
const refreshStore = new FileStore('refreshTokens');

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

/* ================= 针对 Access Token 的方法 ================= */
function addToken(token) {
  tokenStore.create({ token, timestamp: Date.now() });
}

function verifyToken(token) {
  if (!token) return false;
  const records = tokenStore.find((t) => t.token === token);
  if (records.length === 0) return false;
  const record = records[0];

  if (TOKEN_EXPIRE_SECONDS > 0) {
    if ((Date.now() - record.timestamp) / 1000 > TOKEN_EXPIRE_SECONDS) {
      tokenStore.deleteById(record.id);
      return false;
    }
  }
  return true;
}

function removeToken(token) {
  const records = tokenStore.find((t) => t.token === token);
  for (const record of records) tokenStore.deleteById(record.id);
}

/* ================= 针对 Refresh Token 的方法 ================= */
function addRefreshToken(token) {
  refreshStore.create({ token, timestamp: Date.now() });
}

/* ======== 上帝测试大盘专用 ======== */
function forceExpireToken(token) {
  const records = tokenStore.find((t) => t.token === token);
  for (const record of records) {
    // 时间拨回 1970 强制衰老
    record.timestamp = 0;
    tokenStore.updateById(record.id, record);
  }
}

function forceExpireRefreshToken(token) {
  const records = refreshStore.find((t) => t.token === token);
  for (const record of records) {
    record.timestamp = 0;
    refreshStore.updateById(record.id, record);
  }
}

function verifyRefreshToken(token) {
  if (!token) return false;
  const records = refreshStore.find((t) => t.token === token);
  if (records.length === 0) return false;
  const record = records[0];

  if (REFRESH_TOKEN_EXPIRE_SECONDS > 0) {
    if ((Date.now() - record.timestamp) / 1000 > REFRESH_TOKEN_EXPIRE_SECONDS) {
      refreshStore.deleteById(record.id);
      return false;
    }
  }
  return true;
}

function removeRefreshToken(token) {
  const records = refreshStore.find((t) => t.token === token);
  for (const record of records) refreshStore.deleteById(record.id);
}

module.exports = {
  generateToken,
  addToken, verifyToken, removeToken, forceExpireToken,
  addRefreshToken, verifyRefreshToken, removeRefreshToken, forceExpireRefreshToken
};

/* =========================================================
 *     🛠 扫地机器人：后台定时垃圾回收机制 (Garbage Collection)
 * ========================================================= */
setInterval(() => {
  const now = Date.now();

  try {
    // 1. 全盘洗刷无用的短牌 (Access Token)
    if (TOKEN_EXPIRE_SECONDS > 0) {
      const allAccess = tokenStore.findAll();
      const aliveAccess = allAccess.filter(t => (now - t.timestamp) / 1000 <= TOKEN_EXPIRE_SECONDS);
      if (aliveAccess.length !== allAccess.length) {
        tokenStore._save(aliveAccess); // 数组覆写，避免 forEach 逐个操作导致的密集 I/O
        console.log(`[GC] 集群清扫了 ${allAccess.length - aliveAccess.length} 个僵尸 Access Token`);
      }
    }

    // 2. 全盘洗刷生锈的长牌 (Refresh Token)
    if (REFRESH_TOKEN_EXPIRE_SECONDS > 0) {
      const allRefresh = refreshStore.findAll();
      const aliveRefresh = allRefresh.filter(t => (now - t.timestamp) / 1000 <= REFRESH_TOKEN_EXPIRE_SECONDS);
      if (aliveRefresh.length !== allRefresh.length) {
        refreshStore._save(aliveRefresh);
        console.log(`[GC] 集群清扫了 ${allRefresh.length - aliveRefresh.length} 个僵尸 Refresh Token`);
      }
    }
  } catch (err) {
    console.error('[GC] 垃圾清理模块运行异常:', err.message);
  }
}, 10000); // 设置每 10 秒扫荡一次
