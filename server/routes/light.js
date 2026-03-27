const express = require('express');
const router = express.Router();

/**
 * 灯控制路由
 * 需要外部传入 wss 实例和 lightState 对象，以便广播
 */
module.exports = function createLightRouter(wss, lightState) {
  /** POST /api/light/toggle — 请求切换灯状态 */
  router.post('/toggle', (req, res) => {
    const targetState = !lightState.on;
    console.log(`[Light] 收到切换请求 → ${targetState ? '开' : '关'}，3秒后执行...`);

    res.json({ code: 0, message: '指令已发送', data: null });

    // 3 秒后切换并通过 WebSocket 广播
    setTimeout(() => {
      lightState.on = targetState;
      const payload = JSON.stringify({
        type: 'light_status',
        data: { on: lightState.on },
      });

      wss.clients.forEach((client) => {
        if (client.readyState === 1) {
          client.send(payload);
        }
      });

      console.log(`[Light] 灯已${lightState.on ? '打开' : '关闭'}`);
    }, 3000);
  });

  return router;
};
