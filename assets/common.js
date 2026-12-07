/* ==========================================================================
   Market Archive Pro - 共通スクリプト（GAS連携・SVGチャート・ナビ管理）
   ========================================================================== */

// ★GASをデプロイした後に発行される「ウェブアプリのURL」をここに貼ると自動更新が有効になります
const GAS_WEB_APP_URL = "https://script.google.com/macros/s/AKfycbz8VsNnZRowfc9jjNsdwiGAFxs8y_PfvqBLC1zE9MYBvnq7lgdXG-ov8do2YWcXZE_NaQ/exec";

const MarketCommon = {
  // 全ページ共通ナビゲーションの描画（外タップで閉じる業種プルダウン対応）
  renderHeader(activePage) {
    const headerEl = document.getElementById("global-header");
    if (!headerEl) return;

    const unreadCount = this.getChatUnreadCount();
    const unreadBadge = unreadCount > 0 ? `<span class="unread-pill">${unreadCount}</span>` : "";
    const isSectorActive = ["semiconductor", "trading", "bank", "auto"].includes(activePage);

    headerEl.innerHTML = `
      <div class="header-inner">
        <a href="index.html" class="brand">
          <span class="brand-logo">MARKET ARCHIVE</span>
          <span class="brand-title">株式市場・業種別アーカイブ</span>
        </a>
        <nav class="nav-tabs">
          <a href="index.html" class="nav-link ${activePage === 'index' ? 'active' : ''}">🏛️ ポータルトップ</a>

          <div class="nav-dropdown" id="sector-dropdown">
            <button type="button" class="nav-dropdown-btn ${isSectorActive ? 'active' : ''}" id="sector-dropdown-btn">
              🗂️ 業種別アーカイブ ▾
            </button>
            <div class="nav-dropdown-menu">
              <a href="semiconductor.html" class="dropdown-item">
                <span>🔬 半導体・電子部品</span>
              </a>
              <div class="dropdown-item disabled"><span>🌐 総合商社・卸売</span><span style="font-size:0.7rem;">準備中</span></div>
              <div class="dropdown-item disabled"><span>🏦 銀行・金融</span><span style="font-size:0.7rem;">準備中</span></div>
              <div class="dropdown-item disabled"><span>🚗 自動車・輸送機器</span><span style="font-size:0.7rem;">準備中</span></div>
            </div>
          </div>

          <a href="glossary.html" class="nav-link ${activePage === 'glossary' ? 'active' : ''}">📖 株式用語集</a>
          <a href="chat.html" class="nav-link ${activePage === 'chat' ? 'active' : ''}">💬 チャットスペース ${unreadBadge}</a>
        </nav>
      </div>
    `;

    // プルダウン開閉＆画面の他所をタップしたら閉じるイベント（重複登録防止付き）
    const dropdown = document.getElementById("sector-dropdown");
    const btn = document.getElementById("sector-dropdown-btn");
    if (dropdown && btn) {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        dropdown.classList.toggle("open");
      });
    }
    if (!window._maDropdownOutsideBound) {
      window._maDropdownOutsideBound = true;
      document.addEventListener("click", (e) => {
        const dd = document.getElementById("sector-dropdown");
        if (dd && !dd.contains(e.target)) {
          dd.classList.remove("open");
        }
      });
    }
  },

  // 共通フッターの描画
  renderFooter() {
    const footerEl = document.getElementById("global-footer");
    if (!footerEl) return;
    footerEl.innerHTML = `
      <p>※本サイトのデータ・理論株価レンジ・AIコメントは過去推移や公開指標に基づく学習・情報整理目的の参考値であり、特定銘柄の売買を推奨するものではありません。投資判断はご自身の責任で行ってください。</p>
    `;
  },

  // チャット未読数の取得（localStorage連動）
  getChatUnreadCount() {
    try {
      const readIds = JSON.parse(localStorage.getItem("ma_read_threads") || "[]");
      const allThreadIds = JSON.parse(localStorage.getItem("ma_all_thread_ids") || '["t1","t2"]');
      return allThreadIds.filter(id => !readIds.includes(id)).length;
    } catch (e) {
      return 0;
    }
  },

  // GASから最新JSONを取得（未設定時はnullを返し、各ページのデフォルトデータを使用）
  async fetchGasData(type) {
    if (!GAS_WEB_APP_URL) return null;
    try {
      const res = await fetch(`${GAS_WEB_APP_URL}?type=${encodeURIComponent(type)}`);
      if (!res.ok) throw new Error("Network error");
      return await res.json();
    } catch (err) {
      console.warn("GASデータ取得スキップ（ローカルデータを使用）:", err);
      return null;
    }
  },

  // 汎用インタラクティブSVG折れ線チャート描画関数
  drawLineChart(containerId, labels, values, options = {}) {
    const container = document.getElementById(containerId);
    if (!container || !labels.length) return;

    const unit = options.unit || "円";
    const lineColor = options.color || "#10b981";
    const events = options.events || []; // [{ index, label, type }]

    const width = 860;
    const height = 300;
    const pad = { top: 28, right: 30, bottom: 38, left: 72 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const minVal = Math.min(...values) * 0.94;
    const maxVal = Math.max(...values) * 1.05;
    const range = maxVal - minVal || 1;

    const getX = (i) => pad.left + (labels.length === 1 ? plotW / 2 : (i / (labels.length - 1)) * plotW);
    const getY = (v) => pad.top + plotH - ((v - minVal) / range) * plotH;

    // グリッド線（5段階）
    let gridHtml = "";
    for (let i = 0; i <= 4; i++) {
      const val = minVal + (range * i) / 4;
      const y = getY(val);
      gridHtml += `
        <line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}" stroke="#1e293b" stroke-dasharray="4 4" />
        <text x="${pad.left - 10}" y="${y + 4}" fill="#64748b" font-size="11" text-anchor="end">${Math.round(val).toLocaleString()}</text>
      `;
    }

    // X軸ラベル（間引き表示）
    const step = Math.max(1, Math.floor(labels.length / 7));
    let xLabelsHtml = "";
    labels.forEach((lbl, i) => {
      if (i % step === 0 || i === labels.length - 1) {
        xLabelsHtml += `<text x="${getX(i)}" y="${height - 12}" fill="#64748b" font-size="11" text-anchor="middle">${lbl}</text>`;
      }
    });

    // 折れ線パス＆塗りつぶしエリア
    const points = values.map((v, i) => `${getX(i)},${getY(v)}`).join(" ");
    const areaPoints = `${getX(0)},${pad.top + plotH} ${points} ${getX(values.length - 1)},${pad.top + plotH}`;

    // 転換点ピン（①、②…）
    let pinsHtml = "";
    events.forEach((ev, idx) => {
      if (ev.index >= 0 && ev.index < values.length) {
        const cx = getX(ev.index);
        const cy = getY(values[ev.index]);
        const pinColor = ev.type === "low" ? "#f43f5e" : "#06b6d4";
        pinsHtml += `
          <g class="chart-pin" data-event-idx="${idx}" style="cursor:pointer;">
            <circle cx="${cx}" cy="${cy}" r="11" fill="${pinColor}" stroke="#0a0e17" stroke-width="2" />
            <text x="${cx}" y="${cy + 4}" fill="#0a0e17" font-size="11" font-weight="800" text-anchor="middle">${idx + 1}</text>
          </g>
        `;
      }
    });

    // ホバー検知用の透明ポイント
    let hoverDotsHtml = "";
    values.forEach((v, i) => {
      const cx = getX(i);
      const cy = getY(v);
      hoverDotsHtml += `
        <circle class="hover-target" cx="${cx}" cy="${cy}" r="6" fill="transparent"
          data-label="${labels[i]}" data-val="${v.toLocaleString()}${unit}" />
      `;
    });

    container.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" style="width:100%; height:auto; display:block;">
        <defs>
          <linearGradient id="grad-${containerId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${lineColor}" stop-opacity="0.28" />
            <stop offset="100%" stop-color="${lineColor}" stop-opacity="0.0" />
          </linearGradient>
        </defs>
        ${gridHtml}
        ${xLabelsHtml}
        <polygon points="${areaPoints}" fill="url(#grad-${containerId})" />
        <polyline fill="none" stroke="${lineColor}" stroke-width="2.5" points="${points}" />
        ${pinsHtml}
        ${hoverDotsHtml}
      </svg>
      <div class="chart-tooltip" id="tooltip-${containerId}"></div>
    `;

    // ツールチップイベント登録
    const tooltip = document.getElementById(`tooltip-${containerId}`);
    container.querySelectorAll(".hover-target").forEach((dot) => {
      dot.addEventListener("mouseenter", (e) => {
        const lbl = e.target.getAttribute("data-label");
        const val = e.target.getAttribute("data-val");
        tooltip.innerHTML = `<strong>${lbl}</strong><br><span style="color:${lineColor}; font-weight:700;">${val}</span>`;
        tooltip.style.display = "block";
      });
      dot.addEventListener("mousemove", (e) => {
        const rect = container.getBoundingClientRect();
        tooltip.style.left = `${Math.min(rect.width - 140, e.clientX - rect.left + 12)}px`;
        tooltip.style.top = `${Math.max(10, e.clientY - rect.top - 42)}px`;
      });
      dot.addEventListener("mouseleave", () => {
        tooltip.style.display = "none";
      });
    });
  }
};
