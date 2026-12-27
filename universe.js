// universe.js - lấy dữ liệu THẬT từ 2 API của NASA
// 1) Thư viện ảnh NASA (images-api.nasa.gov): KHÔNG cần khóa
// 2) NASA NeoWs (api.nasa.gov): thiên thạch bay gần Trái Đất trong 7 ngày qua

// Khóa NASA_KEY và danh sách ADMIN_UIDS nằm trong file settings.js

function showError(text) {
  let box = $("content");
  if (!box) box = $("apod");
  box.innerHTML = `<p class="empty">${text}</p>`;
}

// ngày dạng 2026-12-26, lùi lại "back" ngày
function dateText(back) {
  const d = new Date();
  d.setDate(d.getDate() - back);
  return d.toISOString().slice(0, 10);
}

// đổi dữ liệu thô của NASA thành 1 thiên thạch gọn gàng
function makeAsteroid(raw) {
  const c = raw.close_approach_data[0];
  return {
    id: raw.id,
    name: raw.name.replace("(", "").replace(")", ""),
    diameter: Math.round(raw.estimated_diameter.meters.estimated_diameter_max), // mét
    speed: parseFloat(c.relative_velocity.kilometers_per_second),               // km/s
    distance: Math.round(parseFloat(c.miss_distance.kilometers)),               // km
    lunar: parseFloat(c.miss_distance.lunar),                                   // lần khoảng cách Trái Đất - Mặt Trăng
    date: c.close_approach_date,
    hazard: raw.is_potentially_hazardous_asteroid,
    url: raw.nasa_jpl_url
  };
}

// gọi API lấy thiên thạch 7 ngày qua, rồi chạy hàm done(danh sách)
function loadAsteroids(done) {
  // đã tải rồi thì dùng lại (đỡ tốn lượt gọi API)
  const saved = sessionStorage.getItem("neo");
  if (saved) {
    done(JSON.parse(saved));
    return;
  }

  const url = "https://api.nasa.gov/neo/rest/v1/feed?start_date=" + dateText(6) +
    "&end_date=" + dateText(0) + "&api_key=" + NASA_KEY;

  fetch(url)
    .then(function (res) {
      if (res.status === 429) throw new Error("Hết lượt gọi của DEMO_KEY. Lấy khóa miễn phí tại api.nasa.gov rồi dán vào NASA_KEY trong file settings.js");
      if (!res.ok) throw new Error("API trả lỗi " + res.status);
      return res.json();
    })
    .then(function (result) {
      const list = [];
      const days = Object.keys(result.near_earth_objects); // mỗi ngày là 1 mảng
      for (let i = 0; i < days.length; i++) {
        const items = result.near_earth_objects[days[i]];
        for (let j = 0; j < items.length; j++) {
          list.push(makeAsteroid(items[j]));
        }
      }
      sessionStorage.setItem("neo", JSON.stringify(list));
      done(list);
    })
    .catch(function (err) {
      console.log("Lỗi tải thiên thạch:", err);
      showError("Không tải được dữ liệu. Chi tiết lỗi: " + err.message);
    });
}

// gọi API ảnh NASA theo từ khóa (vd: "nebula"), rồi chạy hàm done(danh sách ảnh)
function loadNasaImages(keyword, done) {
  fetch("https://images-api.nasa.gov/search?media_type=image&q=" + keyword)
    .then(function (res) { return res.json(); })
    .then(function (result) {
      const items = result.collection.items;
      const images = [];
      for (let i = 0; i < items.length; i++) {
        const info = items[i].data[0];
        if (items[i].links && items[i].links.length > 0) {
          let text = "";
          if (info.description) text = info.description.replace(/<[^>]*>/g, ""); // bỏ thẻ HTML
          images.push({
            title: info.title,
            date: info.date_created.slice(0, 10),
            url: items[i].links[0].href,
            text: text
          });
        }
      }
      done(images);
    })
    .catch(function () { showError("Không tải được ảnh từ NASA."); });
}

// lấy 1 ảnh ngẫu nhiên trong danh sách
function randomImage(images) {
  return images[Math.floor(Math.random() * images.length)];
}

// tạo HTML cho 1 ảnh NASA
function imageHtml(item, showText) {
  let text = "";
  if (showText) text = "<p>" + item.text.slice(0, 350) + "...</p>";
  return `<div class="apod"><img src="${item.url}" alt="${item.title}">
    <div class="apod-info"><small>${item.date}</small><h3>${item.title}</h3>${text}</div></div>`;
}

// ====================================================
// TRANG CHỦ: một ảnh thiên văn ngẫu nhiên
// ====================================================
function loadHome() {
  loadNasaImages("galaxy", function (images) {
    $("apod").innerHTML = "<h2>📸 Ảnh thiên văn của NASA</h2>" + imageHtml(randomImage(images), true) +
      '<p class="note">Nguồn: Thư viện ảnh NASA. Phần mô tả gốc bằng tiếng Anh. Tải lại trang để xem ảnh khác.</p>';
  });
}

// ====================================================
// TRANG ẢNH NASA: 6 ảnh ngẫu nhiên theo chủ đề
// ====================================================
function loadGallery(keyword) {
  $("content").innerHTML = '<p class="empty">Đang tải ảnh...</p>';
  loadNasaImages(keyword, function (images) {
    let html = "";
    for (let i = 0; i < 6; i++) {
      html += imageHtml(randomImage(images), false);
    }
    $("content").innerHTML = html;
  });
}

// ====================================================
// LẤY DỮ LIỆU: hành tinh và sao (NASA Exoplanet Archive)
// ====================================================
function exoUrl(query) {
  return "https://exoplanetarchive.ipac.caltech.edu/TAP/sync?format=json&query=" + encodeURIComponent(query);
}

// kind: "planet" hoặc "star". Lấy xong thì chạy done(danh sách)
function loadExoList(kind, done) {
  const saved = sessionStorage.getItem("list_" + kind);
  if (saved) {
    done(JSON.parse(saved));
    return;
  }

  let query = "";
  if (kind === "planet") {
    // 100 hành tinh được phát hiện gần đây nhất
    query = "select top 100 pl_name,hostname,disc_year,discoverymethod,pl_rade,pl_masse,pl_orbper,pl_eqt " +
      "from pscomppars where pl_rade is not null and pl_masse is not null and pl_orbper is not null " +
      "and pl_eqt is not null order by disc_year desc";
  } else {
    // 100 ngôi sao gần Trái Đất nhất có hành tinh
    query = "select distinct top 100 hostname,st_teff,st_rad,st_mass,sy_dist " +
      "from pscomppars where st_teff is not null and st_rad is not null and st_mass is not null " +
      "and sy_dist is not null order by sy_dist asc";
  }

  fetch(exoUrl(query))
    .then(function (res) {
      if (!res.ok) throw new Error("API trả lỗi " + res.status);
      return res.json();
    })
    .then(function (rows) {
      const list = [];
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (kind === "planet") {
          list.push({
            id: r.pl_name, name: r.pl_name, star: r.hostname, year: r.disc_year, method: r.discoverymethod,
            radius: r.pl_rade, mass: r.pl_masse, period: r.pl_orbper, temp: r.pl_eqt
          });
        } else {
          list.push({
            id: r.hostname, name: r.hostname, temp: r.st_teff, radius: r.st_rad,
            mass: r.st_mass, light: r.sy_dist * 3.26156 // đổi parsec sang năm ánh sáng
          });
        }
      }
      sessionStorage.setItem("list_" + kind, JSON.stringify(list));
      done(list);
    })
    .catch(function (err) {
      console.log("Lỗi tải dữ liệu:", err);
      showError("Không tải được dữ liệu. Chi tiết lỗi: " + err.message);
    });
}

// ====================================================
// TRANG KHÁM PHÁ: thiên thạch / hành tinh / sao
// ====================================================
const EXPLORE_INFO = {
  asteroid: "Thiên thạch bay gần Trái Đất trong 7 ngày qua (NASA NeoWs).",
  planet: "100 hành tinh ngoài Hệ Mặt Trời được phát hiện gần đây nhất (NASA Exoplanet Archive).",
  star: "100 ngôi sao gần Trái Đất nhất có hành tinh quay quanh (NASA Exoplanet Archive)."
};

// tô sáng nút đang chọn
function markFilter(kind) {
  const buttons = document.querySelectorAll(".filter");
  for (let i = 0; i < buttons.length; i++) {
    if (buttons[i].dataset.kind === kind) buttons[i].classList.add("on");
    else buttons[i].classList.remove("on");
  }
  if ($("exploreInfo") !== null) $("exploreInfo").textContent = EXPLORE_INFO[kind];
}

function loadExplore(kind) {
  markFilter(kind);
  $("content").innerHTML = '<p class="empty">Đang tải dữ liệu thật...</p>';

  if (kind === "asteroid") {
    loadAsteroids(function (list) {
      let html = "";
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        let warn = "";
        if (a.hazard) warn = "<br>⚠️ Có thể nguy hiểm";
        html += `<a class="card" href="topic.html?kind=asteroid&id=${a.id}">
          <div class="emoji">☄️</div>
          <h3>${a.name}</h3>
          <p>Đường kính: ${a.diameter} m<br>Tốc độ: ${a.speed.toFixed(1)} km/s<br>Bay qua ngày: ${a.date}${warn}</p>
        </a>`;
      }
      $("content").innerHTML = html;
    });
    return;
  }

  loadExoList(kind, function (list) {
    let html = "";
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const link = "topic.html?kind=" + kind + "&id=" + encodeURIComponent(p.id);
      if (kind === "planet") {
        html += `<a class="card" href="${link}">
          <div class="emoji">🪐</div>
          <h3>${p.name}</h3>
          <p>Bán kính: ${p.radius.toFixed(1)} lần Trái Đất<br>Một năm: ${Math.round(p.period)} ngày<br>Phát hiện năm: ${p.year}</p>
        </a>`;
      } else {
        html += `<a class="card" href="${link}">
          <div class="emoji">⭐</div>
          <h3>${p.name}</h3>
          <p>Cách ta: ${p.light.toFixed(1)} năm ánh sáng<br>Nhiệt độ bề mặt: ${Math.round(p.temp)} K<br>Bán kính: ${p.radius.toFixed(2)} lần Mặt Trời</p>
        </a>`;
      }
    }
    $("content").innerHTML = html;
  });
}

// ====================================================
// TRANG CHI TIẾT: topic.html?kind=asteroid&id=...
// ====================================================
function findById(list, id) {
  for (let i = 0; i < list.length; i++) {
    if (list[i].id === id) return list[i];
  }
  return null;
}

function loadTopic() {
  const params = new URLSearchParams(window.location.search);
  const id = params.get("id");
  let kind = params.get("kind");
  if (kind === null) kind = "asteroid";

  // nút quay lại và mục sáng trên thanh menu theo từng loại
  const backPage = { asteroid: "asteroids.html", planet: "planets.html", star: "stars.html" };
  $("back").href = backPage[kind];
  const links = document.querySelectorAll(".nav-links a");
  for (let i = 0; i < links.length; i++) {
    if (links[i].getAttribute("href") === backPage[kind]) links[i].classList.add("active");
  }

  if (kind === "asteroid") {
    loadAsteroids(function (list) {
      const a = findById(list, id);
      if (a === null) {
        showError("Không tìm thấy thiên thạch này.");
        return;
      }
      let hazardText = "Không";
      if (a.hazard) hazardText = "Có (⚠️ NASA xếp vào nhóm có thể nguy hiểm)";

      let html = `<h1>☄️ ${a.name}</h1><table class="info">`;
      html += `<tr><th>Đường kính (ước tính lớn nhất)</th><td>${a.diameter} m</td></tr>`;
      html += `<tr><th>Tốc độ so với Trái Đất</th><td>${a.speed.toFixed(2)} km/s</td></tr>`;
      html += `<tr><th>Khoảng cách khi bay qua</th><td>${a.distance.toLocaleString("en-US")} km</td></tr>`;
      html += `<tr><th>Tính theo khoảng cách tới Mặt Trăng</th><td>${a.lunar.toFixed(1)} lần</td></tr>`;
      html += `<tr><th>Ngày bay qua gần nhất</th><td>${a.date}</td></tr>`;
      html += `<tr><th>Có thể nguy hiểm?</th><td>${hazardText}</td></tr>`;
      html += `</table><p class="note">Nguồn: NASA NeoWs. <a href="${a.url}" target="_blank">Xem trên trang JPL của NASA</a></p>`;
      $("content").innerHTML = html;
    });
    return;
  }

  loadExoList(kind, function (list) {
    const p = findById(list, id);
    if (p === null) {
      showError("Không tìm thấy mục này.");
      return;
    }
    let html = "";
    if (kind === "planet") {
      html = `<h1>🪐 ${p.name}</h1><table class="info">`;
      html += `<tr><th>Sao chủ (quay quanh)</th><td>${p.star}</td></tr>`;
      html += `<tr><th>Bán kính</th><td>${p.radius.toFixed(2)} lần Trái Đất</td></tr>`;
      html += `<tr><th>Khối lượng</th><td>${p.mass.toFixed(2)} lần Trái Đất</td></tr>`;
      html += `<tr><th>Một năm (chu kỳ quỹ đạo)</th><td>${Math.round(p.period)} ngày</td></tr>`;
      html += `<tr><th>Nhiệt độ cân bằng</th><td>${Math.round(p.temp)} K (${Math.round(p.temp - 273.15)} °C)</td></tr>`;
      html += `<tr><th>Phát hiện năm</th><td>${p.year}</td></tr>`;
      html += `<tr><th>Cách phát hiện</th><td>${p.method}</td></tr>`;
    } else {
      html = `<h1>⭐ ${p.name}</h1><table class="info">`;
      html += `<tr><th>Khoảng cách tới Trái Đất</th><td>${p.light.toFixed(1)} năm ánh sáng</td></tr>`;
      html += `<tr><th>Nhiệt độ bề mặt</th><td>${Math.round(p.temp)} K (Mặt Trời khoảng 5772 K)</td></tr>`;
      html += `<tr><th>Bán kính</th><td>${p.radius.toFixed(2)} lần Mặt Trời</td></tr>`;
      html += `<tr><th>Khối lượng</th><td>${p.mass.toFixed(2)} lần Mặt Trời</td></tr>`;
    }
    html += `</table><p class="note">Nguồn: NASA Exoplanet Archive.</p>`;
    $("content").innerHTML = html;
  });
}

// ====================================================
// TRANG QUIZ: câu hỏi tạo từ số liệu của API
// ====================================================
let asteroidList = [];
let questions = [];
let qi = 0;        // đang ở câu số mấy
let answers = [];  // đáp án đã chọn

// lấy số liệu của thiên thạch theo loại câu hỏi (đáp án luôn là số LỚN nhất)
function getValue(a, type) {
  if (type === 0) return a.diameter;   // to nhất
  if (type === 1) return a.speed;      // nhanh nhất
  if (type === 2) return -a.distance;  // gần Trái Đất nhất (khoảng cách nhỏ nhất)
  return a.distance;                   // xa Trái Đất nhất
}

// tạo 1 câu hỏi: lấy ngẫu nhiên 4 thiên thạch, đáp án là thiên thạch có số liệu lớn nhất
function makeQuestion() {
  const type = Math.floor(Math.random() * 4);
  const four = [];
  while (four.length < 4) {
    const a = asteroidList[Math.floor(Math.random() * asteroidList.length)];
    if (four.indexOf(a) === -1) four.push(a); // không chọn trùng
  }

  // tìm vị trí thiên thạch có số liệu lớn nhất
  let best = 0;
  for (let i = 1; i < 4; i++) {
    if (getValue(four[i], type) > getValue(four[best], type)) best = i;
  }

  // nếu có 2 thiên thạch bằng nhau thì bỏ câu này
  for (let i = 0; i < 4; i++) {
    if (i !== best && getValue(four[i], type) === getValue(four[best], type)) return null;
  }

  const words = ["có đường kính lớn nhất", "bay nhanh nhất", "bay gần Trái Đất nhất", "bay xa Trái Đất nhất"];
  const names = [];
  for (let i = 0; i < 4; i++) names.push(four[i].name);

  return {
    question: "Trong 4 thiên thạch sau, thiên thạch nào " + words[type] + "?",
    options: names,
    answer: best
  };
}

function loadQuiz() {
  loadAsteroids(function (list) {
    if (list.length < 4) {
      showError("Chưa đủ dữ liệu để tạo quiz. Hãy thử lại sau.");
      return;
    }
    asteroidList = list;
    questions = [];
    while (questions.length < 10) {
      const q = makeQuestion();
      if (q !== null) questions.push(q);
    }
    qi = 0;
    answers = [];
    drawQuiz();
  });
}

function drawQuiz() {
  // hết câu hỏi -> hiện điểm
  if (qi >= questions.length) {
    let score = 0;
    for (let i = 0; i < questions.length; i++) {
      if (answers[i] === questions[i].answer) score++;
    }
    $("content").innerHTML = `<div class="quiz-card"><h2>Kết quả</h2><div class="score-big">${score}/${questions.length}</div>
      <button class="btn" onclick="loadQuiz()">↺ Làm lại</button></div>`;
    return;
  }

  const q = questions[qi];
  const picked = answers[qi]; // undefined nếu chưa chọn
  let html = `<div class="quiz-card"><small>Câu ${qi + 1}/${questions.length}</small><p class="quiz-q">${q.question}</p>`;
  for (let i = 0; i < q.options.length; i++) {
    let cls = "";
    if (picked !== undefined) {
      if (i === q.answer) cls = "correct";       // đáp án đúng: xanh
      else if (i === picked) cls = "wrong";      // chọn sai: đỏ
    }
    html += `<button class="option ${cls}" onclick="pick(${i})">${q.options[i]}</button>`;
  }
  html += `<div class="quiz-foot"><button class="btn btn-light" onclick="move(-1)">← Trước</button>
    <button class="btn" onclick="move(1)">Tiếp →</button></div></div>`;
  $("content").innerHTML = html;
}

function pick(i) {
  if (answers[qi] !== undefined) return; // đã chọn rồi
  answers[qi] = i;
  drawQuiz();
}

function move(step) {
  if (step === 1 && answers[qi] === undefined) return alert("Hãy chọn một đáp án");
  if (qi + step < 0) return;
  qi = qi + step;
  drawQuiz();
}

// ====================================================
// MINIGAME: CÂY KỸ NĂNG (mỗi màn 30 câu, đủ 3 sao thì mở màn sau)
// ====================================================
const TOTAL_Q = 30;

const LEVELS = [
  { name: "Trái Đất", emoji: "🌍", info: "Động đất trong tuần qua (USGS)" },
  { name: "Hệ Mặt Trời", emoji: "☀️", info: "Thiên thạch bay gần Trái Đất (NASA NeoWs)" },
  { name: "Ngân Hà", emoji: "🌌", info: "Hành tinh ngoài Hệ Mặt Trời (NASA Exoplanet Archive)" },
  { name: "Thiên Hà", emoji: "🔭", info: "Chưa có dữ liệu" },
  { name: "Vũ trụ", emoji: "✨", info: "Chưa có dữ liệu" }
];

// phần câu hỏi của từng màn
const PREFIX = [
  "Trong 4 trận động đất (độ lớn từ 4.5) tuần qua, trận nào",
  "Trong 4 thiên thạch sau, thiên thạch nào",
  "Trong 4 hành tinh ngoài Hệ Mặt Trời sau, hành tinh nào"
];
const WORDS = [
  ["có độ lớn (magnitude) lớn nhất", "xảy ra ở độ sâu lớn nhất", "xảy ra gần đây nhất", "xảy ra ở độ sâu nông nhất"],
  ["có đường kính lớn nhất", "bay nhanh nhất", "bay gần Trái Đất nhất", "bay xa Trái Đất nhất"],
  ["có bán kính lớn nhất", "có khối lượng lớn nhất", "có một năm dài nhất", "nóng nhất"]
];

let who = "guest";             // tên người chơi (uid hoặc guest) để lưu sao riêng
let stars = [0, 0, 0, 0, 0];   // số sao tốt nhất của từng màn
let gLevel = 0;                // đang chơi màn nào
let gList = [];                // dữ liệu thật của màn đó
let gQuestions = [];
let gi = 0;                    // câu số mấy
let gScore = 0;                // số câu đúng
let gPicked = -1;              // đáp án đã chọn (-1 là chưa chọn)

// ----- lưu / đọc số sao: trên máy (localStorage) và trên Firebase (Firestore) -----
let currentUser = null;  // tài khoản đang đăng nhập (null nếu là khách)
let cloudError = "";     // lỗi Firebase (nếu có) để báo cho người chơi
let db = null;

function getDb() {
  if (db === null) db = firebase.firestore();
  return db;
}

function loadProgress() {
  const saved = localStorage.getItem("skilltree_" + who);
  if (saved) stars = JSON.parse(saved);
  else stars = [0, 0, 0, 0, 0];
}

function totalStars() {
  let sum = 0;
  for (let i = 0; i < stars.length; i++) sum += stars[i];
  return sum;
}

function isAdmin() {
  if (currentUser === null) return false;
  return ADMIN_UIDS.indexOf(currentUser.uid) !== -1;
}

// tên hiển thị trên bảng xếp hạng (không dùng email để giữ riêng tư)
function playerName() {
  if (currentUser.displayName) return currentUser.displayName;
  return "Phi hành gia " + currentUser.uid.slice(0, 4);
}

function saveProgress() {
  localStorage.setItem("skilltree_" + who, JSON.stringify(stars));
  if (currentUser === null) return; // khách thì chỉ lưu trên máy

  getDb().collection("players").doc(currentUser.uid).set({
    name: playerName(),
    stars: stars,
    total: totalStars(),
    updated: firebase.firestore.FieldValue.serverTimestamp()
  }).catch(function (err) {
    console.log("Lỗi lưu Firestore:", err);
    cloudError = "Chưa lưu được lên Firebase (" + err.code + "). Sao vẫn được lưu trên máy này.";
  });
}

// lấy tiến trình đã lưu trên Firebase, gộp với trên máy (lấy số sao cao hơn), rồi chạy done()
function loadCloudProgress(done) {
  getDb().collection("players").doc(currentUser.uid).get()
    .then(function (doc) {
      if (doc.exists) {
        const cloud = doc.data().stars;
        for (let i = 0; i < stars.length; i++) {
          if (cloud[i] > stars[i]) stars[i] = cloud[i];
        }
      }
      if (totalStars() > 0) saveProgress(); // chưa có sao nào thì chưa ghi lên bảng
      done();
    })
    .catch(function (err) {
      console.log("Lỗi đọc Firestore:", err);
      cloudError = "Không kết nối được Firebase (" + err.code + "). Bạn vẫn chơi được, sao lưu trên máy này.";
      done();
    });
}

// cấp bậc theo tổng số sao
function rankTitle(total) {
  if (total >= 12) return "Huyền thoại Stellar";
  if (total >= 9) return "Chỉ huy";
  if (total >= 6) return "Thuyền trưởng";
  if (total >= 3) return "Phi hành gia";
  return "Tân binh";
}

// bảng xếp hạng top 10 theo tổng số sao
function loadRank() {
  getDb().collection("players").orderBy("total", "desc").limit(10).get()
    .then(function (snapshot) {
      if ($("rank") === null) return; // người chơi đã chuyển sang màn khác
      const medals = ["🥇", "🥈", "🥉"];
      let html = "";
      let n = 0;
      snapshot.forEach(function (doc) {
        const p = doc.data();
        let place = n + 1;
        if (n < 3) place = medals[n];
        let cls = "rank-row";
        if (currentUser !== null && doc.id === currentUser.uid) cls += " me";
        html += `<div class="${cls}"><span class="place">${place}</span>
          <span class="who">${p.name}<small>${rankTitle(p.total)}</small></span>
          <span class="pts">⭐ ${p.total}</span></div>`;
        n++;
      });
      if (n === 0) html = '<p class="empty">Chưa có ai trên bảng. Hãy là người đầu tiên!</p>';
      $("rank").innerHTML = html;
    })
    .catch(function (err) {
      console.log("Lỗi đọc bảng xếp hạng:", err);
      if ($("rank") === null) return;
      $("rank").innerHTML = '<p class="empty">Chưa mở được bảng xếp hạng (' + err.code + '). Hãy kiểm tra Firestore đã bật chưa.</p>';
    });
}

function starText(n) {
  let text = "";
  for (let i = 0; i < 3; i++) {
    if (i < n) text += "⭐";
    else text += "☆";
  }
  return text;
}

// 100% = 3 sao, từ 80% = 2 sao, từ 60% = 1 sao
function starsFor(score) {
  if (score === TOTAL_Q) return 3;
  if (score >= TOTAL_Q * 0.8) return 2;
  if (score >= TOTAL_Q * 0.6) return 1;
  return 0;
}

// màn n đã mở chưa? (màn 1 luôn mở; các màn sau cần 3 sao ở màn trước; màn 4, 5 chưa có dữ liệu)
function isOpen(n) {
  if (n > 2) return false;           // màn 4, 5 chưa có dữ liệu (cả admin cũng chưa chơi được)
  if (isAdmin()) return true;        // admin mở được mọi màn
  if (n === 0) return true;
  return stars[n - 1] === 3;
}

// ----- lấy dữ liệu thật cho từng màn -----
function loadQuakes(done) {
  const saved = sessionStorage.getItem("quake");
  if (saved) {
    done(JSON.parse(saved));
    return;
  }
  fetch("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson")
    .then(function (res) {
      if (!res.ok) throw new Error("API trả lỗi " + res.status);
      return res.json();
    })
    .then(function (result) {
      const list = [];
      for (let i = 0; i < result.features.length; i++) {
        const f = result.features[i];
        if (f.properties.mag !== null && f.properties.place) {
          list.push({
            name: f.properties.place,
            mag: f.properties.mag,
            depth: f.geometry.coordinates[2], // km
            time: f.properties.time
          });
        }
      }
      sessionStorage.setItem("quake", JSON.stringify(list));
      done(list);
    })
    .catch(function (err) {
      console.log("Lỗi tải động đất:", err);
      showError("Không tải được dữ liệu động đất. Chi tiết lỗi: " + err.message);
    });
}

function loadExoplanets(done) {
  const saved = sessionStorage.getItem("exo");
  if (saved) {
    done(JSON.parse(saved));
    return;
  }
  const query = "select top 300 pl_name,pl_rade,pl_masse,pl_orbper,pl_eqt from pscomppars " +
    "where pl_rade is not null and pl_masse is not null and pl_orbper is not null and pl_eqt is not null";
  const url = "https://exoplanetarchive.ipac.caltech.edu/TAP/sync?format=json&query=" + encodeURIComponent(query);

  fetch(url)
    .then(function (res) {
      if (!res.ok) throw new Error("API trả lỗi " + res.status);
      return res.json();
    })
    .then(function (rows) {
      const list = [];
      for (let i = 0; i < rows.length; i++) {
        list.push({
          name: rows[i].pl_name,
          radius: rows[i].pl_rade,   // so với Trái Đất
          mass: rows[i].pl_masse,    // so với Trái Đất
          period: rows[i].pl_orbper, // ngày
          temp: rows[i].pl_eqt       // Kelvin
        });
      }
      sessionStorage.setItem("exo", JSON.stringify(list));
      done(list);
    })
    .catch(function (err) {
      console.log("Lỗi tải hành tinh ngoài Hệ Mặt Trời:", err);
      showError("Không tải được dữ liệu hành tinh. Chi tiết lỗi: " + err.message);
    });
}

function loadLevelData(n, done) {
  if (n === 0) loadQuakes(done);
  if (n === 1) loadAsteroids(done);
  if (n === 2) loadExoplanets(done);
}

// ----- số liệu dùng để so sánh (đáp án luôn là số LỚN nhất) -----
function gValue(n, a, type) {
  if (n === 0) {
    if (type === 0) return a.mag;
    if (type === 1) return a.depth;
    if (type === 2) return a.time;
    return -a.depth;
  }
  if (n === 1) return getValue(a, type);
  if (type === 0) return a.radius;
  if (type === 1) return a.mass;
  if (type === 2) return a.period;
  return a.temp;
}

// chữ hiển thị số liệu của đáp án đúng
function gText(n, a, type) {
  if (n === 0) {
    if (type === 0) return "độ lớn " + a.mag;
    if (type === 2) return new Date(a.time).toLocaleString("vi-VN");
    return "sâu " + Math.round(a.depth) + " km";
  }
  if (n === 1) {
    if (type === 0) return a.diameter + " m";
    if (type === 1) return a.speed.toFixed(1) + " km/s";
    return Math.round(a.distance / 1000) + " nghìn km";
  }
  if (type === 0) return a.radius.toFixed(1) + " lần Trái Đất";
  if (type === 1) return a.mass.toFixed(1) + " lần Trái Đất";
  if (type === 2) return Math.round(a.period) + " ngày";
  return Math.round(a.temp) + " K";
}

// tạo 1 câu hỏi từ 4 mục ngẫu nhiên (trả về null nếu không hợp lệ)
function makeGameQuestion(n) {
  const type = Math.floor(Math.random() * 4);
  const four = [];
  const names = [];
  let tries = 0;
  while (four.length < 4 && tries < 200) {
    tries++;
    const a = gList[Math.floor(Math.random() * gList.length)];
    if (names.indexOf(a.name) === -1) { // không chọn trùng tên
      four.push(a);
      names.push(a.name);
    }
  }
  if (four.length < 4) return null;

  let best = 0;
  for (let i = 1; i < 4; i++) {
    if (gValue(n, four[i], type) > gValue(n, four[best], type)) best = i;
  }
  // nếu có 2 mục bằng nhau thì bỏ câu này
  for (let i = 0; i < 4; i++) {
    if (i !== best && gValue(n, four[i], type) === gValue(n, four[best], type)) return null;
  }

  return {
    question: PREFIX[n] + " " + WORDS[n][type] + "?",
    options: names,
    answer: best,
    fact: "Đáp án: " + names[best] + " (" + gText(n, four[best], type) + ")"
  };
}

// ----- vẽ cây kỹ năng -----
function drawTree() {
  let html = `<p class="lead">Mỗi màn có ${TOTAL_Q} câu hỏi tạo từ số liệu thật.
    Đúng từ 60% được 1 sao, từ 80% được 2 sao, đúng hết (${TOTAL_Q}/${TOTAL_Q}) được 3 sao và mở màn tiếp theo.</p>
    <div class="status">Cấp bậc: <b>${rankTitle(totalStars())}</b> · Tổng sao: <b>⭐ ${totalStars()}</b></div>`;
  if (isAdmin()) {
    html += '<p class="note">🛡️ Chế độ Admin: mở mọi màn để thử. Kết quả chơi sẽ không được lưu và không lên bảng xếp hạng.</p>';
  }
  if (currentUser === null) {
    html += '<p class="note">Bạn đang chơi ở chế độ Khách: sao chỉ lưu trên máy này và không lên bảng xếp hạng. Hãy đăng nhập để lưu lên Firebase.</p>';
  }
  if (cloudError !== "") html += '<p class="note">⚠️ ' + cloudError + "</p>";
  html += '<div class="tree">';

  for (let i = 0; i < LEVELS.length; i++) {
    const lv = LEVELS[i];
    let cls = "node";
    let action = "";
    let note = "Bấm để chơi";
    if (i > 2) {
      cls += " locked";
      note = "🔒 Sắp ra mắt";
    } else if (!isOpen(i)) {
      cls += " locked";
      note = "🔒 Cần 3 sao ở màn " + LEVELS[i - 1].name;
    } else {
      action = `onclick="startLevel(${i})"`;
    }
    html += `<div class="${cls}" ${action}>
      <div class="emoji">${lv.emoji}</div>
      <h3>Màn ${i + 1}: ${lv.name}</h3>
      <p>${lv.info}</p>
      <div class="stars">${starText(stars[i])}</div>
      <small>${note}</small>
    </div>`;
    if (i < LEVELS.length - 1) html += '<div class="link">▼</div>';
  }
  html += '</div>';
  if (currentUser !== null && !isAdmin()) {
    html += '<p class="note uid">Mã tài khoản của bạn (UID): <b>' + currentUser.uid + "</b></p>";
  }
  html += '<h2 class="rank-title">🏆 Bảng xếp hạng top 10</h2><div id="rank" class="rank"><p class="empty">Đang tải...</p></div>';
  $("content").innerHTML = html;
  loadRank();
}

// ----- chơi 1 màn -----
function startLevel(n) {
  gLevel = n;
  $("content").innerHTML = '<p class="empty">Đang tải dữ liệu thật...</p>';
  loadLevelData(n, function (list) {
    gList = list;
    gQuestions = [];
    let tries = 0;
    while (gQuestions.length < TOTAL_Q && tries < 2000) {
      tries++;
      const q = makeGameQuestion(n);
      if (q !== null) gQuestions.push(q);
    }
    if (gQuestions.length < TOTAL_Q) {
      showError("Chưa đủ dữ liệu để tạo " + TOTAL_Q + " câu hỏi. Hãy thử lại sau.");
      return;
    }
    gi = 0;
    gScore = 0;
    gPicked = -1;
    drawGame();
  });
}

function drawGame() {
  const q = gQuestions[gi];
  const percent = Math.round((gi / TOTAL_Q) * 100);
  let html = `<div class="quiz-card"><div class="bar"><div style="width:${percent}%"></div></div>
    <small>Màn ${gLevel + 1}: ${LEVELS[gLevel].name} · Câu ${gi + 1}/${TOTAL_Q} · Đúng: ${gScore}</small>
    <p class="quiz-q">${q.question}</p>`;

  for (let i = 0; i < q.options.length; i++) {
    let cls = "";
    if (gPicked !== -1) {
      if (i === q.answer) cls = "correct";
      else if (i === gPicked) cls = "wrong";
    }
    html += `<button class="option ${cls}" onclick="gAnswer(${i})">${q.options[i]}</button>`;
  }

  if (gPicked !== -1) {
    let label = "Tiếp →";
    if (gi === TOTAL_Q - 1) label = "Xem kết quả";
    html += `<p class="note">${q.fact}</p>
      <div class="quiz-foot"><button class="btn" onclick="gNext()">${label}</button></div>`;
  }
  html += "</div>";
  $("content").innerHTML = html;
}

function gAnswer(i) {
  if (gPicked !== -1) return; // đã chọn rồi
  gPicked = i;
  if (i === gQuestions[gi].answer) gScore++;
  drawGame();
}

function gNext() {
  gi++;
  gPicked = -1;
  if (gi >= TOTAL_Q) finishLevel();
  else drawGame();
}

function finishLevel() {
  const earned = starsFor(gScore);
  if (!isAdmin() && earned > stars[gLevel]) {
    stars[gLevel] = earned;
    saveProgress();
  }

  let message = "Chưa đủ 60% để được sao. Thử lại nhé!";
  if (earned === 1) message = "Được 1 sao. Cần đúng hết để mở màn tiếp theo.";
  if (earned === 2) message = "Được 2 sao. Chỉ còn thiếu một chút nữa thôi!";
  if (earned === 3) {
    if (gLevel < 2) message = "🎉 3 sao! Đã mở màn " + LEVELS[gLevel + 1].name + ".";
    else message = "🎉 3 sao! Màn tiếp theo sẽ sớm ra mắt.";
  }

  if (isAdmin()) message = "🛡️ Chế độ Admin: kết quả này không được lưu.";

  $("content").innerHTML = `<div class="quiz-card"><h2>Kết quả màn ${LEVELS[gLevel].name}</h2>
    <div class="score-big">${gScore}/${TOTAL_Q}</div>
    <div class="stars">${starText(earned)}</div>
    <p class="note">${message}</p>
    <div class="quiz-foot">
      <button class="btn btn-light" onclick="drawTree()">Cây kỹ năng</button>
      <button class="btn" onclick="startLevel(${gLevel})">↺ Chơi lại</button>
    </div></div>`;
}

function loadGame() {
  // chờ Firebase cho biết ai đang chơi để lưu sao riêng từng người
  auth.onAuthStateChanged(function (user) {
    currentUser = user;
    if (user) who = user.uid;
    else who = "guest";
    if (isAdmin()) {
      stars = [0, 0, 0, 0, 0]; // admin không dùng tiến trình
      drawTree();
      return;
    }
    loadProgress();
    if (user) loadCloudProgress(drawTree);
    else drawTree();
  });
}

// ====================================================
// Chạy đúng phần của từng trang
// ====================================================
if (page === "home") loadHome();
if (page === "gallery") loadGallery("galaxy");
if (page === "asteroids") loadExplore("asteroid");
if (page === "planets") loadExplore("planet");
if (page === "stars") loadExplore("star");
if (page === "blackholes") loadGallery("black hole");
if (page === "topic") loadTopic();
if (page === "uquiz") loadQuiz();
if (page === "game") loadGame();
