/* ==========================================================================
   헌신의 대가 · High-Precision Financial & Service Calculator (BigInt Exact)
   Exact parity with Python app.py (Decimal + dateutil.relativedelta)
   ========================================================================== */
(function (global) {
  "use strict";

  const RANKS = ["이병", "일병", "상병", "병장"];
  const DEFAULT_SALARY = {
    "이병": 750000,
    "일병": 900000,
    "상병": 1200000,
    "병장": 1500000,
  };

  const MS_PER_DAY = 86400000;

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function parseDateISO(str) {
    const [y, m, d] = str.split("-").map(Number);
    return { y, m, d };
  }

  function toISO(y, m, d) {
    return `${y}-${pad2(m)}-${pad2(d)}`;
  }

  function toUTC(str) {
    const { y, m, d } = parseDateISO(str);
    return Date.UTC(y, m - 1, d);
  }

  function fromUTC(ms) {
    const dt = new Date(ms);
    return toISO(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }

  function daysInMonth(y, m) {
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
  }

  /** Equivalent to dateutil.relativedelta(months=delta) */
  function addMonthsISO(str, delta) {
    const { y, m, d } = parseDateISO(str);
    const total = y * 12 + (m - 1) + delta;
    const ny = Math.floor(total / 12);
    const nm = (total % 12) + 1;
    const dim = daysInMonth(ny, nm);
    return toISO(ny, nm, Math.min(d, dim));
  }

  function addDaysISO(str, days) {
    return fromUTC(toUTC(str) + days * MS_PER_DAY);
  }

  function diffDaysISO(startStr, endStr) {
    return Math.round((toUTC(endStr) - toUTC(startStr)) / MS_PER_DAY);
  }

  function formatDotDate(str) {
    const { y, m, d } = parseDateISO(str);
    return `${y}.${pad2(m)}.${pad2(d)}`;
  }

  function todayISO() {
    const now = new Date();
    return toISO(now.getFullYear(), now.getMonth() + 1, now.getDate());
  }

  function formatWon(value) {
    const n = typeof value === "bigint" ? Number(value) : Math.round(Number(value));
    return `${n.toLocaleString("ko-KR")}원`;
  }

  /**
   * Convert decimal percentage string/number (e.g. "5.25") into exact BigInt scaled numerator
   * returns { num: BigInt, scale: BigInt } where actual value == num / scale
   */
  function parseRateExact(rate) {
    const clean = String(rate ?? 0).trim();
    if (!clean || Number.isNaN(Number(clean))) return { num: 0n, scale: 1n };
    if (!clean.includes(".")) {
      return { num: BigInt(clean), scale: 1n };
    }
    const [intPart, fracPart] = clean.split(".");
    const frac = fracPart.replace(/[^0-9]/g, "");
    const scale = 10n ** BigInt(frac.length);
    const sign = intPart.startsWith("-") ? -1n : 1n;
    const absInt = intPart.replace(/[^0-9]/g, "") || "0";
    return { num: sign * (BigInt(absInt) * scale + BigInt(frac || "0")), scale };
  }

  /** Equivalent to app.py: calc_discharge_date */
  function calcDischargeDate(enlistmentStr, months) {
    return addDaysISO(addMonthsISO(enlistmentStr, months), -1);
  }

  /** Equivalent to app.py: rank_periods */
  function rankPeriods(enlistmentStr, dischargeStr) {
    const enlistment = parseDateISO(enlistmentStr);
    const firstFullMonth = toISO(enlistment.y, enlistment.m, 1);
    const partialMonthOffset = enlistment.d === 1 ? 0 : 1;
    const bounds = [
      enlistmentStr,
      addMonthsISO(firstFullMonth, 2 + partialMonthOffset),
      addMonthsISO(firstFullMonth, 8 + partialMonthOffset),
      addMonthsISO(firstFullMonth, 14 + partialMonthOffset),
      addDaysISO(dischargeStr, 1),
    ];
    const result = [];
    for (let i = 0; i < RANKS.length; i++) {
      const start = bounds[i];
      const nextMinusOne = addDaysISO(bounds[i + 1], -1);
      const end = nextMinusOne < dischargeStr ? nextMinusOne : dischargeStr;
      if (start <= end) {
        result.push({
          rank: RANKS[i],
          index: i,
          start,
          end,
          days: diffDaysISO(start, end) + 1,
        });
      }
    }
    return result;
  }

  /** Exact integer truncation equivalent to: (monthly / dim) floored to unit */
  function calcDailyTruncated(monthly, dim, unit) {
    const m = BigInt(Math.round(Number(monthly)));
    const d = BigInt(dim);
    const u = BigInt(unit);
    return (m / (d * u)) * u;
  }

  /** Equivalent to app.py: salary_ledger */
  function salaryLedger(enlistmentStr, dischargeStr, salaries, dailyUnit) {
    const rows = [];
    if (enlistmentStr > dischargeStr) return rows;

    const periods = rankPeriods(enlistmentStr, dischargeStr);
    const e = parseDateISO(enlistmentStr);
    let cy = e.y;
    let cm = e.m;
    const dischargeUTC = toUTC(dischargeStr);

    while (Date.UTC(cy, cm - 1, 1) <= dischargeUTC) {
      const dim = daysInMonth(cy, cm);
      const monthStart = toISO(cy, cm, 1);
      const monthEnd = toISO(cy, cm, dim);
      const serviceStart = monthStart > enlistmentStr ? monthStart : enlistmentStr;
      const serviceEnd = monthEnd < dischargeStr ? monthEnd : dischargeStr;

      for (const p of periods) {
        const start = serviceStart > p.start ? serviceStart : p.start;
        const end = serviceEnd < p.end ? serviceEnd : p.end;
        if (start > end) continue;

        const served = diffDaysISO(start, end) + 1;
        const monthly = BigInt(Math.round(Number(salaries[p.rank] ?? 0)));
        const daily = calcDailyTruncated(monthly, dim, dailyUnit);
        const amount = served === dim ? monthly : daily * BigInt(served);

        rows.push({
          payMonth: `${cy}-${pad2(cm)}`,
          rank: p.rank,
          rankIndex: p.index,
          start,
          end,
          dim,
          served,
          monthly: Number(monthly),
          daily: Number(daily),
          amount: Number(amount),
        });
      }

      cm += 1;
      if (cm > 12) {
        cm = 1;
        cy += 1;
      }
    }
    return rows;
  }

  /** Equivalent to app.py: deposit_dates */
  function depositDates(startStr, maturityStr, paymentDay) {
    const result = [];
    if (startStr > maturityStr) return result;
    const s = parseDateISO(startStr);
    let cy = s.y;
    let cm = s.m;
    const maturityUTC = toUTC(maturityStr);

    while (Date.UTC(cy, cm - 1, 1) <= maturityUTC) {
      const dim = daysInMonth(cy, cm);
      const current = toISO(cy, cm, Math.min(Math.max(1, Number(paymentDay) || 1), dim));
      if (current >= startStr && current <= maturityStr) {
        result.push(current);
      }
      cm += 1;
      if (cm > 12) {
        cm = 1;
        cy += 1;
      }
    }
    return result;
  }

  /** Equivalent to app.py: savings_ledger */
  function savingsLedger(startStr, maturityStr, payment, annualRate, paymentDay, method) {
    const rows = [];
    const principal = BigInt(Math.max(0, Math.round(Number(payment) || 0)));
    const { num: rateNum, scale: rateScale } = parseRateExact(annualRate);
    const mat = parseDateISO(maturityStr);
    const dates = depositDates(startStr, maturityStr, paymentDay);

    dates.forEach((deposit, idx) => {
      let interest = 0n;
      let period = "";
      if (method === "실제 예치일수 ÷ 365") {
        const days = Math.max(0, diffDaysISO(deposit, maturityStr));
        interest = (principal * rateNum * BigInt(days)) / (100n * rateScale * 365n);
        period = `${days}일`;
      } else {
        const dep = parseDateISO(deposit);
        const months = Math.max(0, (mat.y - dep.y) * 12 + (mat.m - dep.m));
        interest = (principal * rateNum * BigInt(months)) / (100n * rateScale * 12n);
        period = `${months}개월`;
      }
      rows.push({
        round: idx + 1,
        depositDate: deposit,
        principal: Number(principal),
        period,
        interest: Number(interest),
      });
    });

    return rows;
  }

  function sumField(rows, field) {
    return rows.reduce((acc, r) => acc + BigInt(r[field] || 0), 0n);
  }

  /** Exact matching fund truncated to 1 won */
  function calcMatchingFund(principalBigInt, matchingRate) {
    const r = BigInt(Math.max(0, Math.round(Number(matchingRate) || 0)));
    return (principalBigInt * r) / 100n;
  }

  /** Tax savings from 비과세 혜택 (이자소득세 14% + 농어촌특별세 1.4% = 15.4%) */
  function calcTaxSavings(interestBigInt) {
    return (interestBigInt * 154n) / 1000n;
  }

  /** Live Goondori-style service progress (local wall clock between 00:00 enlist and 23:59:59 discharge) */
  function calcServiceProgress(enlistmentStr, dischargeStr, nowDate) {
    const now = nowDate || new Date();
    const e = parseDateISO(enlistmentStr);
    const d = parseDateISO(dischargeStr);
    const startMs = new Date(e.y, e.m - 1, e.d, 0, 0, 0, 0).getTime();
    const endMs = new Date(d.y, d.m - 1, d.d, 23, 59, 59, 999).getTime();
    const totalMs = Math.max(1, endMs - startMs);
    const elapsedMs = Math.min(Math.max(0, now.getTime() - startMs), totalMs);
    const pct = (elapsedMs / totalMs) * 100;

    const today = toISO(now.getFullYear(), now.getMonth() + 1, now.getDate());
    const totalDays = Math.max(1, diffDaysISO(enlistmentStr, dischargeStr) + 1);

    let elapsedDays = diffDaysISO(enlistmentStr, today) + 1;
    elapsedDays = Math.min(Math.max(0, elapsedDays), totalDays);
    const remainingDays = Math.max(0, totalDays - elapsedDays);
    const dday = diffDaysISO(today, dischargeStr);

    const periods = rankPeriods(enlistmentStr, dischargeStr);
    let currentRankIdx = 0;
    if (today < enlistmentStr) {
      currentRankIdx = -1; // 입영 전
    } else if (today > dischargeStr) {
      currentRankIdx = 4; // 전역 완료
    } else {
      const found = periods.find((p) => today >= p.start && today <= p.end);
      currentRankIdx = found ? found.index : 0;
    }

    let nextPromotion = null;
    if (currentRankIdx >= 0 && currentRankIdx < periods.length - 1) {
      const next = periods[currentRankIdx + 1];
      nextPromotion = {
        rank: next.rank,
        date: next.start,
        daysLeft: Math.max(0, diffDaysISO(today, next.start)),
      };
    }

    return {
      pct,
      totalDays,
      elapsedDays,
      remainingDays,
      dday,
      today,
      periods,
      currentRankIdx,
      nextPromotion,
    };
  }

  /**
   * Calculate "오늘 얼마 벌었지?" exact earnings using current rank & month's truncated daily rate.
   * Returns both full day pay and live elapsed amount for today (00:00:00 ~ 23:59:59 local time).
   */
  function calcTodayEarnings(enlistmentStr, dischargeStr, salaryRows, nowDate) {
    const now = nowDate || new Date();
    const today = toISO(now.getFullYear(), now.getMonth() + 1, now.getDate());
    const secondsElapsed =
      now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds() + now.getMilliseconds() / 1000;
    const dayFraction = Math.min(1, Math.max(0, secondsElapsed / 86400));

    if (today < enlistmentStr) {
      const firstRow = salaryRows[0] || null;
      return {
        status: "before",
        today,
        rank: firstRow ? firstRow.rank : "이병",
        dailyPay: firstRow ? firstRow.daily : 0,
        earnedSoFar: 0,
        earnedExact: 0,
        hourlyPay: firstRow ? Math.round(firstRow.daily / 24) : 0,
        dayPct: 0,
        monthEarnedToDate: 0,
        totalEarnedToDate: 0,
      };
    }

    if (today > dischargeStr) {
      const total = Number(sumField(salaryRows, "amount"));
      return {
        status: "after",
        today,
        rank: "전역",
        dailyPay: 0,
        earnedSoFar: 0,
        earnedExact: 0,
        hourlyPay: 0,
        dayPct: 100,
        monthEarnedToDate: 0,
        totalEarnedToDate: total,
      };
    }

    const activeRow =
      salaryRows.find((r) => today >= r.start && today <= r.end) || salaryRows[salaryRows.length - 1];
    const dailyPay = activeRow ? activeRow.daily : 0;
    const earnedExact = dailyPay * dayFraction;
    const earnedSoFar = Math.floor(earnedExact);
    const hourlyPay = Math.round(dailyPay / 24);

    // Cumulative earned from enlistment through yesterday + today so far
    let earnedThroughYesterday = 0;
    let monthEarnedThroughYesterday = 0;
    const currentMonthKey = today.slice(0, 7);

    for (const r of salaryRows) {
      if (r.end < today) {
        earnedThroughYesterday += r.amount;
        if (r.payMonth === currentMonthKey) monthEarnedThroughYesterday += r.amount;
      } else if (r.start < today && today <= r.end) {
        const daysBeforeToday = diffDaysISO(r.start, today);
        const partial = daysBeforeToday * r.daily;
        earnedThroughYesterday += partial;
        if (r.payMonth === currentMonthKey) monthEarnedThroughYesterday += partial;
      }
    }

    return {
      status: "serving",
      today,
      rank: activeRow ? activeRow.rank : "이병",
      rankIndex: activeRow ? activeRow.rankIndex : 0,
      dim: activeRow ? activeRow.dim : 30,
      dailyPay,
      earnedSoFar,
      earnedExact,
      hourlyPay,
      dayPct: dayFraction * 100,
      monthEarnedToDate: monthEarnedThroughYesterday + earnedSoFar,
      totalEarnedToDate: earnedThroughYesterday + earnedSoFar,
    };
  }

  /**
   * Official South Korean statutory public holidays & substitute holidays (2025~2028)
   * Includes 2026-06-03 local election and reinstated Constitution Day (07-17) from 2026.
   */
  const KR_HOLIDAYS = {
    // 2025
    "2025-01-01": "신정",
    "2025-01-27": "임시공휴일",
    "2025-01-28": "설날연휴",
    "2025-01-29": "설날",
    "2025-01-30": "설날연휴",
    "2025-03-01": "삼일절",
    "2025-03-03": "대체공휴일",
    "2025-05-05": "어린이날·부처님",
    "2025-05-06": "대체공휴일",
    "2025-06-03": "대통령선거",
    "2025-06-06": "현충일",
    "2025-08-15": "광복절",
    "2025-10-03": "개천절",
    "2025-10-05": "추석연휴",
    "2025-10-06": "추석",
    "2025-10-07": "추석연휴",
    "2025-10-08": "대체공휴일",
    "2025-10-09": "한글날",
    "2025-12-25": "성탄절",
    // 2026
    "2026-01-01": "신정",
    "2026-02-16": "설날연휴",
    "2026-02-17": "설날",
    "2026-02-18": "설날연휴",
    "2026-03-01": "삼일절",
    "2026-03-02": "대체공휴일",
    "2026-05-05": "어린이날",
    "2026-05-24": "부처님오신날",
    "2026-05-25": "대체공휴일",
    "2026-06-03": "지방선거",
    "2026-06-06": "현충일",
    "2026-07-17": "제헌절",
    "2026-08-15": "광복절",
    "2026-08-17": "대체공휴일",
    "2026-09-24": "추석연휴",
    "2026-09-25": "추석",
    "2026-09-26": "추석연휴",
    "2026-10-03": "개천절",
    "2026-10-05": "대체공휴일",
    "2026-10-09": "한글날",
    "2026-12-25": "성탄절",
    // 2027
    "2027-01-01": "신정",
    "2027-02-06": "설날연휴",
    "2027-02-07": "설날",
    "2027-02-08": "설날연휴",
    "2027-02-09": "대체공휴일",
    "2027-03-01": "삼일절",
    "2027-05-05": "어린이날",
    "2027-05-13": "부처님오신날",
    "2027-06-06": "현충일",
    "2027-07-17": "제헌절",
    "2027-08-15": "광복절",
    "2027-08-16": "대체공휴일",
    "2027-09-14": "추석연휴",
    "2027-09-15": "추석",
    "2027-09-16": "추석연휴",
    "2027-10-03": "개천절",
    "2027-10-04": "대체공휴일",
    "2027-10-09": "한글날",
    "2027-10-11": "대체공휴일",
    "2027-12-25": "성탄절",
    "2027-12-27": "대체공휴일",
    // 2028
    "2028-01-01": "신정",
    "2028-01-26": "설날연휴",
    "2028-01-27": "설날",
    "2028-01-28": "설날연휴",
    "2028-03-01": "삼일절",
    "2028-05-02": "부처님오신날",
    "2028-05-05": "어린이날",
    "2028-06-06": "현충일",
    "2028-07-17": "제헌절",
    "2028-08-15": "광복절",
    "2028-10-02": "추석연휴",
    "2028-10-03": "추석·개천절",
    "2028-10-04": "추석연휴",
    "2028-10-05": "대체공휴일",
    "2028-10-09": "한글날",
    "2028-12-25": "성탄절",
  };

  const FIXED_SOLAR_HOLIDAYS = {
    "01-01": "신정",
    "03-01": "삼일절",
    "05-05": "어린이날",
    "06-06": "현충일",
    "07-17": "제헌절",
    "08-15": "광복절",
    "10-03": "개천절",
    "10-09": "한글날",
    "12-25": "성탄절",
  };

  function getHolidayName(dateStr) {
    if (KR_HOLIDAYS[dateStr]) return KR_HOLIDAYS[dateStr];
    const year = Number(dateStr.slice(0, 4));
    if (year < 2025 || year > 2028) {
      const mmdd = dateStr.slice(5);
      if (FIXED_SOLAR_HOLIDAYS[mmdd]) return FIXED_SOLAR_HOLIDAYS[mmdd];
    }
    return null;
  }

  /** Day of week in UTC (0 = Sun, 6 = Sat) */
  function getDayOfWeekISO(dateStr) {
    return new Date(toUTC(dateStr)).getUTCDay();
  }

  function isOffDay(dateStr) {
    const dow = getDayOfWeekISO(dateStr);
    return dow === 0 || dow === 6 || Boolean(getHolidayName(dateStr));
  }

  /**
   * Compute full leave usage, remaining quotas, and exact remaining actual workdays.
   * Equation guaranteed: remainingDays == remainingOffDays + remainingWeekdayLeave + remainingWorkdays
   */
  function calcLeaveAndWorkdays(enlistmentStr, dischargeStr, leavePlan, leaveAllowance, nowDate) {
    const periods = rankPeriods(enlistmentStr, dischargeStr);
    const plan = leavePlan || {};
    const annualMax = Math.max(0, Number(leaveAllowance?.annual) || 0);
    const overnightMax = Math.max(0, Number(leaveAllowance?.overnight) || 0);
    const consoleMax = Math.max(0, Number(leaveAllowance?.consolation) || 0);
    const rewardMax = Math.max(0, Number(leaveAllowance?.reward) || 0);

    const now = nowDate || new Date();
    const today = toISO(now.getFullYear(), now.getMonth() + 1, now.getDate());

    let usedAnnualTotal = 0;
    let usedOvernight = 0;
    let usedConsolation = 0;
    let usedReward = 0;
    let overlapOffDays = 0;

    // Count planned leave inside service period
    for (const [dStr, type] of Object.entries(plan)) {
      if (dStr < enlistmentStr || dStr > dischargeStr) continue;
      if (type === "annual") {
        usedAnnualTotal += 1;
      } else if (type === "overnight") {
        usedOvernight += 1;
      } else if (type === "consolation") {
        usedConsolation += 1;
      } else if (type === "reward") {
        usedReward += 1;
      } else {
        continue;
      }
      if (isOffDay(dStr)) overlapOffDays += 1;
    }

    const totalUsedLeave = usedAnnualTotal + usedOvernight + usedConsolation + usedReward;

    // Exact day-by-day remaining breakdown (from max(enlistment, today+1) through discharge)
    const remainStart = today < enlistmentStr ? enlistmentStr : addDaysISO(today, 1);
    let remainingDays = 0;
    let remainingOffDays = 0;
    let remainingWeekdayLeave = 0;
    let remainingWorkdays = 0;

    if (remainStart <= dischargeStr) {
      let cur = remainStart;
      while (cur <= dischargeStr) {
        remainingDays += 1;
        if (isOffDay(cur)) {
          remainingOffDays += 1;
        } else if (plan[cur]) {
          remainingWeekdayLeave += 1;
        } else {
          remainingWorkdays += 1;
        }
        cur = addDaysISO(cur, 1);
      }
    }

    // Total service workday stats (full service period)
    let totalWorkdays = 0;
    let totalOffDays = 0;
    let totalWeekdayLeave = 0;
    if (enlistmentStr <= dischargeStr) {
      let cur = enlistmentStr;
      while (cur <= dischargeStr) {
        if (isOffDay(cur)) {
          totalOffDays += 1;
        } else if (plan[cur]) {
          totalWeekdayLeave += 1;
        } else {
          totalWorkdays += 1;
        }
        cur = addDaysISO(cur, 1);
      }
    }

    return {
      periods,
      today,
      usedAnnualTotal,
      annualMax,
      remAnnualTotal: annualMax - usedAnnualTotal,
      overnightMax,
      usedOvernight,
      remOvernight: overnightMax - usedOvernight,
      consoleMax,
      usedConsolation,
      remConsolation: consoleMax - usedConsolation,
      rewardMax,
      usedReward,
      remReward: rewardMax - usedReward,
      totalUsedLeave,
      overlapOffDays,
      remainingDays,
      remainingOffDays,
      remainingWeekdayLeave,
      remainingWorkdays,
      totalOffDays,
      totalWeekdayLeave,
      totalWorkdays,
    };
  }

  /** Aggregate monthly salary totals for clean SVG bar chart */
  function aggregateMonthlySalary(ledgerRows) {
    const map = new Map();
    for (const r of ledgerRows) {
      const prev = map.get(r.payMonth) || { payMonth: r.payMonth, amount: 0, rankIndex: r.rankIndex, rank: r.rank };
      prev.amount += r.amount;
      if (r.rankIndex >= prev.rankIndex) {
        prev.rankIndex = r.rankIndex;
        prev.rank = r.rank;
      }
      map.set(r.payMonth, prev);
    }
    return Array.from(map.values());
  }

  global.HunsinCalc = {
    RANKS,
    DEFAULT_SALARY,
    daysInMonth,
    getHolidayName,
    getDayOfWeekISO,
    isOffDay,
    calcLeaveAndWorkdays,
    addMonthsISO,
    addDaysISO,
    diffDaysISO,
    formatDotDate,
    todayISO,
    formatWon,
    calcDischargeDate,
    rankPeriods,
    salaryLedger,
    depositDates,
    savingsLedger,
    sumField,
    calcMatchingFund,
    calcTaxSavings,
    calcServiceProgress,
    calcTodayEarnings,
    aggregateMonthlySalary,
  };
})(window);
