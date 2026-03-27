const express = require('express');
const router = express.Router();
const {
  generateToken, addToken, removeToken, verifyToken, forceExpireToken,
  addRefreshToken, verifyRefreshToken, removeRefreshToken, forceExpireRefreshToken
} = require('../utils/auth');
const { TOKEN_EXPIRE_SECONDS, REFRESH_TOKEN_EXPIRE_SECONDS } = require('../config');

// 全局模拟延迟变量
let mockRefreshDelay = 0;

// 硬编码账号密码
const ADMIN_USER = 'admin';
const ADMIN_PASS = '123';

/** 登录 */
router.post('/login', (req, res) => {
  const { username, password } = req.body;

  if (username === ADMIN_USER && password === ADMIN_PASS) {
    const accessToken = generateToken();
    const refreshToken = generateToken();
    
    // 统统打入后端文件存储
    addToken(accessToken);
    addRefreshToken(refreshToken);

    // 把 refreshToken 藏在 HttpOnly Cookie 里给前端寄过去
    const now = Date.now();
    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,                                // 纯HTTP读取，禁止JS读取（防XSS）
      maxAge: REFRESH_TOKEN_EXPIRE_SECONDS * 1000,   // 单位毫秒
      path: '/'
    });

    console.log(`[Auth] 登录成功: ${username}`);
    // 但在 JSON 数据里，给前端附赠绝对时间戳方便前端仪表盘刻度计算
    return res.json({ 
      code: 0, 
      message: '登录成功', 
      data: { 
        token: accessToken,
        accessExpiresAt: now + TOKEN_EXPIRE_SECONDS * 1000,
        refreshExpiresAt: now + REFRESH_TOKEN_EXPIRE_SECONDS * 1000
      } 
    });
  }

  return res.status(401).json({ code: 401, message: '账号或密码错误', data: null });
});

/** 无感刷新 Token (核心接口) */
router.post('/refresh', (req, res) => {
  setTimeout(() => {
    // 因为是 Cookie，浏览器发这个请求时会自动带过来，我们从 req.cookies 能直接截获
    const oldRefreshToken = req.cookies.refreshToken;

    if (!verifyRefreshToken(oldRefreshToken)) {
      console.log('[Auth] RefreshToken 过期或被篡改，拒绝刷新');
      return res.status(401).json({ code: 401, message: '凭证无效，请重新登录', data: null });
    }

    // 1. 旧长牌完成了使命，立刻作废
    removeRefreshToken(oldRefreshToken);

    // 2. 签发新的长短牌（每次刷新都换，进一步提高安全性）
    const newAccessToken = generateToken();
    const newRefreshToken = generateToken();

    addToken(newAccessToken);
    addRefreshToken(newRefreshToken);

    // 3. 再次颁发新的 Cookie 给前端
    const now = Date.now();
    res.cookie('refreshToken', newRefreshToken, {
      httpOnly: true,
      maxAge: REFRESH_TOKEN_EXPIRE_SECONDS * 1000,
      path: '/'
    });

    console.log(`[Auth] Token 无感刷新成功`);
    return res.json({ 
      code: 0, 
      message: '刷新成功', 
      data: { 
        token: newAccessToken,
        accessExpiresAt: now + TOKEN_EXPIRE_SECONDS * 1000,
        refreshExpiresAt: now + REFRESH_TOKEN_EXPIRE_SECONDS * 1000
      } 
    });
  }, mockRefreshDelay); // ← 故意加上测试包浆延迟
});

/** ==== 上帝视角测试接口 ==== */
router.post('/test/expire-access', (req, res) => {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  if (token) forceExpireToken(token);
  res.json({ code: 0, message: '后端强杀短牌完毕' });
});

router.post('/test/expire-refresh', (req, res) => {
  const token = req.cookies.refreshToken;
  if (token) forceExpireRefreshToken(token);
  res.json({ code: 0, message: '后端强杀长牌完毕' });
});

router.post('/test/toggle-delay', (req, res) => {
  const { block } = req.body; // true 表示阻塞2秒
  mockRefreshDelay = block ? 2000 : 0;
  res.json({ code: 0, message: block ? '开启阻塞' : '关闭阻塞' });
});

/** 登出 */
router.post('/logout', (req, res) => {
  const accessToken = (req.headers.authorization || '').replace('Bearer ', '');
  const refreshToken = req.cookies.refreshToken;

  // 清除后端数据
  if (accessToken) removeToken(accessToken);
  if (refreshToken) removeRefreshToken(refreshToken);

  // 通知前端浏览器删掉 Cookie
  res.clearCookie('refreshToken', { path: '/' });
  res.json({ code: 0, message: '已退出', data: null });
});

/** 验证 token 是否有效 */
router.get('/check', (req, res) => {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  if (verifyToken(token)) {
    return res.json({ code: 0, message: 'ok', data: null });
  }
  return res.status(401).json({ code: 401, message: '未登录', data: null });
});

module.exports = router;
