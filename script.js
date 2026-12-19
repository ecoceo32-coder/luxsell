/* =========================================================
   LUXSELL — 럭셀 명품 매입 게이트웨이
   UI interactions + demo receipt issuance
   ========================================================= */
(function () {
  "use strict";

  /* ---------------------------------------------------------
     백엔드 연동 포인트
     ---------------------------------------------------------
     현재는 시연(Demo) 모드로, 접수번호를 브라우저에서 발급하고
     실제 데이터는 외부로 전송하지 않습니다.
     정식 오픈 시 Google Apps Script 웹앱(doPost) 배포 후
     아래 SUBMIT_ENDPOINT 에 웹앱 URL을 입력하면
     접수 데이터가 JSON으로 전송됩니다.
       예) "https://script.google.com/macros/s/AKfycb.../exec"
     서버 응답(JSON)에 { ok: true, receiptNo: "LX-2026-0001" }
     형태가 오면 그 번호를 우선 사용합니다.
  --------------------------------------------------------- */
  var SUBMIT_ENDPOINT = ""; // TODO: Apps Script 웹앱 배포 후 URL 입력

  var doc = document;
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
        category: category.value,
        brand: brand.value.trim(),
        purchased: purchased.value.trim(),
        guarantee: guarantee.value,
        price: price.value ? Number(price.value) : "",
        email: email.value.trim(),
        photoCount: selectedFiles.length,
        photoNames: selectedFiles.map(function (f) { return f.name; }),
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
        if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = "접수 중..."; }
        fetch(SUBMIT_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(payload)
        })
          .then(function (res) { return res.json(); })
          .then(function (json) {
            var no = (json && json.receiptNo) ? json.receiptNo : nextReceiptNo();
            finish(no);
            form.reset();
            selectedFiles = [];
            renderPreview();
          })
          .catch(function () {
            showError("접수 전송에 실패했습니다. 잠시 후 다시 시도해 주세요.");
          })
          .finally(function () {
            if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "무료 매입 접수하기"; }
          });
      } else {
        // 시연 모드: 접수번호 즉시 발급
        var no = nextReceiptNo();
        finish(no);
        form.reset();
        selectedFiles = [];
        renderPreview();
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
})();
