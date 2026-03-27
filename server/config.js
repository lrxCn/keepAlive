module.exports = {
  /**
   * Access Token 过期时间（单位：秒）
   * 寿命短，日常发业务请求用
   */
  TOKEN_EXPIRE_SECONDS: 10,

  /**
   * Refresh Token 过期时间（单位：秒）
   * 寿命长，用来无感换取新 Access Token（这里我设为 60 秒方便你测试观察，实际可以是 7 天）
   */
  REFRESH_TOKEN_EXPIRE_SECONDS: 60,
};
