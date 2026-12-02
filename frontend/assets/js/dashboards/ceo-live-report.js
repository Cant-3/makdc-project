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

    // ---------- print ----------
    window.printLiveReport = function () {
        if (!lastData) { if (window.showToast) showToast('Please generate a report first.', 'warning'); return; }
        const d = lastData;
        const deptName = $('liveReportDept').selectedOptions[0].textContent.replace(/^[^\w]+/, '').trim();
        const kpis = d.kpis.map(k => `<td><div class="k">${h(k.label)}</div><div class="v">${h(fmtValue(k.value, k.format))}</div>${k.sub ? `<div class="s">${h(k.sub)}</div>` : ''}</td>`).join('');
        const rows = d.table.map(r => `<tr><td>${h(r.name)}</td><td>${h(Math.round(r.count))}</td><td>${h(r.valueFormat === 'units' ? fmtValue(r.value, 'number') + ' units' : fmtValue(r.value, r.valueFormat))}</td><td>${h(r.notes || '')}</td></tr>`).join('');
        const sections = d.sections.filter(s => s.rows.length).map(s => `
            <h3>${h(s.title)}</h3>
            <table><thead><tr>${s.columns.map(c => `<th>${h(c)}</th>`).join('')}</tr></thead>
            <tbody>${s.rows.map(r => `<tr>${r.map(c => `<td>${h(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`).join('');

        const w = window.open('', '_blank', 'width=900,height=800');
        w.document.write(`<html><head><title>CEO Live Report</title><style>
            body{font-family:Inter,Arial,sans-serif;padding:30px;color:#333}
            .header{text-align:center;border-bottom:3px solid #0f2942;padding-bottom:15px;margin-bottom:20px}
            .header h1{margin:0;font-size:22px;color:#0288D1}
            .kpis{width:100%;border-collapse:separate;border-spacing:8px;margin-bottom:16px}
            .kpis td{border:1px solid #ddd;border-radius:6px;padding:10px;text-align:center}
            .k{font-size:10px;text-transform:uppercase;color:#64748b;font-weight:700}.v{font-size:17px;font-weight:800;color:#0f2942}.s{font-size:10px;color:#94a3b8}
            .narr{background:#f0f9ff;border-left:4px solid #0288D1;padding:14px 18px;margin-bottom:20px;font-size:13px;line-height:1.7}
            .narr p{margin:0 0 6px}
            .warn{background:#fffbeb;border-left:4px solid #f59e0b;padding:10px 16px;margin-bottom:20px;font-size:12px}
            table{width:100%;border-collapse:collapse;margin-bottom:18px}
            th,td{border:1px solid #ddd;padding:8px;text-align:left;font-size:12px}th{background:#f8fafc;color:#0f2942}
            h3{font-size:14px;margin:18px 0 8px;color:#0f2942}
            .footer{text-align:center;font-size:11px;color:#888;margin-top:30px;border-top:1px solid #eee;padding-top:10px}
        </style></head><body>
            <div class="header"><h1>MAK DC INVESTMENT COMPANY LTD</h1>
            <p>CEO Live Report — ${h(deptName)} — ${h(d.period.label)}</p>
            <p>Generated on ${h(new Date().toLocaleString('en-GB'))}</p></div>
            <table class="kpis"><tr>${kpis}</tr></table>
            <div class="narr">${d.narrative.map(s => `<p>${h(s)}</p>`).join('')}</div>
            ${d.checks.length ? `<div class="warn"><strong>Points to check</strong>${d.checks.map(c => `<div>• ${h(c)}</div>`).join('')}</div>` : ''}
            <h3>Summary</h3>
            <table><thead><tr><th>Item</th><th>Count</th><th>Value</th><th>Notes</th></tr></thead><tbody>${rows}</tbody></table>
            ${sections}
            <div class="footer">This is a computer-generated document. No signature required.<br>MAK DC Investment Company LTD &copy; ${new Date().getFullYear()}</div>
        </body></html>`);
        w.document.close(); w.focus();
        setTimeout(() => { w.print(); w.close(); }, 500);
    };
})();