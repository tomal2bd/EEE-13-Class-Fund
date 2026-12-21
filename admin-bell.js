/* admin-bell.js : admin-এর জন্য পেমেন্ট বেল (Approve / Reject) */
(function () {
  'use strict';
  const EEE = window.EEE;
  if (!EEE) return;
  const { db, $, el, money, toast } = EEE;
  const isAdmin = () => EEE.state.role === 'admin';

  const style = document.createElement('style');
  style.textContent = `
  #abell{position:fixed;right:16px;bottom:calc(20px + env(safe-area-inset-bottom,0px));z-index:900;width:56px;height:56px;border-radius:50%;border:0;background:#064e3b;color:#fff;font-size:26px;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.3)}
  #abell b{position:absolute;top:-4px;right:-4px;min-width:22px;padding:0 5px;border-radius:999px;background:#dc2626;color:#fff;font:700 13px/22px sans-serif}
  #abell-panel{position:fixed;right:12px;bottom:calc(86px + env(safe-area-inset-bottom,0px));z-index:900;width:min(380px,calc(100vw - 24px));max-height:70vh;overflow-y:auto;background:#fff;color:#0f172a;border:1px solid #cbd5e1;border-radius:14px;box-shadow:0 14px 40px rgba(0,0,0,.25);padding:14px}
  #abell[hidden],#abell b[hidden],#abell-panel[hidden]{display:none}
  .abell-item{border-top:1px solid #e2e8f0;padding:12px 0;font-size:14px;line-height:1.6}
  .abell-item strong{font-size:16px}
  .abell-row{display:flex;gap:8px;margin-top:8px}
  .abell-row button{flex:1;padding:10px;border:0;border-radius:8px;color:#fff;font-weight:700;cursor:pointer}
  .abell-row button:disabled{opacity:.5;cursor:default}`;
  document.head.appendChild(style);

  const bell = el('button');
  bell.id = 'abell';
  bell.type = 'button';
  bell.setAttribute('aria-label', 'Pending payments');
  bell.appendChild(el('span', '', '🔔'));
  const badge = el('b', '', '0');
  bell.appendChild(badge);
  const panel = el('div');
  panel.id = 'abell-panel';
  bell.hidden = panel.hidden = badge.hidden = true;
  document.body.appendChild(bell);
  document.body.appendChild(panel);

  let rows = [];
  let error = '';
  let busy = false;

  function draw() {
    badge.textContent = String(rows.length);
    badge.hidden = !rows.length;
    const top = panel.scrollTop;
    panel.innerHTML = '';
    panel.appendChild(el('strong', '', 'অনুমোদনের অপেক্ষায়: ' + rows.length));
    if (error) panel.appendChild(el('p', 'err', 'লোড করা যায়নি: ' + error));
    else if (!rows.length) panel.appendChild(el('p', '', 'এখন কোনো পেন্ডিং পেমেন্ট নেই।'));

    rows.forEach(p => {
      const s = p.students || {};
      const weeks = (p.payment_weeks || []).map(w => w.week_start).sort();
      const item = el('div', 'abell-item');
      item.appendChild(el('strong', '', (s.full_name || '-') + (s.roll_no ? ' (Roll ' + s.roll_no + ')' : '')));
      item.appendChild(el('div', '', (p.method || '-') + ' · ' + (p.sender_number || '-') + ' · ' + money(p.amount)));
      item.appendChild(el('div', '', 'সপ্তাহ: ' + (EEE.weeksText(weeks) || '-')));
      item.appendChild(el('div', '', EEE.fmtTime(p.submitted_at)));
      const row = el('div', 'abell-row');
      const ok = el('button', '', '✅ Approve');
      const no = el('button', '', '❌ Reject');
      ok.type = no.type = 'button';
      ok.style.background = '#059669';
      no.style.background = '#dc2626';
      ok.disabled = no.disabled = busy;
      ok.addEventListener('click', () => decide(p, true));
      no.addEventListener('click', () => decide(p, false));
      row.appendChild(ok);
      row.appendChild(no);
      item.appendChild(row);
      panel.appendChild(item);
    });
    panel.scrollTop = top;
  }

  async function load() {
    if (!isAdmin()) return;
    const r = await db.from('payments')
      .select('id, amount, method, sender_number, submitted_at, students(full_name, roll_no), payment_weeks(week_start)')
      .eq('status', 'pending')
      .order('submitted_at', { ascending: true });
    if (!isAdmin()) return;
    error = r.error ? r.error.message : '';
    if (!r.error) {
      rows = r.data || [];
      EEE.setBadge('review', rows.length);
    }
    draw();
  }

  async function decide(p, approve) {
    if (busy) return;
    const name = (p.students && p.students.full_name) || 'this student';
    let note = null;
    if (approve) {
      if (!confirm(name + ': ' + money(p.amount) + ' (' + p.sender_number + ')\nস্টেটমেন্টে মিলিয়ে দেখেছেন? Approve করবেন?')) return;
    } else {
      const reason = prompt(name + ': বাতিল করার কারণ লিখুন (স্টুডেন্ট দেখতে পাবে)');
      if (reason === null) return;
      note = reason.trim() || null;
    }
    busy = true;
    draw();
    try {
      // অন্য জায়গা থেকে আগেই approve/reject হয়ে থাকলে আবার করবে না
      const now = await db.from('payments').select('status').eq('id', p.id).single();
      if (now.error) toast('Could not check: ' + now.error.message);
      else if (now.data.status !== 'pending') toast('This payment was already reviewed.');
      else {
        const res = await db.rpc('review_payment', { p_payment_id: p.id, p_approve: approve, p_note: note });
        if (res.error) toast('Could not save: ' + res.error.message);
        else toast(approve ? 'Payment approved.' : 'Payment rejected.');
      }
      await load();
      if (EEE.refresh) await EEE.refresh();
    } finally {
      busy = false;
      draw();
    }
  }

  bell.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    if (!panel.hidden) load();
  });

  // শুধু admin লগইন থাকলে বেল দেখাবে, logout করলে সব মুছে যাবে
  function sync() {
    const on = isAdmin();
    if (on && bell.hidden) {
      bell.hidden = false;
      load();
    } else if (!on && !bell.hidden) {
      bell.hidden = panel.hidden = true;
      rows = [];
      panel.innerHTML = '';
    }
  }
  setInterval(sync, 1000);
  setInterval(() => { if (!busy) load(); }, 30000);
  EEE.refreshHooks.push(async () => { sync(); await load(); });
})();
