/**
 * 纯粹的 Axios HTTP 通信层封装
 * 仅依赖 AuthManager 进行排队洗白
 */

const request = axios.create({
  baseURL: '/api',
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' }
});

request.interceptors.request.use((config) => {
  // 原发之前实时去总仓抽新货
  const token = window.AuthManager.getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
}, (error) => Promise.reject(error));

request.interceptors.response.use((response) => {
  return response.data;
}, (error) => {
  const config = error.config;
  
  if (error.response && error.response.status === 401 && !config._isRetry) {
    config._isRetry = true;
    console.warn('[HTTP] 发现无短哨！把自己这个残兵败将挂入中央大队列...');
    
    // 把这整个失败包原路塞入公共管理器的尾巴里
    const retryPromise = new Promise((resolve, reject) => {
      window.AuthManager.enqueue({
        protocol: 'http',
        resolve: (newToken) => {
          config.headers.Authorization = `Bearer ${newToken}`;
          resolve(request(config));
        },
        reject: reject
      });
    });

    if (!window.AuthManager.isRefreshing) {
      window.AuthManager.triggerRefresh();
    }
    return retryPromise;
  }
  return Promise.reject(error);
});

window.request = request;
