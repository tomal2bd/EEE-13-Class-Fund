/* upgrade.js - load after fixes.js */
(function () {
  'use strict';
  const EEE = window.EEE;
  if (!EEE) return;
  const { db, $, el, money, toast } = EEE;
  const role = () => EEE.state.role;

  /* "body #page-overview" makes these rules win over the older ones */
  const style = document.createElement('style');
  style.textContent = `
/* notice bar */
#up-tick{display:block;width:100%;box-sizing:border-box;margin:0 0 10px;padding:10px 14px;border-radius:14px;background:#fffbeb;border:2px solid #fbbf24;text-align:left;font-family:inherit;cursor:pointer}
#up-tick[hidden]{display:none}
#up-tick b{display:block;color:#92400e;font-size:13px;margin-bottom:3px}
#up-tick .msg{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;color:#0f172a;font-size:15px;font-weight:600;line-height:1.45;overflow-wrap:anywhere}
#up-tick small{display:block;margin-top:4px;color:#92400e;font-size:12px;font-weight:700}
body.up-student #dx-n .dx-notice{display:none}

/* small greeting with date, no clock */
body #page-overview #hello{--os:30px;--or:18px;min-height:0;padding:10px 60px 10px 14px;margin-bottom:10px;border-radius:14px}
body #page-overview #hello .hello-t{display:none}
body #page-overview #hello .hello-l{background:none;border:0;padding:0;min-width:0;-webkit-backdrop-filter:none;backdrop-filter:none}
body #page-overview #hello .hello-g{font-size:17px;overflow-wrap:anywhere}
body #page-overview #hello .hello-m{margin-top:3px;padding:0;background:none;border:0;font-size:12.5px;flex-wrap:wrap}

/* fund section */
body #page-overview #stats{grid-template-columns:minmax(0,1fr)}
#up-status{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 10px;padding:10px 14px;background:#fff;border:1px solid #e2e8f0;border-radius:12px;font-size:14px;font-weight:700;color:#0f172a}
#up-status[hidden]{display:none}

/* bKash / Nagad: the label stays inside the button */
body #page-overview #paybar{grid-template-columns:repeat(2,minmax(0,1fr))}
body #page-overview #paybar .paybtn{display:flex;flex-direction:column;justify-content:flex-end;width:100%;min-width:0;height:auto;min-height:100px;margin:0;padding:56px 8px 8px;box-sizing:border-box;background-position:center 12px;text-indent:0;overflow:hidden}
body #page-overview #paybar .paybtn small{position:static;display:block;width:100%;box-sizing:border-box;margin:0;padding:8px 4px;font-size:13px;line-height:1.3;white-space:nowrap;text-align:center}

/* compact cover page card */
body #page-overview #cover-promo{flex-wrap:nowrap;gap:14px;padding:12px 14px;cursor:pointer}
body #page-overview #cover-promo img{width:52px}
body #page-overview #cover-promo .cv-pt{min-width:0}
body #page-overview #cover-promo h3{font-size:16px;margin:0 0 8px}
body #page-overview #cover-promo .btn{display:inline-block;padding:8px 16px;font-size:14px}

/* nothing wider than the phone */
#page-overview #feed .fmain{min-width:0;overflow-wrap:anywhere}
.top{gap:6px}
.top .tl{min-width:0}
.top .user{flex-shrink:0;gap:6px}
@media(max-width:420px){.top .who{display:none}}
`;
  document.head.appendChild(style);

  /* ---------- 1) notice bar: tap to read the full text ---------- */
  // The last notices are saved on this phone, so the bar appears at once.
  const SAVED = 'eee13_notices';
  let notices = [];
  function setTick(bar) {
    bar.hidden = !notices.length;
    if (!notices.length) return;
    bar.querySelector('.msg').textContent = notices[0].message;
    bar.querySelector('small').textContent = notices.length > 1
      ? 'Tap to read all ' + notices.length + ' notices' : 'Tap to read the full notice';
  }
  function openNotices() {
    const back = el('div', 'modal-back');
    back.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;';
    const box = el('div', 'card');
    box.style.cssText = 'width:100%;max-width:440px;max-height:100%;overflow:auto;margin:0;box-sizing:border-box;';
    box.appendChild(el('h2', '', 'Notices'));
    notices.forEach(n => {
      const item = el('div');
      item.style.cssText = 'padding:10px 0;border-bottom:1px solid #e2e8f0;';
      const msg = el('div', '', n.message);
      msg.style.cssText = 'font-size:16px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere;';
      const when = el('div', '', EEE.fmtTime(n.created_at));
      when.style.cssText = 'font-size:12px;color:#92400e;margin-top:4px;';
      item.appendChild(msg); item.appendChild(when);
      box.appendChild(item);
    });
    const close = el('button', 'btn full', 'Close');
    close.style.marginTop = '12px';
    close.addEventListener('click', () => back.remove());
    box.appendChild(close);
    back.addEventListener('click', e => { if (e.target === back) back.remove(); });
    back.appendChild(box);
    document.body.appendChild(back);
  }
  function tickBar() {
    let bar = $('up-tick');
    if (bar) return bar;
    const hello = $('hello');
    if (!hello) return null;
    bar = el('button', 'dx-sec'); bar.id = 'up-tick'; bar.type = 'button'; bar.hidden = true;
    bar.appendChild(el('b', '', '📢 Notice'));
    bar.appendChild(el('span', 'msg'));
    bar.appendChild(el('small'));
    bar.addEventListener('click', openNotices);
    hello.parentNode.insertBefore(bar, hello);
    try { notices = JSON.parse(localStorage.getItem(SAVED)) || []; } catch (e) { notices = []; }
    setTick(bar);
    return bar;
  }
  tickBar();

  async function ticker() {
    const bar = tickBar();
    if (!bar || !role()) return;
    document.body.classList.toggle('up-student', role() === 'student');
    const r = await db.from('notices').select('message, created_at').order('created_at', { ascending: false }).limit(10);
    if (r.error) return;
    notices = r.data || [];
    setTick(bar);
    try { localStorage.setItem(SAVED, JSON.stringify(notices)); } catch (e) { /* ignore */ }
  }

  /* ---------- dashboard order ---------- */
  // header, notice, greeting, fund (balance, my status, bKash/Nagad), cover, live payments
  function arrange() {
    const stats = $('stats'), pay = $('paybar'), feed = $('feed');
    if (!stats || !pay || !feed) return;
    const st = el('div', 'dx-sec'); st.id = 'up-status'; st.hidden = true;
    stats.after(st);
    const promo = $('cover-promo');
    if (promo) {
      pay.after(promo);
      const img = promo.querySelector('img');
      const text = el('div', 'cv-pt');
      text.appendChild(el('h3', '', 'Lab Report Cover Page'));
      text.appendChild(el('span', 'btn', 'Create Cover Page'));
      promo.replaceChildren(...[img, text].filter(Boolean));
      promo.setAttribute('role', 'button');
      promo.tabIndex = 0;
      promo.addEventListener('click', () => EEE.showPage('cover'));
      promo.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); EEE.showPage('cover'); }
      });
    }
    // the admin's notice form moves below live payments
    const n = $('dx-n');
    if (n) feed.closest('.card').after(n);
  }
  arrange();

  // my payment status this week (taken from the "This week" card made by dash.js)
  function myStatus() {
    const box = $('up-status');
    if (!box) return;
    const badge = role() === 'student' && document.querySelector('#dx-b .card .dx-badge');
    box.hidden = !badge;
    if (!badge) return;
    box.replaceChildren(el('span', '', 'My payment this week'), badge.cloneNode(true));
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

  const n = $('dx-n'), b = $('dx-b');
  if (n) new MutationObserver(ticker).observe(n, { childList: true });
  if (b) new MutationObserver(myStatus).observe(b, { childList: true });

  EEE.refreshHooks.push(ticker);
  EEE.refreshHooks.push(async () => { payBar(); myStatus(); });
})();
