/**
 * 登录页逻辑
 */

// 如果已登录，直接跳主页
const existingToken = window.AuthManager.getToken();
if (existingToken) {
  request.get("/auth/check")
    .then((res) => {
      if (res.code === 0) location.href = "/";
    })
    .catch(() => {});
}

const loginForm = document.getElementById("loginForm");
const loginError = document.getElementById("loginError");
const loginBtn = document.getElementById("loginBtn");

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  loginError.textContent = "";
  loginBtn.disabled = true;
  loginBtn.textContent = "登录中…";

  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value;

  try {
    const data = await request.post("/auth/login", { username, password });

    if (data.code === 0) {
      window.AuthManager.setTokenInfo(
        data.data.token,
        data.data.accessExpiresAt,
        data.data.refreshExpiresAt
      );
      
      // 显示登录成功弹窗
      const successModal = document.getElementById("successModal");
      const enterBtn = document.getElementById("enterBtn");
      successModal.style.display = "flex";
      enterBtn.onclick = () => {
        location.href = "/";
      };
    } else {
      loginError.textContent = data.message || "登录失败";
      loginBtn.disabled = false;
      loginBtn.textContent = "登 录";
    }
  } catch (err) {
    loginError.textContent = err.response?.data?.message || "网络错误，请重试";
    loginBtn.disabled = false;
    loginBtn.textContent = "登 录";
  }
});
