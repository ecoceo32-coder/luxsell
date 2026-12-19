/* =========================================================
   LUXSELL — 럭셀 명품 매입 게이트웨이
   UI interactions + live intake (Google Apps Script)
   ========================================================= */
(function () {
  "use strict";

  /* ---------------------------------------------------------
     백엔드 연동 (Google Apps Script 웹앱 · 운영 모드)
     ---------------------------------------------------------
     접수·희망가 알림 데이터는 아래 웹앱(doPost)으로 JSON 전송됩니다.
       · 매입 접수: 사진을 Canvas로 최대 변 1600px · JPEG 0.82로
         압축해 base64로 함께 전송 → Google 드라이브 사진 폴더 저장,
         Google 시트 접수 행 추가, 접수번호 LX-2026-XXXX 발급,
         신청자 확인 메일 + 관리자 알림 메일 발송
       · 희망가 알림: 시트에 신청 행 추가 + 신청자 확인 메일 발송
     서버 응답(JSON)의 { ok: true, receiptNo: "LX-2026-0001" }를
     사용해 접수 완료 화면에 표시합니다.
  --------------------------------------------------------- */
  var SUBMIT_ENDPOINT = "https://script.google.com/macros/s/AKfycbxsS5ytgZIkLweVU4iM_Sn3TGtaiCSxvhnxv-HPtXxdKP2hmq7QnQ3xD0gWYl88wr-eNA/exec";
  var ALERT_ENDPOINT = "https://script.google.com/macros/s/AKfycbxsS5ytgZIkLweVU4iM_Sn3TGtaiCSxvhnxv-HPtXxdKP2hmq7QnQ3xD0gWYl88wr-eNA/exec";

  var doc = document;

  /* ---------- 추천코드(?ref=) 캡처 · localStorage 보관 ---------- */
  var REF_KEY = "luxsell_ref";
  function captureRef() {
    try {
      var params = new URLSearchParams(window.location.search);
      var ref = params.get("ref");
      if (ref) {
        ref = ref.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
        if (ref) window.localStorage.setItem(REF_KEY, ref);
      }
    } catch (e) {}
  }
  function getRef() {
    try { return window.localStorage.getItem(REF_KEY) || ""; } catch (e) { return ""; }
  }
  function rememberDemo(key, data) {
    try {
      var full = "luxsell_demo_" + key;
      var arr = JSON.parse(window.localStorage.getItem(full) || "[]");
      if (!Array.isArray(arr)) arr = [];
      arr.push(data);
      window.localStorage.setItem(full, JSON.stringify(arr.slice(-50)));
    } catch (e) {}
  }
  captureRef();
  var header = doc.querySelector(".site-header");
  var navToggle = doc.querySelector(".nav-toggle");
  var nav = doc.getElementById("primary-nav");

  /* ---------- 모바일 메뉴 ---------- */
  if (navToggle && header && nav) {
    navToggle.addEventListener("click", function () {
      var open = header.classList.toggle("nav-open");
      navToggle.setAttribute("aria-expanded", open ? "true" : "false");
      navToggle.setAttribute("aria-label", open ? "메뉴 닫기" : "메뉴 열기");
    });
    nav.addEventListener("click", function (e) {
      if (e.target.closest("a")) {
        header.classList.remove("nav-open");
        navToggle.setAttribute("aria-expanded", "false");
        navToggle.setAttribute("aria-label", "메뉴 열기");
      }
    });
  }

  /* ---------- 6개국 언어 선택 (EN·JA·FR·DE·IT 준비중 안내) ---------- */
  var langSwitch = doc.getElementById("lang-switch");
  var langToggle = doc.getElementById("lang-toggle");
  var langMenu = doc.getElementById("lang-menu");
  var langToast = doc.getElementById("lang-toast");
  var langToastText = doc.getElementById("lang-toast-text");
  var langToastClose = doc.getElementById("lang-toast-close");
  var langToastTimer = null;

  function hideLangToast() {
    if (langToast) langToast.hidden = true;
    if (langToastTimer) { window.clearTimeout(langToastTimer); langToastTimer = null; }
  }
  function showLangToast(message) {
    if (!langToast || !langToastText) return;
    langToastText.textContent = message;
    langToast.hidden = false;
    if (langToastTimer) window.clearTimeout(langToastTimer);
    langToastTimer = window.setTimeout(hideLangToast, 5000);
  }
  function closeLangMenu(returnFocus) {
    if (!langSwitch || !langToggle || !langMenu) return;
    langSwitch.classList.remove("open");
    langToggle.setAttribute("aria-expanded", "false");
    langMenu.hidden = true;
    if (returnFocus) langToggle.focus();
  }
  function openLangMenu() {
    if (!langSwitch || !langToggle || !langMenu) return;
    langSwitch.classList.add("open");
    langToggle.setAttribute("aria-expanded", "true");
    langMenu.hidden = false;
  }
  if (langSwitch && langToggle && langMenu) {
    langToggle.addEventListener("click", function (e) {
      e.stopPropagation();
      if (langSwitch.classList.contains("open")) closeLangMenu(false);
      else openLangMenu();
    });
    langMenu.addEventListener("click", function (e) {
      var option = e.target.closest(".lang-option");
      if (!option) return;
      var code = option.getAttribute("data-lang");
      var name = option.getAttribute("data-lang-name");
      closeLangMenu(false);
      if (code && code !== "KO") {
        showLangToast("글로벌 버전(" + name + ") 순차 오픈 예정입니다. 현재는 한국어 버전으로 접수 가능합니다.");
      }
    });
    doc.addEventListener("click", function (e) {
      if (!langSwitch.classList.contains("open")) return;
      if (!langSwitch.contains(e.target)) closeLangMenu(false);
    });
    doc.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && langSwitch.classList.contains("open")) closeLangMenu(true);
    });
  }
  if (langToastClose) {
    langToastClose.addEventListener("click", hideLangToast);
  }

  /* ---------- 스크롤 등장 애니메이션 ---------- */
  var revealEls = Array.prototype.slice.call(doc.querySelectorAll(".reveal"));
  if ("IntersectionObserver" in window && revealEls.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    revealEls.forEach(function (el, i) {
      el.style.transitionDelay = (i % 4) * 60 + "ms";
      io.observe(el);
    });
  } else {
    revealEls.forEach(function (el) { el.classList.add("in"); });
  }

  /* ---------- FAQ 아코디언 ---------- */
  var faqButtons = Array.prototype.slice.call(doc.querySelectorAll(".faq-q"));
  function closeFaq(btn) {
    var panel = doc.getElementById(btn.getAttribute("aria-controls"));
    btn.setAttribute("aria-expanded", "false");
    if (panel) panel.style.height = "0px";
  }
  function openFaq(btn) {
    var panel = doc.getElementById(btn.getAttribute("aria-controls"));
    btn.setAttribute("aria-expanded", "true");
    if (panel) panel.style.height = panel.scrollHeight + "px";
  }
  faqButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var expanded = btn.getAttribute("aria-expanded") === "true";
      faqButtons.forEach(closeFaq);
      if (!expanded) openFaq(btn);
    });
  });
  window.addEventListener("resize", function () {
    faqButtons.forEach(function (btn) {
      if (btn.getAttribute("aria-expanded") === "true") {
        var panel = doc.getElementById(btn.getAttribute("aria-controls"));
        if (panel) panel.style.height = "auto";
      }
    });
  });

  /* ---------- 사진 첨부 미리보기 ---------- */
  var MAX_PHOTOS = 8;
  var photoInput = doc.getElementById("f-photos");
  var preview = doc.getElementById("photo-preview");
  var dropzone = doc.getElementById("dropzone");
  var selectedFiles = [];

  function syncPhotoInput() {
    if (!photoInput) return;
    var dt = new DataTransfer();
    selectedFiles.forEach(function (f) { dt.items.add(f); });
    photoInput.files = dt.files;
  }

  function renderPreview() {
    if (!preview) return;
    preview.innerHTML = "";
    selectedFiles.forEach(function (file, idx) {
      var li = doc.createElement("li");
      var img = doc.createElement("img");
      img.alt = file.name;
      img.src = URL.createObjectURL(file);
      var rm = doc.createElement("button");
      rm.type = "button";
      rm.setAttribute("aria-label", file.name + " 삭제");
      rm.textContent = "\u00d7";
      rm.addEventListener("click", function () {
        selectedFiles.splice(idx, 1);
        syncPhotoInput();
        renderPreview();
      });
      li.appendChild(img);
      li.appendChild(rm);
      preview.appendChild(li);
    });
  }

  function addFiles(fileList) {
    if (!fileList || !fileList.length) return;
    Array.prototype.forEach.call(fileList, function (file) {
      if (!/^image\//.test(file.type)) return;
      if (selectedFiles.length >= MAX_PHOTOS) return;
      var dup = selectedFiles.some(function (f) {
        return f.name === file.name && f.size === file.size;
      });
      if (!dup) selectedFiles.push(file);
    });
    syncPhotoInput();
    renderPreview();
  }

  if (photoInput) {
    photoInput.addEventListener("change", function () {
      // change 이벤트 시점의 파일 목록을 누적
      var files = photoInput.files;
      if (files && files.length && files !== selectedFiles) {
        Array.prototype.forEach.call(files, function (file) {
          var exists = selectedFiles.some(function (f) {
            return f.name === file.name && f.size === file.size;
          });
          if (!exists && selectedFiles.length < MAX_PHOTOS) selectedFiles.push(file);
        });
        syncPhotoInput();
        renderPreview();
      }
    });
  }

  if (dropzone) {
    ["dragenter", "dragover"].forEach(function (evt) {
      dropzone.addEventListener(evt, function (e) {
        e.preventDefault();
        dropzone.classList.add("dragover");
      });
    });
    ["dragleave", "drop"].forEach(function (evt) {
      dropzone.addEventListener(evt, function (e) {
        e.preventDefault();
        dropzone.classList.remove("dragover");
      });
    });
    dropzone.addEventListener("drop", function (e) {
      if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files);
    });
  }

  /* ---------- 접수번호 발급 ---------- */
  var SEQ_KEY = "luxsell_receipt_seq";
  function nextReceiptNo() {
    var year = new Date().getFullYear();
    var seq = 0;
    try {
      seq = parseInt(window.localStorage.getItem(SEQ_KEY) || "0", 10) || 0;
    } catch (e) { seq = 0; }
    seq += 1;
    try { window.localStorage.setItem(SEQ_KEY, String(seq)); } catch (e) {}
    var padded = String(seq);
    while (padded.length < 4) padded = "0" + padded;
    return "LX-" + year + "-" + padded;
  }

  /* ---------- 사진 자동 압축 (최대 변 1600px · JPEG 0.82) ---------- */
  var PHOTO_MAX_SIDE = 1600;
  var PHOTO_JPEG_QUALITY = 0.82;
  var PHOTO_RAW_FALLBACK_MAX = 4 * 1024 * 1024;

  function fileToDataUrl(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || "")); };
      reader.onerror = function () { reject(new Error("read")); };
      reader.readAsDataURL(file);
    });
  }

  function loadImage(dataUrl) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error("decode")); };
      img.src = dataUrl;
    });
  }

  function compressPhoto(file) {
    return fileToDataUrl(file).then(function (src) {
      return loadImage(src).then(function (img) {
        var w = img.naturalWidth || img.width;
        var h = img.naturalHeight || img.height;
        if (!w || !h) throw new Error("size");
        var scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(w, h));
        var cw = Math.max(1, Math.round(w * scale));
        var ch = Math.max(1, Math.round(h * scale));
        var canvas = doc.createElement("canvas");
        canvas.width = cw;
        canvas.height = ch;
        var ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, cw, ch);
        ctx.drawImage(img, 0, 0, cw, ch);
        var out = canvas.toDataURL("image/jpeg", PHOTO_JPEG_QUALITY);
        var b64 = out.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, "");
        if (!b64) throw new Error("encode");
        return { name: file.name, type: "image/jpeg", data: b64 };
      }).catch(function () {
        // 브라우저가 디코딩하지 못하는 형식(예: HEIC)은 작은 파일일 때만 원본 그대로 전송
        if (file.size <= PHOTO_RAW_FALLBACK_MAX) {
          var m = src.match(/^data:([^;]+);base64,(.*)$/);
          if (m) return { name: file.name, type: m[1], data: m[2] };
        }
        throw new Error("photo");
      });
    });
  }

  function compressPhotos(files) {
    var out = [];
    return files.reduce(function (chain, file) {
      return chain.then(function () {
        return compressPhoto(file).then(function (item) {
          out.push(item);
        }).catch(function () {});
      });
    }, Promise.resolve()).then(function () { return out; });
  }

  /* ---------- 폼 검증 & 제출 ---------- */
  var form = doc.getElementById("apply-form");
  var errorBox = doc.getElementById("form-error");
  var submitBtn = form ? form.querySelector('button[type="submit"]') : null;

  function showError(msg, field) {
    if (!errorBox) return;
    errorBox.textContent = msg;
    errorBox.hidden = false;
    if (field && field.focus) field.focus();
  }
  function clearError() {
    if (errorBox) { errorBox.hidden = true; errorBox.textContent = ""; }
    if (form) {
      Array.prototype.forEach.call(form.querySelectorAll(".invalid"), function (el) {
        el.classList.remove("invalid");
      });
    }
  }

  function formatPrice(v) {
    var n = Number(String(v).replace(/[^0-9]/g, ""));
    if (!n) return "";
    return n.toLocaleString("ko-KR") + "원";
  }

  function openModal(data) {
    var modal = doc.getElementById("receipt-modal");
    if (!modal) return;
    var noEl = doc.getElementById("receipt-no");
    var sum = doc.getElementById("receipt-summary");
    if (noEl) noEl.textContent = data.receiptNo;
    if (sum) {
      sum.innerHTML = "";
      var rows = [
        ["품목", data.category],
        ["브랜드 · 모델", data.brand],
        ["구입 연도 · 일자", data.purchased],
        ["개런티 · 구성품", data.guarantee],
        ["희망 매입가", data.price ? formatPrice(data.price) : "미기재"],
        ["사진", data.photoCount + "장"],
        ["이메일", data.email]
      ];
      rows.forEach(function (r) {
        var dt = doc.createElement("dt");
        dt.textContent = r[0];
        var dd = doc.createElement("dd");
        dd.textContent = r[1];
        sum.appendChild(dt);
        sum.appendChild(dd);
      });
    }
    modal.hidden = false;
    doc.body.classList.add("modal-open");
    var dialog = modal.querySelector(".modal-dialog");
    if (dialog) dialog.focus();
  }

  function closeModal() {
    var modal = doc.getElementById("receipt-modal");
    if (!modal) return;
    modal.hidden = true;
    doc.body.classList.remove("modal-open");
  }

  if (form) {
    form.addEventListener("input", function (e) {
      if (e.target.classList) e.target.classList.remove("invalid");
      if (errorBox && !errorBox.hidden) clearError();
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      clearError();

      var category = form.elements["category"];
      var brand = form.elements["brand"];
      var purchased = form.elements["purchased"];
      var guarantee = form.elements["guarantee"];
      var price = form.elements["price"];
      var email = form.elements["email"];
      var consent = form.elements["consent"];

      if (!category.value) { category.classList.add("invalid"); return showError("품목을 선택해 주세요.", category); }
      if (!brand.value.trim()) { brand.classList.add("invalid"); return showError("브랜드와 모델명을 입력해 주세요.", brand); }
      if (!purchased.value.trim()) { purchased.classList.add("invalid"); return showError("구입 연도 또는 일자를 입력해 주세요. 모르시면 '미상'으로 적어 주세요.", purchased); }
      if (!guarantee.value) { guarantee.classList.add("invalid"); return showError("개런티카드·구성품 유무를 선택해 주세요.", guarantee); }
      if (!email.value.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
        email.classList.add("invalid");
        return showError("감정 결과를 받으실 이메일을 정확히 입력해 주세요.", email);
      }
      if (!selectedFiles.length) { return showError("사진을 1장 이상 첨부해 주세요."); }
      if (!consent.checked) { return showError("개인정보 수집·이용에 동의해 주세요.", consent); }

      var payload = {
        type: "application",
        category: category.value,
        brand: brand.value.trim(),
        purchased: purchased.value.trim(),
        guarantee: guarantee.value,
        price: price.value ? Number(price.value) : "",
        email: email.value.trim(),
        photoCount: selectedFiles.length,
        photoNames: selectedFiles.map(function (f) { return f.name; }),
        ref: getRef(),
        estimate: (estApplied && estState) ? {
          model: estState.fullName,
          condition: estState.conditionLabel,
          guarantee: estState.guaranteeLabel,
          lowWon: estState.low * 10000,
          highWon: estState.high * 10000,
          midWon: estState.mid * 10000
        } : null,
        submittedAt: new Date().toISOString()
      };

      function finish(receiptNo) {
        openModal({
          receiptNo: receiptNo,
          category: payload.category,
          brand: payload.brand,
          purchased: payload.purchased,
          guarantee: payload.guarantee,
          price: payload.price,
          photoCount: payload.photoCount,
          email: payload.email
        });
      }

      if (SUBMIT_ENDPOINT) {
        if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = "사진 준비 중..."; }
        compressPhotos(selectedFiles)
          .then(function (photos) {
            if (!photos.length) {
              var pe = new Error("empty");
              pe.userMessage = "사진을 읽을 수 없습니다. 다른 사진으로 다시 시도해 주세요.";
              throw pe;
            }
            payload.photos = photos;
            payload.photoCount = photos.length;
            if (submitBtn) submitBtn.textContent = "접수 중...";
            return fetch(SUBMIT_ENDPOINT, {
              method: "POST",
              headers: { "Content-Type": "text/plain;charset=utf-8" },
              body: JSON.stringify(payload)
            });
          })
          .then(function (res) { return res.json(); })
          .then(function (json) {
            if (!json || !json.ok || !json.receiptNo) {
              var se = new Error("server");
              se.userMessage = (json && json.error) ? json.error : "";
              throw se;
            }
            finish(json.receiptNo);
            form.reset();
            selectedFiles = [];
            renderPreview();
            estApplied = false;
          })
          .catch(function (err) {
            showError((err && err.userMessage) || "접수 전송에 실패했습니다. 잠시 후 다시 시도해 주세요.");
          })
          .finally(function () {
            if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "무료 매입 접수하기"; }
          });
      } else {
        // 시연 모드: 접수번호 즉시 발급
        var no = nextReceiptNo();
        payload.receiptNo = no;
        rememberDemo("applications", payload);
        finish(no);
        form.reset();
        selectedFiles = [];
        renderPreview();
        estApplied = false;
      }
    });
  }

  /* ---------- 모달 닫기 / 새 접수 ---------- */
  Array.prototype.forEach.call(doc.querySelectorAll("[data-close-modal]"), function (el) {
    el.addEventListener("click", closeModal);
  });
  var newApply = doc.getElementById("new-apply");
  if (newApply) {
    newApply.addEventListener("click", function () {
      closeModal();
      if (form) {
        form.scrollIntoView({ behavior: "smooth", block: "start" });
        var first = form.querySelector("select, input");
        if (first) setTimeout(function () { first.focus(); }, 350);
      }
    });
  }
  doc.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      var modal = doc.getElementById("receipt-modal");
      if (modal && !modal.hidden) closeModal();
    }
  });

  /* =========================================================
     V3 성장 기능
     1) 무료 시세 조회기 · 2) 위탁 vs 직매입 실수령액 계산기
     4) 익명 매입 성사 현황판 · 5) 희망가 알림
     ========================================================= */

  /* ---------- 1) 무료 시세 조회기 ---------- */
  var EST_CATS = {
    bag:     { label: "가방 · 지갑",     apply: "가방",  generic: { low: 60,  high: 180 } },
    watch:   { label: "럭셔리 시계",     apply: "시계",  generic: { low: 150, high: 450 } },
    jewelry: { label: "파인 주얼리",     apply: "주얼리", generic: { low: 40,  high: 150 } },
    apparel: { label: "의류 · 액세서리", apply: "의류",  generic: { low: 15,  high: 60  } }
  };

  /* 기준 참고 시세(만원) — 컨디션 A(사용감 적음) · 개런티카드 있음 기준
     2026년 국내 중고명품 대표 모델 시세를 참고한 추정 범위 */
  var EST_DB = {
    "샤넬": {
      bag: [
        { name: "클래식 플랩 미디움", low: 720, high: 860 },
        { name: "클래식 플랩 스몰", low: 600, high: 740 },
        { name: "샤넬 19 미디움", low: 540, high: 680 },
        { name: "보이 샤넬 미디움", low: 520, high: 660 },
        { name: "코코핸들 미니", low: 430, high: 560 },
        { name: "WOC (체인 월릿)", low: 240, high: 320 }
      ],
      jewelry: [
        { name: "코코 크러쉬 브레이슬릿", low: 380, high: 500 },
        { name: "CC 로고 이어링", low: 45, high: 75 }
      ],
      watch: [
        { name: "J12 33mm", low: 380, high: 520 },
        { name: "프리미에르", low: 350, high: 480 }
      ],
      apparel: [
        { name: "트위드 재킷", low: 150, high: 300 },
        { name: "실크 스카프", low: 25, high: 45 }
      ]
    },
    "에르메스": {
      bag: [
        { name: "버킨 25 (토고)", low: 1900, high: 2400 },
        { name: "버킨 30 (토고)", low: 1750, high: 2250 },
        { name: "켈리 25", low: 1900, high: 2350 },
        { name: "켈리 28", low: 1600, high: 2050 },
        { name: "콘스탄스 19", low: 1150, high: 1450 },
        { name: "피코탄 18", low: 480, high: 650 },
        { name: "가든파티 30", low: 420, high: 560 },
        { name: "에블린", low: 190, high: 260 }
      ],
      jewelry: [
        { name: "클루아제 H 브레이슬릿", low: 820, high: 1050 },
        { name: "켈리 링 (골드)", low: 110, high: 160 }
      ],
      apparel: [
        { name: "캐시미어 머플러", low: 60, high: 110 },
        { name: "H 벨트", low: 45, high: 80 }
      ]
    },
    "루이비통": {
      bag: [
        { name: "네버풀 MM", low: 115, high: 165 },
        { name: "스피디 25", low: 80, high: 125 },
        { name: "알마 BB", low: 95, high: 140 },
        { name: "온더고 MM", low: 145, high: 195 },
        { name: "카퓌신 미니", low: 260, high: 350 },
        { name: "포쉐트 메티스", low: 210, high: 290 }
      ],
      apparel: [
        { name: "모노그램 머플러", low: 40, high: 75 },
        { name: "선글라스", low: 40, high: 65 }
      ]
    },
    "디올": {
      bag: [
        { name: "레이디디올 미디움", low: 320, high: 430 },
        { name: "레이디디올 미니", low: 250, high: 340 },
        { name: "북토트 미디움", low: 190, high: 270 },
        { name: "카로 백", low: 200, high: 280 },
        { name: "새들백", low: 170, high: 240 }
      ],
      apparel: [
        { name: "오블리크 스카프", low: 35, high: 60 },
        { name: "선글라스", low: 35, high: 60 }
      ]
    },
    "롤렉스": {
      watch: [
        { name: "서브마리너 (노데이트 124060)", low: 1150, high: 1450 },
        { name: "서브마리너 데이트 (126610LN)", low: 1400, high: 1720 },
        { name: "GMT-마스터 II (펩시)", low: 2100, high: 2600 },
        { name: "GMT-마스터 II (배트걸)", low: 1900, high: 2350 },
        { name: "데이저스트 36", low: 820, high: 1080 },
        { name: "데이저스트 41", low: 900, high: 1180 },
        { name: "데이트저스트 28", low: 620, high: 840 },
        { name: "익스플로러 36", low: 820, high: 1020 },
        { name: "데이토나", low: 3200, high: 4000 },
        { name: "오이스터 퍼페추얼 36", low: 780, high: 980 }
      ]
    },
    "까르티에": {
      watch: [
        { name: "탱크 머스트 스몰", low: 250, high: 340 },
        { name: "탱크 머스트 라지", low: 290, high: 380 },
        { name: "산토스 드 까르띠에 미디움", low: 480, high: 620 },
        { name: "발롱 블루 40", low: 350, high: 470 },
        { name: "팬더 드 까르띠에", low: 420, high: 560 }
      ],
      jewelry: [
        { name: "러브 브레이슬릿 (골드)", low: 480, high: 640 },
        { name: "러브 링", low: 120, high: 190 },
        { name: "저스트 앵클 브레이슬릿", low: 380, high: 500 },
        { name: "트리니티 링", low: 110, high: 170 },
        { name: "러브 네크리스", low: 520, high: 680 }
      ]
    },
    "불가리": {
      jewelry: [
        { name: "비제로원 링", low: 150, high: 230 },
        { name: "비제로원 브레이슬릿", low: 170, high: 250 },
        { name: "비제로원 네크리스", low: 260, high: 350 },
        { name: "세르펜티 바이퍼 브레이슬릿", low: 480, high: 620 },
        { name: "세르펜티 바이퍼 네크리스", low: 520, high: 700 }
      ],
      watch: [
        { name: "옥토 피니시모", low: 650, high: 900 },
        { name: "불가리 불가리 BB26", low: 150, high: 220 }
      ]
    },
    "반클리프": {
      jewelry: [
        { name: "알함브라 펜던트", low: 380, high: 470 },
        { name: "알함브라 브레이슬릿 (5모티프)", low: 620, high: 780 },
        { name: "알함브라 이어링", low: 380, high: 480 },
        { name: "스위트 알함브라 브레이슬릿", low: 320, high: 420 },
        { name: "페를레 시그니처 링", low: 140, high: 200 }
      ]
    },
    "기타": {
      bag: [
        { name: "기타 브랜드 가방", low: 60, high: 180 },
        { name: "기타 브랜드 지갑", low: 25, high: 70 }
      ],
      watch: [
        { name: "기타 브랜드 시계", low: 150, high: 450 }
      ],
      jewelry: [
        { name: "기타 브랜드 주얼리", low: 40, high: 150 }
      ],
      apparel: [
        { name: "기타 브랜드 의류", low: 15, high: 60 },
        { name: "스카프 · 액세서리", low: 15, high: 45 }
      ]
    }
  };

  function estFmt(v) { return Number(v).toLocaleString("ko-KR") + "만"; }
  function estRound(v) {
    if (v >= 500) return Math.round(v / 10) * 10;
    if (v >= 100) return Math.round(v / 5) * 5;
    return Math.round(v);
  }
  function estCondLabel(v) {
    return { S: "S 미사용급", A: "A 사용감 적음", B: "B 생활기스" }[v] || "A 사용감 적음";
  }

  var estForm = doc.getElementById("estimator-form");
  var estBrand = doc.getElementById("est-brand");
  var estCategory = doc.getElementById("est-category");
  var estModel = doc.getElementById("est-model");
  var estCustomField = doc.getElementById("est-custom-field");
  var estCustom = doc.getElementById("est-model-custom");
  var estMsg = doc.getElementById("est-msg");
  var estResult = doc.getElementById("est-result");
  var estRange = doc.getElementById("est-range");
  var estMeta = doc.getElementById("est-meta");
  var estApplyBtn = doc.getElementById("est-apply-btn");
  var estState = null;
  var estApplied = false;

  function estShowMsg(msg, field) {
    if (estMsg) { estMsg.textContent = msg; estMsg.hidden = false; }
    if (field && field.focus) field.focus();
  }
  function estClearMsg() {
    if (estMsg) { estMsg.hidden = true; estMsg.textContent = ""; }
  }
  function estSyncSeg() {
    if (!estForm) return;
    Array.prototype.forEach.call(estForm.querySelectorAll(".seg label"), function (label) {
      var input = label.querySelector("input");
      if (input) label.classList.toggle("is-active", input.checked);
    });
  }
  function estGroup(brand, cat) {
    if (!brand || !cat) return [];
    if (brand === "기타") return (EST_DB["기타"] && EST_DB["기타"][cat]) || [];
    return (EST_DB[brand] && EST_DB[brand][cat]) || [];
  }

  function estPopulateModels() {
    if (!estModel) return;
    var brand = estBrand ? estBrand.value : "";
    var cat = estCategory ? estCategory.value : "";
    var list = estGroup(brand, cat);
    estModel.innerHTML = "";
    var ph = doc.createElement("option");
    ph.value = "";
    ph.disabled = true;
    ph.selected = true;
    if (!brand) {
      ph.textContent = "브랜드를 먼저 선택해 주세요";
      estModel.appendChild(ph);
      estModel.disabled = true;
    } else if (!cat) {
      ph.textContent = "품목을 먼저 선택해 주세요";
      estModel.appendChild(ph);
      estModel.disabled = true;
    } else {
      ph.textContent = list.length ? "모델 · 라인 선택" : "모델을 직접 입력해 주세요";
      estModel.appendChild(ph);
      list.forEach(function (m, i) {
        var o = doc.createElement("option");
        o.value = String(i);
        o.textContent = m.name;
        estModel.appendChild(o);
      });
      var customOpt = doc.createElement("option");
      customOpt.value = "__custom__";
      customOpt.textContent = "목록에 없음 · 직접 입력";
      estModel.appendChild(customOpt);
      estModel.disabled = false;
    }
    if (estCustomField) estCustomField.hidden = !(estModel.value === "__custom__");
    if (estResult) estResult.hidden = true;
    estClearMsg();
  }

  function estCompute(showErrors) {
    if (!estForm) return null;
    var brand = estBrand ? estBrand.value : "";
    var cat = estCategory ? estCategory.value : "";
    var mv = estModel ? estModel.value : "";
    if (!brand) { if (showErrors) estShowMsg("브랜드를 선택해 주세요.", estBrand); return null; }
    if (!cat) { if (showErrors) estShowMsg("품목을 선택해 주세요.", estCategory); return null; }
    if (!mv) { if (showErrors) estShowMsg("모델 · 라인을 선택해 주세요.", estModel); return null; }

    var customName = (estCustom && estCustom.value) ? estCustom.value.trim() : "";
    var entry = null;
    if (mv === "__custom__") {
      var g = EST_CATS[cat].generic;
      entry = { name: customName || "모델명 미기재", low: g.low, high: g.high };
    } else {
      var list = estGroup(brand, cat);
      entry = list[Number(mv)] || null;
    }
    if (!entry) { if (showErrors) estShowMsg("시세 정보를 찾지 못했습니다. 모델을 다시 선택해 주세요.", estModel); return null; }

    var condEl = estForm.querySelector('input[name="est-condition"]:checked');
    var guarEl = estForm.querySelector('input[name="est-guarantee"]:checked');
    var cond = condEl ? condEl.value : "A";
    var guar = guarEl ? guarEl.value : "y";
    var condMul = ({ S: 1.10, A: 1.00, B: 0.80 })[cond] || 1;
    var guarMul = guar === "y" ? 1.00 : 0.95;
    var mul = condMul * guarMul;
    var low = estRound(entry.low * mul);
    var high = estRound(entry.high * mul);
    if (high <= low) high = low + (low >= 100 ? 10 : 5);
    var mid = Math.round((low + high) / 2);

    var modelName = (mv === "__custom__") ? (customName || "모델명 미기재") : entry.name;
    var fullName = (brand === "기타") ? modelName : (brand + " " + modelName);

    estState = {
      brand: brand,
      category: cat,
      applyCategory: EST_CATS[cat].apply,
      model: modelName,
      fullName: fullName,
      condition: cond,
      conditionLabel: estCondLabel(cond),
      guarantee: guar,
      guaranteeLabel: guar === "y" ? "개런티카드 있음" : "개런티카드 없음",
      low: low,
      high: high,
      mid: mid
    };

    if (estRange) estRange.textContent = "약 " + estFmt(low) + " ~ " + estFmt(high) + "\u00A0원";
    if (estMeta) estMeta.textContent = fullName + " · " + estState.conditionLabel + " · " + estState.guaranteeLabel;
    if (estResult) estResult.hidden = false;
    estClearMsg();
    return estState;
  }

  if (estForm) {
    estSyncSeg();

    estBrand.addEventListener("change", function () {
      var b = estBrand.value;
      var cats = (b && EST_DB[b]) ? Object.keys(EST_DB[b]) : [];
      if (cats.length && (!estCategory.value || cats.indexOf(estCategory.value) === -1)) {
        estCategory.value = cats[0];
      }
      estApplied = false;
      estPopulateModels();
    });

    estCategory.addEventListener("change", function () {
      estApplied = false;
      estPopulateModels();
    });

    estModel.addEventListener("change", function () {
      if (estCustomField) estCustomField.hidden = estModel.value !== "__custom__";
      estApplied = false;
      if (estModel.value && estModel.value !== "__custom__") {
        estCompute(false);
      } else if (estModel.value === "__custom__" && estCustom) {
        estHideResult();
        estCustom.focus();
      } else {
        estHideResult();
      }
    });

    if (estCustom) {
      estCustom.addEventListener("input", function () {
        if (estModel.value === "__custom__") estCompute(false);
      });
    }

    estForm.addEventListener("change", function (e) {
      if (e.target && e.target.name && (e.target.name === "est-condition" || e.target.name === "est-guarantee")) {
        estSyncSeg();
        estApplied = false;
        if (estModel && estModel.value) estCompute(false);
      }
    });

    estForm.addEventListener("submit", function (e) {
      e.preventDefault();
      estSyncSeg();
      var st = estCompute(true);
      if (st && estResult) {
        try { estResult.scrollIntoView({ behavior: "smooth", block: "nearest" }); } catch (err) {}
      }
    });
  }

  function estHideResult() {
    if (estResult) estResult.hidden = true;
  }

  if (estApplyBtn) {
    estApplyBtn.addEventListener("click", function () {
      if (!estState) return;
      var f = doc.getElementById("apply-form");
      if (!f) return;
      var catSel = f.elements["category"];
      var brandInp = f.elements["brand"];
      var guarSel = f.elements["guarantee"];
      var priceInp = f.elements["price"];

      if (catSel) catSel.value = estState.applyCategory;
      if (brandInp) brandInp.value = estState.fullName;
      if (guarSel) guarSel.value = estState.guarantee === "y" ? "개런티카드 있음" : "없음";
      if (priceInp) priceInp.value = String(estState.mid * 10000);

      [catSel, brandInp, guarSel, priceInp].forEach(function (el) {
        if (!el) return;
        el.classList.remove("invalid");
        el.classList.add("is-autofilled");
        setTimeout(function () { el.classList.remove("is-autofilled"); }, 2800);
      });
      if (errorBox) { errorBox.hidden = true; errorBox.textContent = ""; }

      var note = doc.getElementById("apply-prefill-note");
      if (note) {
        note.textContent = "시세 조회 결과(" + estState.fullName + " · " + estState.conditionLabel + " · " + estState.guaranteeLabel + ")로 품목 · 브랜드 · 개런티 유무 · 희망 매입가를 자동 입력했습니다. 구입 연도와 사진만 추가해 주세요.";
        note.hidden = false;
      }
      estApplied = true;

      var target = doc.getElementById("apply");
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(function () {
        var purchased = f.elements["purchased"];
        if (purchased) { try { purchased.focus({ preventScroll: true }); } catch (err) { purchased.focus(); } }
      }, 700);
    });
  }

  /* ---------- 2) 위탁 vs 직매입 실수령액 계산기 ---------- */
  var CALC_TYPES = {
    high:     { rate: 0.079, wait: "8~12주" },
    standard: { rate: 0.148, wait: "4~8주" },
    apparel:  { rate: 0.168, wait: "3~6주" }
  };
  var calcRange = doc.getElementById("calc-range");
  var calcInput = doc.getElementById("calc-amount-input");
  var calcTypeBtns = Array.prototype.slice.call(doc.querySelectorAll(".calc-type"));
  var calcQuickBtns = Array.prototype.slice.call(doc.querySelectorAll(".calc-quick button"));
  var calcState = { amount: 500, type: "standard" };

  function calcFmt(v) {
    var rounded = Math.round(v * 10) / 10;
    var s = (Math.abs(rounded - Math.round(rounded)) < 0.05) ? String(Math.round(rounded)) : rounded.toFixed(1);
    var parts = s.split(".");
    parts[0] = Number(parts[0]).toLocaleString("ko-KR");
    return parts.join(".") + "만 원";
  }

  function calcSetOut(name, text) {
    Array.prototype.forEach.call(doc.querySelectorAll('[data-out="' + name + '"]'), function (el) {
      el.textContent = text;
    });
  }

  function calcRender() {
    var amount = calcState.amount;
    var t = CALC_TYPES[calcState.type] || CALC_TYPES.standard;
    var fee = amount * t.rate;
    var net = amount - fee;
    calcSetOut("amount", calcFmt(amount));
    calcSetOut("fee-rate", (t.rate * 100).toFixed(1) + "%");
    calcSetOut("fee-amount", calcFmt(fee));
    calcSetOut("consign-net", calcFmt(net));
    calcSetOut("wait", t.wait);
    calcSetOut("direct-net", calcFmt(amount));
    calcSetOut("gap-summary", "같은 " + calcFmt(amount) + " 기준 — 위탁은 수수료 " + calcFmt(fee) + " 차감 후 " + t.wait + " 대기, 럭셀 직매입은 수수료 0원 · 당일 입금.");
    if (calcRange) {
      var pct = ((amount - 50) / (3000 - 50)) * 100;
      calcRange.style.setProperty("--fill", pct.toFixed(2) + "%");
      calcRange.setAttribute("aria-valuetext", calcFmt(amount));
    }
    calcTypeBtns.forEach(function (btn) {
      var active = btn.getAttribute("data-type") === calcState.type;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
    if (calcInput && doc.activeElement !== calcInput) calcInput.value = String(amount);
  }

  function calcSetAmount(v, syncInput) {
    var n = Number(v);
    if (!isFinite(n)) return;
    n = Math.max(50, Math.min(3000, Math.round(n)));
    calcState.amount = n;
    if (calcRange) calcRange.value = String(n);
    if (syncInput && calcInput) calcInput.value = String(n);
    calcRender();
  }

  if (calcRange && calcInput) {
    calcRange.addEventListener("input", function () { calcSetAmount(calcRange.value, true); });

    calcInput.addEventListener("input", function () {
      if (calcInput.value === "") return;
      var n = Number(calcInput.value);
      if (!isFinite(n)) return;
      calcState.amount = Math.max(50, Math.min(3000, Math.round(n)));
      if (calcRange) calcRange.value = String(calcState.amount);
      calcRender();
    });
    calcInput.addEventListener("change", function () { calcSetAmount(calcInput.value || calcState.amount, true); });
    calcInput.addEventListener("blur", function () { calcSetAmount(calcInput.value || calcState.amount, true); });

    calcTypeBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        calcState.type = btn.getAttribute("data-type");
        calcRender();
      });
    });
    calcQuickBtns.forEach(function (btn) {
      btn.addEventListener("click", function () { calcSetAmount(btn.getAttribute("data-amount"), true); });
    });
    calcRender();
  }

  /* ---------- 4) 익명 매입 성사 현황판 ---------- */
  var boardTabs = Array.prototype.slice.call(doc.querySelectorAll(".board-tab"));
  var boardRows = Array.prototype.slice.call(doc.querySelectorAll("#board-table tbody tr"));
  var boardCount = doc.getElementById("board-count");

  function boardFilter(filter) {
    var shown = 0;
    var label = "";
    boardRows.forEach(function (tr) {
      var match = filter === "all" || tr.getAttribute("data-cat") === filter;
      tr.hidden = !match;
      if (match) shown += 1;
    });
    boardTabs.forEach(function (btn) {
      var active = btn.getAttribute("data-filter") === filter;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
      if (active) label = btn.textContent.trim();
    });
    if (boardCount) boardCount.textContent = (filter === "all" ? "전체 " : label + " ") + shown + "건";
  }

  if (boardTabs.length && boardRows.length) {
    boardTabs.forEach(function (btn) {
      btn.addEventListener("click", function () { boardFilter(btn.getAttribute("data-filter")); });
    });
  }

  /* ---------- 5) 희망가 알림 ---------- */
  var alertForm = doc.getElementById("alert-form");
  var alertError = doc.getElementById("alert-error");
  var alertSuccess = doc.getElementById("alert-success");

  function alertClearError() {
    if (alertError) { alertError.hidden = true; alertError.textContent = ""; }
    if (alertForm) {
      Array.prototype.forEach.call(alertForm.querySelectorAll(".invalid"), function (el) {
        el.classList.remove("invalid");
      });
    }
  }

  if (alertForm) {
    alertForm.addEventListener("input", function (e) {
      if (e.target && e.target.classList) e.target.classList.remove("invalid");
      if (alertError && !alertError.hidden) alertClearError();
    });

    alertForm.addEventListener("submit", function (e) {
      e.preventDefault();
      alertClearError();
      if (alertSuccess) { alertSuccess.hidden = true; alertSuccess.innerHTML = ""; }

      var interest = alertForm.elements["interest"];
      var price = alertForm.elements["targetPrice"];
      var email = alertForm.elements["email"];
      var consent = alertForm.elements["consent"];

      if (!interest.value.trim()) {
        interest.classList.add("invalid");
        if (alertError) { alertError.textContent = "관심 브랜드 · 품목을 입력해 주세요."; alertError.hidden = false; }
        interest.focus();
        return;
      }
      if (!email.value.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
        email.classList.add("invalid");
        if (alertError) { alertError.textContent = "알림을 받으실 이메일을 정확히 입력해 주세요."; alertError.hidden = false; }
        email.focus();
        return;
      }
      if (!consent.checked) {
        if (alertError) { alertError.textContent = "개인정보 수집 · 이용에 동의해 주세요."; alertError.hidden = false; }
        consent.focus();
        return;
      }

      var payload = {
        type: "alert",
        interest: interest.value.trim(),
        targetPrice: price.value ? Number(price.value) : "",
        email: email.value.trim(),
        ref: getRef(),
        submittedAt: new Date().toISOString()
      };

      var submitBtn = alertForm.querySelector('button[type="submit"]');

      function succeed() {
        if (alertSuccess) {
          alertSuccess.innerHTML = "";
          var strong = doc.createElement("strong");
          strong.textContent = "알림 신청이 접수되었습니다.";
          var p1 = doc.createElement("p");
          p1.textContent = "관심 품목: " + payload.interest
            + (payload.targetPrice ? " · 희망 매입가: " + formatPrice(payload.targetPrice) : "")
            + " · 이메일: " + payload.email;
          var p2 = doc.createElement("p");
          p2.className = "alert-success-note";
          p2.textContent = "희망 가격대에 도달하면 입력하신 이메일로 안내드립니다. 수신 해지를 원하시면 info@luxsell.kr로 요청해 주세요.";
          alertSuccess.appendChild(strong);
          alertSuccess.appendChild(p1);
          alertSuccess.appendChild(p2);
          alertSuccess.hidden = false;
        }
        alertForm.reset();
        if (alertError) { alertError.hidden = true; alertError.textContent = ""; }
      }

      if (ALERT_ENDPOINT) {
        if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = "신청 중..."; }
        fetch(ALERT_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(payload)
        })
          .then(function (res) { return res.json(); })
          .then(function (json) {
            if (!json || !json.ok) {
              var se = new Error("server");
              se.userMessage = (json && json.error) ? json.error : "";
              throw se;
            }
            succeed();
          })
          .catch(function (err) {
            if (alertError) { alertError.textContent = (err && err.userMessage) || "알림 신청 전송에 실패했습니다. 잠시 후 다시 시도해 주세요."; alertError.hidden = false; }
          })
          .finally(function () {
            if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "알림 신청하기"; }
          });
      } else {
        rememberDemo("alerts", payload);
        succeed();
      }
    });
  }

})();
