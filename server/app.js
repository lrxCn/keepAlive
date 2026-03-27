const express = require('express');
const http = require('http');
const path = require('path');
const cookieParser = require('cookie-parser');
const url = require('url');
const { WebSocketServer } = require('ws');
const apiRoutes = require('./routes/index');
const authRoutes = require('./routes/auth');
const createLightRouter = require('./routes/light');
const authMiddleware = require('./middleware/auth');
const { verifyToken } = require('./utils/auth');

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 3000;

// 共享灯和门状态
const lightState = { on: false };
const doorState = { open: false };

/* ========== 中间件 ========== */
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// 请求日志
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - start;
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} - ${ms}ms`);
  });
  next();
});

/* ========== 静态文件 ========== */
app.use(express.static(path.join(__dirname, '..', 'public')));

/* ========== WebSocket ========== */
const wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
  console.log('[WS] 完全公开握手连接，此时不查你 Token ...');

  // 连接后推送当前灯和门状态
  ws.send(JSON.stringify({ type: 'light_status', data: { on: lightState.on } }));
  ws.send(JSON.stringify({ type: 'door_status', data: { open: doorState.open } }));

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw);
      
      // ✅ 每次通信进行身份鉴票校验拦截
      const token = msg.token;
      if (!verifyToken(token)) {
        console.warn('[WS] 发现非法/过期消息越界！开枪不杀生，给予 20秒死缓宽限...');
        
        ws.send(JSON.stringify({ 
          type: 'auth_error', 
          code: 401, 
          // 原样退回，帮助前端找到“案发第一现场”放回重连管道
          original_payload: { type: msg.type, data: msg.data } 
        }));

        if (!ws._authDeathTimer) {
          ws._authDeathTimer = setTimeout(() => {
            console.log('[WS] 20秒死缓已到期，仍未有洗白请求进入，彻底踢出长连接！');
            ws.close(4001, 'Auth Token Deadline Exceeded');
          }, 20000);
        }
        return; // 死缓期间的非法消息全部丢弃，不再触发后续硬件动作
      }

      // 如果这中间送进来了合格的大使令牌！光速撤除斩首！
      if (ws._authDeathTimer) {
        clearTimeout(ws._authDeathTimer);
        ws._authDeathTimer = null;
        console.log('[WS] 收到了纯新且洗白的信息！免除刑罚续签了长连！');
      }

      if (msg.type === 'toggle_door') {
        const targetState = !doorState.open;
        console.log(`[WS] 请求切换门 → ${targetState ? '开' : '关'}，3秒后执行...`);

        setTimeout(() => {
          doorState.open = targetState;
          const payload = JSON.stringify({ type: 'door_status', data: { open: doorState.open } });
          
          wss.clients.forEach(client => {
            if (client.readyState === 1) client.send(payload);
          });
          console.log(`[WS] 门已${doorState.open ? '打开' : '关闭'}`);
        }, 3000);
      }
    } catch (err) {
      console.error('[WS] 消息解析失败:', err.message);
    }
  });

  ws.on('close', () => {
    if (ws._authDeathTimer) clearTimeout(ws._authDeathTimer); // 兜底拔掉雷包防止引擎内存泄漏
    console.log('[WS] 物理线崩断剥离');
  });
});


/* ========== API 路由 ========== */
// 登录相关（无需鉴权）
app.use('/api/auth', authRoutes);

// 以下路由需鉴权
app.use('/api/light', authMiddleware, createLightRouter(wss, lightState));
app.use('/api', authMiddleware, apiRoutes);

/* ========== 404 兜底 ========== */
app.use('/api/*path', (req, res) => {
  res.status(404).json({ code: 404, message: '接口不存在', data: null });
});

app.get('*path', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

/* ========== 启动服务 ========== */
server.listen(PORT, () => {
  console.log(`\n  🚀 服务已启动：http://localhost:${PORT}\n`);
});
