// Sample data and small helpers shared by the three mockups.
// Every figure on the dashboards and boards is worked out from this data,
// so the three designs show the same numbers. Today is Tuesday, Dec 1, 2026.
(function () {
  const TODAY = new Date(2026, 11, 1);
  const DAY = 86400000;

  const STAGES = [
    { key: 'new', name: 'New', prob: 10, color: '#06D6A0', on: '#073B4C', tint: '#D2F7ED' },
    { key: 'qualified', name: 'Qualified', prob: 25, color: '#FFC145', on: '#073B4C', tint: '#FFF0D0' },
    { key: 'proposal', name: 'Proposal', prob: 50, color: '#F78C6B', on: '#073B4C', tint: '#FDE3DA' },
    { key: 'negotiation', name: 'Negotiation', prob: 75, color: '#118AB2', on: '#FFFFFF', strong: '#1080A6', tint: '#D3E9F1' },
    { key: 'won', name: 'Won', prob: 100, color: '#073B4C', on: '#FFFFFF', tint: '#D0DCE0' },
    { key: 'lost', name: 'Lost', prob: 0, color: '#7D939B', on: '#073B4C', tint: '#E3E9EB' },
  ];
  const S = Object.fromEntries(STAGES.map((s) => [s.key, s]));
  const date = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

  // stage, name, organization, value, close date, probability set by hand (optional)
  const RAW = [
    ['new', 'Copperleaf store rollout', 'Copperleaf Retail', 24000, '2027-02-26'],
    ['new', 'Riverbend pilot, 15 seats', 'Riverbend Health Partners', 9500, '2027-01-29'],
    ['new', 'Tamarack annual subscription', 'Tamarack Hospitality Group', 36000, '2027-03-12'],
    ['new', 'Summit Line setup project', 'Summit Line Couriers', 18000, '2027-02-05'],
    ['new', 'Larkspur 25-seat subscription', 'Larkspur Home Goods', 15000, '2027-01-22'],
    ['new', 'Clearwater portfolio rollout', 'Clearwater Property Management', 42000, '2027-03-31'],
    ['new', 'Juniper starter subscription', 'Juniper Accounting', 6500, '2027-01-15'],
    ['new', 'Redwood Valley setup project', 'Redwood Valley Wines', 12000, '2027-02-19'],
    ['new', 'Ironwood plant-floor pilot', 'Ironwood Fabrication', 51000, '2027-04-09'],
    ['qualified', 'Meridian branch rollout', 'Meridian Credit Union', 68000, '2027-01-28'],
    ['qualified', 'Oakridge campus subscription', 'Oakridge Community College', 44500, '2027-02-12'],
    ['qualified', 'Willowmere annual subscription', 'Willowmere Senior Living', 27000, '2026-11-13'],
    ['qualified', 'Granite Peak setup project', 'Granite Peak Outfitters', 21000, '2027-01-08'],
    ['qualified', 'Bluefin 80-seat subscription', 'Bluefin Insurance', 57600, '2027-02-26'],
    ['qualified', 'Saltmarsh quality module', 'Saltmarsh Foods', 14400, '2026-12-18'],
    ['qualified', 'Calder studio subscription', 'Calder Architecture', 8000, '2026-12-22'],
    ['qualified', 'Harborview inventory rollout', 'Harborview Medical Supply', 46000, '2027-01-20'],
    ['proposal', 'Halden 60-seat subscription', 'Halden Freight', 72000, '2026-12-18', 60],
    ['proposal', 'Ortega setup project', 'Ortega Dental Group', 26000, '2026-11-20'],
    ['proposal', 'Pinecrest district renewal', 'Pinecrest Schools', 58500, '2026-12-31'],
    ['proposal', 'Lakeside onboarding project', 'Lakeside Hotels', 33000, '2027-01-15'],
    ['proposal', 'Northgate site-office rollout', 'Northgate Builders', 64500, '2027-01-29'],
    ['proposal', 'Kestrel annual subscription', 'Kestrel Manufacturing', 49000, '2026-12-11'],
    ['proposal', 'Alder & Finch case-tracking setup', 'Alder & Finch Legal', 39000, '2026-12-23'],
    ['negotiation', 'Fernhill annual subscription', 'Fernhill Logistics', 96000, '2026-11-27'],
    ['negotiation', 'Brightwater expansion, 40 seats', 'Brightwater Clinics', 31000, '2026-12-15'],
    ['negotiation', 'Kestrel setup project', 'Kestrel Manufacturing', 47500, '2026-12-10'],
    ['negotiation', 'Eastfield clinic subscription', 'Eastfield Veterinary', 22500, '2026-12-04'],
    ['negotiation', 'Marlow dispatch rollout', 'Marlow Transit', 62000, '2026-12-21'],
    ['won', 'Brightwater annual subscription', 'Brightwater Clinics', 18500, '2026-12-01'],
    ['won', 'Halden setup project', 'Halden Freight', 25000, '2026-11-26'],
    ['won', 'Pinecrest 120-seat renewal', 'Pinecrest Schools', 52700, '2026-11-19'],
    ['won', 'Lakeside group subscription', 'Lakeside Hotels', 26500, '2026-11-12'],
    ['won', 'Juniper practice rollout', 'Juniper Accounting', 38400, '2026-11-04'],
    ['lost', 'Saltmarsh plant rollout', 'Saltmarsh Foods', 64000, '2026-11-28'],
    ['lost', 'Granite Peak pilot', 'Granite Peak Outfitters', 12500, '2026-11-21'],
    ['lost', 'Bluefin claims module', 'Bluefin Insurance', 31000, '2026-11-09'],
  ];

  const deals = RAW.map(([stage, name, org, value, close, prob], i) => ({
    id: i + 1, stage, name, org, value, close: date(close), prob: prob ?? S[stage].prob,
  }));

  const expected = (d) => Math.floor((d.value * d.prob + 50) / 100);
  const isOpen = (d) => d.stage !== 'won' && d.stage !== 'lost';
  const isLate = (d) => isOpen(d) && d.close < TODAY;
  const inLast30 = (d) => d.close <= TODAY && (TODAY - d.close) / DAY <= 29;
  const sum = (xs, f) => xs.reduce((a, x) => a + f(x), 0);

  const columns = STAGES.map((s) => {
    const cards = deals.filter((d) => d.stage === s.key && (isOpen(d) || inLast30(d)));
    const open = s.key !== 'won' && s.key !== 'lost';
    return { ...s, open, cards, count: cards.length, value: sum(cards, (d) => d.value), expected: open ? sum(cards, expected) : null };
  });
  const openDeals = deals.filter(isOpen);
  const board = { count: openDeals.length, value: sum(openDeals, (d) => d.value), expected: sum(openDeals, expected) };

  // Revenue and deals won each month, Jan to Dec 2026. December is so far.
  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const REVENUE = [48500, 36000, 62400, 55000, 78900, 71200, 96500, 84000, 118700, 104300, 142600, 18500];
  const WINS = [2, 1, 2, 2, 3, 2, 3, 3, 4, 3, 4, 1];
  const months = MONTH_NAMES.map((name, i) => ({ name, short: name.slice(0, 3), letter: name[0], revenue: REVENUE[i], deals: WINS[i], current: i === 11 }));
  const won = {
    month: { revenue: REVENUE[11], deals: WINS[11] },
    lastMonth: { revenue: REVENUE[10], deals: WINS[10] },
    year: { revenue: REVENUE.reduce((a, b) => a + b, 0), deals: WINS.reduce((a, b) => a + b, 0) },
  };

  // Deals created in the last 12 months that reached at least each stage.
  const funnel = [
    { ...S.new, count: 73, value: 2610500 },
    { ...S.qualified, count: 60, value: 2300500 },
    { ...S.proposal, count: 47, value: 1833600 },
    { ...S.negotiation, count: 34, value: 1251600 },
    { ...S.won, count: 27, value: 842100 },
  ].map((f, i, all) => ({ ...f, carried: i ? Math.round((f.value / all[i - 1].value) * 100) : null }));

  // Follow-ups: description, logged on (deal or contact), due date.
  const FOLLOW = [
    ['Send the revised quote', 'deal', 'Ortega setup project', '2026-11-24'],
    ['Call about renewal terms', 'contact', 'Priya Raman', '2026-11-26'],
    ['Email the onboarding plan', 'deal', 'Lakeside onboarding project', '2026-11-27'],
    ['Answer the security questionnaire', 'deal', 'Fernhill annual subscription', '2026-11-28'],
    ['Book a demo for the operations team', 'contact', 'Tomás Ibarra', '2026-11-30'],
    ['Chase the signed order form', 'deal', 'Kestrel setup project', '2026-11-30'],
    ['Confirm the seat count', 'deal', 'Halden 60-seat subscription', '2026-12-01'],
    ['Send two healthcare case studies', 'contact', 'Grace Okafor', '2026-12-01'],
    ['Review the contract changes', 'deal', 'Marlow dispatch rollout', '2026-12-02'],
    ['Agree the start date', 'deal', 'Eastfield clinic subscription', '2026-12-03'],
    ['Send pricing for 40 more seats', 'deal', 'Brightwater expansion, 40 seats', '2026-12-04'],
    ['Check in after the pilot', 'contact', 'Daniel Weiss', '2026-12-07'],
    ['Send figures for the board meeting', 'deal', 'Pinecrest district renewal', '2026-12-08'],
    ['Email the rollout timeline', 'deal', 'Northgate site-office rollout', '2026-12-08'],
  ].map(([text, kind, on, due]) => ({ text, kind, on, due: date(due) }));
  const daysFrom = (d) => Math.round((d - TODAY) / DAY);
  const dueText = (d) => {
    const n = daysFrom(d);
    if (n < 0) return `${-n} ${n === -1 ? 'day' : 'days'} overdue`;
    if (n === 0) return 'Due today';
    if (n === 1) return 'Due tomorrow';
    return `Due in ${n} days`;
  };
  const followUps = {
    overdue: FOLLOW.filter((f) => daysFrom(f.due) < 0),
    upcoming: FOLLOW.filter((f) => daysFrom(f.due) >= 0 && daysFrom(f.due) <= 7),
  };

  // Recent activity, newest first: type, text, logged on, when.
  const activity = [
    ['stage', 'Moved from Negotiation to Won', 'deal', 'Brightwater annual subscription', '2026-12-01T10:42'],
    ['customer', 'Became a customer when Brightwater annual subscription was won', 'contact', 'Maya Chen', '2026-12-01T10:42'],
    ['call', 'Walked through pricing for 60 seats. Wants the proposal by Friday.', 'deal', 'Halden 60-seat subscription', '2026-12-01T09:15'],
    ['email', 'Sent the setup project scope and timeline.', 'deal', 'Lakeside onboarding project', '2026-11-30T16:30'],
    ['stage', 'Moved from Qualified to Proposal', 'deal', 'Alder & Finch case-tracking setup', '2026-11-30T14:05'],
    ['note', 'Budget approved for the first quarter. Decision expected mid-January.', 'contact', 'Hannah Brooks', '2026-11-30T11:20'],
    ['stage', 'Moved from Proposal to Lost', 'deal', 'Saltmarsh plant rollout', '2026-11-28T15:40'],
    ['call', 'Asked for references from two logistics customers.', 'deal', 'Fernhill annual subscription', '2026-11-27T10:05'],
    ['stage', 'Moved from Negotiation to Won', 'deal', 'Halden setup project', '2026-11-26T16:55'],
    ['email', 'Shared the security overview and data processing terms.', 'contact', 'Owen Park', '2026-11-26T09:30'],
  ].map(([type, text, kind, on, when]) => ({ type, text, kind, on, when: new Date(when) }));

  // Formatting
  const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
  const moneyShort = (n) => (n >= 1e6 ? '$' + (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1000 ? '$' + Math.round(n / 1000) + 'K' : '$' + n);
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmtDate = (d) => `${MON[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  const fmtDay = (d) => `${MON[d.getMonth()]} ${d.getDate()}`;
  const fmtTime = (d) => {
    const h = d.getHours(), m = String(d.getMinutes()).padStart(2, '0');
    return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
  };
  const fmtWhen = (d) => {
    const n = Math.floor((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - TODAY) / DAY);
    if (n === 0) return `Today, ${fmtTime(d)}`;
    if (n === -1) return `Yesterday, ${fmtTime(d)}`;
    return `${fmtDay(d)}, ${fmtTime(d)}`;
  };
  const plural = (n, one, many) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

  // Icons (Lucide shapes, 24px grid)
  const ICON_PATHS = {
    dashboard: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
    organizations: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
    contacts: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    deals: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
    pipeline: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M8 7v7"/><path d="M12 7v4"/><path d="M16 7v9"/>',
    call: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    email: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    note: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M16 13H8"/><path d="M16 17H8"/><path d="M10 9H8"/>',
    stage: '<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/>',
    customer: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><polyline points="16 11 18 13 22 9"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
    alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
  };
  const icon = (name, size = 18) => `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name]}</svg>`;

  const NAV = [
    ['dashboard', 'Dashboard'],
    ['organizations', 'Organizations'],
    ['contacts', 'Contacts'],
    ['deals', 'Deals'],
    ['pipeline', 'Pipeline'],
  ];

  // Charts
  const roundTop = (x, y, w, h, r) => {
    r = Math.min(r, w / 2, h);
    const b = y + h;
    return `M${x},${b}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${b}Z`;
  };

  // Revenue won each month: one series, so no legend box; the title names it.
  function barChart({ w = 720, h = 250, color = '#06D6A0', tint = '#B4F2E1', barW = 26, radius = 6, id = 'b', left = 52, right = 8, axis = true } = {}) {
    const top = 26, bottom = axis ? 30 : 8;
    const ih = h - top - bottom, iw = w - left - right, slot = iw / 12, max = 150000;
    const y = (v) => top + ih - (v / max) * ih;
    let s = `<svg class="chart" viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Revenue won each month, last 12 months">`;
    s += `<defs><pattern id="${id}-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="${tint}"/><rect width="3" height="6" fill="${color}"/></pattern></defs>`;
    [0, 50000, 100000, 150000].forEach((t) => {
      s += `<line x1="${left}" x2="${w - right}" y1="${y(t)}" y2="${y(t)}" class="gl"/>`;
      s += `<text x="${left - 10}" y="${y(t) + 4}" text-anchor="end" class="tick">${moneyShort(t)}</text>`;
    });
    months.forEach((m, i) => {
      const x = left + slot * i + (slot - barW) / 2, by = y(m.revenue);
      s += `<path d="${roundTop(x, by, barW, top + ih - by, radius)}" fill="${m.current ? `url(#${id}-hatch)` : color}"/>`;
      if (axis) s += `<text x="${x + barW / 2}" y="${h - 9}" text-anchor="middle" class="month">${m.short}</text>`;
      if (m.name === 'November') s += `<text x="${x + barW / 2}" y="${by - 8}" text-anchor="middle" class="val">${money(m.revenue)}</text>`;
      if (m.current) s += `<text x="${x + barW / 2}" y="${by - 8}" text-anchor="middle" class="note">So far</text>`;
      s += `<rect x="${left + slot * i}" y="${top}" width="${slot}" height="${ih}" fill="transparent" data-tip="${m.name}${m.current ? ' so far' : ''}: ${money(m.revenue)} won in ${plural(m.deals, 'deal', 'deals')}"/>`;
    });
    return s + '</svg>';
  }

  // Deals won each month: one series, a 2px line with ringed dots. December is dashed because it's so far.
  function lineChart({ w = 380, h = 250, color = '#118AB2', letters = false, left = 30, right = 14 } = {}) {
    const top = 26, bottom = 30;
    const ih = h - top - bottom, iw = w - left - right, slot = iw / 12, max = 5;
    const x = (i) => left + slot * i + slot / 2, y = (v) => top + ih - (v / max) * ih;
    let s = `<svg class="chart" viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Deals won each month, last 12 months">`;
    [0, 1, 2, 3, 4, 5].forEach((t) => {
      s += `<line x1="${left}" x2="${w - right}" y1="${y(t)}" y2="${y(t)}" class="gl"/>`;
      s += `<text x="${left - 10}" y="${y(t) + 4}" text-anchor="end" class="tick">${t}</text>`;
    });
    const pts = months.map((m, i) => [x(i), y(m.deals)]);
    const full = pts.slice(0, 11).map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join('');
    s += `<path d="${full}L${pts[10][0]},${top + ih}L${pts[0][0]},${top + ih}Z" fill="${color}" opacity="0.08"/>`;
    s += `<path d="${full}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    s += `<path d="M${pts[10][0]},${pts[10][1]}L${pts[11][0]},${pts[11][1]}" fill="none" stroke="${color}" stroke-width="2" stroke-dasharray="4 4" stroke-linecap="round"/>`;
    months.forEach((m, i) => {
      const [px, py] = pts[i];
      s += `<circle cx="${px}" cy="${py}" r="4" fill="${m.current ? '#FFFFFF' : color}" stroke="${m.current ? color : '#FFFFFF'}" stroke-width="2"/>`;
      s += `<text x="${px}" y="${h - 9}" text-anchor="middle" class="month">${letters ? m.letter : m.short}</text>`;
      if (m.name === 'November') s += `<text x="${px}" y="${py - 12}" text-anchor="middle" class="val">4</text>`;
      s += `<rect x="${left + slot * i}" y="${top}" width="${slot}" height="${ih}" fill="transparent" data-tip="${m.name}${m.current ? ' so far' : ''}: ${plural(m.deals, 'deal', 'deals')} won, ${money(m.revenue)}"/>`;
    });
    return s + '</svg>';
  }

  // The open pipeline split across the four open stages, with 2px gaps.
  function stageBand(h = 10) {
    return `<div class="band" style="height:${h}px;border-radius:${h / 2}px">` + columns.filter((c) => c.open).map((c) =>
      `<span style="flex:${c.value};background:${c.color}" data-tip="${c.name}: ${money(c.value)} in ${plural(c.count, 'deal', 'deals')}"></span>`).join('') + '</div>';
  }

  // Shared pieces of markup. Each mockup styles them its own way.
  function card(d, { extra = '' } = {}) {
    const late = isLate(d);
    const closed = !isOpen(d);
    return `<article class="card${late ? ' is-late' : ''}${extra ? ' ' + extra : ''}" tabindex="0">
      <div class="card-name">${esc(d.name)}</div>
      <div class="card-org">${esc(d.org)}</div>
      <div class="card-foot">
        <span class="card-value">${money(d.value)}</span>
        ${closed ? '' : `<span class="card-prob" title="Probability of close">${d.prob}%</span>`}
      </div>
      <div class="card-date">${late ? '<span class="chip-late">Late</span>' : ''}<span>${closed ? (d.stage === 'won' ? 'Won ' : 'Lost ') + fmtDay(d.close) : fmtDate(d.close)}</span></div>
    </article>`;
  }

  function followRow(f) {
    const n = daysFrom(f.due);
    return `<li class="fu${n < 0 ? ' is-overdue' : ''}">
      <button class="fu-tick" aria-label="Mark done"></button>
      <div class="fu-body"><div class="fu-text">${esc(f.text)}</div><a class="fu-on" href="#">${f.kind === 'deal' ? 'on ' : 'with '}${esc(f.on)}</a></div>
      <div class="fu-due">${dueText(f.due)}</div>
    </li>`;
  }

  function activityRow(a) {
    return `<li class="act act-${a.type}">
      <span class="act-icon">${icon(a.type, 16)}</span>
      <div class="act-body"><div class="act-text">${esc(a.text)}</div><div class="act-meta"><a href="#">${a.kind === 'deal' ? 'on ' : 'with '}${esc(a.on)}</a></div></div>
      <time class="act-when">${fmtWhen(a.when)}</time>
    </li>`;
  }

  // A small hover tooltip for anything with data-tip.
  function bindTips() {
    const tip = document.createElement('div');
    tip.className = 'tip';
    document.body.appendChild(tip);
    document.addEventListener('mouseover', (e) => {
      const t = e.target.closest && e.target.closest('[data-tip]');
      if (!t) { tip.style.opacity = 0; return; }
      tip.textContent = t.getAttribute('data-tip');
      tip.style.opacity = 1;
    });
    document.addEventListener('mousemove', (e) => {
      tip.style.left = Math.min(e.pageX + 14, document.documentElement.scrollWidth - tip.offsetWidth - 8) + 'px';
      tip.style.top = e.pageY + 16 + 'px';
    });
  }

  window.MOCK = {
    TODAY, STAGES, S, deals, columns, board, months, won, funnel, followUps, activity, NAV,
    expected, isLate, money, moneyShort, fmtDate, fmtDay, plural, esc, icon,
    barChart, lineChart, stageBand, card, followRow, activityRow, bindTips,
  };
})();
