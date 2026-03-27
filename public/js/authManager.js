/**
 * 统一鉴权和状态管理中枢 (公共层)
 * 提取了全局 Token 存取、刷新锁、排队冲刷机制的所有核心逻辑
 */

window.AuthManager = {
  TOKEN_KEY: 'token',
  isRefreshing: false,    // 全局大锁
  pendingQueue: [],       // 冲刷队列（包含 HTTP resolve/reject 回调，和包裹了 WS Payload 的待发数据）

  getToken() {
    return localStorage.getItem(this.TOKEN_KEY);
  },

  setTokenInfo(token, accessExpiresAt, refreshExpiresAt) {
    localStorage.setItem(this.TOKEN_KEY, token);
    localStorage.setItem('accessExpiresAt', accessExpiresAt);
    localStorage.setItem('refreshExpiresAt', refreshExpiresAt);
  },

  clearToken() {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem('accessExpiresAt');
    localStorage.removeItem('refreshExpiresAt');
  },

  // 抛入挂起队列
  enqueue(task) {
    this.pendingQueue.push(task);
  },

  // 获取新 Token 后洗白并重新按分类投送队列
  flushQueue(newToken) {
    this.pendingQueue.forEach((task) => {
      if (task.protocol === 'http') {
        // 放行 Axios
        task.resolve(newToken);
      } else if (task.protocol === 'ws') {
        // 调用底层原生 WS 再发送并携带新 token
        task.payload.token = newToken;
        if (window.WsClient) {
          window.WsClient.rawSend(task.payload);
        }
      }
    });
    this.pendingQueue = [];
  },

  // 彻底阵亡，清空队列报红
  rejectQueue(err) {
    this.pendingQueue.forEach((task) => {
      if (task.protocol === 'http' && task.reject) {
        task.reject(err);
      }
      // WebSocket 的如果彻底失败了其实相当于丢失操作指令了，
      // 因为业务按钮处已经置灰不可点，前端这里可以通过暴漏特定事件恢复按钮状态
      if (task.protocol === 'ws') {
        if (window.WsClient) window.WsClient.triggerEvent('auth_fail_flush', task.payload);
      }
    });
    this.pendingQueue = [];
  },

  // 核心中枢发起无感刷新调用
  async triggerRefresh() {
    if (this.isRefreshing) return;
    this.isRefreshing = true;
    console.log('[AuthManager] 开始紧急执行长牌无感刷新...');

    try {
      // 一定要用原生 axios，不走拦截器自己查自己
      const res = await axios.post('/api/auth/refresh');
      const data = res.data;

      if (data.code === 0) {
        const { token, accessExpiresAt, refreshExpiresAt } = data.data;
        this.setTokenInfo(token, accessExpiresAt, refreshExpiresAt);
        this.flushQueue(token);
        console.log('[AuthManager] 长牌无感刷新并全服分发完毕！');
      } else {
        throw new Error('Refresh rejected by backend code logic');
      }
    } catch (err) {
      console.warn('[AuthManager] 彻底歇菜，长牌已过期失效。');
      this.clearToken();
      this.rejectQueue(err);
      if (typeof window.showAuthError === 'function') {
        window.showAuthError(); // 呼出你最喜欢的死绑弹窗
      }
    } finally {
      this.isRefreshing = false;
    }
  }
};
