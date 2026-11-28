const API_URL = "https://script.google.com/macros/s/AKfycby9Q9OeoHV7uS7pOIdxiNGg5U4zXMrR0Cr4Wgi-H0HV8hO_q12h2oZU0GfwiZSC6gSrXA/exec";

const CACHE_KEY = "kegiatan_cache_v10";
const DEFAULT_PROGRAM = "PMASS";

const PROGRAM_INFO = {
  PMASS: { title: "PMASS", subtitle: "Pertanian Modern Agriculture Advance Agriculture", description: "Pendekatan terpadu untuk perakitan dan pengelolaan tanaman pangan." },
  RMPIK: { title: "RMPIK", subtitle: "Klinik Modernisasi Pertanian", description: "Pendampingan dan penerapan teknologi pertanian modern." },
  KMP: { title: "KMP", subtitle: "Kolaborasi Modernisasi Ketahanan", description: "Sinergi lintas sektor untuk mempercepat adopsi inovasi pertanian." },
  PROBEN: { title: "Produksi Benih", subtitle: "Pusat Produksi Benih Tanaman Pangan", description: "Penyediaan dan pengelolaan produksi benih tanaman pangan." },
};

const ICON_MAP = {
  "Persiapan Tanam": "icon/Persiapan Tanam.svg", "Persemaian": "icon/Persemaian.svg",
  "Tanam": "icon/Tanam.svg", "Pemupukan": "icon/Pemupukan.svg",
  "Perawatan": "icon/Perawatan.svg", "Panen": "icon/Panen.svg",
};

let DATA = {};
let PROBEN_DATA = [];
let STATS = {};
let loadingPromise = null;
let activeProbenPeriod = null;
const state = { view: "dashboard", program: null, kom: 0, loc: 0, stage: 0 };

async function loadData() {
  try {
    const res = await fetch(API_URL);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const json = await res.json();
    if (!json.ok) throw new Error("Data tidak valid");
    const payload = { rows: json.rows || [], probenRows: json.probenRows || [], stats: json.stats || [] };
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(payload)); } catch (e) { }
    return payload;
  } catch (err) {
    const cached = readCache();
    if (cached) return cached;
    throw err;
  }
}

function readCache() {
  try {
    const saved = localStorage.getItem(CACHE_KEY);
    if (saved) {
      const p = JSON.parse(saved);
      if (p) return { rows: p.rows || [], probenRows: p.probenRows || [], stats: p.stats || [] };
    }
  } catch (e) { }
  return null;
}

function normalize(rows) {
  const out = {}, stageMap = {};
  for (const r of rows) {
    if (!r) continue;
    const program = r.program ? String(r.program).trim().toUpperCase() : DEFAULT_PROGRAM;
    const kom = r.komoditas ? String(r.komoditas).trim() : "";
    const loc = r.lokasi ? String(r.lokasi).trim() : "";
    const nomor = r.nomor != null ? String(r.nomor).trim() : "";
    const sub = r.sub ? String(r.sub).trim() : "";
    if (!program || !kom || !loc) continue;
    out[program] = out[program] || {}; out[program][kom] = out[program][kom] || {}; out[program][kom][loc] = out[program][kom][loc] || [];
    const key = `${program}|${kom}|${loc}`;
    if (nomor) {
      let stage = out[program][kom][loc].find(s => String(s.nomor) === nomor);
      if (!stage) { stage = { nomor, nama: r.nama, subs: [] }; out[program][kom][loc].push(stage); }
      stageMap[key] = stage;
    }
    if (sub && stageMap[key]) stageMap[key].subs.push({ nama: sub, desk: r.deskripsi, imgs: driveIds(r.gambar) });
  }
  return out;
}

function normalizeStats(list) {
  const out = {};
  for (const s of list) {
    if (!s) continue;
    const p = s.program ? String(s.program).trim().toUpperCase() : DEFAULT_PROGRAM;
    const k = s.komoditas ? String(s.komoditas).trim() : "";
    const l = s.lokasi ? String(s.lokasi).trim() : "";
    if (!p || !k || !l) continue;
    out[p] = out[p] || {}; out[p][k] = out[p][k] || {};
    out[p][k][l] = {
      progress: clamp(s.progress), progressAnggaran: clamp(s.progressAnggaran), progressTarget: clamp(s.progressTarget),
      pagu: Math.max(0, Number(s.pagu) || 0), realisasi: Math.max(0, Number(s.realisasi) || 0),
      target: Math.max(0, Number(s.target) || 0), realisasiTarget: Math.max(0, Number(s.realisasiTarget) || 0),
      satuan: s.satuan ? String(s.satuan).trim() : "",
    };
  }
  return out;
}

const clamp = (n) => Math.max(0, Math.min(100, Number(n) || 0));
const driveIds = (text) => { const re = /(?:\/d\/|[?&]id=)([\w-]{10,})/g; const ids = []; let m; while ((m = re.exec(String(text || "")))) ids.push(m[1]); return [...new Set(ids)]; };
const thumb = (id, w) => `https://drive.google.com/thumbnail?id=${id}&sz=w${w}`;
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const nice = (s) => String(s).trim().replace(/^\w/, c => c.toUpperCase());
const pad2 = (n) => String(n).padStart(2, "0");
const arrowSVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M17 7H9M17 7v8" /></svg>`;

// Format Rupiah: Mengalikan Rp.000 menjadi Rupiah penuh jika nilainya kecil
const formatRupiah = (n) => {
  const val = Math.max(0, Number(n) || 0);
  const realVal = val < 1000000 && val > 0 ? val * 1000 : val;
  return "Rp " + realVal.toLocaleString("id-ID");
};
const formatAmount = (n, satuan) => { const v = Math.max(0, Number(n) || 0).toLocaleString("id-ID", { maximumFractionDigits: 2 }); return satuan ? `${v} ${satuan}` : v; };

const progData = () => (state.program ? DATA[state.program] || {} : {});
const koms = () => Object.keys(progData()).filter(k => Object.keys(progData()[k] || {}).length > 0);
const locs = () => { const k = koms()[state.kom]; return k ? Object.keys(progData()[k] || {}) : []; };
const stages = () => { const k = koms()[state.kom], l = locs()[state.loc]; return (k && l) ? (progData()[k][l] || []) : []; };

function buildKoms() {
  const box = $("komTabs"); box.replaceChildren();
  koms().forEach((name, i) => { const b = el("button"); b.type = "button"; b.role = "tab"; b.textContent = name; b.onclick = () => selectKom(i); box.appendChild(b); });
  syncKoms();
}
function syncKoms() { [...$("komTabs").children].forEach((b, i) => { b.setAttribute("aria-selected", i === state.kom); b.tabIndex = i === state.kom ? 0 : -1; }); }
function buildLocs() {
  const box = $("locTabs"); box.replaceChildren();
  locs().forEach((name, i) => { const b = el("button"); b.type = "button"; b.role = "tab"; b.innerHTML = `<span>${nice(name)}</span><span class="arrow">${arrowSVG}</span>`; b.onclick = () => selectLoc(i); box.appendChild(b); });
  syncLocs();
}
function syncLocs() { [...$("locTabs").children].forEach((b, i) => { b.setAttribute("aria-selected", i === state.loc); b.tabIndex = i === state.loc ? 0 : -1; }); }
function buildRail() {
  const box = $("rail"); box.replaceChildren();
  stages().forEach((s, i) => {
    const b = el("button"); b.type = "button"; b.id = `stage-tab-${i}`; b.role = "tab";
    let iconHtml = ""; const iconKey = Object.keys(ICON_MAP).find(k => k.toLowerCase() === s.nama.toLowerCase());
    if (iconKey) iconHtml = `<img src="${ICON_MAP[iconKey]}" class="stage-icon" alt="">`;
    b.innerHTML = `<span class="label"><span class="n">${pad2(s.nomor)}</span><span class="t">${s.nama} ${iconHtml}</span></span><span class="arrow">${arrowSVG}</span>`;
    b.onclick = () => selectStage(i); box.appendChild(b);
  });
  syncRail(true);
}
function syncRail(scroll = true) {
  const box = $("rail");
  [...box.children].forEach((b, i) => { const on = i === state.stage; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; if (on && scroll) b.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" }); });
  const active = box.children[state.stage]; if (active) $("stage").setAttribute("aria-labelledby", active.id);
}
function renderStage() {
  const list = stages(); const s = list[state.stage];
  const ul = $("subs"); ul.replaceChildren();
  if (!s) { $("stageCount").textContent = ""; $("emptyMsg").hidden = false; return; }
  $("stageCount").textContent = `Tahap ${pad2(state.stage + 1)} / ${pad2(list.length)}`;
  ul.hidden = !s.subs.length; $("emptyMsg").hidden = s.subs.length > 0;
  s.subs.forEach((sub, i) => ul.appendChild(subItem(sub, i)));
}
function buildStats() {
  const wrap = $("stats"); if (!state.program || state.program === "PROBEN") { wrap.hidden = true; return; }
  const k = koms()[state.kom], l = locs()[state.loc];
  const s = (k && l) ? (STATS[state.program]?.[k]?.[l]) : null;
  if (!s) { wrap.hidden = true; return; }
  wrap.hidden = false;
  $("progFill").style.width = clamp(s.progress) + "%"; $("progVal").textContent = clamp(s.progress) + "%";
  $("budgetFill").style.width = clamp(s.progressAnggaran) + "%"; $("budgetPct").textContent = clamp(s.progressAnggaran) + "%";
  $("targetFill").style.width = clamp(s.progressTarget) + "%"; $("targetPct").textContent = clamp(s.progressTarget) + "%";
  $("paguVal").textContent = formatRupiah(s.pagu); $("realisasiVal").textContent = formatRupiah(s.realisasi);
  $("targetVal").textContent = formatAmount(s.target, s.satuan); $("realisasiTargetVal").textContent = formatAmount(s.realisasiTarget, s.satuan);
}
function subItem(sub, i) {
  const li = el("li"); li.style.setProperty("--i", i);
  const btn = el("button", "sub__btn"); btn.type = "button"; btn.setAttribute("aria-expanded", "false");
  btn.innerHTML = `<span class="sub__num">${pad2(i + 1)}</span><span class="sub__name">${sub.nama}</span>${sub.imgs.length ? `<span class="sub__badge">${sub.imgs.length}</span>` : ''}<span class="sub__plus"></span>`;
  const panel = el("div", "sub__panel"); const inner = el("div", "sub__inner");
  inner.appendChild(el("p", "sub__desc", sub.desk || "Deskripsi belum tersedia."));
  if (sub.imgs.length) inner.appendChild(buildGallery(sub));
  panel.appendChild(inner);
  btn.onclick = () => {
    const wasOpen = btn.getAttribute("aria-expanded") === "true";
    $("subs").querySelectorAll(".sub__btn").forEach(b => { b.setAttribute("aria-expanded", "false"); b.parentElement.classList.remove("is-open"); });
    btn.setAttribute("aria-expanded", String(!wasOpen)); li.classList.toggle("is-open", !wasOpen);
  };
  li.append(btn, panel); return li;
}
function buildGallery(sub) {
  const wrap = el("div", "gallery");
  sub.imgs.forEach((id, idx) => {
    const b = el("button", "gallery__item"); b.type = "button";
    const img = el("img"); img.src = thumb(id, 600); img.loading = "lazy";
    img.onload = () => { img.classList.add("is-loaded"); b.classList.add("is-loaded"); };
    b.onclick = () => openLightbox(id, sub.nama, sub.imgs, idx);
    b.appendChild(img); wrap.appendChild(b);
  });
  return wrap;
}
function selectKom(i) { if (i === state.kom) return; state.kom = i; state.loc = 0; state.stage = 0; syncKoms(); buildLocs(); buildRail(); renderStage(); buildStats(); }
function selectLoc(i) { if (i === state.loc) return; state.loc = i; state.stage = 0; syncLocs(); buildRail(); renderStage(); buildStats(); }
function selectStage(i) { if (i === state.stage) return; state.stage = i; syncRail(); renderStage(); buildStats(); }

// --- PROBEN TAMPILAN BARU ---
function renderProbenTable(periode) {
  if (!periode) {
    const periods = [...new Set(PROBEN_DATA.map(d => d.periode))];
    activeProbenPeriod = periods[0] || "Data";
  } else {
    activeProbenPeriod = periode;
  }

  let container = $('probenContainer');
  if (!container) {
    container = el('div', 'proben-wrap'); container.id = 'probenContainer';
    $('kegiatan').appendChild(container);
  }
  container.replaceChildren();

  const currentData = PROBEN_DATA.filter(d => d.periode === activeProbenPeriod);
  let totalPagu = 0, totalRealAnggaran = 0, sumFisikPct = 0, sumAnggaranPct = 0, count = currentData.length;

  currentData.forEach(row => {
    const paguVal = row.pagu < 1000000 && row.pagu > 0 ? row.pagu * 1000 : row.pagu;
    const angVal = row.realAnggaran < 1000000 && row.realAnggaran > 0 ? row.realAnggaran * 1000 : row.realAnggaran;

    totalPagu += paguVal;
    totalRealAnggaran += angVal;
    sumFisikPct += parseFloat(row.realFisikPct) || 0;
    sumAnggaranPct += parseFloat(row.realAnggaranPct) || 0;
  });

  const avgFisik = count ? (sumFisikPct / count).toFixed(2) : 0;
  const avgAnggaran = count ? (sumAnggaranPct / count).toFixed(2) : 0;

  const summaryWrap = el('div', 'proben-summary');
  summaryWrap.innerHTML = `
    <div class="proben-card">
      <p class="nav-label">Total Pagu (Periode Ini)</p>
      <p class="stats__amount">${formatRupiah(totalPagu)}</p>
    </div>
    <div class="proben-card">
      <p class="nav-label">Total Realisasi Anggaran</p>
      <p class="stats__amount">${formatRupiah(totalRealAnggaran)}</p>
    </div>
    <div class="proben-card">
      <p class="nav-label">Rata-rata Fisik</p>
      <div class="progress" style="margin-top: 0.5rem;">
        <div class="progress__bar"><span class="progress__fill" style="width: ${avgFisik}%"></span></div>
        <span class="progress__val">${avgFisik}%</span>
      </div>
    </div>
    <div class="proben-card">
      <p class="nav-label">Rata-rata Anggaran</p>
      <div class="progress" style="margin-top: 0.5rem;">
        <div class="progress__bar"><span class="progress__fill progress__fill--anggaran" style="width: ${avgAnggaran}%"></span></div>
        <span class="progress__val">${avgAnggaran}%</span>
      </div>
    </div>
  `;
  container.appendChild(summaryWrap);

  const periods = [...new Set(PROBEN_DATA.map(d => d.periode))];
  if (periods.length > 1) {
    const periodWrap = el('div', 'proben-periods');
    periods.forEach(p => {
      const btn = el('button', p === activeProbenPeriod ? 'is-active' : '', p);
      btn.onclick = () => renderProbenTable(p);
      periodWrap.appendChild(btn);
    });
    container.appendChild(periodWrap);
  }

  const tableWrap = el('div', 'proben-table-wrap');
  let html = `
    <table class="proben-table">
      <thead>
        <tr>
          <th rowspan="2">Satker</th>
          <th rowspan="2">Komoditas</th>
          <th colspan="2">Target</th>
          <th rowspan="2">Anggaran (Pagu)</th>
          <th rowspan="2">Realisasi Fisik</th>
          <th rowspan="2">Realisasi Anggaran</th>
          <th rowspan="2">Detail & Evaluasi</th>
        </tr>
        <tr><th>Jumlah</th><th>Luas</th></tr>
      </thead>
      <tbody>
  `;

  currentData.forEach(row => {
    const fisikPct = parseFloat(row.realFisikPct) || 0;
    const angPct = parseFloat(row.realAnggaranPct) || 0;

    const fisikColor = fisikPct >= 80 ? 'var(--g-600)' : (fisikPct >= 50 ? 'var(--g-500)' : '#eab308');
    const angColor = angPct >= 80 ? 'var(--g-600)' : (angPct >= 50 ? 'var(--g-500)' : '#eab308');

    const hasDetail = row.masalah || row.tindakLanjut || row.evaluasi || row.keterangan;
    const detailHtml = hasDetail ? `
      <details class="proben-details">
        <summary>Lihat Detail</summary>
        <div class="proben-detail-content">
          ${row.masalah ? `<p><strong>Masalah:</strong><br>${row.masalah}</p>` : ''}
          ${row.tindakLanjut ? `<p><strong>Tindak Lanjut:</strong><br>${row.tindakLanjut}</p>` : ''}
          ${row.evaluasi ? `<p><strong>Evaluasi:</strong><br>${row.evaluasi}</p>` : ''}
          ${row.keterangan ? `<p><strong>Keterangan:</strong><br>${row.keterangan}</p>` : ''}
        </div>
      </details>
    ` : '-';

    const tLuas = row.targetLuas ? row.targetLuas : '-';
    const rLuas = row.realLuas ? row.realLuas : '';

    html += `
      <tr>
        <td><span class="proben-satker">${row.satker}</span></td>
        <td><strong>${row.komoditas}</strong></td>
        <td>${row.jmlTarget ? row.jmlTarget.toLocaleString('id-ID') : '-'} ${row.satuan || ''}</td>
        <td>${tLuas}</td>
        <td>${formatRupiah(row.pagu)}</td>
        <td>
          <div class="proben-realisasi">
            <span>${rLuas ? `Luas: ${rLuas}` : ''}</span>
            <div class="progress" style="margin-top: 0.3rem; margin-bottom: 0.3rem;">
              <div class="progress__bar"><span class="progress__fill" style="width: ${fisikPct}%; background: ${fisikColor};"></span></div>
              <span class="progress__val" style="font-size: 0.9rem;">${fisikPct}%</span>
            </div>
          </div>
        </td>
        <td>
          <div class="proben-realisasi">
            <span>${formatRupiah(row.realAnggaran)}</span>
            <div class="progress" style="margin-top: 0.3rem; margin-bottom: 0.3rem;">
              <div class="progress__bar"><span class="progress__fill" style="width: ${angPct}%; background: ${angColor};"></span></div>
              <span class="progress__val" style="font-size: 0.9rem;">${angPct}%</span>
            </div>
          </div>
        </td>
        <td>${detailHtml}</td>
      </tr>
    `;
  });
  html += `</tbody></table>`;
  tableWrap.innerHTML = html;
  container.appendChild(tableWrap);
}

function openProgram(program, push = true) {
  state.program = program; state.view = "program"; state.kom = 0; state.loc = 0; state.stage = 0;
  $("view-dashboard").hidden = true; $("view-program").hidden = false;

  // Sembunyikan AI Lab saat masuk ke Program
  const aiLab = document.getElementById("ai-lab");
  if (aiLab) aiLab.style.display = "none";

  const info = PROGRAM_INFO[program] || { title: program, subtitle: "", description: "" };
  $("programKicker").textContent = info.subtitle; $("programTitle").textContent = info.title; $("programDesc").textContent = info.description;
  window.scrollTo(0, 0);
  if (push) try { history.pushState({ program }, "", "#" + program.toLowerCase()); } catch (e) { }

  ensureData().then(ok => {
    if (!ok || state.program !== program) return;
    if (program === "PROBEN") {
      document.querySelector('.section-topline h2').textContent = "Monitoring Produksi Benih";
      document.querySelectorAll('.nav-group').forEach(el => el.hidden = true);
      $('stats').hidden = true; $('stage').hidden = true;
      renderProbenTable();
    } else {
      document.querySelector('.section-topline h2').textContent = "Kegiatan per lokasi";
      document.querySelectorAll('.nav-group').forEach(el => el.hidden = false);
      $('stage').hidden = false;
      const c = $('probenContainer'); if (c) c.hidden = true;
      buildKoms(); buildLocs(); buildRail(); renderStage(); buildStats();
    }
  });
}

function closeProgram(push = true, scrollTo = "programs") {
  state.view = "dashboard"; state.program = null; state.kom = 0; state.loc = 0; state.stage = 0;
  $("view-dashboard").hidden = false; $("view-program").hidden = true;
  if (push) try { history.pushState({}, "", window.location.pathname + window.location.search); } catch (e) { }
  if (scrollTo) setTimeout(() => document.getElementById(scrollTo)?.scrollIntoView({ behavior: "smooth" }), 60);
  else window.scrollTo({ top: 0, behavior: "smooth" });
}

// --- PERBAIKAN FUNGSI NAVIGASI ---
function navigateTo(sectionId) {
  if (state.view === "program") {
    closeProgram(true, sectionId);
  } else {
    // 1. Tampilkan section AI Lab jika dipanggil
    if (sectionId === "ai-lab") {
      const aiLab = document.getElementById("ai-lab");
      if (aiLab) aiLab.style.display = "block";
    }

    // 2. Scroll ke section tujuan
    document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function restoreFromHash() {
  const h = (window.location.hash || "").replace("#", "").toUpperCase();
  if (["PMASS", "RMPIK", "KMP", "PROBEN"].includes(h)) {
    openProgram(h, false);
  } else if (h === "AI-LAB") {
    navigateTo("ai-lab");
  }
}

// --- LIGHTBOX, NAVIGATION & UTILS ---
const lb = $("lightbox"), lbImg = $("lbImg"), lbTitle = $("lbTitle"), lbCounter = $("lbCounter"), lbPrev = $("lbPrev"), lbNext = $("lbNext"), lbError = $("lbError");
let lbState = { imgs: [], idx: 0, alt: "" }, lastFocus = null;
function openLightbox(id, alt, imgs = [], idx = 0) { lastFocus = document.activeElement; lbState = { imgs: imgs.length ? imgs : [id], idx, alt }; renderLightbox(); lb.showModal(); }
function renderLightbox() {
  const { imgs, idx, alt } = lbState; const id = imgs[idx];
  lb.classList.add("is-loading"); lbImg.classList.remove("is-loaded"); lbError.hidden = true;
  lbImg.onload = () => { lbImg.classList.add("is-loaded"); lb.classList.remove("is-loading"); };
  lbImg.onerror = () => { lb.classList.remove("is-loading"); lbError.hidden = false; };
  lbImg.src = thumb(id, 2000); lbTitle.textContent = alt; lbCounter.textContent = `${pad2(idx + 1)} / ${pad2(imgs.length)}`;
  lbPrev.hidden = lbNext.hidden = imgs.length <= 1; lbPrev.disabled = idx === 0; lbNext.disabled = idx === imgs.length - 1;
}
function lightboxStep(dir) { const n = lbState.idx + dir; if (n < 0 || n >= lbState.imgs.length) return; lbState.idx = n; renderLightbox(); }
function closeLightbox() { if (!lb.open) return; lb.close(); if (lastFocus) lastFocus.focus(); }
$("lbClose").onclick = closeLightbox; lbPrev.onclick = () => lightboxStep(-1); lbNext.onclick = () => lightboxStep(1);
lb.onclick = e => { if (e.target === lb) closeLightbox(); }; lb.oncancel = e => { e.preventDefault(); closeLightbox(); };
document.onkeydown = e => { if (lb.open && e.key === "ArrowLeft") lightboxStep(-1); if (lb.open && e.key === "ArrowRight") lightboxStep(1); };

const toTop = $("toTop"), siteHeader = $("top");
function updateScrollUI() { if (toTop) toTop.classList.toggle("is-visible", (window.scrollY || document.documentElement.scrollTop) > 480); if (siteHeader) siteHeader.classList.toggle("is-stuck", (window.scrollY || document.documentElement.scrollTop) > 8); }
window.onscroll = updateScrollUI; window.onresize = updateScrollUI;
toTop.onclick = () => window.scrollTo({ top: 0, behavior: "smooth" });
document.querySelectorAll('[data-nav]').forEach(a => a.onclick = e => { e.preventDefault(); navigateTo(a.dataset.nav); });
document.querySelectorAll(".brand").forEach(a => a.onclick = e => { e.preventDefault(); if (state.view === "program") closeProgram(); else window.scrollTo({ top: 0, behavior: "smooth" }); });
document.querySelectorAll(".program-card").forEach(card => card.onclick = () => openProgram(card.dataset.program));
$("backBtn").onclick = () => closeProgram(true, "programs");
window.onpopstate = () => { const h = (window.location.hash || "").replace("#", "").toUpperCase(); if (["PMASS", "RMPIK", "KMP", "PROBEN"].includes(h)) openProgram(h, false); else if (state.view === "program") closeProgram(false); };
if ($("year")) $("year").textContent = new Date().getFullYear();

function setState(cls, text) {
  const main = $("kegiatan"); if (!main) return;
  main.classList.remove("is-loading", "is-error"); if (cls) main.classList.add(cls);
  if ($("status")?.querySelector(".status__text")) $("status").querySelector(".status__text").textContent = text || "";
  if ($("retryBtn")) $("retryBtn").hidden = cls !== "is-error";
}
function ensureData() {
  if (Object.keys(DATA).length > 0 || PROBEN_DATA.length > 0) return Promise.resolve(true);
  if (loadingPromise) return loadingPromise;
  loadingPromise = (async () => {
    setState("is-loading", "Memuat data…");
    try {
      const payload = await loadData();
      DATA = normalize(payload.rows); PROBEN_DATA = payload.probenRows; STATS = normalizeStats(payload.stats);
      if (!Object.keys(DATA).length && !PROBEN_DATA.length) { setState("is-error", "Belum ada data."); loadingPromise = null; return false; }
      setState(""); return true;
    } catch (err) { setState("is-error", "Gagal memuat data."); loadingPromise = null; return false; }
  })();
  return loadingPromise;
}
$("retryBtn").onclick = () => { loadingPromise = null; ensureData().then(ok => { if (ok && state.view === "program") openProgram(state.program, false); }); };
ensureData().then(ok => { if (ok) restoreFromHash(); updateScrollUI(); }); ``