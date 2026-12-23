/* upgrade.js - load after fixes.js */
(function () {
  'use strict';
  const EEE = window.EEE;
  if (!EEE) return;
  const { db, $, el, money, toast } = EEE;
  const role = () => EEE.state.role;

  const style = document.createElement('style');
  style.textContent = `
#up-tick{display:flex;align-items:center;gap:10px;margin-bottom:10px;padding:9px 12px;border-radius:12px;background:#fffbeb;border:2px solid #fbbf24;overflow:hidden}
#up-tick[hidden]{display:none}
#up-tick b{color:#92400e;flex-shrink:0}
#up-tick .vp{flex:1;min-width:0;overflow:hidden;white-space:nowrap}
#up-tick span{display:inline-block;padding-left:100%;font-weight:700;color:#0f172a;animation:upmove linear infinite}
@keyframes upmove{to{transform:translateX(-100%)}}
body.up-student #dx-n .dx-notice{display:none}
`;
  document.head.appendChild(style);

  /* ---------- 1) scrolling notice headline ---------- */
  // The bar is placed as soon as the page opens, with the last notice saved
  // on this phone, so it does not appear late and push the dashboard down.
  const SAVED = 'eee13_tick';
  function setTick(bar, text) {
    const span = bar.querySelector('span');
    bar.hidden = !text;
    if (span.textContent !== text) {
      span.textContent = text;
      span.style.animationDuration = Math.max(12, Math.round(text.length / 5)) + 's';
    }
  }
  function tickBar() {
    let bar = $('up-tick');
    if (bar) return bar;
    const hello = $('hello');
    if (!hello) return null;
    bar = el('div', 'dx-sec'); bar.id = 'up-tick'; bar.hidden = true;
    bar.appendChild(el('b', '', '📢 Notice'));
    const vp = el('div', 'vp');
    vp.appendChild(el('span'));
    bar.appendChild(vp);
    hello.parentNode.insertBefore(bar, hello);
    let saved = '';
    try { saved = localStorage.getItem(SAVED) || ''; } catch (e) { /* ignore */ }
    setTick(bar, saved);
    return bar;
  }
  tickBar();

  async function ticker() {
    const bar = tickBar();
    if (!bar || !role()) return;
    document.body.classList.toggle('up-student', role() === 'student');
    const r = await db.from('notices').select('message').order('created_at', { ascending: false }).limit(10);
    if (r.error) return;
    const text = (r.data || []).map(n => n.message).join('     •     ');
    setTick(bar, text);
    try { localStorage.setItem(SAVED, text); } catch (e) { /* ignore */ }
  }

  /* ---------- 2) admin notification box with Approve / Reject ---------- */
  async function loadBox(box) {
    const [p, m] = await Promise.all([
      db.from('payments')
        .select('id, amount, method, sender_number, students(full_name, roll_no), payment_weeks(week_start)')
        .eq('status', 'pending').order('submitted_at', { ascending: true }),
      db.from('students').select('id', { count: 'exact', head: true }).eq('approved', false).eq('rejected', false)
    ]);
    box.innerHTML = '';
    box.appendChild(el('h2', '', 'Pending payments'));
    if (p.error) box.appendChild(el('p', 'err', 'Could not load: ' + p.error.message));
    else if (!p.data.length) box.appendChild(el('p', 'empty', 'No pending payments.'));

    (p.data || []).forEach(x => {
      const s = x.students || {};
      const item = el('div');
      item.style.cssText = 'border:1px solid #e2e8f0;border-radius:12px;padding:12px;margin-bottom:10px;';
      const line = (label, value) => {
        const d = el('div', '', label + ': ' + value);
        d.style.cssText = 'font-size:14px;margin-bottom:3px;word-break:break-word;';
        item.appendChild(d);
      };
      line('Student', s.full_name || '-');
      line('Roll', s.roll_no || '-');
      line('Method', x.method || '-');
      line('Sender number', x.sender_number || '-');
      line('Amount', money(x.amount));
      line('Weeks', EEE.weeksText((x.payment_weeks || []).map(w => w.week_start).sort()) || '-');

      const row = el('div');
      row.style.cssText = 'display:flex;gap:8px;margin-top:8px;';
      const ok = el('button', 'btn', 'Approve');
      const no = el('button', 'btn danger', 'Reject');
      ok.style.flex = no.style.flex = '1';
      async function decide(approve) {
        let note = null;
        if (approve) {
          if (!confirm('Approve ' + money(x.amount) + ' from ' + (s.full_name || 'this student') + '?')) return;
        } else {
          const reason = prompt('Why are you rejecting this payment? (the student will see this)');
          if (reason === null) return;
          note = reason.trim() || null;
        }
        ok.disabled = no.disabled = true;
        const res = await db.rpc('review_payment', { p_payment_id: x.id, p_approve: approve, p_note: note });
        if (res.error) { ok.disabled = no.disabled = false; toast('Could not save: ' + res.error.message); return; }
        toast(approve ? 'Payment approved.' : 'Payment rejected.');
        if (EEE.refresh) EEE.refresh();
        loadBox(box);
      }
      ok.addEventListener('click', () => decide(true));
      no.addEventListener('click', () => decide(false));
      row.appendChild(ok); row.appendChild(no);
      item.appendChild(row);
      box.appendChild(item);
    });

    const close = () => { const b = $('up-back'); if (b) b.remove(); };
    if (m.count) {
      const mb = el('button', 'btn full', 'Members to approve: ' + m.count);
      mb.addEventListener('click', () => { close(); EEE.showPage('students'); });
      box.appendChild(mb);
    }
    const c = el('button', 'btn ghost full', 'Close');
    c.style.marginTop = '8px';
    c.addEventListener('click', close);
    box.appendChild(c);
  }

  // runs before the old bell handler, for the admin only
  document.addEventListener('click', e => {
    if (!e.target.closest('#bell-btn') || role() !== 'admin') return;
    e.stopPropagation();
    const back = el('div', 'modal-back'); back.id = 'up-back';
    back.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.35);z-index:9999;';
    const box = el('div', 'card', 'Loading...');
    box.style.cssText = 'position:absolute;top:64px;right:12px;width:min(400px,calc(100% - 24px));max-height:calc(100% - 90px);overflow:auto;margin:0;box-sizing:border-box;';
    back.appendChild(box);
    back.addEventListener('click', ev => { if (ev.target === back) back.remove(); });
    document.body.appendChild(back);
    loadBox(box);
  }, true);

  /* ---------- 3) bKash / Nagad always visible for students ---------- */
  function payBar() {
    const bar = $('paybar');
    if (!bar || !role()) return;
    const hide = role() !== 'student';
    if (bar.hidden !== hide) bar.hidden = hide;
    const head = bar.querySelector('.payhead');
    const text = 'Tap bKash or Nagad to pay (this week or in advance)';
    if (head && EEE.fundInfo().started && head.textContent !== text) head.textContent = text;
  }
  const bar = $('paybar');
  if (bar) new MutationObserver(payBar).observe(bar, { attributes: true, childList: true, subtree: true });

  /* ---------- 4) week list must not jump when a week is ticked ---------- */
  document.addEventListener('change', e => {
    const cb = e.target;
    if (cb.type !== 'checkbox' || !cb.closest('.modal-back')) return;
    const box = cb.closest('.card');
    const list = cb.closest('label') && cb.closest('label').parentElement;
    if (!box || !list) return;
    const a = box.scrollTop, b = list.scrollTop;
    setTimeout(() => {
      const first = box.querySelector('label input[type="checkbox"]');
      if (first) first.closest('label').parentElement.scrollTop = b;
      box.scrollTop = a;
    }, 0);
  }, true);

  /* ---------- 5) no "Pay again" on rejected Cash payments ---------- */
  function noCashAgain() {
    document.querySelectorAll('#page-mypayments button').forEach(btn => {
      if (btn.textContent !== 'Pay again') return;
      const cash = Array.from(btn.parentElement.querySelectorAll('div')).some(d => d.textContent === 'Cash');
      if (cash) btn.remove();
    });
  }
  const pages = $('pages');
  if (pages) new MutationObserver(noCashAgain).observe(pages, { childList: true, subtree: true });

  const host = $('page-overview');
  const watch = new MutationObserver(() => { const n = $('dx-n'); if (n && !n.dataset.up) { n.dataset.up = '1'; new MutationObserver(ticker).observe(n, { childList: true }); ticker(); } });
  if (host) watch.observe(host, { childList: true, subtree: true });

  EEE.refreshHooks.push(ticker);
  EEE.refreshHooks.push(async () => payBar());
})();
