/**
 * 统一 API 响应格式
 */
const response = {
  success(res, data = null, message = 'ok') {
    return res.json({ code: 0, message, data });
  },

  error(res, message = '服务器错误', code = -1, statusCode = 500) {
    return res.status(statusCode).json({ code, message, data: null });
  },

  notFound(res, message = '资源不存在') {
    return res.status(404).json({ code: 404, message, data: null });
  },

  badRequest(res, message = '请求参数错误') {
    return res.status(400).json({ code: 400, message, data: null });
  },
};

module.exports = response;
