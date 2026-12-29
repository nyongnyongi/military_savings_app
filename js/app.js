/* ==========================================================================
   헌신의 대가 · Goondori-Style Interactive Web App
   Pure Vanilla JS · Zero Build Step · LocalStorage Persistence
   ========================================================================== */
(function () {
  "use strict";

  const C = window.HunsinCalc;
  const STORAGE_KEY = "hunsin_web_state_v2";

  const SERVICES = {
    "육군": {
      key: "army",
      short: "육군",
      name: "대한민국 육군",
      english: "ROK ARMY",
      months: 18,
      motto: "강한 육군, 자랑스러운 육군",
      accent: "#4E5F3E",
      soft: "#F0F3EC",
      themeColor: "#28331E",
      bg: "assets/army_bg.png",
      logo: "assets/army_logo.png",
    },
    "해군": {
      key: "navy",
      short: "해군",
      name: "대한민국 해군",
      english: "ROK NAVY",
      months: 20,
      motto: "필승해군, 정예해군",
      accent: "#234263",
      soft: "#ECF2F7",
      themeColor: "#13263B",
      bg: "assets/navy_bg.png",
      logo: "assets/navy_logo.png",
    },
    "공군": {
      key: "airforce",
      short: "공군",
      name: "대한민국 공군",
      english: "ROK AIR FORCE",
      months: 21,
      motto: "대한민국을 지키는 가장 높은 힘",
      accent: "#3D6889",
      soft: "#EDF3F8",
      themeColor: "#1D3A52",
      bg: "assets/airforce_bg.png",
      logo: "assets/airforce_logo.png",
    },
    "해병대": {
      key: "marines",
      short: "해병대",
      name: "대한민국 해병대",
      english: "ROK MARINE CORPS",
      months: 18,
      motto: "한번 해병은 영원한 해병",
      accent: "#9A2829",
      soft: "#F9EEEE",
      themeColor: "#5C1415",
      bg: "assets/marines_bg.png",
      logo: "assets/marines_logo.png",
    },
  };

  function defaultState() {
    const enlist = C.addMonthsISO(C.todayISO(), -3);
    const day = Math.min(Number(enlist.split("-")[2]), 28);
    return {
      service: null, // null => landing branch picker
      activeTab: "home", // home | settings | salary | savings
      savingsSubTab: "s1", // s1 | s2 | formula
      profileName: "",
      profilePhoto: "",
      enlistment: enlist,
      autoDischarge: true,
      manualDischarge: C.calcDischargeDate(enlist, 18),
      dailyUnit: 10,
      salaries: { ...C.DEFAULT_SALARY },
      s1: 300000,
      r1: 5.0,
      d1: day,
      s2: 250000,
      r2: 5.0,
      d2: day,
      method: "실제 예치일수 ÷ 365",
      matchingRate: 100,
      leavePlan: {},
      bonusLeave: { annual: 0, overnight: 0, consolation: 0, reward: 0 },
      leaveBrush: "annual",
      calMonth: C.todayISO().slice(0, 7),
    };
  }

  function loadState() {
    const base = defaultState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw);
      return {
        ...base,
        ...parsed,
        salaries: { ...C.DEFAULT_SALARY, ...(parsed.salaries || {}) },
        leavePlan: parsed.leavePlan || {},
        bonusLeave: {
          annual: Object.values(parsed.leavePlan || {}).filter((type) => type === "annual").length,
          overnight: Object.values(parsed.leavePlan || {}).filter((type) => type === "overnight").length,
          consolation: 0,
          reward: 0,
          ...(parsed.bonusLeave || {}),
        },
      };
    } catch {
      return base;
    }
  }

  let state = loadState();
  let tickerId = null;
  let toastTimer = null;

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage errors in restricted modes
    }
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2100);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* Crisp minimal Korean rank stripes SVG (1..4 horizontal bars) */
  function rankStripeSVG(rankIdx, color = "currentColor", size = 18) {
    const count = Math.min(Math.max((rankIdx ?? 0) + 1, 1), 4);
    const barH = 2.4;
    const gap = 2.1;
    const totalH = count * barH + (count - 1) * gap;
    const startY = (20 - totalH) / 2;
    let bars = "";
    for (let i = 0; i < count; i++) {
      bars += `<rect x="2" y="${(startY + i * (barH + gap)).toFixed(2)}" width="16" height="${barH}" rx="1.2" fill="${color}"/>`;
    }
    return `<svg width="${size}" height="${size}" viewBox="0 0 20 20" fill="none" aria-hidden="true">${bars}</svg>`;
  }

  function profileAvatarContent() {
    if (state.profilePhoto) {
      return `<img src="${escapeHtml(state.profilePhoto)}" alt="">`;
    }
    const initial = Array.from(String(state.profileName || "").trim())[0] || "?";
    return `<span class="profile-avatar-fallback">${escapeHtml(initial)}</span>`;
  }

  function getCurrentRankHobong(progress) {
    const period = progress.periods.find((p) => p.index === progress.currentRankIdx);
    if (!period) return "";
    const startMonth = Number(period.start.slice(0, 4)) * 12 + Number(period.start.slice(5, 7));
    const currentMonth = Number(progress.today.slice(0, 4)) * 12 + Number(progress.today.slice(5, 7));
    return `${period.rank} ${Math.max(1, currentMonth - startMonth + 1)}호봉`;
  }

  const ICONS = {
    home: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 10v10h14V10"/></svg>`,
    leave: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="3"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
    settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
    salary: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><rect x="7" y="12" width="3" height="6" rx="1"/><rect x="12" y="8" width="3" height="10" rx="1"/><rect x="17" y="5" width="3" height="13" rx="1"/></svg>`,
    savings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="3"/><circle cx="12" cy="12" r="3"/><path d="M6 12h.01M18 12h.01"/></svg>`,
    back: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>`,
    download: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
    reset: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>`,
  };

  function getActiveService() {
    return state.service && SERVICES[state.service] ? SERVICES[state.service] : SERVICES["육군"];
  }

  function applyTheme() {
    const svc = getActiveService();
    document.body.setAttribute("data-branch", svc.key);
    const frame = document.getElementById("pngFrameLayer");
    if (frame) {
      frame.style.backgroundImage = `url('${svc.bg}')`;
      frame.style.opacity = state.service ? "0.48" : "0.34";
    }
    const meta = document.getElementById("metaThemeColor");
    if (meta) meta.setAttribute("content", svc.themeColor);
  }

  function computeAll() {
    const svc = getActiveService();
    const enlistment = state.enlistment;
    const autoDischarge = C.calcDischargeDate(enlistment, svc.months);
    const discharge = state.autoDischarge
      ? autoDischarge
      : state.manualDischarge >= enlistment
      ? state.manualDischarge
      : enlistment;

    const salaryRows = C.salaryLedger(enlistment, discharge, state.salaries, state.dailyUnit);
    const sav1Rows = C.savingsLedger(enlistment, discharge, state.s1, state.r1, state.d1, state.method);
    const sav2Rows = C.savingsLedger(enlistment, discharge, state.s2, state.r2, state.d2, state.method);

    const salarySum = C.sumField(salaryRows, "amount");
    const principal1 = C.sumField(sav1Rows, "principal");
    const principal2 = C.sumField(sav2Rows, "principal");
    const interest1 = C.sumField(sav1Rows, "interest");
    const interest2 = C.sumField(sav2Rows, "interest");

    const principal = principal1 + principal2;
    const interest = interest1 + interest2;
    const taxSavings = C.calcTaxSavings(interest);
    const matching = C.calcMatchingFund(principal, state.matchingRate);
    const spendable = salarySum - principal;
    const finalAsset = spendable + principal + interest + matching;

    const dMonthKey = discharge.slice(0, 7);
    const dischargePay = salaryRows
      .filter((r) => r.payMonth === dMonthKey)
      .reduce((acc, r) => acc + BigInt(r.amount), 0n);

    const progress = C.calcServiceProgress(enlistment, discharge);
    const todayEarn = C.calcTodayEarnings(enlistment, discharge, salaryRows);
    const leaveData = C.calcLeaveAndWorkdays(
      enlistment,
      discharge,
      state.leavePlan,
      state.bonusLeave
    );
    const monthlyAgg = C.aggregateMonthlySalary(salaryRows);
    const savingTotalMonthly = (Number(state.s1) || 0) + (Number(state.s2) || 0);
    const overLimit = savingTotalMonthly > 550000;
    const overBank1 = (Number(state.s1) || 0) > 300000;
    const overBank2 = (Number(state.s2) || 0) > 300000;

    return {
      svc,
      enlistment,
      autoDischarge,
      discharge,
      salaryRows,
      sav1Rows,
      sav2Rows,
      salarySum,
      principal1,
      principal2,
      interest1,
      interest2,
      principal,
      interest,
      taxSavings,
      matching,
      spendable,
      finalAsset,
      dischargePay,
      progress,
      todayEarn,
      leaveData,
      monthlyAgg,
      savingTotalMonthly,
      overLimit,
      overBank1,
      overBank2,
    };
  }

  function downloadCSV(filename, headers, rows) {
    const bom = "\uFEFF";
    const csvLines = [headers.join(",")];
    for (const r of rows) {
      csvLines.push(
        r
          .map((cell) => {
            const s = String(cell ?? "");
            return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
          })
          .join(",")
      );
    }
    const blob = new Blob([bom + csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`${filename} 다운로드 완료`);
  }

  /* ---------------- Render: Landing (Branch Picker) ---------------- */
  function renderLanding() {
    const cards = Object.entries(SERVICES)
      .map(([key, s]) => {
        return `
          <button type="button"
                  class="branch-card"
                  data-select-service="${key}"
                  style="--card-accent:${s.accent}; --card-soft:${s.soft}; --card-bg:url('${s.bg}');">
            <div class="branch-logo-box">
              <img src="${s.logo}" alt="${s.name} 로고">
            </div>
            <div class="branch-card-meta">
              <strong>${s.name}</strong>
              <small>${s.english}</small>
            </div>
            <span class="branch-card-pill">${s.months}개월 복무 기준</span>
            <span class="branch-card-cta">${s.short} 시작하기</span>
          </button>
        `;
      })
      .join("");

    return `
      <div class="landing-wrap">
        <div class="landing-hero">
          <div class="eyebrow">
            <span class="eyebrow-dot"></span>
            MILITARY FINANCIAL & SERVICE TRACKER
          </div>
          <h1 class="landing-title">헌신의 대가</h1>
          <p class="landing-desc">
            복무 중인 군종을 선택하면 전용 테마와 공식 로고 프레임이 적용된<br>
            실시간 복무율·진급 타임라인 및 전역 자금 계산기로 바로 이동합니다.
          </p>
        </div>

        <div class="branch-grid">${cards}</div>

        <div class="landing-footnote">
          계산기 내부에서도 상단 메뉴를 통해 언제든 육군 · 해군 · 공군 · 해병대를 전환할 수 있습니다.
        </div>
      </div>
    `;
  }

  /* ---------------- Render: Shared Header & Nav ---------------- */
  function renderHeader(data) {
    const { svc, enlistment, discharge } = data;
    const pills = Object.entries(SERVICES)
      .map(
        ([key, s]) => `
          <button type="button"
                  class="switch-pill ${state.service === key ? "active" : ""}"
                  data-switch-service="${key}"
                  style="--pill-color:${s.accent};">
            <span class="swatch"></span>${s.short}
          </button>
        `
      )
      .join("");

    return `
      <header class="topbar">
        <div class="topbar-brand">
          <button type="button" class="back-btn" id="btnBackLanding" title="군종 선택 화면으로" aria-label="군종 선택 화면으로">
            ${ICONS.back}
          </button>
          <div class="topbar-logo">
            <img src="${svc.logo}" alt="${svc.name} 로고">
          </div>
          <div class="topbar-title">
            <h1>${svc.name} · 헌신의 대가</h1>
            <p>${svc.motto} · <span class="tnum">${C.formatDotDate(enlistment)} ~ ${C.formatDotDate(discharge)}</span></p>
          </div>
        </div>
        <div class="branch-switcher" role="tablist" aria-label="군종 선택">
          ${pills}
        </div>
      </header>

      <nav class="nav-tabs" aria-label="메뉴">
        ${renderTabButtons()}
      </nav>
    `;
  }

  function renderTabButtons(isMobile = false) {
    const items = [
      { id: "home", label: "홈 · 요약", short: "홈", icon: ICONS.home },
      { id: "leave", label: "휴가 · 근무", short: "휴가", icon: ICONS.leave },
      { id: "settings", label: "복무 · 적금 설정", short: "설정", icon: ICONS.settings },
      { id: "salary", label: "봉급 내역", short: "봉급", icon: ICONS.salary },
      { id: "savings", label: "적금 · 산식", short: "적금", icon: ICONS.savings },
    ];
    return items
      .map((item) => {
        if (isMobile) {
          return `<button type="button" class="${state.activeTab === item.id ? "active" : ""}" data-tab="${item.id}">${item.icon}<span>${item.short}</span></button>`;
        }
        return `<button type="button" class="nav-tab ${state.activeTab === item.id ? "active" : ""}" data-tab="${item.id}">${item.icon}<span>${item.label}</span></button>`;
      })
      .join("");
  }

  /* ---------------- Render: Tab 1 (Home - Goondori Style) ---------------- */
  function renderHomeTab(data) {
    const {
      svc,
      enlistment,
      discharge,
      progress,
      todayEarn,
      leaveData,
      salarySum,
      principal,
      interest,
      taxSavings,
      matching,
      spendable,
      finalAsset,
      dischargePay,
      savingTotalMonthly,
      overLimit,
      overBank1,
      overBank2,
    } = data;

    const ddayText =
      progress.dday > 0
        ? `D-${progress.dday}`
        : progress.dday === 0
        ? "D-DAY"
        : `전역 +${Math.abs(progress.dday)}`;

    const pctStr = progress.pct.toFixed(7);
    const [pctInt, pctDec] = pctStr.split(".");

    // Composition percentages for stacked bar
    const totalNum = Math.max(1, Number(finalAsset));
    const safeSpend = Math.max(0, Number(spendable));
    const wSpend = (safeSpend / totalNum) * 100;
    const wPrin = (Number(principal) / totalNum) * 100;
    const wInt = (Number(interest) / totalNum) * 100;
    const wMatch = (Number(matching) / totalNum) * 100;

    // Rank progression cards
    const rankCards = progress.periods
      .map((p) => {
        let statusClass = "";
        let statusLabel = "예정";
        let barPct = 0;

        if (progress.currentRankIdx === 4 || p.index < progress.currentRankIdx) {
          statusClass = "done";
          statusLabel = "완료";
          barPct = 100;
        } else if (p.index === progress.currentRankIdx) {
          statusClass = "current";
          statusLabel = "현재";
          const passed = Math.max(0, C.diffDaysISO(p.start, progress.today) + 1);
          barPct = Math.min(100, (passed / Math.max(1, p.days)) * 100);
        }

        return `
          <div class="rank-step ${statusClass}">
            <div class="rank-step-top">
              <div class="rank-step-name">
                ${rankStripeSVG(p.index, statusClass === "current" ? "var(--accent)" : "#475569", 17)}
                ${p.rank}
              </div>
              <span class="rank-badge-status">${statusLabel}</span>
            </div>
            <div class="rank-step-date tnum">${C.formatDotDate(p.start)} ~</div>
            <div class="rank-mini-bar"><div style="width:${barPct.toFixed(1)}%"></div></div>
          </div>
        `;
      })
      .join("");

    const nextPromoNote = progress.nextPromotion
      ? `<span>다음 진급 <strong>${progress.nextPromotion.rank}</strong>까지 <strong class="tnum">D-${progress.nextPromotion.daysLeft}</strong></span><span class="card-sub tnum">진급일 ${C.formatDotDate(progress.nextPromotion.date)}</span>`
      : progress.currentRankIdx === 4
      ? `<span><strong>전역을 축하합니다!</strong> 모든 복무와 진급을 마쳤습니다.</span><span class="card-sub tnum">${svc.months}개월 복무 완료</span>`
      : progress.currentRankIdx === -1
      ? `<span><strong>입영 예정</strong> · 첫 계급은 <strong>이병</strong>으로 시작합니다.</span><span class="card-sub tnum">입영일 ${C.formatDotDate(enlistment)}</span>`
      : `<span>최종 계급 <strong>병장</strong> 복무 중 · 전역까지 <strong class="tnum">D-${Math.max(0, progress.dday)}</strong></span><span class="card-sub tnum">전역일 ${C.formatDotDate(discharge)}</span>`;

    const overAlert = overLimit
      ? `<div class="alert-box">⚠️ 월 적금 합계가 <strong>${C.formatWon(savingTotalMonthly)}</strong>입니다. 통합 한도(550,000원)를 초과했으니 설정 탭에서 조정해 주세요.</div>`
      : overBank1 || overBank2
      ? `<div class="alert-box">⚠️ 1개 은행당 월 납입 한도는 <strong>300,000원</strong>입니다. 설정 탭에서 두 은행 계좌로 나누어 입력해 주세요.</div>`
      : "";

    return `
      ${overAlert}
      <div class="stack">
        <div class="grid-2">
          <!-- Goondori Hero Service Card -->
          <section class="hero-card">
            <img class="hero-watermark" src="${svc.logo}" alt="" aria-hidden="true">
            <div class="hero-inner">
              <div class="hero-top">
                <div class="hero-profile">
                  <div class="hero-profile-avatar">${profileAvatarContent()}</div>
                  <span class="hero-profile-name">${escapeHtml(String(state.profileName || "").trim() || "닉네임 설정")}</span>
                </div>
                <div class="hero-dday">
                  <div class="hero-dday-label">DISCHARGE</div>
                  <div class="hero-dday-value tnum" id="liveDday">${ddayText}</div>
                </div>
              </div>

              <div class="hero-percent-row">
                <span class="hero-percent-caption">실시간 복무율</span>
                <span class="hero-percent-val tnum" id="livePct">${pctInt}<span class="hero-percent-dec">.${pctDec}%</span></span>
              </div>

              <div class="progress-track">
                <div class="progress-fill" id="liveBar" style="width:${progress.pct.toFixed(4)}%"></div>
              </div>

              <div class="hero-stats">
                <div class="hero-stat">
                  <small>전체 복무일</small>
                  <strong class="tnum">${progress.totalDays.toLocaleString("ko-KR")}일</strong>
                </div>
                <div class="hero-stat">
                  <small>복무한 날</small>
                  <strong class="tnum">${progress.elapsedDays.toLocaleString("ko-KR")}일</strong>
                </div>
                <div class="hero-stat">
                  <small>남은 복무일</small>
                  <strong class="tnum">${progress.remainingDays.toLocaleString("ko-KR")}일</strong>
                </div>
              </div>

              <div class="hero-date-strip tnum">
                <span>입영 ${C.formatDotDate(enlistment)}</span>
                <span>남은 실근무 ${leaveData.remainingWorkdays.toLocaleString("ko-KR")}일 · 전역 ${C.formatDotDate(discharge)}</span>
              </div>
            </div>
          </section>

          <!-- Asset Summary Card -->
          <section class="card asset-card">
            <div>
              <div class="asset-eyebrow">PROJECTED DISCHARGE ASSET</div>
              <div class="asset-big tnum">${C.formatWon(finalAsset)}</div>
              <div class="asset-note">
                사용 가능 봉급과 적금 원금·일할 단리 이자·정부 매칭지원금(원금 100%) 합산
              </div>
              <span class="tax-badge tnum">비과세 혜택 적용 · 절세 약 ${C.formatWon(taxSavings)}</span>
            </div>

            <div class="stack" style="gap:12px;">
              <div class="stacked-bar" aria-label="전역 자산 구성 비율">
                <div class="stacked-seg" style="width:${wSpend.toFixed(2)}%; background:var(--chart-spend);" title="사용 가능 봉급"></div>
                <div class="stacked-seg" style="width:${wPrin.toFixed(2)}%; background:var(--chart-principal);" title="적금 원금"></div>
                <div class="stacked-seg" style="width:${wMatch.toFixed(2)}%; background:var(--chart-matching);" title="매칭지원금"></div>
                <div class="stacked-seg" style="width:${wInt.toFixed(2)}%; background:var(--chart-interest);" title="적금 이자"></div>
              </div>

              <div class="legend-grid">
                <div class="legend-item">
                  <span class="legend-left"><span class="legend-dot" style="background:var(--chart-spend);"></span>사용 가능 봉급</span>
                  <strong class="tnum">${C.formatWon(spendable)}</strong>
                </div>
                <div class="legend-item">
                  <span class="legend-left"><span class="legend-dot" style="background:var(--chart-principal);"></span>적금 원금</span>
                  <strong class="tnum">${C.formatWon(principal)}</strong>
                </div>
                <div class="legend-item">
                  <span class="legend-left"><span class="legend-dot" style="background:var(--chart-matching);"></span>매칭지원금 (${state.matchingRate}%)</span>
                  <strong class="tnum">${C.formatWon(matching)}</strong>
                </div>
                <div class="legend-item">
                  <span class="legend-left"><span class="legend-dot" style="background:var(--chart-interest);"></span>적금 이자</span>
                  <strong class="tnum">${C.formatWon(interest)}</strong>
                </div>
              </div>
            </div>
          </section>
        </div>

        <!-- Live "오늘 얼마 벌었지?" Card -->
        <section class="today-card" aria-label="오늘 얼마 벌었지">
          <div class="today-left">
            <span class="today-label">
              ${todayEarn.status === "serving" ? `<span class="live-pulse"></span>` : ""}
              오늘 얼마 벌었지? · ${todayEarn.status === "before" ? "입영 전" : todayEarn.status === "after" ? "전역 완료" : `${todayEarn.rank} 일급 기준`}
            </span>
            ${
              todayEarn.status === "serving"
                ? `
                  <div class="today-amount tnum" id="liveTodayAmt">${todayEarn.earnedSoFar.toLocaleString("ko-KR")}원<small> / ${todayEarn.dailyPay.toLocaleString("ko-KR")}원</small></div>
                  <div class="today-progress"><div id="liveTodayBar" style="width:${todayEarn.dayPct.toFixed(2)}%"></div></div>
                  <span class="card-sub tnum" id="liveTodayPct">오늘 하루의 ${todayEarn.dayPct.toFixed(2)}% 지남 · 실시간 누적 중</span>
                `
                : todayEarn.status === "before"
                ? `
                  <div class="today-amount tnum">0원<small> · 첫 일급 예정 ${C.formatWon(todayEarn.dailyPay)}</small></div>
                  <span class="card-sub">입영일(${C.formatDotDate(enlistment)})부터 실시간 급여가 쌓입니다.</span>
                `
                : `
                  <div class="today-amount tnum">${C.formatWon(todayEarn.totalEarnedToDate)}</div>
                  <span class="card-sub">전체 복무 기간 봉급 지급이 완료되었습니다.</span>
                `
            }
          </div>
          <div class="today-right">
            <div class="today-mini">
              <small>${todayEarn.status === "before" ? "첫 날 일급" : "오늘 일급"}</small>
              <strong class="tnum">${C.formatWon(todayEarn.dailyPay)}</strong>
            </div>
            <div class="today-mini">
              <small>시간당 급여</small>
              <strong class="tnum">${C.formatWon(todayEarn.hourlyPay)}</strong>
            </div>
            <div class="today-mini">
              <small>${todayEarn.status === "after" ? "누적 총 봉급" : "이번 달 누적"}</small>
              <strong class="tnum" id="liveTodayMonth">${C.formatWon(todayEarn.status === "after" ? todayEarn.totalEarnedToDate : todayEarn.monthEarnedToDate)}</strong>
            </div>
          </div>
        </section>

        <!-- 4 Key KPI Tiles -->
        <div class="grid-4">
          <div class="kpi-card accent">
            <span class="kpi-label">누적 봉급 합계</span>
            <strong class="kpi-value tnum">${C.formatWon(salarySum)}</strong>
            <span class="kpi-sub">${state.dailyUnit}원 단위 일급 절사</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">전역월 예상 봉급</span>
            <strong class="kpi-value tnum">${C.formatWon(dischargePay)}</strong>
            <span class="kpi-sub">전역월 ${Number(discharge.split("-")[2])}일 기준</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">월 적금 납입액</span>
            <strong class="kpi-value tnum">${C.formatWon(savingTotalMonthly)}</strong>
            <span class="kpi-sub">한도 550,000원</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">만기 적금 수령액</span>
            <strong class="kpi-value tnum">${C.formatWon(principal + interest + matching)}</strong>
            <span class="kpi-sub">원금 + 이자 + 지원금</span>
          </div>
        </div>

        <!-- Rank Progression Timeline -->
        <section class="card">
          <div class="card-header">
            <h2 class="card-title">계급 진급 타임라인 <span class="rank-current-hobong" id="liveRankHobong">${getCurrentRankHobong(progress)}</span></h2>
            <button type="button" class="btn-outline" data-tab="settings">날짜 · 급여 수정</button>
          </div>
          <div class="rank-timeline">${rankCards}</div>
          <div class="rank-next-note">${nextPromoNote}</div>
        </section>
      </div>
    `;
  }

  /* ---------------- Render: Tab 2 (Leave & Workday Calendar) ---------------- */
  const LEAVE_LABELS = {
    annual: "연가",
    overnight: "외박",
    consolation: "위로",
    reward: "포상",
  };

  function renderLeaveTab(data) {
    const { svc, enlistment, discharge, leaveData } = data;
    const {
      periods,
      today,
      remAnnualTotal,
      annualMax,
      overnightMax,
      remOvernight,
      consoleMax,
      remConsolation,
      rewardMax,
      remReward,
      totalUsedLeave,
      overlapOffDays,
      remainingDays,
      remainingOffDays,
      remainingWeekdayLeave,
      remainingWorkdays,
    } = leaveData;

    const calStr =
      state.calMonth && /^\d{4}-\d{2}$/.test(state.calMonth)
        ? state.calMonth
        : today.slice(0, 7);
    const [cy, cm] = calStr.split("-").map(Number);
    const dim = C.daysInMonth(cy, cm);
    const firstDow = C.getDayOfWeekISO(`${calStr}-01`);

    // Milestone lookup map for quick indicator dot
    const milestones = new Map();
    milestones.set(enlistment, "입영");
    milestones.set(discharge, "전역");
    for (const p of periods) {
      if (p.index > 0) milestones.set(p.start, p.rank);
    }

    const cells = [];
    for (let i = 0; i < firstDow; i++) {
      cells.push(`<div class="cal-cell empty" aria-hidden="true"></div>`);
    }
    for (let d = 1; d <= dim; d++) {
      const dd = String(d).padStart(2, "0");
      const dateStr = `${calStr}-${dd}`;
      const dow = C.getDayOfWeekISO(dateStr);
      const holidayName = C.getHolidayName(dateStr);
      const inService = dateStr >= enlistment && dateStr <= discharge;
      const lvType = state.leavePlan[dateStr];
      const milestone = milestones.get(dateStr);

      const classes = ["cal-cell"];
      if (!inService) classes.push("outside");
      if (dow === 0) classes.push("sun");
      if (dow === 6) classes.push("sat");
      if (holidayName) classes.push("holiday");
      if (dateStr === today) classes.push("today");
      if (lvType && inService) classes.push(`lv-${lvType}`);

      const subLabel = milestone || holidayName || "";
      const tagHtml =
        lvType && inService
          ? `<span class="cal-tag">${LEAVE_LABELS[lvType]}</span>`
          : "";

      cells.push(`
        <button type="button"
                class="${classes.join(" ")}"
                data-cal-date="${dateStr}"
                ${!inService ? "disabled" : ""}
                title="${dateStr}${holidayName ? ` · ${holidayName}` : ""}${milestone ? ` · ${milestone}` : ""}">
          ${milestone && inService ? `<span class="cal-milestone"></span>` : ""}
          <span class="cal-day-num tnum">${d}</span>
          ${subLabel ? `<span class="cal-sub">${subLabel}</span>` : ""}
          ${tagHtml}
        </button>
      `);
    }

    const overlapNotice =
      overlapOffDays > 0
        ? `<div class="info-box" style="margin-top:10px;">💡 계획된 휴가 중 <strong>${overlapOffDays}일</strong>이 주말 또는 법정공휴일과 겹쳐 있습니다. (실근무일 계산에는 평일 휴가만 추가 차감됩니다.)</div>`
        : "";

    return `
      <div class="stack">
        <!-- Remaining Workdays Live Hero -->
        <section class="workday-hero">
          <div>
            <div class="workday-big tnum">실근무 ${remainingWorkdays.toLocaleString("ko-KR")}일 남음</div>
            <div style="font-size:12.5px;opacity:.88;">
              주말·공휴일과 계획한 평일 휴가를 제외한 <strong>실제 일과 수행일</strong>입니다.
            </div>
          </div>
          <div class="workday-eq-grid">
            <div class="workday-stat">
              <small>남은 복무일</small>
              <strong class="tnum">${remainingDays}일</strong>
            </div>
            <div class="workday-stat">
              <small>주말·공휴일</small>
              <strong class="tnum">−${remainingOffDays}일</strong>
            </div>
            <div class="workday-stat">
              <small>평일 휴가</small>
              <strong class="tnum">−${remainingWeekdayLeave}일</strong>
            </div>
          </div>
        </section>

        <!-- User Adjustable Leave Allowances -->
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">휴가 보유 · 잔여 현황 (${svc.short})</h2>
              <div class="card-sub">연가·외박·위로·포상 보유량을 직접 설정 · 평일 계획만 실근무일에서 차감</div>
            </div>
            <span class="card-sub tnum">총 사용 계획 <strong>${totalUsedLeave}일</strong></span>
          </div>

          <div class="quota-grid">
            <div class="quota-card">
              <div class="quota-card-top">
                <span class="quota-name"><span class="quota-dot" style="background:var(--lv-annual);"></span>연가</span>
                <span class="card-sub">기본 0일</span>
              </div>
              <div class="quota-count tnum">${remAnnualTotal}일 <small>/ ${annualMax}일</small></div>
              <div class="stepper-row">
                <button type="button" class="stepper-btn" data-bonus-kind="annual" data-delta="-1" aria-label="연가 감소">−</button>
                <span class="stepper-val tnum">보유 ${annualMax}일</span>
                <button type="button" class="stepper-btn" data-bonus-kind="annual" data-delta="1" aria-label="연가 증가">+</button>
              </div>
            </div>

            <div class="quota-card">
              <div class="quota-card-top">
                <span class="quota-name"><span class="quota-dot" style="background:var(--lv-overnight);"></span>외박</span>
                <span class="card-sub">기본 0일</span>
              </div>
              <div class="quota-count tnum">${remOvernight}일 <small>/ ${overnightMax}일</small></div>
              <div class="stepper-row">
                <button type="button" class="stepper-btn" data-bonus-kind="overnight" data-delta="-1" aria-label="외박 감소">−</button>
                <span class="stepper-val tnum">보유 ${overnightMax}일</span>
                <button type="button" class="stepper-btn" data-bonus-kind="overnight" data-delta="1" aria-label="외박 증가">+</button>
              </div>
            </div>

            <div class="quota-card">
              <div class="quota-card-top">
                <span class="quota-name"><span class="quota-dot" style="background:var(--lv-consolation);"></span>위로휴가</span>
                <span class="card-sub">기본 0일</span>
              </div>
              <div class="quota-count tnum">${remConsolation}일 <small>/ ${consoleMax}일</small></div>
              <div class="stepper-row">
                <button type="button" class="stepper-btn" data-bonus-kind="consolation" data-delta="-1" aria-label="위로휴가 감소">−</button>
                <span class="stepper-val tnum">보유 ${consoleMax}일</span>
                <button type="button" class="stepper-btn" data-bonus-kind="consolation" data-delta="1" aria-label="위로휴가 증가">+</button>
              </div>
            </div>

            <div class="quota-card">
              <div class="quota-card-top">
                <span class="quota-name"><span class="quota-dot" style="background:var(--lv-reward);"></span>포상휴가</span>
                <span class="card-sub">기본 0일</span>
              </div>
              <div class="quota-count tnum">${remReward}일 <small>/ ${rewardMax}일</small></div>
              <div class="stepper-row">
                <button type="button" class="stepper-btn" data-bonus-kind="reward" data-delta="-1" aria-label="포상휴가 감소">−</button>
                <span class="stepper-val tnum">보유 ${rewardMax}일</span>
                <button type="button" class="stepper-btn" data-bonus-kind="reward" data-delta="1" aria-label="포상휴가 증가">+</button>
              </div>
            </div>
          </div>

        </section>

        <!-- Interactive Touch Calendar -->
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">터치 휴가 계획 달력</h2>
              <div class="card-sub">종류를 고른 뒤 날짜를 터치하면 바로 적용·해제됩니다</div>
            </div>
            <button type="button" class="btn-outline" id="btnClearLeave">${ICONS.reset} 계획 초기화</button>
          </div>

          <div class="brush-bar" role="radiogroup" aria-label="휴가 종류 선택">
            <button type="button" class="brush-btn ${state.leaveBrush === "annual" ? "active" : ""}" data-brush="annual">연가 (${remAnnualTotal}일)</button>
            <button type="button" class="brush-btn ${state.leaveBrush === "overnight" ? "active" : ""}" data-brush="overnight">외박 (${remOvernight}일)</button>
            <button type="button" class="brush-btn ${state.leaveBrush === "consolation" ? "active" : ""}" data-brush="consolation">위로 (${remConsolation}일)</button>
            <button type="button" class="brush-btn ${state.leaveBrush === "reward" ? "active" : ""}" data-brush="reward">포상 (${remReward}일)</button>
            <button type="button" class="brush-btn ${state.leaveBrush === "erase" ? "active" : ""}" data-brush="erase">지우기</button>
          </div>

          <div class="cal-toolbar">
            <div class="cal-month-nav">
              <button type="button" class="cal-arrow" id="btnPrevMonth" aria-label="이전 달">‹</button>
              <span class="cal-month-title tnum">${cy}년 ${String(cm).padStart(2, "0")}월</span>
              <button type="button" class="cal-arrow" id="btnNextMonth" aria-label="다음 달">›</button>
            </div>
            <div class="chip-row">
              <button type="button" class="chip-btn" data-jump-month="${enlistment.slice(0, 7)}">입영월</button>
              <button type="button" class="chip-btn" data-jump-month="${today.slice(0, 7)}">오늘</button>
              <button type="button" class="chip-btn" data-jump-month="${discharge.slice(0, 7)}">전역월</button>
            </div>
          </div>

          <div class="cal-weekdays">
            <span>일</span><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span>토</span>
          </div>
          <div class="cal-grid">${cells.join("")}</div>
          ${overlapNotice}
        </section>
      </div>
    `;
  }

  /* ---------------- Render: Tab 3 (Settings) ---------------- */
  function renderSettingsTab(data) {
    const { autoDischarge, discharge, savingTotalMonthly, overLimit, overBank1, overBank2 } = data;
    const meterPct = Math.min(100, (savingTotalMonthly / 550000) * 100);

    const salaryInputs = C.RANKS.map(
      (rank) => `
        <div class="field">
          <label for="inp_salary_${rank}">${rank} 월 봉급 (원)</label>
          <input type="number" id="inp_salary_${rank}" data-salary-rank="${rank}" min="0" max="5000000" step="10000" value="${state.salaries[rank]}">
        </div>
      `
    ).join("");

    return `
      <div class="stack">
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">프로필 설정</h2>
              <div class="card-sub">홈 화면에 표시할 닉네임과 프로필 사진을 설정합니다.</div>
            </div>
          </div>
          <div class="profile-settings-content">
            <div class="profile-settings-avatar">${profileAvatarContent()}</div>
            <div class="profile-settings-fields">
              <div class="field">
                <label for="inpProfileName">닉네임</label>
                <input type="text" id="inpProfileName" class="profile-name-input" maxlength="24" placeholder="닉네임 입력" value="${escapeHtml(String(state.profileName || ""))}">
              </div>
              <div class="field">
                <label for="inpProfilePhoto">프로필 사진</label>
                <div class="profile-photo-controls">
                  <input type="file" id="inpProfilePhoto" class="profile-photo-input" accept="image/*">
                  ${state.profilePhoto ? `<button type="button" class="btn-outline" id="btnClearProfilePhoto">사진 삭제</button>` : ""}
                </div>
                <span class="field-hint">사진은 정사각형으로 잘라 이 브라우저에 저장됩니다.</span>
              </div>
            </div>
          </div>
        </section>

        <div class="grid-2 equal">
          <!-- Service Info -->
          <section class="card">
            <div class="card-header">
              <h2 class="card-title">복무 기본 정보</h2>
              <span class="card-sub">${data.svc.name} (${data.svc.months}개월)</span>
            </div>

            <div class="stack" style="gap:14px;">
              <div class="field">
                <label for="inpEnlist">입영일</label>
                <input type="date" id="inpEnlist" value="${state.enlistment}">
              </div>

              <div class="toggle-row">
                <div>
                  <span>전역일 자동 계산</span>
                  <small>예정일: <span class="tnum">${C.formatDotDate(autoDischarge)}</span></small>
                </div>
                <label class="switch-toggle">
                  <input type="checkbox" id="chkAutoDischarge" ${state.autoDischarge ? "checked" : ""}>
                  <span class="switch-slider"></span>
                </label>
              </div>

              <div class="field">
                <label for="inpDischarge">전역일 ${state.autoDischarge ? "(자동 계산)" : "(직접 입력)"}</label>
                <input type="date" id="inpDischarge" value="${discharge}" min="${state.enlistment}" ${state.autoDischarge ? "disabled" : ""}>
              </div>

              <div class="field">
                <label>일급 절사 방식</label>
                <div class="seg-group">
                  <button type="button" class="seg-btn ${state.dailyUnit === 10 ? "active" : ""}" data-daily-unit="10">10원 단위 절사</button>
                  <button type="button" class="seg-btn ${state.dailyUnit === 1 ? "active" : ""}" data-daily-unit="1">1원 단위 절사</button>
                </div>
                <span class="field-hint">만근 월은 월 봉급 전액 지급, 중도 월은 (월봉급 ÷ 월일수) 절사 후 복무일수를 곱합니다.</span>
              </div>
            </div>
          </section>

          <!-- Rank Salaries -->
          <section class="card">
            <div class="card-header">
              <h2 class="card-title">계급별 월 봉급</h2>
              <button type="button" class="btn-outline" id="btnResetSalaries">${ICONS.reset} 기본값 복원</button>
            </div>
            <div class="field-grid">${salaryInputs}</div>
            <div class="info-box">
              변경한 금액은 즉시 저장되며, 진급일(입영 후 2·8·14개월) 기준으로 봉급 내역과 전역 자산이 자동 재계산됩니다.
            </div>
          </section>
        </div>

        <!-- Savings Settings -->
        <section class="card">
          <div class="card-header">
            <h2 class="card-title">장병내일준비적금 · 매칭지원금 설정</h2>
            <span class="card-sub">은행당 최대 30만 원 · 통합 월 한도 55만 원</span>
          </div>

          <div class="policy-banner" style="margin-bottom:14px;">
            <div><span class="policy-pill">현행 제도 기준</span> &nbsp;회차별 일할 단리(÷365) · 원금 <strong>100% 매칭지원금</strong> · 이자소득 <strong>비과세(15.4% 면제)</strong></div>
            <span style="font-size:11px;opacity:.82;">2024년 이후 연 1% 이자지원금은 매칭 100%로 개편됨</span>
          </div>

          <div class="limit-meter ${overLimit || overBank1 || overBank2 ? "over" : ""}" style="margin-bottom:16px;">
            <div class="limit-meter-top">
              <span>${overLimit ? "⚠️ 통합 월 한도(550,000원) 초과" : overBank1 || overBank2 ? "⚠️ 은행별 한도(300,000원) 초과" : "월 적금 납입 합계"}</span>
              <span class="tnum">${C.formatWon(savingTotalMonthly)} / 550,000원</span>
            </div>
            <div class="limit-bar"><div style="width:${meterPct.toFixed(1)}%"></div></div>
          </div>

          <div class="grid-2 equal" style="margin-bottom:16px;">
            <div class="card card-tight" style="background:var(--surface-muted); box-shadow:none; border:1px solid ${overBank1 ? "var(--danger)" : "var(--line-100)"};">
              <div class="card-title" style="margin-bottom:12px;">적금 1 계좌 (A은행 · 최대 30만원)</div>
              <div class="field-grid">
                <div class="field" style="grid-column:1 / -1;">
                  <label for="inpS1">월 납입액 (원)</label>
                  <input type="number" id="inpS1" min="0" max="300000" step="10000" value="${state.s1}">
                </div>
                <div class="field">
                  <label for="inpR1">연이율 (%)</label>
                  <input type="number" id="inpR1" min="0" max="20" step="0.1" value="${state.r1}">
                </div>
                <div class="field">
                  <label for="inpD1">매월 납입일</label>
                  <input type="number" id="inpD1" min="1" max="31" step="1" value="${state.d1}">
                </div>
              </div>
            </div>

            <div class="card card-tight" style="background:var(--surface-muted); box-shadow:none; border:1px solid ${overBank2 ? "var(--danger)" : "var(--line-100)"};">
              <div class="card-title" style="margin-bottom:12px;">적금 2 계좌 (B은행 · 최대 30만원)</div>
              <div class="field-grid">
                <div class="field" style="grid-column:1 / -1;">
                  <label for="inpS2">월 납입액 (원)</label>
                  <input type="number" id="inpS2" min="0" max="300000" step="10000" value="${state.s2}">
                </div>
                <div class="field">
                  <label for="inpR2">연이율 (%)</label>
                  <input type="number" id="inpR2" min="0" max="20" step="0.1" value="${state.r2}">
                </div>
                <div class="field">
                  <label for="inpD2">매월 납입일</label>
                  <input type="number" id="inpD2" min="1" max="31" step="1" value="${state.d2}">
                </div>
              </div>
            </div>
          </div>

          <div class="grid-2 equal">
            <div class="field">
              <label>이자 계산 방식</label>
              <div class="seg-group">
                <button type="button" class="seg-btn ${state.method === "실제 예치일수 ÷ 365" ? "active" : ""}" data-method="실제 예치일수 ÷ 365">일할 단리 ÷ 365 (약관)</button>
                <button type="button" class="seg-btn ${state.method === "월수 기준 단리" ? "active" : ""}" data-method="월수 기준 단리">월수 기준 (간편)</button>
              </div>
              <span class="field-hint">실제 시중은행 약관: 입금금액 × 약정이율 × (입금일~만기일 전일 예치일수 ÷ 365)</span>
            </div>

            <div class="range-wrap">
              <div class="range-head">
                <label for="inpMatching" style="font-size:12px; color:var(--ink-700);">정부 매칭지원금 비율</label>
                <span class="range-value tnum" id="matchingBadge">${state.matchingRate}%</span>
              </div>
              <input type="range" id="inpMatching" min="0" max="200" step="1" value="${state.matchingRate}">
              <div class="chip-row">
                ${[33, 71, 100, 150]
                  .map(
                    (v) => `<button type="button" class="chip-btn ${Number(state.matchingRate) === v ? "active" : ""}" data-match-preset="${v}">${v}%</button>`
                  )
                  .join("")}
              </div>
            </div>
          </div>
        </section>
      </div>
    `;
  }

  /* ---------------- Render: Tab 3 (Salary Ledger + SVG Chart) ---------------- */
  function renderSalaryChart(data) {
    const { monthlyAgg, salaryRows, svc } = data;
    if (!monthlyAgg.length) return `<div class="empty-state">표시할 봉급 데이터가 없습니다.</div>`;

    const isSplitBoundary = monthlyAgg.length > svc.months;
    const firstServed = salaryRows
      .filter((r) => r.payMonth === monthlyAgg[0].payMonth)
      .reduce((acc, r) => acc + r.served, 0);
    const lastServed = salaryRows
      .filter((r) => r.payMonth === monthlyAgg[monthlyAgg.length - 1].payMonth)
      .reduce((acc, r) => acc + r.served, 0);

    const maxAmt = Math.max(1, ...monthlyAgg.map((d) => d.amount));
    const barW = 24;
    const gap = 8;
    const padL = 8;
    const padR = 8;
    const padT = 24;
    const padB = 42;
    const plotH = 144;
    const vbWidth = padL + padR + monthlyAgg.length * (barW + gap) - gap;
    const vbHeight = padT + plotH + padB;

    const rankColors = ["#94A3B8", "#64748B", "var(--accent-mid)", "var(--accent)"];

    const bars = monthlyAgg
      .map((d, i) => {
        const h = Math.max(4, Math.round((d.amount / maxAmt) * plotH));
        const x = padL + i * (barW + gap);
        const y = padT + plotH - h;
        const fill = rankColors[d.rankIndex] || "var(--accent)";
        const label = d.payMonth.slice(2); // YY-MM
        const manText = `${Math.round(d.amount / 10000)}`;
        const isFirst = i === 0;
        const isLast = i === monthlyAgg.length - 1;
        const tag =
          isFirst && isSplitBoundary
            ? `<text x="${x + barW / 2}" y="${padT + plotH + 29}" text-anchor="middle" font-size="8" font-weight="700" fill="var(--accent)">입영(${firstServed}일)</text>`
            : isLast && isSplitBoundary
            ? `<text x="${x + barW / 2}" y="${padT + plotH + 29}" text-anchor="middle" font-size="8" font-weight="700" fill="var(--accent)">전역(${lastServed}일)</text>`
            : "";
        return `
          <g>
            <rect class="chart-bar-rect" x="${x}" y="${y}" width="${barW}" height="${h}" rx="6" fill="${fill}">
              <title>${d.payMonth} (${d.rank}) · ${C.formatWon(d.amount)}</title>
            </rect>
            <text x="${x + barW / 2}" y="${y - 6}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#475569">${manText}</text>
            <text x="${x + barW / 2}" y="${padT + plotH + 16}" text-anchor="middle" font-size="8.5" font-weight="600" fill="#8B95A1">${label}</text>
            ${tag}
          </g>
        `;
      })
      .join("");

    const splitNote = isSplitBoundary
      ? `<div class="info-box" style="margin-top:10px;">
          <strong>왜 ${svc.months}개월 복무인데 그래프가 ${monthlyAgg.length}개인가요?</strong><br>
          월 초(1일)가 아닌 중간 날짜에 입영하면 <strong>입영월(${monthlyAgg[0].payMonth}, ${firstServed}일)</strong>과 <strong>전역월(${monthlyAgg[monthlyAgg.length - 1].payMonth}, ${lastServed}일)</strong>로 첫·마지막 1개월이 나뉘어 지급됩니다. 합산 복무 기간은 정확히 <strong>${svc.months}개월</strong>입니다.
        </div>`
      : "";

    return `
      <div class="chart-tooltip-row">
        <span>월별 지급 봉급 추이 (단위: 만원)</span>
        <span>막대에 마우스를 올리면 상세 금액이 표시됩니다</span>
      </div>
      <div class="chart-box">
        <svg style="width:100%;height:auto;min-width:480px;display:block;" viewBox="0 0 ${vbWidth} ${vbHeight}" role="img" aria-label="월별 봉급 추이 막대그래프">
          <line x1="${padL}" y1="${padT + plotH}" x2="${vbWidth - padR}" y2="${padT + plotH}" stroke="#E5E7EB" stroke-width="1"/>
          ${bars}
        </svg>
      </div>
      ${splitNote}
    `;
  }

  function renderSalaryTab(data) {
    const { salaryRows, salarySum, monthlyAgg, svc } = data;
    const totalServedDays = salaryRows.reduce((acc, r) => acc + r.served, 0);
    const monthSummary =
      monthlyAgg.length > svc.months
        ? `복무 ${svc.months}개월 · 지급월 ${monthlyAgg.length}회 (입영·전역월 분할)`
        : `복무 ${svc.months}개월 · 지급월 ${monthlyAgg.length}회`;

    const body = salaryRows
      .map(
        (r) => `
          <tr>
            <td class="left tnum">${r.payMonth}</td>
            <td class="left"><span class="rank-pill r${r.rankIndex}">${r.rank}</span></td>
            <td class="left tnum">${r.start} ~ ${r.end}</td>
            <td class="tnum">${r.served} / ${r.dim}일</td>
            <td class="tnum">${C.formatWon(r.monthly)}</td>
            <td class="tnum">${C.formatWon(r.daily)}</td>
            <td class="tnum"><strong>${C.formatWon(r.amount)}</strong></td>
          </tr>
        `
      )
      .join("");

    return `
      <div class="stack">
        <section class="card">
          <div class="card-header">
            <h2 class="card-title">월별 봉급 그래프</h2>
            <span class="card-sub">${monthSummary} · 누적 <strong class="tnum" style="color:var(--accent-dark);">${C.formatWon(salarySum)}</strong></span>
          </div>
          ${renderSalaryChart(data)}
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">봉급 상세 내역</h2>
              <div class="card-sub">월 봉급 ÷ 해당 월 일수 후 ${state.dailyUnit}원 단위 미만 절사 × 실제 복무일수</div>
            </div>
            <button type="button" class="btn-outline" id="btnCsvSalary">${ICONS.download} CSV 저장</button>
          </div>
          <div class="table-wrap">
            <table class="ledger">
              <thead>
                <tr>
                  <th class="left">지급월</th>
                  <th class="left">계급</th>
                  <th class="left">적용 기간</th>
                  <th>복무 / 월일수</th>
                  <th>월 봉급</th>
                  <th>계산 일급</th>
                  <th>지급 봉급</th>
                </tr>
              </thead>
              <tbody>${body || `<tr><td colspan="7" class="empty-state">내역이 없습니다.</td></tr>`}</tbody>
              <tfoot>
                <tr>
                  <td class="left" colspan="3">합계 (${salaryRows.length}건)</td>
                  <td class="tnum">${totalServedDays.toLocaleString("ko-KR")}일</td>
                  <td colspan="2"></td>
                  <td class="tnum">${C.formatWon(salarySum)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      </div>
    `;
  }

  /* ---------------- Render: Tab 4 (Savings & Formula) ---------------- */
  function renderSavingsTable(rows, principal, interest) {
    if (!rows.length) {
      return `<div class="empty-state">납입 내역이 없습니다.</div>`;
    }
    const body = rows
      .map(
        (r) => `
          <tr>
            <td class="left tnum">${r.round}회차</td>
            <td class="left tnum">${r.depositDate}</td>
            <td class="tnum">${C.formatWon(r.principal)}</td>
            <td class="tnum">${r.period}</td>
            <td class="tnum"><strong>${C.formatWon(r.interest)}</strong></td>
          </tr>
        `
      )
      .join("");

    return `
      <div class="table-wrap">
        <table class="ledger">
          <thead>
            <tr>
              <th class="left">회차</th>
              <th class="left">납입일</th>
              <th>납입 원금</th>
              <th>이자 적용기간</th>
              <th>예상 이자</th>
            </tr>
          </thead>
          <tbody>${body}</tbody>
          <tfoot>
            <tr>
              <td class="left" colspan="2">합계 (${rows.length}회)</td>
              <td class="tnum">${C.formatWon(principal)}</td>
              <td></td>
              <td class="tnum">${C.formatWon(interest)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    `;
  }

  function renderSavingsTab(data) {
    const {
      sav1Rows,
      sav2Rows,
      principal1,
      principal2,
      interest1,
      interest2,
      salarySum,
      principal,
      interest,
      taxSavings,
      matching,
      spendable,
      finalAsset,
    } = data;

    let inner = "";
    if (state.savingsSubTab === "s1") {
      inner = `
        <div class="card-header">
          <div>
            <h2 class="card-title">적금 1 납입 내역</h2>
            <div class="card-sub">월 ${C.formatWon(state.s1)} · 연 ${state.r1}% · 매월 ${state.d1}일 · ${state.method}</div>
          </div>
          <button type="button" class="btn-outline" id="btnCsvS1">${ICONS.download} CSV 저장</button>
        </div>
        ${renderSavingsTable(sav1Rows, principal1, interest1)}
      `;
    } else if (state.savingsSubTab === "s2") {
      inner = `
        <div class="card-header">
          <div>
            <h2 class="card-title">적금 2 납입 내역</h2>
            <div class="card-sub">월 ${C.formatWon(state.s2)} · 연 ${state.r2}% · 매월 ${state.d2}일 · ${state.method}</div>
          </div>
          <button type="button" class="btn-outline" id="btnCsvS2">${ICONS.download} CSV 저장</button>
        </div>
        ${renderSavingsTable(sav2Rows, principal2, interest2)}
      `;
    } else {
      inner = `
        <div class="card-header">
          <div>
            <h2 class="card-title">최종 전역 자산 산식</h2>
            <div class="card-sub">모든 금액은 1원 단위 절사/정수 기준으로 정밀 계산됩니다.</div>
          </div>
        </div>
        <div class="stack" style="gap:10px;">
          <div class="eq-row">
            <div class="eq-left">
              <strong>누적 봉급</strong>
              <small>월별·계급별 일할계산 합계</small>
            </div>
            <div class="eq-amount tnum">${C.formatWon(salarySum)}</div>
          </div>
          <div class="eq-row">
            <div class="eq-left">
              <strong>적금 원금</strong>
              <small>적금 1 (${C.formatWon(principal1)}) + 적금 2 (${C.formatWon(principal2)})</small>
            </div>
            <div class="eq-amount tnum">${C.formatWon(principal)}</div>
          </div>
          <div class="eq-row">
            <div class="eq-left">
              <strong>적금 단리 이자 (비과세)</strong>
              <small>${state.method} · 이자소득세·농특세 15.4% 면제 (절세 약 ${C.formatWon(taxSavings)})</small>
            </div>
            <div class="eq-amount tnum">+ ${C.formatWon(interest)}</div>
          </div>
          <div class="eq-row">
            <div class="eq-left">
              <strong>정부 매칭지원금 (사회복귀준비금)</strong>
              <small>적금 원금 × ${state.matchingRate}% · 만기 해지 시 지급</small>
            </div>
            <div class="eq-amount tnum">+ ${C.formatWon(matching)}</div>
          </div>
          <div class="eq-row">
            <div class="eq-left">
              <strong>복무 중 사용 가능액</strong>
              <small>누적 봉급 − 적금 원금</small>
            </div>
            <div class="eq-amount tnum">${C.formatWon(spendable)}</div>
          </div>
          <div class="eq-row total">
            <div class="eq-left">
              <strong>최종 예상 전역 자산</strong>
              <small>사용 가능액 + 적금 원금 + 예상 이자 + 매칭지원금</small>
            </div>
            <div class="eq-amount tnum">${C.formatWon(finalAsset)}</div>
          </div>
        </div>
        <div class="info-box">
          <strong>적용 제도 기준 (장병내일준비적금)</strong><br>
          · 월 납입 한도: 개인 통합 최대 55만 원 (1개 은행당 최대 30만 원)<br>
          · 은행 이자: 입금 건별 일할 단리 (입금금액 × 연이율 × 예치일수 ÷ 365, 원 미만 절사)<br>
          · 비과세: 만기 해지 시 이자소득세(14%) + 농어촌특별세(1.4%) 전액 면제<br>
          · 정부 매칭지원금: 2024년 이후 납입분부터 원금의 100% 지원 (기존 연 1% 이자지원금은 폐지·통합됨)<br>
          · 실제 은행 정산액은 영업일 처리·윤년·우대금리 충족 여부에 따라 소폭 차이가 날 수 있으며, 정책 변경 시 설정 탭에서 직접 수정할 수 있습니다.
        </div>
      `;
    }

    return `
      <div class="stack">
        <div class="grid-4">
          <div class="kpi-card">
            <span class="kpi-label">적금 원금 합계</span>
            <strong class="kpi-value tnum">${C.formatWon(principal)}</strong>
            <span class="kpi-sub">1: ${sav1Rows.length}회 · 2: ${sav2Rows.length}회</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">예상 단리 이자</span>
            <strong class="kpi-value tnum">${C.formatWon(interest)}</strong>
            <span class="kpi-sub">${state.method}</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">매칭지원금</span>
            <strong class="kpi-value tnum">${C.formatWon(matching)}</strong>
            <span class="kpi-sub">원금의 ${state.matchingRate}%</span>
          </div>
          <div class="kpi-card accent">
            <span class="kpi-label">만기 총 수령액</span>
            <strong class="kpi-value tnum">${C.formatWon(principal + interest + matching)}</strong>
            <span class="kpi-sub">적금 + 이자 + 지원금</span>
          </div>
        </div>

        <section class="card">
          <div class="subtabs" role="tablist">
            <button type="button" class="subtab ${state.savingsSubTab === "s1" ? "active" : ""}" data-subtab="s1">적금 1</button>
            <button type="button" class="subtab ${state.savingsSubTab === "s2" ? "active" : ""}" data-subtab="s2">적금 2</button>
            <button type="button" class="subtab ${state.savingsSubTab === "formula" ? "active" : ""}" data-subtab="formula">최종 산식</button>
          </div>
          ${inner}
        </section>
      </div>
    `;
  }

  /* ---------------- Main Render & Live Ticker ---------------- */
  function stopTicker() {
    if (tickerId) {
      clearInterval(tickerId);
      tickerId = null;
    }
  }

  function startTicker(salaryRows) {
    stopTicker();
    if (!state.service || state.activeTab !== "home") return;

    tickerId = setInterval(() => {
      const pctEl = document.getElementById("livePct");
      const barEl = document.getElementById("liveBar");
      if (!pctEl || !barEl) return;

      const now = new Date();
      const svc = getActiveService();
      const discharge = state.autoDischarge
        ? C.calcDischargeDate(state.enlistment, svc.months)
        : state.manualDischarge;
      const p = C.calcServiceProgress(state.enlistment, discharge, now);
      const rankHobongEl = document.getElementById("liveRankHobong");
      if (rankHobongEl) rankHobongEl.textContent = getCurrentRankHobong(p);
      const [intP, decP] = p.pct.toFixed(7).split(".");
      pctEl.innerHTML = `${intP}<span class="hero-percent-dec">.${decP}%</span>`;
      barEl.style.width = `${p.pct.toFixed(4)}%`;

      const todayAmtEl = document.getElementById("liveTodayAmt");
      if (todayAmtEl && salaryRows) {
        const te = C.calcTodayEarnings(state.enlistment, discharge, salaryRows, now);
        if (te.status === "serving") {
          todayAmtEl.innerHTML = `${te.earnedSoFar.toLocaleString("ko-KR")}원<small> / ${te.dailyPay.toLocaleString("ko-KR")}원</small>`;
          const tBar = document.getElementById("liveTodayBar");
          if (tBar) tBar.style.width = `${te.dayPct.toFixed(2)}%`;
          const tPct = document.getElementById("liveTodayPct");
          if (tPct) tPct.textContent = `오늘 하루의 ${te.dayPct.toFixed(2)}% 지남 · 실시간 누적 중`;
          const tMonth = document.getElementById("liveTodayMonth");
          if (tMonth) tMonth.textContent = C.formatWon(te.monthEarnedToDate);
        }
      }
    }, 100);
  }

  function render() {
    applyTheme();
    const root = document.getElementById("appRoot");
    if (!root) return;

    // Remove existing mobile bottom nav before re-render
    const oldBottom = document.querySelector(".bottom-nav");
    if (oldBottom) oldBottom.remove();

    if (!state.service || !SERVICES[state.service]) {
      stopTicker();
      root.innerHTML = renderLanding();
      bindLandingEvents();
      return;
    }

    const data = computeAll();
    let tabBody = "";
    if (state.activeTab === "home") tabBody = renderHomeTab(data);
    else if (state.activeTab === "leave") tabBody = renderLeaveTab(data);
    else if (state.activeTab === "settings") tabBody = renderSettingsTab(data);
    else if (state.activeTab === "salary") tabBody = renderSalaryTab(data);
    else tabBody = renderSavingsTab(data);

    root.innerHTML = `
      ${renderHeader(data)}
      <main>${tabBody}</main>
      <footer class="app-footer">
        헌신의 대가 · 복무 및 전역 자금 계산기 (브라우저에 자동 저장되며, 실제 정산액은 은행·국방부 기준에 따라 소폭 차이가 날 수 있습니다)
      </footer>
    `;

    // Append mobile bottom nav outside app-shell overflow for crisp fixed positioning
    const bottomNav = document.createElement("nav");
    bottomNav.className = "bottom-nav";
    bottomNav.setAttribute("aria-label", "하단 메뉴");
    bottomNav.innerHTML = renderTabButtons(true);
    document.body.appendChild(bottomNav);

    bindDashboardEvents(data);
    startTicker(data.salaryRows);
  }

  function bindLandingEvents() {
    document.querySelectorAll("[data-select-service]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-select-service");
        state.service = key;
        state.activeTab = "home";
        saveState();
        render();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });
  }

  function bindDashboardEvents(data) {
    const backBtn = document.getElementById("btnBackLanding");
    if (backBtn) {
      backBtn.addEventListener("click", () => {
        state.service = null;
        saveState();
        render();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    document.querySelectorAll("[data-switch-service]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-switch-service");
        if (state.service === key) return;
        state.service = key;
        saveState();
        render();
        showToast(`${SERVICES[key].name} 테마로 전환했습니다`);
      });
    });

    document.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tab = btn.getAttribute("data-tab");
        if (state.activeTab === tab) return;
        state.activeTab = tab;
        saveState();
        render();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });

    document.querySelectorAll("[data-subtab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.savingsSubTab = btn.getAttribute("data-subtab");
        saveState();
        render();
      });
    });

    // Leave & Workday Calendar events
    document.querySelectorAll("[data-brush]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.leaveBrush = btn.getAttribute("data-brush");
        saveState();
        render();
      });
    });

    const shiftCalMonth = (delta) => {
      const cur = state.calMonth && /^\d{4}-\d{2}$/.test(state.calMonth) ? state.calMonth : C.todayISO().slice(0, 7);
      state.calMonth = C.addMonthsISO(`${cur}-01`, delta).slice(0, 7);
      saveState();
      render();
    };
    const btnPrev = document.getElementById("btnPrevMonth");
    if (btnPrev) btnPrev.addEventListener("click", () => shiftCalMonth(-1));
    const btnNext = document.getElementById("btnNextMonth");
    if (btnNext) btnNext.addEventListener("click", () => shiftCalMonth(1));

    document.querySelectorAll("[data-jump-month]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.calMonth = btn.getAttribute("data-jump-month");
        saveState();
        render();
      });
    });

    const btnClearLeave = document.getElementById("btnClearLeave");
    if (btnClearLeave) {
      btnClearLeave.addEventListener("click", () => {
        state.leavePlan = {};
        saveState();
        render();
        showToast("휴가 계획을 초기화했습니다");
      });
    }

    document.querySelectorAll("[data-bonus-kind]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const kind = btn.getAttribute("data-bonus-kind");
        const delta = Number(btn.getAttribute("data-delta"));
        const used = {
          annual: data.leaveData.usedAnnualTotal,
          overnight: data.leaveData.usedOvernight,
          consolation: data.leaveData.usedConsolation,
          reward: data.leaveData.usedReward,
        }[kind];
        const nextVal = (state.bonusLeave[kind] || 0) + delta;
        if (nextVal < 0) return;
        if (nextVal < used) {
          showToast(`달력에 이미 ${used}일이 지정되어 있어 줄일 수 없습니다`);
          return;
        }
        state.bonusLeave[kind] = nextVal;
        saveState();
        render();
      });
    });

    document.querySelectorAll("[data-cal-date]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const dateStr = btn.getAttribute("data-cal-date");
        const current = state.leavePlan[dateStr];
        const brush = state.leaveBrush || "annual";

        if (brush === "erase" || current === brush) {
          if (current) {
            delete state.leavePlan[dateStr];
            saveState();
            render();
          }
          return;
        }

        // Check quota before assigning
        const ld = data.leaveData;
        if (brush === "annual") {
          if (ld.remAnnualTotal <= 0) {
            showToast("연가 잔여 일수가 없습니다 (+ 버튼으로 추가해 주세요)");
            return;
          }
        } else if (brush === "overnight") {
          if (ld.remOvernight <= 0) {
            showToast("외박 잔여 일수가 없습니다 (+ 버튼으로 추가해 주세요)");
            return;
          }
        } else if (brush === "consolation") {
          if (ld.remConsolation <= 0) {
            showToast(`위로휴가 잔여 일수가 없습니다 (+ 버튼으로 추가해 주세요)`);
            return;
          }
        } else if (brush === "reward") {
          if (ld.remReward <= 0) {
            showToast(`포상휴가 잔여 일수가 없습니다 (+ 버튼으로 추가해 주세요)`);
            return;
          }
        }

        state.leavePlan[dateStr] = brush;
        saveState();
        render();
      });
    });

    // Settings inputs
    const inpProfileName = document.getElementById("inpProfileName");
    if (inpProfileName) {
      inpProfileName.addEventListener("change", (e) => {
        state.profileName = String(e.target.value || "").trim().slice(0, 24);
        saveState();
        render();
      });
    }

    const inpProfilePhoto = document.getElementById("inpProfilePhoto");
    if (inpProfilePhoto) {
      inpProfilePhoto.addEventListener("change", (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        if (!file.type.startsWith("image/")) {
          showToast("이미지 파일을 선택해 주세요");
          e.target.value = "";
          return;
        }
        if (file.size > 8 * 1024 * 1024) {
          showToast("사진은 8MB 이하 파일을 선택해 주세요");
          e.target.value = "";
          return;
        }

        const reader = new FileReader();
        reader.onerror = () => showToast("사진을 읽지 못했습니다");
        reader.onload = () => {
          if (typeof reader.result !== "string") {
            showToast("사진을 읽지 못했습니다");
            return;
          }
          const image = new Image();
          image.onerror = () => showToast("이 사진 형식은 사용할 수 없습니다");
          image.onload = () => {
            const size = 512;
            const cropSize = Math.min(image.naturalWidth, image.naturalHeight);
            const sx = (image.naturalWidth - cropSize) / 2;
            const sy = (image.naturalHeight - cropSize) / 2;
            const canvas = document.createElement("canvas");
            canvas.width = size;
            canvas.height = size;
            const context = canvas.getContext("2d");
            if (!context) {
              showToast("사진을 처리하지 못했습니다");
              return;
            }
            context.drawImage(image, sx, sy, cropSize, cropSize, 0, 0, size, size);
            try {
              state.profilePhoto = canvas.toDataURL("image/jpeg", 0.85);
            } catch {
              showToast("사진을 저장할 수 없습니다");
              return;
            }
            saveState();
            render();
          };
          image.src = reader.result;
        };
        reader.readAsDataURL(file);
      });
    }

    const btnClearProfilePhoto = document.getElementById("btnClearProfilePhoto");
    if (btnClearProfilePhoto) {
      btnClearProfilePhoto.addEventListener("click", () => {
        state.profilePhoto = "";
        saveState();
        render();
      });
    }

    const inpEnlist = document.getElementById("inpEnlist");
    if (inpEnlist) {
      inpEnlist.addEventListener("change", (e) => {
        if (!e.target.value) return;
        state.enlistment = e.target.value;
        if (state.manualDischarge < state.enlistment) {
          state.manualDischarge = C.calcDischargeDate(state.enlistment, data.svc.months);
        }
        saveState();
        render();
      });
    }

    const chkAuto = document.getElementById("chkAutoDischarge");
    if (chkAuto) {
      chkAuto.addEventListener("change", (e) => {
        state.autoDischarge = e.target.checked;
        if (!state.autoDischarge) {
          state.manualDischarge = C.calcDischargeDate(state.enlistment, data.svc.months);
        }
        saveState();
        render();
      });
    }

    const inpDischarge = document.getElementById("inpDischarge");
    if (inpDischarge) {
      inpDischarge.addEventListener("change", (e) => {
        if (!e.target.value) return;
        state.manualDischarge = e.target.value < state.enlistment ? state.enlistment : e.target.value;
        saveState();
        render();
      });
    }

    document.querySelectorAll("[data-daily-unit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.dailyUnit = Number(btn.getAttribute("data-daily-unit"));
        saveState();
        render();
      });
    });

    document.querySelectorAll("[data-salary-rank]").forEach((input) => {
      input.addEventListener("change", (e) => {
        const rank = e.target.getAttribute("data-salary-rank");
        const val = Math.max(0, Math.round(Number(e.target.value) || 0));
        state.salaries[rank] = val;
        saveState();
        render();
      });
    });

    const btnResetSalaries = document.getElementById("btnResetSalaries");
    if (btnResetSalaries) {
      btnResetSalaries.addEventListener("click", () => {
        state.salaries = { ...C.DEFAULT_SALARY };
        saveState();
        render();
        showToast("계급별 월 봉급을 기본값으로 복원했습니다");
      });
    }

    const bindNum = (id, key, min = 0, max = Infinity, isFloat = false) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("change", (e) => {
        let v = isFloat ? parseFloat(e.target.value) : Math.round(Number(e.target.value));
        if (Number.isNaN(v)) v = min;
        v = Math.min(max, Math.max(min, v));
        state[key] = v;
        saveState();
        render();
      });
    };
    bindNum("inpS1", "s1", 0, 300000);
    bindNum("inpR1", "r1", 0, 20, true);
    bindNum("inpD1", "d1", 1, 31);
    bindNum("inpS2", "s2", 0, 300000);
    bindNum("inpR2", "r2", 0, 20, true);
    bindNum("inpD2", "d2", 1, 31);

    document.querySelectorAll("[data-method]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.method = btn.getAttribute("data-method");
        saveState();
        render();
      });
    });

    const inpMatch = document.getElementById("inpMatching");
    if (inpMatch) {
      inpMatch.addEventListener("input", (e) => {
        const badge = document.getElementById("matchingBadge");
        if (badge) badge.textContent = `${e.target.value}%`;
      });
      inpMatch.addEventListener("change", (e) => {
        state.matchingRate = Number(e.target.value);
        saveState();
        render();
      });
    }

    document.querySelectorAll("[data-match-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.matchingRate = Number(btn.getAttribute("data-match-preset"));
        saveState();
        render();
      });
    });

    // CSV exports
    const btnCsvSalary = document.getElementById("btnCsvSalary");
    if (btnCsvSalary) {
      btnCsvSalary.addEventListener("click", () => {
        downloadCSV(
          `봉급내역_${data.svc.short}_${data.enlistment}.csv`,
          ["지급월", "계급", "적용 시작일", "적용 종료일", "월 일수", "복무일수", "월 봉급", "계산 일급", "지급 봉급"],
          data.salaryRows.map((r) => [r.payMonth, r.rank, r.start, r.end, r.dim, r.served, r.monthly, r.daily, r.amount])
        );
      });
    }

    const btnCsvS1 = document.getElementById("btnCsvS1");
    if (btnCsvS1) {
      btnCsvS1.addEventListener("click", () => {
        downloadCSV(
          `적금1내역_${data.svc.short}_${data.enlistment}.csv`,
          ["회차", "납입일", "납입원금", "이자 적용기간", "예상이자"],
          data.sav1Rows.map((r) => [r.round, r.depositDate, r.principal, r.period, r.interest])
        );
      });
    }

    const btnCsvS2 = document.getElementById("btnCsvS2");
    if (btnCsvS2) {
      btnCsvS2.addEventListener("click", () => {
        downloadCSV(
          `적금2내역_${data.svc.short}_${data.enlistment}.csv`,
          ["회차", "납입일", "납입원금", "이자 적용기간", "예상이자"],
          data.sav2Rows.map((r) => [r.round, r.depositDate, r.principal, r.period, r.interest])
        );
      });
    }
  }

  document.addEventListener("DOMContentLoaded", render);
})();
