/**
 * 极简业务视图层 (DOM Controller)
 * 仅关心把界面和 WsClient / HTTP API 联系起来即可。再也没有各种恶心鉴权逻辑和拦路虎了
 */

/* ===== 全局大死绑界面 ===== */
window.showAuthError = function() {
  const modal = document.getElementById('authModal');
  const btn = document.getElementById('reloginBtn');
  if (modal && btn) {
    modal.style.display = 'flex';
    btn.onclick = () => { location.href = '/login.html'; };
  } else {
    location.href = '/login.html';
  }
};

/* ===== 进门前最后查一次岗 ===== */
(async function checkAuth() {
  if (!window.AuthManager.getToken()) return window.showAuthError();
  try {
    const data = await request.get('/auth/check');
    if (data.code !== 0) {
      window.AuthManager.clearToken();
      window.showAuthError();
    }
  } catch {}
})();

/* ===== DOM 挂载和准备 ===== */
const wsDot = document.getElementById('wsDot');
const wsText = document.getElementById('wsText');

const lightBulb = document.getElementById('lightBulb');
const lightGlow = document.getElementById('lightGlow');
const toggleBtn = document.getElementById('toggleBtn');
const btnText = document.getElementById('btnText');
const lightHint = document.getElementById('lightHint');

const doorElement = document.getElementById('doorElement');
const toggleDoorBtn = document.getElementById('toggleDoorBtn');
const doorBtnText = document.getElementById('doorBtnText');
const doorHint = document.getElementById('doorHint');
const logoutBtn = document.getElementById('logoutBtn');

let isWaitingLight = false;
let isWaitingDoor = false;

/* ===== 监听底层封装好的干净事件池 ===== */
window.WsClient.on('open', () => {
  wsDot.className = 'ws-dot ws-dot--connected';
  wsText.textContent = '全双工通道运作中';
  toggleBtn.disabled = false;
  toggleDoorBtn.disabled = false;
});

window.WsClient.on('close', () => {
  wsDot.className = 'ws-dot ws-dot--error';
  wsText.textContent = '物理线爆连中…';
  toggleBtn.disabled = true;
  toggleDoorBtn.disabled = true;
});

window.WsClient.on('auth_fail_flush', () => {
  isWaitingDoor = false;
  toggleDoorBtn.disabled = false;
  toggleDoorBtn.classList.remove('btn--waiting');
  doorBtnText.textContent = '彻底过期';
  doorHint.textContent = '被无情切断，且20秒也无法挽救';
});

window.WsClient.on('message', (msg) => {
  if (msg.type === 'light_status') updateLight(msg.data.on);
  if (msg.type === 'door_status') updateDoor(msg.data.open);
});

// 在全军列阵完成时，点亮底层链路
window.WsClient.connect();

/* ===== 最枯燥无聊的改状态 ===== */
function updateLight(on) {
  on ? lightBulb.classList.add('light-bulb--on') : lightBulb.classList.remove('light-bulb--on');
  on ? lightGlow.classList.add('light-glow--on') : lightGlow.classList.remove('light-glow--on');
  btnText.textContent = on ? '关灯' : '开灯';
  lightHint.textContent = on ? '已同步远端（灯）' : '已同步远端（熄）';
}

function updateDoor(open) {
  open ? doorElement.classList.add('door--open') : doorElement.classList.remove('door--open');
  doorBtnText.textContent = open ? '关门' : '开门';
  doorHint.textContent = open ? '防盗机制敞开' : '闸控安然就位';
}

/* ===== 操作源一：调起纯净的 Axios ===== */
toggleBtn.addEventListener('click', async () => {
  btnText.textContent = '已发 HTTP 包..';
  try {
    await request.post('/light/toggle');
  } catch (err) {
    // 原静默处理
  }
});

/* ===== 操作源二：调起纯净的 WSClient ===== */
toggleDoorBtn.addEventListener('click', () => {
  doorBtnText.textContent = '已投入 WS 信道..';
  window.WsClient.send({ type: 'toggle_door' });
});

/* ===== 一键扫去下班 ===== */
logoutBtn.addEventListener('click', async () => {
  try {
    await request.post('/auth/logout');
  } catch {}
  window.AuthManager.clearToken();
  location.href = '/login.html';
});

/* =========================================================
 *                   上帝视角 / 实验室总控面板
 * ========================================================= */
const accLeft = document.getElementById('accLeft');
const accBar = document.getElementById('accBar');
const refLeft = document.getElementById('refLeft');
const refBar = document.getElementById('refBar');
const refreshLockStatus = document.getElementById('refreshLockStatus');
const wsDeathStatus = document.getElementById('wsDeathStatus');
const queueLength = document.getElementById('queueLength');
const queueList = document.getElementById('queueList');

// 寿命上限基准（与 Config 同步用于算百分比）
const ACC_TOTAL = 10;
const REF_TOTAL = 60;

// 高频刷新 UI (肉眼大盘监控)
setInterval(() => {
  const now = Date.now();
  const accExp = parseInt(localStorage.getItem('accessExpiresAt') || 0);
  const refExp = parseInt(localStorage.getItem('refreshExpiresAt') || 0);

  // 短牌血条
  let accSec = Math.max(0, (accExp - now) / 1000);
  accLeft.textContent = accSec.toFixed(1) + 's';
  let accPct = (accSec / ACC_TOTAL) * 100;
  accBar.style.width = Math.min(100, accPct) + '%';
  accBar.className = 'progress-fill' + (accPct < 20 ? ' danger' : (accPct < 50 ? ' warning' : ''));

  // 长牌血条
  let refSec = Math.max(0, (refExp - now) / 1000);
  refLeft.textContent = refSec.toFixed(1) + 's';
  let refPct = (refSec / REF_TOTAL) * 100;
  refBar.style.width = Math.min(100, refPct) + '%';
  refBar.className = 'progress-fill' + (refPct < 20 ? ' danger' : (refPct < 50 ? ' warning' : ''));

  // 大锁监控
  if (window.AuthManager.isRefreshing) {
    refreshLockStatus.innerHTML = '<span class="tag tag-red">🚨 拦截抢修中</span>';
  } else {
    refreshLockStatus.innerHTML = '<span class="tag tag-green">✅ 空闲放行</span>';
  }

  // 队列监控
  const q = window.AuthManager.pendingQueue;
  queueLength.textContent = q.length;
  if (q.length > 0) {
    queueList.innerHTML = q.map(t => {
      if (t.protocol === 'http') return `<div>[HTTP] Axios 业务请求暂存中...</div>`;
      if (t.protocol === 'ws') return `<div>[WS] {type: '${t.payload.type}'} 已滞留底层容器</div>`;
    }).join('');
  } else {
    queueList.innerHTML = '<div style="color:#636e72">当前畅通，无积压挂起任务</div>';
  }
}, 100);

// ==== 面向死亡的 WS 死缓期面板响应 ====
let sysDeathTimer = null;
window.WsClient.on('auth_fail_detect', () => {
  wsDeathStatus.innerHTML = '<span class="tag tag-red" style="animation:none; background:#d63031; color:#fff;">⚠️ 返回 401，死缓 20s 开始！</span>';
  clearTimeout(sysDeathTimer);
  // 可视化倒计时效果（为了简单直接用延时器覆盖）
  sysDeathTimer = setTimeout(() => {
    wsDeathStatus.innerHTML = '<span class="tag tag-red">💥 已受刑切断</span>';
  }, 20000);
});

// 如果后来拿到了新证并通过验票，安全着陆
window.WsClient.on('message', () => {
  wsDeathStatus.innerHTML = '<span class="tag tag-green">✅ 通道安全</span>';
  clearTimeout(sysDeathTimer);
});

// ==== 强杀与网络拥堵测试按钮群 ====
document.getElementById('forceKillAccBtn').addEventListener('click', async () => {
  await request.post('/auth/test/expire-access');
  localStorage.setItem('accessExpiresAt', Date.now() - 1000); 
});

document.getElementById('forceKillRefBtn').addEventListener('click', async () => {
  await request.post('/auth/test/expire-refresh');
  localStorage.setItem('refreshExpiresAt', Date.now() - 1000);
});

let isDelayOn = false;
const toggleDelayBtn = document.getElementById('toggleDelayBtn');
toggleDelayBtn.addEventListener('click', async () => {
  isDelayOn = !isDelayOn;
  await request.post('/auth/test/toggle-delay', { block: isDelayOn });
  toggleDelayBtn.textContent = `🐢 网路延时 (当前${isDelayOn ? '拥堵等待 2.0s' : '极速秒达 0s'})`;
  toggleDelayBtn.style.background = isDelayOn ? 'var(--color-danger)' : '#6c5ce7';
});
