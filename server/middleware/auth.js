const { verifyToken } = require('../utils/auth');

/**
 * API 鉴权中间件
 * 从 Authorization: Bearer <token> 中提取 token 并验证
 * 失败返回 401
 */
function authMiddleware(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  if (!verifyToken(token)) {
    return res.status(401).json({ code: 401, message: '未登录或登录已过期', data: null });
  }
  next();
}

module.exports = authMiddleware;
