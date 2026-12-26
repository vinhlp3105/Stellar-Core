// app.js - đăng nhập / đăng ký / khách / đăng xuất (dùng chung cho mọi trang)
// Biến `auth` lấy từ firebase-config.js
// login.html, register.html: không có data-page
// Các trang vũ trụ (index, explore, topic, gallery, quiz): có data-page

const page = document.body.dataset.page;
let registering = false;

function $(id) {
  return document.getElementById(id);
}

function isGuest() {
  return sessionStorage.getItem("guestMode") === "true";
}

function onClick(id, fn) {
  const el = document.getElementById(id);
  if (el) el.addEventListener("click", fn);
}

//====================================================================
// Tự điều hướng (Route guard)
//====================================================================
auth.onAuthStateChanged(function (user) {
  if (page === undefined) {
    // đang ở login / register mà đã đăng nhập -> vào trang chủ
    if (!registering && (user || isGuest())) window.location.href = "index.html";
  } else if (!user && !isGuest()) {
    // chưa đăng nhập -> về login
    window.location.href = "login.html";
  } else {
    // đã đăng nhập (hoặc khách) -> hiện trang
    $("app").style.display = "block";
    $("userName").textContent = user ? (user.displayName || user.email) : "Khách";
  }
});

//====================================================================
// 1. Đăng ký
//====================================================================
onClick("signupBtn", function () {
  const name = $("name").value;
  const email = $("email").value;
  const password = $("password").value;
  const confirm = $("confirm").value;

  if (name === "" || email === "" || password === "") return alert("Vui lòng nhập đầy đủ thông tin");
  if (password.length < 6) return alert("Mật khẩu quá yếu (tối thiểu 6 ký tự)");
  if (password !== confirm) return alert("Mật khẩu xác nhận không khớp");

  registering = true;
  auth.createUserWithEmailAndPassword(email, password)
    .then(function (userCredential) {
      return userCredential.user.updateProfile({ displayName: name }); // lưu tên hiển thị
    })
    .then(function () {
      alert("Đăng ký thành công");
      window.location.href = "index.html";
    })
    .catch(function (error) {
      registering = false;
      alert(error.message);
    });
});

//====================================================================
// 2. Đăng nhập Email + Mật khẩu
//====================================================================
onClick("loginBtn", function () {
  const email = $("email").value;
  const password = $("password").value;

  auth.signInWithEmailAndPassword(email, password)
    .then(function () {
      sessionStorage.removeItem("guestMode");
      window.location.href = "index.html";
    })
    .catch(function (error) {
      alert(error.message);
    });
});

//====================================================================
// 3. Đăng nhập Google
//====================================================================
onClick("googleBtn", function () {
  const provider = new firebase.auth.GoogleAuthProvider();
  auth.signInWithPopup(provider)
    .then(function () {
      sessionStorage.removeItem("guestMode");
      window.location.href = "index.html";
    })
    .catch(function (error) {
      alert(error.message);
    });
});

//====================================================================
// 4. Chế độ Khách
//====================================================================
onClick("guestBtn", function () {
  sessionStorage.setItem("guestMode", "true");
  window.location.href = "index.html";
});

//====================================================================
// 5. Đăng xuất
//====================================================================
function logout() {
  sessionStorage.removeItem("guestMode");
  auth.signOut().then(function () {
    window.location.href = "login.html";
  });
}
