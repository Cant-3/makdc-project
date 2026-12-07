// ================================================================
// MAK DC INVESTMENT — CEO LIVE REPORT (v2)
// ================================================================
// Pakia BAADA ya ceo.js (na ceo-activity-feed.js).
// Inabadilisha loadLiveReport() na printLiveReport(). Hesabu zote
// zinafanyika kwenye server (/api/reports/live); hapa tunachora tu.
// ================================================================
(function () {
    'use strict';

    const TONES = {
        primary: 'var(--primary, #0288D1)', green: 'var(--green, #16a34a)',
        red: 'var(--red, #dc2626)', gold: 'var(--gold, #f59e0b)'
    };
    let charts = [];
    let lastData = null;

    const h = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const $ = id => document.getElementById(id);
    const money = v => 'TSh ' + Math.round(Number(v) || 0).toLocaleString('en-US');
    const compact = v => {
        const n = Math.abs(v);
        const s = n >= 1e9 ? (v / 1e9).toFixed(1) + 'B' : n >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (v / 1e3).toFixed(0) + 'K' : String(v);
        return s;
    };

    // ---------- kipindi (saa za mtumiaji, si UTC) ----------
    function getRange() {
        const period = $('liveReportPeriod').value;
        const now = new Date();
        const sod = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
        const eod = d => { const x = new Date(d); x.setHours(23, 59, 59, 999); return x; };
        let start = sod(now), end = eod(now);

        if (period === 'this-week') {
            const day = now.getDay() || 7;
            start = sod(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (day - 1)));
        } else if (period === 'this-month') {
            start = new Date(now.getFullYear(), now.getMonth(), 1);
        } else if (period === 'last-month') {
            start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            end = eod(new Date(now.getFullYear(), now.getMonth(), 0));
        } else if (period === 'this-quarter') {
            start = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1);
        } else if (period === 'this-year') {
            start = new Date(now.getFullYear(), 0, 1);
        } else if (period === 'custom') {
            const f = $('liveDateFrom').value, t = $('liveDateTo').value;
            if (!f || !t) { if (window.showToast) showToast('Please select both start and end dates.', 'warning'); return null; }
            start = new Date(f + 'T00:00:00');   // saa za hapa, si UTC
            end = new Date(t + 'T23:59:59.999');
        }
        return { start, end };
    }

    // ---------- kuonyesha ----------
    function fmtValue(v, format) {
        if (format === 'money') return money(v);
        if (format === 'percent') return (Number(v) || 0) + '%';
        return Math.round(Number(v) || 0).toLocaleString('en-US');
    }

    function renderKpis(kpis) {
        $('liveReportKPIGrid').innerHTML = (kpis || []).map(k => {
            const color = TONES[k.tone] || TONES.primary;
            let delta = '';
            if (k.delta !== null && k.delta !== undefined) {
                const good = k.invertDelta ? k.delta <= 0 : k.delta >= 0;
                delta = `<span style="font-size:11px;font-weight:800;color:${good ? '#16a34a' : '#dc2626'};margin-left:6px;">${k.delta >= 0 ? '▲' : '▼'} ${Math.abs(k.delta)}%</span>`;
            }
            return `
            <div class="stat-card" style="border-left:4px solid ${color};">
                <div class="stat-icon">${h(k.icon)}</div>
                <div class="stat-number" style="color:${color};">${h(fmtValue(k.value, k.format))}${delta}</div>
                <div class="stat-label">${h(k.label)}</div>
                ${k.sub ? `<div style="font-size:11px;color:#64748b;margin-top:4px;">${h(k.sub)}</div>` : ''}
            </div>`;
        }).join('') || '<div style="grid-column:1/-1;text-align:center;padding:30px;color:#94a3b8;background:white;border-radius:12px;">No data</div>';
    }

    function renderNarrative(lines, checks) {
        const body = (lines || []).map(s => `<p style="margin:0 0 8px;">${h(s)}</p>`).join('') ||
            '<p style="margin:0;">No activity recorded for this period.</p>';
        $('liveReportNarrative').innerHTML = body;
        $('liveReportNarrativeWrap').style.display = 'block';

        let box = $('liveReportChecks');
        if (!box) {
            box = document.createElement('div');
            box.id = 'liveReportChecks';
            $('liveReportNarrativeWrap').after(box);
        }
        box.innerHTML = (checks && checks.length)
            ? `<div style="background:#fffbeb;border:1.5px solid #fde68a;border-left:5px solid #f59e0b;border-radius:12px;padding:14px 20px;margin-bottom:20px;font-size:13px;color:#78350f;">
                 <div style="font-weight:800;margin-bottom:6px;">⚠️ Points to check</div>
                 ${checks.map(c => `<div style="margin:3px 0;">• ${h(c)}</div>`).join('')}
               </div>` : '';
    }

    function renderTable(rows) {
        const cell = 'padding:14px 18px;';
        $('liveReportSummaryTable').innerHTML = (rows || []).length ? rows.map(r => `
            <tr style="border-bottom:1px solid var(--gray-100);">
                <td style="${cell}"><strong>${h(r.name)}</strong></td>
                <td style="${cell}text-align:center;">${h(Math.round(r.count).toLocaleString('en-US'))}</td>
                <td style="${cell}text-align:right;font-weight:800;color:var(--primary);">${h(r.valueFormat === 'units' ? fmtValue(r.value, 'number') + ' units' : fmtValue(r.value, r.valueFormat))}</td>
                <td style="${cell}font-size:11px;color:var(--gray-500);">${h(r.notes || '')}</td>
            </tr>`).join('')
            : '<tr><td colspan="4" style="text-align:center;padding:30px;color:var(--gray-400);">No data found for this period.</td></tr>';
        $('liveReportTableWrap').style.display = 'block';
    }

    function renderSections(sections) {
        let box = $('liveReportExtra');
        if (!box) {
            box = document.createElement('div');
            box.id = 'liveReportExtra';
            $('liveReportTableWrap').after(box);
        }
        box.innerHTML = (sections || []).map(s => {
            const th = c => `<th style="padding:10px 14px;text-align:left;font-size:11px;font-weight:800;color:#64748b;text-transform:uppercase;">${h(c)}</th>`;
            const body = s.rows.length
                ? s.rows.map(r => `<tr style="border-top:1px solid var(--gray-100);">${r.map((c, i) => `<td style="padding:10px 14px;font-size:13px;${i === 0 ? 'font-weight:700;' : 'font-family:monospace;'}">${h(c)}</td>`).join('')}</tr>`).join('')
                : `<tr><td colspan="${s.columns.length}" style="padding:20px;text-align:center;color:#94a3b8;font-size:13px;">Nothing to show</td></tr>`;
            return `
            <div style="background:white;border-radius:14px;border:1px solid var(--gray-200);overflow:hidden;margin-bottom:20px;box-shadow:var(--shadow-sm);">
                <div style="padding:14px 18px;background:var(--gray-50);font-weight:800;font-size:14px;">${h(s.title)}</div>
                <div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;"><thead><tr>${s.columns.map(th).join('')}</tr></thead><tbody>${body}</tbody></table></div>
            </div>`;
        }).join('');
    }

    function renderCharts(specs) {
        charts.forEach(c => { try { c.destroy(); } catch (_) {} });
        charts = [];
        const ids = ['liveReportTrendChart', 'liveReportStatusChart', 'liveReportStockChart', 'liveReportFinanceChart'];
        $('liveReportChartsWrap').style.display = 'grid';

        ids.forEach((id, i) => {
            const canvas = $(id);
            if (!canvas) return;
            const card = canvas.closest('div[style*="border-radius:14px"]');
            const spec = specs && specs[i];
            if (card) card.style.display = spec ? '' : 'none';
            if (!spec) return;
            const title = card && card.querySelector('h4');
            if (title) title.textContent = spec.title;

            const money_ = spec.format === 'money';
            const tick = v => (money_ ? compact(v) : v);
            const tip = ctx => {
                const v = ctx.parsed.y ?? ctx.parsed.x ?? ctx.parsed;
                const isMoney = money_ || ctx.dataset.yAxisID === 'y';
                return `${ctx.dataset.label || ctx.label}: ${isMoney && spec.format !== 'number' ? money(v) : Math.round(v).toLocaleString('en-US')}`;
            };
            const empty = !spec.datasets.some(d => d.data.some(v => v > 0));

            // Ujumbe wazi badala ya chati tupu yenye namba za uwongo (0.0–1.0)
            let msg = canvas.parentElement.querySelector('.live-empty');
            if (empty) {
                if (!msg) {
                    msg = document.createElement('div');
                    msg.className = 'live-empty';
                    msg.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-weight:700;font-size:13px;';
                    canvas.parentElement.appendChild(msg);
                }
                msg.textContent = 'No data for this period';
                canvas.style.visibility = 'hidden';
                return;
            }
            if (msg) msg.remove();
            canvas.style.visibility = 'visible';

            let config;
            if (spec.type === 'doughnut') {
                config = {
                    type: 'doughnut',
                    data: { labels: spec.labels, datasets: [{ data: spec.datasets[0].data, backgroundColor: spec.datasets[0].colors, borderWidth: 3, borderColor: '#fff' }] },
                    options: { responsive: true, maintainAspectRatio: false, cutout: '62%', plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: tip } } } }
                };
            } else if (spec.type === 'bar') {
                const ds = spec.datasets[0];
                config = {
                    type: 'bar',
                    data: { labels: spec.labels, datasets: [{ label: ds.label, data: ds.data, backgroundColor: ds.colors.length === 1 ? ds.data.map(() => ds.colors[0]) : ds.colors, borderRadius: 6 }] },
                    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: tip } } },
                        scales: { y: { beginAtZero: true, ticks: { callback: tick } } } }
                };
            } else {
                const mixed = spec.format === 'mixed';
                config = {
                    type: 'line',
                    data: {
                        labels: spec.labels,
                        datasets: spec.datasets.map(d => ({
                            label: d.label, data: d.data, borderColor: d.color, backgroundColor: d.color + '22',
                            tension: 0.35, fill: !mixed && spec.datasets.length === 1, pointRadius: spec.labels.length > 40 ? 0 : 3,
                            yAxisID: mixed ? (d.yAxis === 'count' ? 'y1' : 'y') : 'y'
                        }))
                    },
                    options: {
                        responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
                        plugins: { legend: { display: spec.datasets.length > 1 }, tooltip: { callbacks: { label: tip } } },
                        scales: {
                            y: { beginAtZero: true, ticks: { callback: v => (money_ || mixed ? compact(v) : v) } },
                            ...(mixed ? { y1: { beginAtZero: true, position: 'right', grid: { drawOnChartArea: false }, ticks: { precision: 0 } } } : {})
                        }
                    }
                };
            }
            charts.push(new Chart(canvas, config));
        });
    }

    // ---------- kazi kuu ----------
    window.loadLiveReport = async function () {
        const dept = $('liveReportDept').value;
        const range = getRange();
        if (!range) return;

        const label = d => d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
        $('liveReportPeriodLabel').textContent = `${label(range.start)} - ${label(range.end)}`;
        $('liveReportGeneratedAt').textContent = new Date().toLocaleString('en-GB');

        $('liveReportKPIGrid').innerHTML = '<div style="text-align:center;padding:40px;color:var(--primary);grid-column:1/-1;background:white;border-radius:12px;"><div style="font-size:30px;margin-bottom:10px;">⏳</div><div style="font-weight:800;">Analyzing data...</div></div>';
        ['liveReportNarrativeWrap', 'liveReportTableWrap', 'liveReportChartsWrap'].forEach(id => { $(id).style.display = 'none'; });
        const extra = $('liveReportExtra'); if (extra) extra.innerHTML = '';
        const chk = $('liveReportChecks'); if (chk) chk.innerHTML = '';

        try {
            const data = await API.getLiveReport({
                dept: dept === 'all' ? 'all' : dept,
                from: range.start.toISOString(),
                to: range.end.toISOString()
            });
            if (!data) return;
            lastData = data;

            renderKpis(data.kpis);
            renderNarrative(data.narrative, data.checks);
            renderTable(data.table);
            renderSections(data.sections);
            renderCharts(data.charts);
        } catch (err) {
            console.error('Live Report error:', err);
            $('liveReportKPIGrid').innerHTML = `<div style="text-align:center;padding:40px;color:var(--red);grid-column:1/-1;background:white;border-radius:12px;">❌ ${h(err.message)}</div>`;
        }
    };
    // ---------- MODERN EXECUTIVE PDF PRINT ----------
    window.printLiveReport = function () {
        if (!lastData) {
            if (window.showToast) showToast('Tafadhali bonyeza "Generate Report" kwanza.', 'warning');
            return;
        }

        const d = lastData;
        const deptName = $('liveReportDept').selectedOptions[0].textContent.replace(/^[^\w]+/, '').trim();
        const ceoName = (typeof currentUser !== 'undefined' && currentUser?.fullName) ? currentUser.fullName : 'Chief Executive Officer';
        const logoUrl = new URL('assets/makdc-logo.jpg', window.location.href).href;
        const refNo = `CEO-REP-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`;

        // Vuta picha za chati zilizo wazi kwenye skrini
        const chartImgs = ['liveReportTrendChart', 'liveReportStatusChart', 'liveReportStockChart', 'liveReportFinanceChart']
            .map(id => {
                const c = $(id);
                if (!c || c.style.visibility === 'hidden' || c.closest('div[style*="border-radius:14px"]')?.style.display === 'none') return null;
                const title = c.closest('div[style*="border-radius:14px"]')?.querySelector('h4')?.textContent || '';
                try { return { title, src: c.toDataURL('image/png') }; } catch (_) { return null; }
            })
            .filter(Boolean);

        const kpisHtml = (d.kpis || []).map(k => {
            const borderCol = k.tone === 'green' ? '#16a34a' : k.tone === 'red' ? '#dc2626' : k.tone === 'gold' ? '#d4af37' : '#0288D1';
            const deltaHtml = (k.delta !== null && k.delta !== undefined)
                ? `<span style="font-size:10px;font-weight:800;color:${(k.invertDelta ? k.delta <= 0 : k.delta >= 0) ? '#16a34a' : '#dc2626'};margin-left:4px;">${k.delta >= 0 ? '▲' : '▼'}${Math.abs(k.delta)}%</span>`
                : '';
            return `
                <div class="kpi-box" style="border-top:4px solid ${borderCol};">
                    <div class="kpi-lbl">${h(k.label)}</div>
                    <div class="kpi-val" style="color:${borderCol};">${h(fmtValue(k.value, k.format))}${deltaHtml}</div>
                    ${k.sub ? `<div class="kpi-sub">${h(k.sub)}</div>` : ''}
                </div>`;
        }).join('');

        const tableRows = (d.table || []).map(r => `
            <tr>
                <td><strong>${h(r.name)}</strong></td>
                <td style="text-align:center;">${h(Math.round(r.count).toLocaleString('en-US'))}</td>
                <td style="text-align:right;font-weight:800;color:#01579B;font-family:monospace;">${h(r.valueFormat === 'units' ? fmtValue(r.value, 'number') + ' units' : fmtValue(r.value, r.valueFormat))}</td>
                <td style="color:#475569;font-size:11.5px;">${h(r.notes || '—')}</td>
            </tr>`).join('');

        const extraSections = (d.sections || []).filter(s => s.rows && s.rows.length).map(s => `
            <div class="sec-block">
                <h3>${h(s.title)}</h3>
                <table>
                    <thead><tr>${s.columns.map(c => `<th>${h(c)}</th>`).join('')}</tr></thead>
                    <tbody>${s.rows.map(r => `<tr>${r.map((c, idx) => `<td style="${idx === 0 ? 'font-weight:700;' : ''}">${h(c)}</td>`).join('')}</tr>`).join('')}</tbody>
                </table>
            </div>`).join('');

        const chartsBlock = chartImgs.length ? `
            <div class="sec-block">
                <h3>📊 Visual Analytics &amp; Performance Trends</h3>
                <div class="charts-grid">
                    ${chartImgs.map(ch => `
                        <div class="chart-card">
                            <div class="chart-title">${h(ch.title)}</div>
                            <img src="${ch.src}" alt="${h(ch.title)}">
                        </div>`).join('')}
                </div>
            </div>` : '';

        const w = window.open('', '_blank', 'width=980,height=1050');
        if (!w) {
            if (window.showToast) showToast('Ruhusu pop-ups kwenye browser yako ili kuchapisha PDF.', 'warning');
            return;
        }

        w.document.write(`<!DOCTYPE html>
    <html lang="en">
    <head>
    <meta charset="UTF-8">
    <title>Executive Report — ${h(deptName)} (${h(d.period.label)})</title>
    <style>
        @page { size: A4 portrait; margin: 12mm 14mm; }
        * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        body { font-family: 'Inter', 'Segoe UI', Arial, sans-serif; margin: 0; padding: 20px; background: #e2e8f0; color: #0f172a; line-height: 1.55; }
        .toolbar { max-width: 820px; margin: 0 auto 14px; display: flex; justify-content: flex-end; gap: 10px; }
        .toolbar button { padding: 10px 20px; border: none; border-radius: 9px; font-weight: 800; font-size: 13px; cursor: pointer; font-family: inherit; }
        .btn-print { background: linear-gradient(135deg, #0288D1, #01579B); color: #fff; box-shadow: 0 4px 14px rgba(2,136,209,.3); }
        .btn-close { background: #fff; color: #334155; border: 1px solid #cbd5e1 !important; }

        .page { max-width: 820px; margin: 0 auto; background: #fff; border-radius: 14px; overflow: hidden; box-shadow: 0 12px 35px rgba(15,23,42,.15); }
        .hdr { background: linear-gradient(135deg, #0f172a 0%, #01579B 65%, #0288D1 100%); color: #fff; padding: 26px 32px; display: flex; justify-content: space-between; align-items: center; border-bottom: 5px solid #d4af37; }
        .hdr-left { display: flex; align-items: center; gap: 16px; }
        .hdr img { width: 66px; height: 66px; border-radius: 50%; border: 3px solid #d4af37; background: #fff; object-fit: cover; }
        .hdr h1 { margin: 0; font-size: 19px; font-weight: 900; letter-spacing: .3px; }
        .hdr .sub { font-size: 11px; color: #fde68a; font-weight: 700; margin-top: 2px; text-transform: uppercase; letter-spacing: 1px; }
        .hdr .tagline { font-size: 10.5px; color: #e0f2fe; font-style: italic; margin-top: 3px; }
        .hdr-right { text-align: right; }
        .badge-doc { display: inline-block; padding: 4px 12px; border-radius: 99px; background: rgba(212,175,55,.22); border: 1px solid #d4af37; color: #fde68a; font-size: 10px; font-weight: 800; letter-spacing: 1.2px; text-transform: uppercase; }
        .ref { font-family: monospace; font-size: 12px; font-weight: 800; margin-top: 6px; color: #fff; }

        .meta-strip { background: #f8fafc; border-bottom: 1px solid #e2e8f0; padding: 12px 32px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; font-size: 11.5px; }
        .meta-strip div span { display: block; font-size: 9.5px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: .6px; }
        .meta-strip div strong { color: #0f172a; font-size: 12px; }

        .content { padding: 26px 32px; }
        .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr)); gap: 12px; margin-bottom: 22px; }
        .kpi-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; }
        .kpi-lbl { font-size: 10px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: .5px; }
        .kpi-val { font-size: 16px; font-weight: 900; margin: 4px 0 2px; }
        .kpi-sub { font-size: 10.5px; color: #64748b; }

        .exec-box { background: #f0f9ff; border: 1px solid #bae6fd; border-left: 5px solid #0288D1; border-radius: 10px; padding: 16px 20px; margin-bottom: 18px; page-break-inside: avoid; }
        .exec-box h3 { margin: 0 0 8px; font-size: 12px; font-weight: 900; color: #01579B; text-transform: uppercase; letter-spacing: .8px; }
        .exec-box p { margin: 0 0 6px; font-size: 12.5px; color: #1e293b; }

        .warn-box { background: #fffbeb; border: 1px solid #fde68a; border-left: 5px solid #d4af37; border-radius: 10px; padding: 14px 18px; margin-bottom: 20px; font-size: 12px; color: #78350f; page-break-inside: avoid; }
        .warn-box strong { display: block; margin-bottom: 5px; font-size: 11.5px; text-transform: uppercase; }

        .sec-block { margin-bottom: 22px; page-break-inside: avoid; }
        .sec-block h3 { margin: 0 0 10px; font-size: 13px; font-weight: 900; color: #01579B; text-transform: uppercase; letter-spacing: .7px; border-bottom: 2px solid #e2e8f0; padding-bottom: 5px; }

        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th { background: #01579B; color: #fff; padding: 9px 12px; text-align: left; font-size: 10.5px; text-transform: uppercase; letter-spacing: .5px; }
        td { border-bottom: 1px solid #e2e8f0; padding: 9px 12px; }
        tr:nth-child(even) td { background: #f8fafc; }

        .charts-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
        .chart-card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; background: #fff; text-align: center; }
        .chart-title { font-size: 11px; font-weight: 800; color: #334155; margin-bottom: 8px; }
        .chart-card img { max-width: 100%; max-height: 175px; object-fit: contain; }

        .sign-row { display: flex; justify-content: space-between; gap: 40px; margin-top: 34px; padding-top: 18px; border-top: 1px dashed #cbd5e1; page-break-inside: avoid; }
        .sign-box { flex: 1; text-align: center; }
        .sign-line { border-bottom: 1.5px solid #0f172a; height: 42px; margin-bottom: 6px; }
        .sign-name { font-size: 12.5px; font-weight: 800; color: #0f172a; }
        .sign-role { font-size: 11px; color: #64748b; }

        .ftr { background: #0f172a; color: #cbd5e1; padding: 12px 32px; font-size: 10.5px; display: flex; justify-content: space-between; border-top: 3px solid #d4af37; }
        @media print {
            body { background: #fff; padding: 0; }
            .toolbar { display: none !important; }
            .page { box-shadow: none; border-radius: 0; max-width: 100%; }
        }
    </style>
    </head>
    <body>
        <div class="toolbar">
            <button class="btn-close" onclick="window.close()">✕ Close</button>
            <button class="btn-print" onclick="window.print()">🖨️ Print / Save as PDF</button>
        </div>

        <div class="page">
            <div class="hdr">
                <div class="hdr-left">
                    <img src="${logoUrl}" alt="MAK DC Logo">
                    <div>
                        <h1>MAK DC INVESTMENT COMPANY LTD</h1>
                        <div class="sub">Makete District Council Special Purpose Vehicle (SPV)</div>
                        <div class="tagline">"Quality service is our priority."</div>
                    </div>
                </div>
                <div class="hdr-right">
                    <div class="badge-doc">Executive Report</div>
                    <div class="ref">${h(refNo)}</div>
                </div>
            </div>

            <div class="meta-strip">
                <div><span>Department / Scope</span><strong>${h(deptName)}</strong></div>
                <div><span>Reporting Period</span><strong>${h(d.period.label)}</strong></div>
                <div><span>Generated By</span><strong>${h(ceoName)}</strong></div>
                <div><span>Date &amp; Time</span><strong>${h(new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }))}</strong></div>
            </div>

            <div class="content">
                <div class="kpi-grid">
                    ${kpisHtml}
                </div>

                <div class="exec-box">
                    <h3>📝 Executive Summary</h3>
                    ${(d.narrative || []).map(s => `<p>${h(s)}</p>`).join('') || 'No activity recorded for this period.'}
                </div>

                ${(d.checks && d.checks.length) ? `
                <div class="warn-box">
                    <strong>⚠️ Executive Attention &amp; Action Points</strong>
                    ${d.checks.map(c => `• ${h(c)}`).join('<br>')}
                </div>` : ''}

                <div class="sec-block">
                    <h3>📋 Departmental Performance Summary</h3>
                    <table>
                        <thead>
                            <tr>
                                <th>Department / Category</th>
                                <th style="text-align:center;">Volume / Count</th>
                                <th style="text-align:right;">Total Value</th>
                                <th>Key Highlights &amp; Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${tableRows || '<tr><td colspan="4" style="text-align:center;color:#94a3b8;padding:20px;">No records</td></tr>'}
                        </tbody>
                    </table>
                </div>

                ${extraSections}
                ${chartsBlock}

                <div class="sign-row">
                    <div class="sign-box">
                        <div class="sign-line"></div>
                        <div class="sign-name">${h(ceoName)}</div>
                        <div class="sign-role">Chief Executive Officer (CEO) — MAK DC Investment Co. Ltd</div>
                    </div>
                    <div class="sign-box">
                        <div class="sign-line"></div>
                        <div class="sign-name">Official Stamp &amp; Date</div>
                        <div class="sign-role">Executive Office · Makete, Njombe</div>
                    </div>
                </div>
            </div>

            <div class="ftr">
                <div>CONFIDENTIAL — FOR EXECUTIVE &amp; BOARD USE ONLY</div>
                <div>MAK DC Investment Enterprise System · © ${new Date().getFullYear()}</div>
            </div>
        </div>

        <script>
            window.onload = () => setTimeout(() => window.print(), 450);
        </script>
    </body>
    </html>
    `);

        w.document.close();
    };
})();