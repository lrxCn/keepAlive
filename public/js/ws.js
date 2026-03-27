/**
 * WebSocket 通信层协议封装 (中介层)
 * 依赖于 AuthManager
 */

window.WsClient = {
  ws: null,
  messageHandlers: [], // 简易事件路由系统
  reconnectTimer: null,

  connect() {
    // 【修复表现层】防止热更新或者业务重复调导致生成泛滥僵尸链接
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      console.log('[WS] 当前信道已活跃或正在建连，防抖屏蔽重复调用');
      return;
    }

    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    // 不再 URL 拼 token 原路打扰服务端建立了
    this.ws = new WebSocket(`${protocol}//${location.host}`);

    this.ws.onopen = () => {
      console.log('[WS] 通道底座已建连');
      this.triggerEvent('open');
    };

    this.ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);

        // 如果后端在某个消息验票失败，直接打脸打出了 401
        if (msg.type === 'auth_error' && msg.code === 401) {
          console.warn('[WS] 请求验票失败被扣留！准备进队避让...');
          this.triggerEvent('auth_fail_detect');
          
          if (msg.original_payload) {
            console.log('[WS] 将案发现场原始信件入队:', msg.original_payload);
            window.AuthManager.enqueue({ protocol: 'ws', payload: msg.original_payload });
          }
          
          if (!window.AuthManager.isRefreshing) {
            window.AuthManager.triggerRefresh();
          }
          return; // 这个消息已经交接给抢救大队了，正常逻辑不跑了
        }

        // 把正常的指令发给业务层（如开灯、开门等 status 包）
        this.triggerEvent('message', msg);
      } catch (err) {
        console.error('[WS] 消息解析大面积失真:', err);
      }
    };

    // 如果万一连着 20 秒没弄成被拉了电闸，兜底走重连
    this.ws.onclose = () => {
      console.log('[WS] 长连接崩断，底层开始3秒重连尝试...');
      this.triggerEvent('close');
      
      // 【关键清理】防止旧 WebSocket 对象产生幽灵监听
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onclose = null;
      
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = setTimeout(() => this.connect(), 3000);
    };

    this.ws.onerror = () => {
      // 报错直接交给 onclose 去重试兜底即可
      if (this.ws.readyState !== WebSocket.CLOSED) {
        this.ws.close();
      }
    };
  },

  // 极为暴露的裸发方法（给内部和中枢重放用的）
  rawSend(payload) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      console.log('[WS] 队列无感重放/执行放行发送:', payload);
      this.ws.send(JSON.stringify(payload));
    } else {
      // 极端情况：重放指令时恰好 WS 本身正在初始化建连阶段（比如服务器热更导致）
      console.warn('[WS] rawSend 碰壁，通道正在重连，继续倒置回列队等待');
      window.AuthManager.enqueue({ protocol: 'ws', payload });
    }
  },

  // 面向应用按钮的超级门将发包法
  send(payload) {
    if (window.AuthManager.isRefreshing) {
      console.log('[WS] 处于全局冻结锁定洗白期，新指令入队休眠...', payload);
      window.AuthManager.enqueue({ protocol: 'ws', payload });
      return;
    }

    // 动态在这一刻拿到最新的票根
    payload.token = window.AuthManager.getToken();
    this.rawSend(payload);
  },

  /* 简易事件路由观察器 */
  on(event, handler) {
    this.messageHandlers.push({ event, handler });
  },

  triggerEvent(event, data) {
    this.messageHandlers.forEach(h => {
      if (h.event === event) h.handler(data);
    });
  }
};
