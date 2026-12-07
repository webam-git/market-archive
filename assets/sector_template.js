/* ==========================================================================
   Market Archive Pro - 業種別ページ共通描画エンジン（assets/sector_template.js）
   ※この1ファイルを修正すれば、全業種ページのUI・計算ロジックが一斉に更新されます。
   ========================================================================== */

const SectorPageEngine = {
  config: null,
  companies: [],
  selectedCompany: null,
  currentTier: "ALL",
  currentChartMode: "yearly",
  cacheKey: "",

  init(config, companies) {
    this.config = config;
    this.companies = companies;
    this.selectedCompany = companies[0];
    this.cacheKey = `ma_sector_cache_${config.sectorId}_v1`;

    MarketCommon.renderHeader(config.sectorId);
    MarketCommon.renderFooter();

    // 注目ポイント3箇条＆サプライチェーンバーの初期構築
    this.renderSectorGuide();
    this.renderSupplyChainNodes();

    // キャッシュがあれば即時反映してチラつき防止
    const cached = localStorage.getItem(this.cacheKey);
    if (cached) {
      try {
        this.mergeStockRows(JSON.parse(cached));
      } catch (e) {}
    }

    this.renderCompanySelector();
    this.renderCompanyDetail();

    // GASから最新株価を非同期取得（GAS未対応セクターでもローカルデータで正常動作）
    this.syncFromGas();

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.closeMiniGlossary();
    });
  },

  async syncFromGas() {
    const gasData = await MarketCommon.fetchGasData(this.config.sectorId);
    const rows = Array.isArray(gasData) ? gasData : (gasData && Array.isArray(gasData.companies) ? gasData.companies : []);
    if (rows.length > 0) {
      localStorage.setItem(this.cacheKey, JSON.stringify(rows));
      this.mergeStockRows(rows);
      this.renderCompanySelector();
      this.renderCompanyDetail();
    }
  },

  mergeStockRows(rows) {
    if (!Array.isArray(rows) || rows.length === 0) return;
    let latestUpdatedAt = "";
    rows.forEach(item => {
      const target = this.companies.find(c => c.code === String(item.code).trim());
      if (target) {
        if (item.currentPrice) target.currentPrice = Number(item.currentPrice);
        if (item.per !== undefined && item.per !== "") target.per = Number(item.per);
        if (item.updatedAt) latestUpdatedAt = item.updatedAt;
      }
    });
    if (latestUpdatedAt) {
      const lbl = document.getElementById("d-price-label");
      if (lbl) lbl.textContent = `現在株価 (${latestUpdatedAt})`;
    }
  },

  renderSectorGuide() {
    const titleEl = document.getElementById("guide-title");
    const bodyEl = document.getElementById("sector-guide-body");
    if (!titleEl || !bodyEl || !this.config.guidePoints) return;

    titleEl.textContent = `💡 ${this.config.sectorName}セクターを見る3つの注目ポイント`;
    const colors = ["var(--accent-emerald)", "var(--accent-cyan)", "var(--accent-amber)"];
    bodyEl.innerHTML = this.config.guidePoints.map((pt, idx) => `
      <div class="guide-point-item">
        <strong style="color:${colors[idx % 3]};">${pt.title}</strong><br>
        ${pt.desc}
      </div>
    `).join("");
  },

  toggleSectorGuide() {
    const body = document.getElementById("sector-guide-body");
    const btn = document.getElementById("guide-toggle-btn");
    const isOpen = body.classList.toggle("open");
    btn.textContent = isOpen ? "閉じる ▴" : "開く ▾";
  },

  renderSupplyChainNodes() {
    const captionEl = document.getElementById("sc-caption");
    const barEl = document.getElementById("d-supply-chain");
    if (!barEl || !this.config.supplyChain) return;

    if (captionEl && this.config.supplyChainCaption) {
      captionEl.textContent = this.config.supplyChainCaption;
    }
    barEl.innerHTML = this.config.supplyChain.map(node => `
      <div class="sc-node" data-step="${node.id}">
        <strong>${node.title}</strong>${node.sub}
      </div>
    `).join("");
  },

  updateSupplyChainHighlight(company) {
    const step = company.step || "";
    document.querySelectorAll("#d-supply-chain .sc-node").forEach(node => {
      node.classList.toggle("active-step", node.getAttribute("data-step") === step);
    });
  },

  toggleChartZoom() {
    const box = document.getElementById("company-chart");
    const btn = document.getElementById("btn-chart-zoom");
    const isExpanded = box.classList.toggle("expanded");
    btn.classList.toggle("active", isExpanded);
    btn.textContent = isExpanded ? "🔎 通常サイズに戻す" : "🔍 拡大して横スクロール";
  },

  linkifyGlossaryTerms(text) {
    if (!text) return "";
    const dict = this.config.inlineGlossary || {};
    let html = text;
    const keys = Object.keys(dict).sort((a, b) => b.length - a.length);
    keys.forEach(term => {
      const regex = new RegExp(`(${term})`, "g");
      html = html.replace(regex, `<span class="glossary-inline-term" onclick="SectorPageEngine.openMiniGlossary('${term}')">$1</span>`);
    });
    return html;
  },

  openMiniGlossary(term) {
    const dict = this.config.inlineGlossary || {};
    const desc = dict[term];
    if (!desc) return;
    document.getElementById("mg-title").textContent = term;
    document.getElementById("mg-desc").textContent = desc;
    document.getElementById("mini-glossary-modal").classList.add("open");
  },

  closeMiniGlossary() {
    document.getElementById("mini-glossary-modal").classList.remove("open");
  },

  getPerRankText(company) {
    if (!company.per || company.per <= 0) return "PER順位: 対象外";
    const valid = this.companies
      .filter(c => c.per && c.per > 0)
      .sort((a, b) => a.per - b.per);
    const rank = valid.findIndex(c => c.code === company.code) + 1;
    return rank > 0 ? `セクターPER割安 ${rank}位 / ${valid.length}社` : "PER順位: -";
  },

  filterTier(tier, btn) {
    this.currentTier = tier;
    btn.parentElement.querySelectorAll(".btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    this.renderCompanySelector();
  },

  selectCompany(code) {
    const found = this.companies.find(c => c.code === code);
    if (!found) return;
    this.selectedCompany = found;
    this.renderCompanySelector();
    this.renderCompanyDetail();
  },

  renderCompanySelector() {
    const grid = document.getElementById("company-grid");
    const list = this.companies.filter(c => this.currentTier === "ALL" || c.tier === this.currentTier);
    grid.innerHTML = list.map(c => `
      <button class="company-chip ${c.code === this.selectedCompany.code ? 'selected' : ''}" onclick="SectorPageEngine.selectCompany('${c.code}')">
        <div>
          <div style="font-size:0.74rem; color:var(--text-muted); margin-bottom:0.15rem;">
            <span>${c.code}</span> ・ <span>${c.tier}</span> ・ <span>${c.category}</span>
          </div>
          <div style="font-weight:700; font-size:0.94rem;">${c.name}</div>
        </div>
        <div style="text-align:right; flex-shrink:0;">
          <div style="font-size:0.94rem; color:var(--accent-emerald); font-weight:800;">${c.currentPrice.toLocaleString()}円</div>
          <div style="font-size:0.7rem; color:var(--text-muted);">PER: ${c.per ? c.per + "倍" : "対象外"}</div>
        </div>
      </button>
    `).join("");
  },

  renderTheoryGauge(company) {
    const gaugeWrap = document.getElementById("d-theory-gauge");
    const grid = document.getElementById("d-theory-grid");
    const judgeEl = document.getElementById("d-theory-judge");
    const lotSimEl = document.getElementById("d-lot-sim");

    const lotYen = (company.currentPrice * 100).toLocaleString();
    const lowMult = this.config.lowPer || 10;
    const fairMult = this.config.fairPer || 14;
    const highMult = this.config.standardPer || 18;

    if (!company.per || company.per <= 0) {
      judgeEl.textContent = "赤字決算のためPER基準は算出対象外";
      judgeEl.className = "badge badge-amber";
      lotSimEl.innerHTML = `100株購入目安: <strong>${lotYen}円</strong>`;
      gaugeWrap.innerHTML = "";
      grid.innerHTML = `
        <div class="theory-step" style="grid-column: 1 / -1; text-align:left; padding:0.6rem 0.75rem;">
          <span style="font-size:0.82rem; color:var(--text-secondary);">※現在業績が赤字・構造改革フェーズのため、利益倍率（PER）による理論株価は算出していません。</span>
        </div>
      `;
      return;
    }

    const eps = company.currentPrice / company.per;
    const lowTarget = Math.round(eps * lowMult);
    const fairTarget = Math.round(eps * fairMult);
    const highTarget = Math.round(eps * highMult);

    const diffPct = (((fairTarget - company.currentPrice) / company.currentPrice) * 100).toFixed(1);
    const diffSign = Number(diffPct) >= 0 ? `+${diffPct}%` : `${diffPct}%`;
    lotSimEl.innerHTML = `100株購入目安: <strong>${lotYen}円</strong>（標準理論値まで <strong style="color:${Number(diffPct) >= 0 ? 'var(--accent-emerald)' : 'var(--accent-amber)'};">${diffSign}</strong>）`;

    let markerColor = "#10b981";
    if (company.currentPrice < fairTarget) {
      judgeEl.textContent = "標準PER基準より割安圏";
      judgeEl.className = "badge badge-emerald";
      markerColor = "#10b981";
    } else if (company.currentPrice <= highTarget) {
      judgeEl.textContent = "成長期待レンジ内";
      judgeEl.className = "badge badge-cyan";
      markerColor = "#06b6d4";
    } else {
      judgeEl.textContent = "期待先行（やや割高圏）";
      judgeEl.className = "badge badge-rose";
      markerColor = "#f43f5e";
    }

    const minScale = eps * (lowMult * 0.65);
    const maxScale = eps * (highMult * 1.3);
    const rawPct = ((company.currentPrice - minScale) / (maxScale - minScale)) * 100;
    const clampedPct = Math.max(12, Math.min(88, rawPct));

    gaugeWrap.innerHTML = `
      <div class="theory-gauge-container">
        <div class="theory-track">
          <div class="theory-tick-line" style="left:25%;" title="PER ${lowMult}倍"></div>
          <div class="theory-tick-line" style="left:50%;" title="PER ${fairMult}倍"></div>
          <div class="theory-tick-line" style="left:75%;" title="PER ${highMult}倍"></div>
          <div class="theory-now-marker" style="left:${clampedPct}%; border-color:${markerColor};">
            <div class="theory-now-bubble">現在: ${company.currentPrice.toLocaleString()}円 (PER ${company.per}倍)</div>
          </div>
        </div>
      </div>
    `;

    grid.innerHTML = `
      <div class="theory-step">
        <div class="theory-step-label">保守メド (PER ${lowMult}倍)</div>
        <div class="theory-step-val">${lowTarget.toLocaleString()}円</div>
      </div>
      <div class="theory-step">
        <div class="theory-step-label">標準適正 (PER ${fairMult}倍)</div>
        <div class="theory-step-val" style="color:var(--accent-cyan);">${fairTarget.toLocaleString()}円</div>
      </div>
      <div class="theory-step">
        <div class="theory-step-label">成長メド (PER ${highMult}倍)</div>
        <div class="theory-step-val" style="color:var(--accent-emerald);">${highTarget.toLocaleString()}円</div>
      </div>
    `;
  },

  switchChartMode(mode) {
    this.currentChartMode = mode;
    ["yearly", "monthly", "daily"].forEach(m => {
      document.getElementById(`mode-${m}`).classList.toggle("active", m === mode);
    });

    const c = this.selectedCompany;
    if (mode === "yearly") {
      MarketCommon.drawLineChart("company-chart", c.yearly.labels, c.yearly.values, {
        unit: "円",
        color: "#10b981",
        events: c.yearly.events
      });
    } else if (mode === "monthly") {
      MarketCommon.drawLineChart("company-chart", c.monthly.labels, c.monthly.values, {
        unit: "円",
        color: "#06b6d4"
      });
    } else if (mode === "daily") {
      MarketCommon.drawLineChart("company-chart", c.daily.dates, c.daily.values, {
        unit: "円",
        color: "#f59e0b"
      });
    }
  },

  applyCustomDateRange() {
    const start = document.getElementById("filter-start").value;
    const end = document.getElementById("filter-end").value;
    const dates = this.selectedCompany.daily.dates;
    const values = this.selectedCompany.daily.values;

    const filteredLabels = [];
    const filteredValues = [];
    dates.forEach((d, i) => {
      if ((!start || d >= start) && (!end || d <= end)) {
        filteredLabels.push(d);
        filteredValues.push(values[i]);
      }
    });

    if (filteredLabels.length === 0) {
      alert("指定した期間の日次データがありません。日付範囲を広げてください。");
      return;
    }

    ["yearly", "monthly", "daily"].forEach(m => document.getElementById(`mode-${m}`).classList.remove("active"));
    MarketCommon.drawLineChart("company-chart", filteredLabels, filteredValues, {
      unit: "円",
      color: "#f59e0b"
    });
  },

  renderCompanyDetail() {
    const c = this.selectedCompany;
    document.getElementById("d-code").textContent = c.code;
    document.getElementById("d-category").textContent = c.category;

    const fiscalEl = document.getElementById("d-fiscal");
    if (c.fiscalMonth) {
      fiscalEl.textContent = `${c.fiscalMonth}決算`;
      fiscalEl.style.display = "inline-block";
    } else {
      fiscalEl.style.display = "none";
    }

    document.getElementById("d-per-rank").textContent = this.getPerRankText(c);
    document.getElementById("d-name").textContent = c.name;
    document.getElementById("d-summary").innerHTML = this.linkifyGlossaryTerms(c.summary);
    document.getElementById("d-price").textContent = `${c.currentPrice.toLocaleString()}円`;

    this.updateSupplyChainHighlight(c);
    this.renderTheoryGauge(c);
    this.switchChartMode(this.currentChartMode);

    const evContainer = document.getElementById("d-events");
    const events = (c.yearly && c.yearly.events) ? c.yearly.events : [];
    evContainer.innerHTML = events.map((ev, i) => {
      const bg = ev.type === "low" ? "var(--accent-rose)" : "var(--accent-cyan)";
      const yearLabel = c.yearly.labels[ev.index] || "";
      return `
        <div class="event-row">
          <div class="event-num" style="background:${bg};">${i + 1}</div>
          <div>
            <div style="font-size:0.8rem; color:var(--text-muted);">${yearLabel}年ごろ</div>
            <div style="font-weight:700; font-size:0.95rem; margin-bottom:0.2rem;">${ev.title}</div>
            <div style="font-size:0.85rem; color:var(--text-secondary);">${this.linkifyGlossaryTerms(ev.news)}</div>
          </div>
        </div>
      `;
    }).join("");
  }
};
