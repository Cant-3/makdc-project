// ================================================================
// MAK DC INVESTMENT — UNIVERSAL INTERACTIVE SYSTEM GUIDE (BLUE THEME)
// Inafanya kazi kwenye: Production, Procurement, Sales, Manager, CEO
// ================================================================
(function () {
    'use strict';

    const PATH = location.pathname.toLowerCase();
    const ROLE = /engineer|production/.test(PATH) ? 'production'
        : /procurement|store/.test(PATH) ? 'procurement'
        : /sales/.test(PATH) ? 'sales'
        : /manager/.test(PATH) ? 'manager'
        : /ceo/.test(PATH) ? 'ceo'
        : 'staff';

    const GUIDES = {
        production: {
            dept: 'Production & Engineering Department',
            subtitle: 'Mwongozo wa Raw Materials, Uzalishaji (Batches), Quality Assurance (QC), na Utoaji wa Bidhaa kwenda Sales',
            flow: [
                ['1️⃣ Raw Materials (Malighafi)', 'Pokea malighafi mpya (Saruji, Mchanga, Kokoto) kupitia "+ Receive Material" au kutoka ghala la Procurement.'],
                ['2️⃣ Production Batch (Uzalishaji)', 'Ingiza uzalishaji wa kila zamu (Shift), idadi ya bidhaa nzima (Good) na zilizoharibika (Damaged), na malighafi zilizotumika.'],
                ['3️⃣ Quality Assurance (QC)', 'Kagua kila batch kabla haijatoka kiwandani. Ikipitishwa (Approve), mfumo unatoa Cheti cha Ubora (QC Certificate).'],
                ['4️⃣ Release to Sales (Stock Movement)', 'Bonyeza "Release Now" kuhamisha bidhaa zilizopita QC kwenda stoo ya mauzo (Sales Warehouse).']
            ],
            modules: [
                { tab: 'tab1', title: '📊 Production Overview', desc: 'Mwenendo wa uzalishaji wa siku 7, uwiano wa ubora (Quality Ratio), na tahadhari za malighafi zinazopungua.' },
                { tab: 'tab2', title: '📦 Raw Materials', desc: 'Daftari la malighafi zilizopo kiwandani, kiasi cha chini (Reorder Level), na historia ya matumizi.' },
                { tab: 'tab3', title: '🏭 Production (Create Batch)', desc: 'Rekodi uzalishaji mpya na mfumo utapunguza malighafi kiotomatiki.' },
                { tab: 'tab6', title: '🔍 Quality Assurance Station', desc: 'Kagua ubora wa bidhaa mpya na kutoa cheti cha ubora.' },
                { tab: 'tab5', title: '🔄 Product Flow (Release)', desc: 'Hamisha bidhaa zilizopita ubora kwenda kwa timu ya Mauzo (Sales).' },
                { tab: 'tab4', title: '⚠️ Damaged Products', desc: 'Ufuatiliaji wa hasara/uharibifu wa uzalishaji na sababu zake.' }
            ],
            faq: [
                ['Kwa nini bidhaa hazionekani kwa Sales baada ya kuzalisha?', 'Kila batch mpya lazima kwanza ipitie Quality Assurance (QC) na kuidhinishwa, kisha ibonyezwe "Release Now" kwenye Product Flow.'],
                ['Malighafi zinapungua vipi kwenye stoo?', 'Unapounda Production Batch na kuweka malighafi zilizotumika, mfumo unazikata moja kwa moja kwenye Raw Materials.']
            ]
        },
        procurement: {
            dept: 'Procurement & Store Department',
            subtitle: 'Mwongozo wa Maombi ya Manunuzi, Ghala (Store), Mali za Kampuni (Assets), Zabuni (Tenders), na Mafuta (Fuel)',
            flow: [
                ['1️⃣ Incoming Requests', 'Idara zikituma maombi ya manunuzi, yanatua hapa. Kagua na uyapeleke kwa Manager (Forward to Manager).'],
                ['2️⃣ Manager & CEO Approval', 'Manager anahakiki na CEO anatoa idhini ya mwisho pamoja na kibali cha fedha (Imprest PDF).'],
                ['3️⃣ Purchaser Details → Finance', 'Ukishapata mzabuni (Supplier) na Ankara (Invoice), jaza Purchaser Details (Imprest PDF inaambatishwa kiotomatiki) na utume Finance.'],
                ['4️⃣ Receive Stock & Issue', 'Finance ikilipa, bonyeza "Receive Stock" kuziingiza ghalani, kisha zitoe kwa idara kupitia Stock Out (SIV).']
            ],
            modules: [
                { tab: 'sub-incoming', title: '📥 Incoming & All Requests', desc: 'Simamia maombi yote ya manunuzi kutoka idara zote za kampuni.' },
                { tab: 'sub-all-stock', title: '🏪 Store / Stock Inventory', desc: 'Fuatilia bidhaa zilizopo ghalani, toa vifaa (Stock Out), na hakiki salio (Adjust).' },
                { tab: 'sub-all-assets', title: '🏷️ Fixed Assets & Maintenance', desc: 'Sajili magari, mitambo, na vifaa vya ofisi vyenye QR Code na rekodi matengenezo.' },
                { tab: 'sub-fuel-management', title: '⛽ Fuel Management', desc: 'Toa vibali rasmi vya mafuta (Petrol/Diesel) kwa magari ya kampuni.' },
                { tab: 'sub-all-tenders', title: '📄 Tenders Register', desc: 'Fuatilia zabuni za kampuni na uziunganishe na manunuzi zikishinda.' }
            ],
            faq: [
                ['Ninatoaje kibali cha mafuta kwa dereva?', 'Nenda kwenye Fuel Management → Toa Mafuta. Chagua aina ya mafuta na gari; mfumo utakata lita kwenye stoo na kutoa kibali cha kuchapisha (Fuel Permit).'],
                ['Nitawezaje kuingiza bidhaa zilizonunuliwa kwenye stoo?', 'Ombi likishalipwa na Finance (status: Paid), fungua ombi hilo na bonyeza "Receive Stock".']
            ]
        },
        sales: {
            dept: 'Sales & Marketing Department',
            subtitle: 'Mwongozo wa Oda za Wateja, Majadiliano ya Usafiri, Utoaji wa Mizigo (Delivery), na Mipango ya Masoko',
            flow: [
                ['1️⃣ Kupokea / Kuunda Oda', 'Oda za wateja kutoka website (Customer Portal) au za dukani (Create Order) huingia kwenye Orders.'],
                ['2️⃣ Gharama ya Usafiri (Company Delivery)', 'Kama mteja anataka apelekewe mzigo, weka bei ya usafiri na ukubaliane naye kabla ya kutuma Finance.'],
                ['3️⃣ Kutuma Finance (Send to Finance)', 'Bonyeza "Send to Finance" ili Finance ithibitishe malipo (Prepaid) au mkataba wa mkopo (Post-paid).'],
                ['4️⃣ Delivery & Self Pickup', 'Finance ikithibitisha malipo au mkataba wa mkopo, oda inaonekana "Outstanding Delivery" ili ukabidhi mzigo.']
            ],
            modules: [
                { tab: 'sub-all-orders', title: '📦 Orders Management', desc: 'Simamia oda zote, hariri oda zinazosubiri, na tuma oda Finance.' },
                { tab: 'sub-pending-delivery', title: '🚚 Delivery Tracking', desc: 'Panga usafiri na thibitisha mizigo iliyolipiwa au yenye idhini ya mkopo (Post-paid).' },
                { tab: 'tab4', title: '📦 Products & Product Flow', desc: 'Simamia bei za bidhaa sokoni na pokee bidhaa mpya kutoka Production.' },
                { tab: 'tab2', title: '📊 Marketing Plans & Research', desc: 'Panga kampeni za masoko, tafiti za soko, na pima mauzo yanayotokana na kampeni.' }
            ],
            faq: [
                ['Kwa nini kitufe cha "Send to Finance" kimezimwa?', 'Kwa oda za Company Delivery, lazima kwanza uweke bei ya usafiri na ikubaliwe (Agreed) ndipo iruhusiwe kwenda Finance.'],
                ['Oda ya mkopo (Post-paid) inatoka lini kwa ajili ya Delivery?', 'Mkataba ukishapitishwa na CEO na kuachiliwa na Finance, oda inaingia moja kwa moja kwenye Outstanding Delivery.']
            ]
        },
        manager: {
            dept: 'Operations Management',
            subtitle: 'Mwongozo wa Uidhinishaji wa Kazi za Idara, Bajeti Kuu, Mikataba ya Mikopo, Mipango Mkakati, na Wafanyakazi',
            flow: [
                ['1️⃣ Approvals & Verification', 'Hakiki maombi ya Manunuzi, Malipo ya Kampuni, Mishahara (Payroll), Uhamisho wa Fedha, na Akaunti kabla ya kwenda kwa CEO.'],
                ['2️⃣ Legal Matters (Mikataba & Tahadhari)', 'Pitia mikataba ya mikopo (Post-paid) iliyochambuliwa na Mwanasheria na uipeleke kwa CEO, na fuatilia Legal Alerts.'],
                ['3️⃣ Master Budget Management', 'Weka ukomo wa bajeti (Ceiling) kwa kila idara, kusanya michanganuo yao, na uwasilishe Budget Book kwa CEO.'],
                ['4️⃣ Strategic & Business Plans', 'Pakia Mipango Mkakati (2026–2030) na Mapendekezo ya Miradi kwa ajili ya idhini ya CEO.']
            ],
            modules: [
                { tab: 'tab1', title: '📊 Manager Overview', desc: 'Muhtasari wa maombi yote yanayosubiri uhakiki wako na mwenendo wa oda.' },
                { tab: 'tab-procurement-approvals', title: '📋 Procurement Approvals', desc: 'Idhinisha au rudisha maombi ya manunuzi kutoka Procurement.' },
                { tab: 'tab-company-payments', title: '📂 Finance Approvals', desc: 'Hakiki malipo ya kampuni, mishahara (Payroll), na uhamisho wa fedha.' },
                { tab: 'tab2', title: '💰 Master Budget Suite', desc: 'Gawa bajeti kwa idara zote na toa Kitabu Rasmi cha Bajeti (Budget Book).' },
                { tab: 'tab9', title: '👥 Staff Management', desc: 'Sajili wafanyakazi wapya na usimamie taarifa zao.' }
            ],
            faq: [
                ['Bajeti inafikaje kwa CEO?', 'Ukishagawa Ceiling kwa idara na zikawasilisha michanganuo yao, nenda kwenye History → Review Budget kisha bonyeza "Submit to CEO".'],
                ['Mikataba ya wateja wa mkopo inapatikana wapi?', 'Bonyeza menyu ya "⚖️ Legal Matters" upande wa kushoto utaona Contract Approvals na Legal Alerts.']
            ]
        },
        ceo: {
            dept: 'Chief Executive Officer (Executive Command)',
            subtitle: 'Mwongozo wa Idhini za Mwisho za Kampuni, Usimamizi wa Fedha, Mikataba, Mipango Mkakati, na Upimaji wa Utendaji (KPIs)',
            flow: [
                ['1️⃣ Executive Approvals', 'Toa idhini ya mwisho kwa Manunuzi, Malipo ya Kampuni, Mishahara (Payroll), Akaunti mpya, na Bajeti Kuu ya Kampuni.'],
                ['2️⃣ Legal Matters & Governance', 'Idhinisha mikataba mikubwa ya mikopo (Post-paid) na fuatilia tahadhari za kisheria (Leseni za BRELA/TBS/NEMC, Madeni Sugu, na Kesi).'],
                ['3️⃣ Strategic & Business Plans', 'Kagua, toa maoni, na uidhinishe Mipango Mkakati ya miaka 5 na Miradi mipya ya uwekezaji.'],
                ['4️⃣ Performance Targets (KPIs) & Reports', 'Weka malengo ya kila mwezi kwa wakuu wa idara na usome ripoti za utendaji kutoka idara zote.']
            ],
            modules: [
                { tab: 'tab-overview', title: '📊 Executive Overview', desc: 'Picha kamili ya mtaji wa kampuni, mapato, matumizi, na mambo yanayosubiri saini yako.' },
                { tab: 'tab-contract-approvals', title: '⚖️ Legal Matters', desc: 'Idhini ya mwisho ya mikataba ya mikopo na ufuatiliaji wa uzingatiaji sheria (Compliance).' },
                { tab: 'tab-budget-approvals', title: '💰 Master Budget Approvals', desc: 'Kagua na uidhinishe bajeti ya kampuni nzima.' },
                { tab: 'tab-kpis', title: '🎯 Employee KPIs', desc: 'Panga malengo (Targets) ya kila idara na pima ufanisi wao.' }
            ],
            faq: [
                ['Nitaonaje tahadhari za kisheria na leseni za kampuni?', 'Fungua menyu ya "⚖️ Legal Matters → 🛡️ Legal Alerts" kuona hali ya leseni za BRELA, TBS, NEMC, madeni sugu, na kesi.'],
                ['Nikikataa au kurudisha ombi inakuwaje?', 'Lazima uweke sababu (Reason); mfumo unairudisha moja kwa moja kwa Manager au idara husika ikiwa na maelekezo yako.']
            ]
        }
    };

    const $ = (id) => document.getElementById(id);
    const E = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));

    const BLUE_CSS = `
    .sg-nav-btn{
        display:flex !important;align-items:center !important;gap:12px !important;
        padding:11px 16px !important;color:rgba(255,255,255,0.92) !important;
        text-decoration:none !important;font-size:13px !important;font-weight:700 !important;
        border-radius:10px !important;margin:6px 8px !important;
        background:rgba(2,136,209,0.28) !important;border:1px solid rgba(212,175,55,0.45) !important;
        transition:all .2s ease !important;cursor:pointer !important;
    }
    .sg-nav-btn:hover{background:rgba(2,136,209,0.5) !important;color:#fff !important;transform:translateX(2px)}
    .sidebar.collapsed .sg-nav-btn{justify-content:center !important;padding:12px 0 !important;width:46px !important;margin:6px auto !important}
    .sidebar.collapsed .sg-nav-btn .nav-text{display:none !important}
    .sg-ov{position:fixed;inset:0;background:rgba(15,23,42,.65);backdrop-filter:blur(5px);z-index:100050;display:flex;align-items:center;justify-content:center;padding:18px}
    .sg-box{background:#fff;border-radius:20px;max-width:850px;width:100%;max-height:90vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.4)}
    .sg-tab{border:none;background:none;padding:12px 18px;font-size:13px;font-weight:800;color:#64748b;cursor:pointer;border-bottom:3px solid transparent;font-family:inherit}
    .sg-tab.active{color:#0288D1;border-bottom-color:#0288D1}
    /* Unified Brand Blue Overrides for remaining non-blue accents */
    .btn-action.primary, .btn-primary, .ol-btn-primary {
        background: linear-gradient(135deg, #0288D1, #01579B) !important;
        color: #fff !important;
        border: none !important;
    }
    `;

    function injectGuideButton() {
        if ($('universalGuideNavLink')) return;

        const st = document.createElement('style');
        st.textContent = BLUE_CSS;
        document.head.appendChild(st);

        const nav = document.querySelector('.sidebar-nav');
        if (nav) {
            const a = document.createElement('a');
            a.href = '#';
            a.id = 'universalGuideNavLink';
            a.className = 'sg-nav-btn';
            a.setAttribute('data-tooltip', 'Mwongozo wa Mfumo');
            a.onclick = function (e) {
                e.preventDefault();
                openUniversalSystemGuide();
            };
            a.innerHTML = `<span style="font-size:17px;">📖</span><span class="nav-text">Mwongozo wa Mfumo</span>`;
            nav.appendChild(a);
        }
    }

    function openUniversalSystemGuide() {
        $('universalGuideModal')?.remove();

        const g = GUIDES[ROLE] || GUIDES.sales;
        const ov = document.createElement('div');
        ov.id = 'universalGuideModal';
        ov.className = 'sg-ov';
        ov.innerHTML = `
        <div class="sg-box">
            <div style="background:linear-gradient(135deg,#0f172a,#01579B);color:#fff;padding:20px 24px;display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
                <div>
                    <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:1.2px;color:#93c5fd;">
                        📖 Interactive System Manual · ${E(g.dept)}
                    </div>
                    <h3 style="margin:4px 0;font-size:19px;color:#fff;">Jinsi Dashboard Yako Inavyofanya Kazi</h3>
                    <p style="margin:0;font-size:12.5px;opacity:.85;">${E(g.subtitle)}</p>
                </div>
                <button type="button" id="sgCloseTop" style="background:rgba(255,255,255,.18);border:none;color:#fff;font-size:18px;width:32px;height:32px;border-radius:8px;cursor:pointer;">✕</button>
            </div>

            <div style="display:flex;border-bottom:1px solid #e2e8f0;background:#fff;">
                <button type="button" data-sgtab="flow" class="sg-tab active">🔄 Mtiririko wa Kazi</button>
                <button type="button" data-sgtab="modules" class="sg-tab">🧭 Sehemu Muhimu (Quick Jump)</button>
                <button type="button" data-sgtab="faq" class="sg-tab">❓ Maswali ya Haraka</button>
            </div>

            <div style="padding:20px 24px;overflow:auto;flex:1;">
                <div data-sgpane="flow">
                    <div style="display:grid;gap:12px;">
                        ${g.flow.map(s => `
                            <div style="border:1.5px solid #e2e8f0;border-left:4px solid #0288D1;border-radius:12px;padding:15px 18px;background:#f0f9ff;">
                                <div style="font-weight:800;font-size:14.5px;color:#01579B;margin-bottom:4px;">${E(s[0])}</div>
                                <div style="font-size:13px;color:#334155;line-height:1.55;">${E(s[1])}</div>
                            </div>`).join('')}
                    </div>
                </div>

                <div data-sgpane="modules" style="display:none;">
                    <div style="display:grid;gap:12px;">
                        ${g.modules.map(m => `
                            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 16px;border:1px solid #e2e8f0;border-radius:12px;background:#f8fafc;flex-wrap:wrap;">
                                <div style="flex:1;min-width:220px;">
                                    <div style="font-weight:800;font-size:14px;color:#0f172a;">${E(m.title)}</div>
                                    <div style="font-size:12.5px;color:#64748b;margin-top:2px;">${E(m.desc)}</div>
                                </div>
                                <button type="button" onclick="document.getElementById('universalGuideModal').remove(); if(typeof switchSidebarTab==='function'){switchSidebarTab('${m.tab}');}else if(typeof switchTab==='function'){switchTab('${m.tab}');}" style="padding:8px 16px;border-radius:8px;border:none;background:linear-gradient(135deg,#0288D1,#01579B);color:#fff;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;">Fungua →</button>
                            </div>`).join('')}
                    </div>
                </div>

                <div data-sgpane="faq" style="display:none;">
                    <div style="display:grid;gap:12px;">
                        ${g.faq.map(q => `
                            <div style="margin-bottom:12px;padding:15px 18px;border-radius:12px;background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #d4af37;">
                                <div style="font-weight:800;font-size:13.5px;color:#0f172a;margin-bottom:4px;">❓ ${E(q[0])}</div>
                                <div style="font-size:13px;color:#475569;line-height:1.55;">${E(q[1])}</div>
                            </div>`).join('')}
                    </div>
                </div>
            </div>

            <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;">
                <small style="color:#94a3b8;font-size:11.5px;">MAK DC Investment Company Limited · "Quality service is our priority."</small>
                <button type="button" id="sgCloseBtn" style="padding:9px 20px;border-radius:8px;border:none;background:linear-gradient(135deg,#0288D1,#01579B);color:#fff;font-weight:700;font-size:12.5px;cursor:pointer;font-family:inherit;">Funga Mwongozo</button>
            </div>
        </div>`;

        document.body.appendChild(ov);

        ov.querySelectorAll('[data-sgtab]').forEach(btn => {
            btn.onclick = () => {
                ov.querySelectorAll('[data-sgtab]').forEach(b => b.classList.toggle('active', b === btn));
                ov.querySelectorAll('[data-sgpane]').forEach(p => p.style.display = p.dataset.sgpane === btn.dataset.sgtab ? 'block' : 'none');
            };
        });

        $('sgCloseTop').onclick = () => ov.remove();
        $('sgCloseBtn').onclick = () => ov.remove();
    }

    window.openUniversalSystemGuide = openUniversalSystemGuide;

    function boot() { injectGuideButton(); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})();