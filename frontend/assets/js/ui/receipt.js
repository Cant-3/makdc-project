// ================================================================
// MAK DC INVESTMENT — MODERN EXECUTIVE RECEIPT UTILITY (BLUE & GOLD)
// ================================================================
const RECEIPT_COLORS = {
    bluePrimary:  '#0288D1',
    blueDark:     '#01579B',
    blueLight:    '#38bdf8',
    blueSoft:     '#f0f9ff',
    blueVerySoft: '#f8fafc',
    gold:         '#d4af37',
    goldLight:    '#fde68a',
    goldDark:    '#b45309',
    green:        '#16a34a',
    greenSoft:    '#dcfce7',
    textDark:     '#0f172a',
    textMid:      '#334155',
    textLight:    '#64748b',
    textMuted:    '#94a3b8',
    border:       '#e2e8f0',
    bgLight:      '#f8fafc'
};

// ============================================================
// ESCAPE HELPER — SAHIHI
// ============================================================
function escReceipt(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// ============================================================
// MODAL CONTROLS
// ============================================================
function showReceiptModal(order) {
    const modal = document.getElementById('receiptModal');
    const content = document.getElementById('receiptContent');

    if (!modal || !content) {
        console.warn('Receipt modal not found in DOM');
        alert('Receipt: ' + (order.receiptNumber || '—'));
        return;
    }

    content.innerHTML = buildReceiptHTML(order);
    modal.style.display = 'flex';
    modal.classList.add('show');
    document.body.style.overflow = 'hidden';
    window.__currentReceipt = order;
}

function closeReceiptModal() {
    const modal = document.getElementById('receiptModal');
    if (!modal) return;
    modal.style.display = 'none';
    modal.classList.remove('show');
    document.body.style.overflow = '';
    window.__currentReceipt = null;
}

// ============================================================
// BUILD RECEIPT HTML — SAHIHI KIKAMILIFU
// ============================================================
function buildReceiptHTML(order) {
    const C = RECEIPT_COLORS;
    const items = order.items || [];
    const totalUnits = items.reduce((s, i) => s + (Number(i.quantity) || 0), 0);

    const itemsSubtotal = Number(order.totalAmount || 0);
    const transportCost = Number(order.transportCost || 0);
    const grandTotal = Number(order.grandTotal ?? (itemsSubtotal + transportCost) ?? 0);

    const itemsHtml = items.map((item, idx) => `
        <tr style="border-bottom:1px solid ${C.border};${idx % 2 === 1 ? `background:${C.bgLight};` : ''}">
            <td style="padding:12px 16px;color:${C.textDark};font-size:12.5px;font-weight:700;">
                ${idx + 1}. ${escReceipt(item.productName)}
            </td>
            <td style="padding:12px 16px;color:${C.textMid};font-size:12.5px;text-align:center;font-weight:700;">
                ${item.quantity}
            </td>
            <td style="padding:12px 16px;color:${C.textMid};font-size:12.5px;text-align:right;">
                TSh ${Number(item.unitPrice || 0).toLocaleString()}
            </td>
            <td style="padding:12px 16px;color:${C.blueDark};font-size:13px;font-weight:800;text-align:right;">
                TSh ${Number(item.subtotal || 0).toLocaleString()}
            </td>
        </tr>
    `).join('');

    const paymentMethod = order.paymentType === 'postpaid'
        ? '📅 Post-paid Credit Settlement'
        : (order.paymentAccount
            ? `🏦 ${escReceipt(order.paymentAccount.name)}`
            : '💵 Cash Payment');

    const issueDate = order.receiptIssuedAt
        ? new Date(order.receiptIssuedAt).toLocaleString('en-GB', {
            day: '2-digit', month: 'short', year: 'numeric',
            hour: '2-digit', minute: '2-digit'
        })
        : new Date().toLocaleString('en-GB', {
            day: '2-digit', month: 'short', year: 'numeric',
            hour: '2-digit', minute: '2-digit'
        });

    // Transport row (hiari)
    const transportRow = transportCost > 0 ? `
        <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:12px;border-bottom:1px dashed #cbd5e1;">
            <span style="color:${C.textLight};font-weight:600;">Transport:</span>
            <strong style="color:${C.textDark};">TSh ${transportCost.toLocaleString()}</strong>
        </div>` : '';

    return `
        <div style="padding:0;background:#ffffff;font-family:'Inter','Segoe UI',Arial,sans-serif;max-width:800px;margin:0 auto;border-radius:14px;overflow:hidden;box-shadow:0 12px 35px rgba(1,87,155,0.12);position:relative;">

            <!-- WATERMARK -->
            <div style="position:absolute;top:52%;left:50%;transform:translate(-50%,-50%) rotate(-30deg);font-size:58px;font-weight:900;letter-spacing:8px;color:rgba(2,136,209,0.04);pointer-events:none;white-space:nowrap;z-index:0;">
                PAID IN FULL
            </div>

            <!-- TOP EXECUTIVE BANNER -->
            <div style="background:linear-gradient(135deg,#0f172a 0%,${C.blueDark} 60%,${C.bluePrimary} 100%);padding:28px 40px;color:#ffffff;border-bottom:4px solid ${C.gold};position:relative;z-index:1;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:20px;flex-wrap:wrap;">

                    <div style="display:flex;gap:16px;align-items:center;">
                        <div style="position:relative;">
                            <div style="width:74px;height:74px;border-radius:50%;background:white;display:flex;align-items:center;justify-content:center;box-shadow:0 8px 20px rgba(0,0,0,0.28);border:2.5px solid ${C.gold};overflow:hidden;">
                                <img src="assets/makdc-logo.jpg" alt="MAK DC" style="width:100%;height:100%;object-fit:cover;border-radius:50%;" onerror="this.outerHTML='&lt;span style=&quot;font-size:24px;font-weight:900;color:#01579B;&quot;&gt;MAK&lt;/span&gt;'">
                            </div>
                            <div style="position:absolute;bottom:-2px;right:-2px;width:23px;height:23px;border-radius:50%;background:${C.green};color:white;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:900;border:2px solid white;">✓</div>
                        </div>
                        <div>
                            <div style="font-size:20px;font-weight:900;letter-spacing:0.3px;line-height:1.15;">
                                MAK DC INVESTMENT COMPANY LTD
                            </div>
                            <div style="font-size:11.5px;color:${C.goldLight};font-style:italic;margin-top:3px;">
                                "Quality service is our priority."
                            </div>
                            <div style="font-size:10.5px;color:rgba(255,255,255,0.8);margin-top:5px;line-height:1.45;">
                                Makete District Council SPV · P.O. Box Makete, Njombe, Tanzania<br>
                                📧 info@makdc.co.tz · 📞 +255 754 123 456
                            </div>
                        </div>
                    </div>

                    <div style="text-align:right;min-width:195px;">
                        <div style="display:inline-block;padding:5px 14px;border-radius:99px;background:rgba(212,175,55,0.22);border:1px solid rgba(212,175,55,0.55);color:${C.goldLight};font-size:10px;font-weight:900;letter-spacing:2px;text-transform:uppercase;margin-bottom:8px;">
                            Official Payment Receipt
                        </div>
                        <div style="font-family:'Courier New',monospace;font-size:18px;font-weight:900;color:#ffffff;letter-spacing:0.8px;">
                            ${escReceipt(order.receiptNumber || '—')}
                        </div>
                        <div style="display:inline-flex;align-items:center;gap:6px;margin-top:8px;padding:5px 14px;border-radius:99px;font-size:10.5px;font-weight:900;text-transform:uppercase;letter-spacing:1px;background:${C.greenSoft};color:#15803d;">
                            <span style="width:7px;height:7px;border-radius:50%;background:${C.green};"></span>
                            PAID IN FULL
                        </div>
                    </div>

                </div>
            </div>

            <!-- CUSTOMER & ORDER DETAILS GRID -->
            <div style="padding:26px 40px 20px;position:relative;z-index:1;">
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">

                    <!-- Card 1: Billed To -->
                    <div style="background:${C.blueSoft};border-radius:12px;padding:16px 18px;border:1px solid #bae6fd;border-left:4px solid ${C.bluePrimary};">
                        <div style="font-size:10.5px;font-weight:900;color:${C.blueDark};text-transform:uppercase;letter-spacing:1.3px;margin-bottom:10px;display:flex;align-items:center;gap:6px;">
                            <span>👤</span> Billed To (Customer)
                        </div>
                        <div style="display:flex;justify-content:space-between;padding:4px 0;font-size:12px;border-bottom:1px dashed #cbd5e1;">
                            <span style="color:${C.textLight};font-weight:600;">Customer:</span>
                            <strong style="color:${C.textDark};text-align:right;">${escReceipt(order.customerName || '—')}</strong>
                        </div>
                        <div style="display:flex;justify-content:space-between;padding:4px 0;font-size:12px;border-bottom:1px dashed #cbd5e1;">
                            <span style="color:${C.textLight};font-weight:600;">Phone:</span>
                            <strong style="color:${C.textDark};font-family:monospace;">${escReceipt(order.phone || '—')}</strong>
                        </div>
                        <div style="display:flex;justify-content:space-between;padding:4px 0;font-size:12px;border-bottom:1px dashed #cbd5e1;">
                            <span style="color:${C.textLight};font-weight:600;">Email:</span>
                            <strong style="color:${C.textDark};font-size:11px;">${escReceipt(order.email || '—')}</strong>
                        </div>
                        <div style="display:flex;justify-content:space-between;padding:4px 0;font-size:12px;">
                            <span style="color:${C.textLight};font-weight:600;">Location:</span>
                            <strong style="color:${C.textDark};text-align:right;">${escReceipt(order.district || '—')}, ${escReceipt(order.region || '—')}</strong>
                        </div>
                    </div>

                    <!-- Card 2: Transaction Summary -->
                    <div style="background:#fffbeb;border-radius:12px;padding:16px 18px;border:1px solid #fde68a;border-left:4px solid ${C.gold};">
                        <div style="font-size:10.5px;font-weight:900;color:${C.goldDark};text-transform:uppercase;letter-spacing:1.3px;margin-bottom:10px;display:flex;align-items:center;gap:6px;">
                            <span>🧾</span> Receipt &amp; Order Details
                        </div>
                        <div style="display:flex;justify-content:space-between;padding:4px 0;font-size:12px;border-bottom:1px dashed #cbd5e1;">
                            <span style="color:${C.textLight};font-weight:600;">Order ID:</span>
                            <strong style="color:${C.textDark};font-family:monospace;">${escReceipt(order.orderId || '—')}</strong>
                        </div>
                        <div style="display:flex;justify-content:space-between;padding:4px 0;font-size:12px;border-bottom:1px dashed #cbd5e1;">
                            <span style="color:${C.textLight};font-weight:600;">Issued On:</span>
                            <strong style="color:${C.textDark};font-size:11px;">${issueDate}</strong>
                        </div>
                        <div style="display:flex;justify-content:space-between;padding:4px 0;font-size:12px;border-bottom:1px dashed #cbd5e1;">
                            <span style="color:${C.textLight};font-weight:600;">Method:</span>
                            <strong style="color:${C.textDark};font-size:11px;">${paymentMethod}</strong>
                        </div>
                        <div style="display:flex;justify-content:space-between;padding:4px 0;font-size:12px;">
                            <span style="color:${C.textLight};font-weight:600;">Quantity:</span>
                            <strong style="color:${C.textDark};">${items.length} item(s) (${totalUnits} units)</strong>
                        </div>
                    </div>

                </div>
            </div>

            <!-- ITEMS BREAKDOWN -->
            <div style="padding:0 40px 20px;position:relative;z-index:1;">
                <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">
                    <div style="font-size:12px;font-weight:900;color:${C.blueDark};text-transform:uppercase;letter-spacing:1.6px;">🛒 Purchased Items Breakdown</div>
                    <div style="flex:1;height:2px;background:linear-gradient(90deg,${C.bluePrimary},transparent);"></div>
                </div>

                <div style="border:1px solid ${C.border};border-radius:12px;overflow:hidden;">
                    <table style="width:100%;border-collapse:collapse;">
                        <thead>
                            <tr style="background:linear-gradient(135deg,${C.blueDark} 0%,${C.bluePrimary} 100%);">
                                <th style="padding:12px 14px;text-align:left;font-size:10px;font-weight:900;color:#ffffff;text-transform:uppercase;letter-spacing:1.4px;">Description</th>
                                <th style="padding:12px 14px;text-align:center;font-size:10px;font-weight:900;color:#ffffff;text-transform:uppercase;letter-spacing:1.4px;width:70px;">Qty</th>
                                <th style="padding:12px 14px;text-align:right;font-size:10px;font-weight:900;color:#ffffff;text-transform:uppercase;letter-spacing:1.4px;width:130px;">Unit Price</th>
                                <th style="padding:12px 14px;text-align:right;font-size:10px;font-weight:900;color:#ffffff;text-transform:uppercase;letter-spacing:1.4px;width:150px;">Amount</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${itemsHtml || `<tr><td colspan="4" style="padding:26px;text-align:center;color:${C.textMuted};font-style:italic;">No items recorded</td></tr>`}
                        </tbody>
                    </table>
                </div>
            </div>

            <!-- TOTALS -->
            <div style="padding:0 40px 20px;position:relative;z-index:1;">
                <div style="display:flex;justify-content:flex-end;">
                    <div style="min-width:320px;background:${C.blueVerySoft};border:1px solid ${C.border};border-radius:12px;padding:14px 18px;">
                        <div style="display:flex;justify-content:space-between;padding:6px 0;font-size:12px;border-bottom:1px dashed #cbd5e1;">
                            <span style="color:${C.textLight};font-weight:600;">Items Subtotal:</span>
                            <strong style="color:${C.textDark};">TSh ${itemsSubtotal.toLocaleString()}</strong>
                        </div>
                        ${transportRow}
                        <div style="display:flex;justify-content:space-between;padding:10px 0 4px;font-size:14px;border-top:2px solid ${C.bluePrimary};margin-top:6px;">
                            <span style="color:${C.blueDark};font-weight:900;text-transform:uppercase;letter-spacing:1px;">Grand Total:</span>
                            <strong style="color:${C.blueDark};font-weight:900;">TSh ${grandTotal.toLocaleString()}</strong>
                        </div>
                    </div>
                </div>
            </div>

            <!-- TOTAL BOX -->
            <div style="padding:0 40px 22px;position:relative;z-index:1;">
                <div style="background:linear-gradient(135deg,#0f172a 0%,${C.blueDark} 60%,${C.bluePrimary} 100%);border-radius:14px;padding:22px 26px;display:flex;justify-content:space-between;align-items:center;position:relative;overflow:hidden;">
                    <div style="position:absolute;top:-30%;right:-10%;width:200px;height:200px;background:radial-gradient(circle,rgba(212,175,55,0.3),transparent 70%);border-radius:50%;"></div>
                    <div style="position:relative;z-index:1;">
                        <div style="font-size:11px;font-weight:900;text-transform:uppercase;letter-spacing:3px;color:rgba(255,255,255,0.85);margin-bottom:4px;">Total Amount Received</div>
                        <div style="font-size:11px;font-weight:600;color:rgba(255,255,255,0.7);">Settled in full · Official digital tax &amp; sales receipt</div>
                    </div>
                    <div style="position:relative;z-index:1;text-align:right;">
                        <div style="font-size:30px;font-weight:900;color:${C.goldLight};letter-spacing:-1px;line-height:1;">TSh ${grandTotal.toLocaleString()}</div>
                        <div style="font-size:10px;font-weight:700;color:rgba(255,255,255,0.7);text-transform:uppercase;letter-spacing:2px;margin-top:6px;">✓ Payment Confirmed</div>
                    </div>
                </div>
            </div>

            <!-- VERIFICATION -->
            <div style="padding:0 40px 22px;position:relative;z-index:1;">
                <div style="background:${C.greenSoft};border:1px solid #86efac;border-radius:12px;padding:16px 20px;">
                    <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;">
                        <div style="width:30px;height:30px;border-radius:50%;background:${C.green};color:#ffffff;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:900;">✓</div>
                        <div>
                            <div style="font-size:12px;font-weight:900;color:#15803d;text-transform:uppercase;letter-spacing:1.4px;">Officially Verified &amp; Approved</div>
                            <div style="font-size:10.5px;color:#166534;margin-top:2px;">Validated by MAK DC Investment Finance &amp; Revenue Department</div>
                        </div>
                    </div>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px 20px;">
                        <div style="display:flex;justify-content:space-between;padding:5px 0;font-size:11.5px;color:#166534;border-bottom:1px dashed rgba(22,163,74,0.3);">
                            <span style="font-weight:600;">Verified By:</span>
                            <strong>${escReceipt(order.paymentVerifier?.fullName || 'Finance Department')}</strong>
                        </div>
                        <div style="display:flex;justify-content:space-between;padding:5px 0;font-size:11.5px;color:#166534;border-bottom:1px dashed rgba(22,163,74,0.3);">
                            <span style="font-weight:600;">Reference No:</span>
                            <strong style="font-family:monospace;">${escReceipt(order.paymentReference || '—')}</strong>
                        </div>
                    </div>
                </div>
            </div>

            <!-- FOOTER -->
            <div style="padding:22px 40px 26px;border-top:2px dashed ${C.border};background:linear-gradient(180deg,#ffffff 0%,${C.blueVerySoft} 100%);text-align:center;position:relative;z-index:1;">
                <div style="font-size:16px;font-weight:900;color:${C.blueDark};margin-bottom:6px;letter-spacing:-0.3px;">
                    🙏 Thank You For Building With MAK DC Investment!
                </div>
                <div style="font-size:10.5px;color:${C.textMuted};line-height:1.6;">
                    For inquiries, verification, or support: info@makdc.co.tz · +255 754 123 456 · makdcinvestments.co.tz
                </div>

                <div style="display:flex;justify-content:space-around;gap:20px;margin-top:26px;">
                    <div style="flex:1;text-align:center;">
                        <div style="border-top:1.5px solid ${C.textMuted};padding-top:6px;font-size:9.5px;color:${C.textLight};font-weight:800;text-transform:uppercase;letter-spacing:1px;">
                            Customer Signature
                        </div>
                    </div>
                    <div style="flex:1;text-align:center;">
                        <div style="border-top:1.5px solid ${C.textMuted};padding-top:6px;font-size:9.5px;color:${C.textLight};font-weight:800;text-transform:uppercase;letter-spacing:1px;">
                            Authorized Finance Officer
                        </div>
                    </div>
                </div>

                <div style="margin-top:20px;">
                    <div style="display:inline-block;padding:5px 14px;background:${C.blueDark};border-radius:99px;">
                        <span style="font-size:9px;color:#ffffff;font-weight:800;letter-spacing:1.8px;text-transform:uppercase;">
                            MAK DC Investment Company Limited · Official Receipt
                        </span>
                    </div>
                </div>
            </div>

            <!-- BOTTOM ACCENT BAR -->
            <div style="height:8px;background:linear-gradient(90deg,${C.gold} 0%,${C.blueLight} 30%,${C.bluePrimary} 60%,${C.blueDark} 100%);"></div>

        </div>
    `;
}

// ============================================================
// PRINT / PDF WINDOW — SAHIHI
// ============================================================
function _openReceiptPrintWindow(receipt, title) {
    const printWindow = window.open('', '_blank', 'width=900,height=1000');
    if (!printWindow) {
        alert('Please allow popups to print/download the receipt.');
        return null;
    }

    printWindow.document.write(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${title}</title>
<style>
    * { margin: 0; padding: 0; box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font-family: Inter, 'Segoe UI', Arial, sans-serif; padding: 20px; background: #f1f5f9; }
    @media print { body { padding: 0; background: white; } @page { margin: 10mm; size: A4; } }
</style>
</head>
<body>
    ${buildReceiptHTML(receipt)}
</body>
</html>`);

    printWindow.document.close();
    return printWindow;
}

function printReceipt() {
    const receipt = window.__currentReceipt;
    if (!receipt) {
        console.warn('No receipt to print');
        return;
    }
    const w = _openReceiptPrintWindow(receipt, 'Receipt ' + (receipt.receiptNumber || ''));
    if (!w) return;
    setTimeout(() => {
        w.focus();
        w.print();
    }, 400);
}

function downloadReceiptPDF() {
    const receipt = window.__currentReceipt;
    if (!receipt) {
        alert('No receipt to download');
        return;
    }
    const w = _openReceiptPrintWindow(receipt, 'Receipt ' + (receipt.receiptNumber || ''));
    if (!w) return;
    setTimeout(() => {
        w.focus();
        // Ongeza hint ya "Save as PDF"
        const overlay = w.document.createElement('div');
        overlay.innerHTML = '<div style="position:fixed;top:10px;left:50%;transform:translateX(-50%);background:#01579B;color:#fff;padding:10px 22px;border-radius:10px;font-size:13px;font-weight:700;z-index:9999;box-shadow:0 4px 20px rgba(0,0,0,.3);">💡 Chagua <strong>"Save as PDF"</strong> kwenye Print dialog</div>';
        w.document.body.appendChild(overlay);
        setTimeout(() => {
            w.print();
            setTimeout(() => { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 1000);
        }, 400);
    }, 400);
}

function downloadReceipt() {
    downloadReceiptPDF();
}

// ============================================================
// WHATSAPP SHARE — SAHIHI
// ============================================================
function shareReceiptWhatsApp() {
    const receipt = window.__currentReceipt;
    if (!receipt) return;

    const phone = (receipt.phone || '').replace(/\D/g, '');
    const phoneIntl = phone.startsWith('0') ? '255' + phone.substring(1) : phone;
    const grandTotal = Number(receipt.grandTotal ?? receipt.totalAmount ?? 0);

    const message =
        '*MAK DC INVESTMENT COMPANY LIMITED*\n\n' +
        '🧾 *OFFICIAL PAYMENT RECEIPT*\n\n' +
        '━━━━━━━━━━━━━━━━━━━━\n' +
        '*Receipt:* ' + (receipt.receiptNumber || '—') + '\n' +
        '*Order ID:* ' + (receipt.orderId || '—') + '\n' +
        '*Date:* ' + new Date().toLocaleDateString('en-GB') + '\n' +
        '━━━━━━━━━━━━━━━━━━━━\n\n' +
        '👤 *Customer:* ' + (receipt.customerName || '—') + '\n' +
        '📞 *Phone:* ' + (receipt.phone || '—') + '\n\n' +
        '🛒 *Items:*\n' +
        (receipt.items || []).map(i =>
            '• ' + i.productName + ' × ' + i.quantity + ' = TSh ' + Number(i.subtotal || 0).toLocaleString()
        ).join('\n') +
        '\n\n━━━━━━━━━━━━━━━━━━━━\n' +
        '*GRAND TOTAL: TSh ' + grandTotal.toLocaleString() + '*\n' +
        '━━━━━━━━━━━━━━━━━━━━\n\n' +
        '✅ *Payment Verified & Approved*\n\n' +
        'Thank you for doing business with MAK DC Investment Company!\n' +
        '_"Quality service is our priority."_\n\n' +
        '📞 +255 754 123 456\n' +
        '📧 info@makdc.co.tz';

    const url = phoneIntl
        ? 'https://wa.me/' + phoneIntl + '?text=' + encodeURIComponent(message)
        : 'https://wa.me/?text=' + encodeURIComponent(message);

    window.open(url, '_blank');
}

// ============================================================
// EXPOSE GLOBALS
// ============================================================
window.showReceiptModal     = showReceiptModal;
window.closeReceiptModal    = closeReceiptModal;
window.printReceipt         = printReceipt;
window.downloadReceipt      = downloadReceipt;
window.downloadReceiptPDF   = downloadReceiptPDF;
window.shareReceiptWhatsApp = shareReceiptWhatsApp;
window.buildReceiptHTML     = buildReceiptHTML;