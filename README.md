# 全栈 WebSocket 灯控与门禁系统 —— “无感刷新”企业级最佳实践

这是一个极具参考价值的 Node.js + Vanilla JS 全栈架构示范项目。  
本项目展示了在现代前端开发中，如何通过纯原生（不依赖 Vue/React 生命周期）的方式，优雅地解决**长连接鉴权**与**短失效/长票据（Access Token + Refresh Token 制）拦截重放**的世纪难题。

## 🌟 核心痛点与设计理念

在普通 HTTP 的开发中，利用 Axios 拦截器做到 Token 刷新后重放请求已经不新鲜。但如何在 **WebSocket 双全工长连接**中应用这套理论，一直是很多开发者的知识盲区。

如果遇到 401（Token过期）便暴戾地执行 `ws.close()` 断开物理连接，随之而来的重新建连、SSL 重握手、心跳重建等操作，会导致你的服务器在极短时间内遭遇高并发的连接海啸。

**本项目核心理念：鉴权从底层（握手阶段）上浮到业务层（消息载荷阶段）。**  
连接只是一条物理大马路，任何消息（车）都可以跑，但没有有效 Token（车牌）的消息会在路卡被扣押（响应 `auth_error`），而绝不粗暴地炸毁大马路。借此实现了千万级 IM 通信框架中广泛依赖的**「消息拦截、换证续命、原路无感重放」**神级操作。

## 🗂 代码分层结构

为了让你的代码随时被“抽身”集成到第三方大型工程中，整个前端被严格拆分为完全解耦的 3 层架构：

### 1. `authManager.js` (中枢层：全局大锁与数据泵)
像是一颗大心脏，不关心你用什么协议。
* 统揽所有 `isRefreshing` 同步锁机制。
* 管理一个多协议复合队列 `pendingQueue`，无论是 Axios 的死信，还是 WebSocket 的死包，照单全收。
* 提供唯一的换证接口 `triggerRefresh()` 以及清洗重放接口 `flushQueue()`。

### 2. `request.js` / `ws.js` (协议执行层：门卫与押运员)
彻底被抽去了业务脑，专注发包，并对接 AuthManager。
* **`request.js`**: Axios 请求响应拦截。遭遇 401 时主动交出自己的 `resolve` 承诺放入中枢列队休眠。
* **`ws.js`**: WebSockets 单例实现。负责拼接每次出站的 Token。遭到 401 拒收时收到 `original_payload` 退信，压入中枢列队休眠。

### 3. `app.js` (业务层：干干净净的 DOM 小工)
不需要写任何关于被阻断、如果失败怎么办的屎山 `if-else`。
* `await request.post('/light')`
* `window.WsClient.send({type: 'door'})`
只干发包的事。所有复杂的重传和失败，由底层框架“擦屁股”。

## 🔌 快速接入指南 (第三方接入必看!)

如果你觉得此项目的架构方案非常棒，想把 `无感刷新重放（特别是 WebSocket 部分）` 移植到你自己的 Vue/React 或其它老项目中，请遵循以下流程：

### 步骤一：移植 `authManager.js`
直接将前端的 `authManager.js` 拷贝至你的工具库，如果你用的 ES Module 或者 TypeScript，稍作改装：
```typescript
class AuthManager {
  // ...直接复制拷贝核心变量与函数
  // 注意如果你的项目用 Pinia/Redux，可以把 token 的 localStorage 改为 Store 管理。
}
export const authManager = new AuthManager();
```

### 步骤二：移植 `request.js` (纯 HTTP 拦截)
为你的 Axios 拦截器植入灵魂（只需关注 `response.use` 的 401 判断区域）：
```javascript
  if (error.response?.status === 401 && !config._isRetry) {
    config._isRetry = true; // 防止无限死循环
    const retryPromise = new Promise((resolve) => {
      authManager.enqueue({ protocol: 'http', resolve: (newToken) => {
        config.headers.Authorization = `Bearer ${newToken}`;
        resolve(axios(config)); // 获取新锁后重新触发 axios 放行
      }});
    });
    authManager.triggerRefresh();
    return retryPromise;
  }
```

### 步骤三：移植 `ws.js` (WebSocket 进阶玩法)
将 `ws.js` 中的封包与拆包思想带入：
1. **握手免鉴权**：建立 WS 只需要 `new WebSocket(URL)`，不要再在后边拼 `?token=` 增加建立成本。
2. **每次发包带票**：改造你原生业务的 `ws.send`，每次动态通过 `authManager.getToken()` 取用当下最新票据。
3. **退回原始信件**：和你的后端约定，当收到你过期的包时，给你推一条指令 `code: 401, original_payload: {...原本你想发的东西}`。
4. **入队并重组**：收到 401 指令后，塞进入队暂存：`authManager.enqueue({ protocol: 'ws', payload: original_payload })`。当 `AuthManager` 唤醒你时，再次替换票证并调用底层原生发包。

## ⚠️ 后端开发避坑与注意事项
1. **Nodemon 热更新大坑**：
   如果您的数据库是本地文件读写（如本项目示范的 `tokens.json`）。切记在 `package.json` 的指令中加上 `--ignore '存储目录/'`！
   因为一旦你进行 Refresh Token 的操作，就会改写文件，`nodemon` 会敏锐地判定代码被修改，当场杀死服务端进程进行重启，这会让你的前端 WebSocket 立刻断联，产生“重放丢失”的灵异BUG。
2. **20 秒安全死缓炸弹**：
   对于不带合法 Token 却连着你 WebSocket 的僵尸。在初次拦截其第一条非法发文时，给它下拨一个 20 秒倒计时的 `setTimeout(() => ws.close(4001), 20000)`，逼迫它在 20 秒之内必须找你的 HTTP 系统洗白，一旦洗白直接清除定时炸弹。既解决了恶意连接，也给了网络充足的洗白余地。
3. **垃圾清理 (Garbage Collection)**：
   不要心疼你的一点点 CPU 开销。每次刷新或登录都写库，你的废弃长短令牌会疯狂堆叠，哪怕是内存 Map 也会溢出。开启一个后台定时器（`setInterval`），用过期时间差公式去算，把该清理出数组的缓存一并批量剔除。

---
最后，尽情在系统的【上帝视角监控大屏】中探索吧。强杀令牌、注入延时包浆，在体验那行云流水一样的重传恢复并发过程中，感受前端基础架构的艺术！
