// aARgon3 2.7: Synthara v28 Jubilance, the chat panel. One file for the terminal (staff) and the store (customers).
//   Synthara.mount({ mode: 'staff' | 'customer', send(messages) → fetch Response (text/event-stream or JSON error), suggestions: [...] })
// The answer streams in. The conversation is kept for this tab only (sessionStorage), never on a server.
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // small, safe Markdown: headings, bold, italics, code, lists, links (https only)
  function md(src) {
    const inline = t => esc(t)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>')
      .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    const out = []; let list = null;
    const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
    for (const raw of String(src).split('\n')) {
      const line = raw.trimEnd();
      let m;
      if ((m = line.match(/^\s*[-*•]\s+(.*)/))) { if (list !== 'ul') { close(); out.push('<ul>'); list = 'ul'; } out.push(`<li>${inline(m[1])}</li>`); continue; }
      if ((m = line.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== 'ol') { close(); out.push('<ol>'); list = 'ol'; } out.push(`<li>${inline(m[1])}</li>`); continue; }
      close();
      if ((m = line.match(/^#{1,4}\s+(.*)/))) out.push(`<h4>${inline(m[1])}</h4>`);
      else if (line.trim()) out.push(`<p>${inline(line)}</p>`);
    }
    close();
    return out.join('');
  }
  const ORB = '<svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true"><defs><radialGradient id="syo" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="#d9c9ff"/><stop offset="1" stop-color="#7a5cff"/></radialGradient></defs><circle cx="16" cy="16" r="9" fill="url(#syo)"/><ellipse cx="16" cy="16" rx="14" ry="5.5" fill="none" stroke="#9ef0ff" stroke-width="1.4" transform="rotate(-24 16 16)"/></svg>';


  const CSS = `
.syn { --sy: #b18cff; --sy-rgb: 177,140,255; font-family: inherit; }
.syn *, .syn *::before, .syn *::after { box-sizing: border-box; } .syn-panel > * { max-width: none; margin: 0; }
.syn-fab { position: fixed; right: 22px; bottom: 22px; z-index: 900; display: inline-flex; align-items: center; gap: 8px; padding: 10px 16px 10px 12px; border-radius: 999px; border: 1px solid rgba(var(--sy-rgb), .55);
  background: linear-gradient(135deg, rgba(var(--sy-rgb), .28), rgba(92,225,255,.12)), #0b1424; color: #efe8ff; font: 600 14px/1 inherit; font-family: inherit; cursor: pointer; box-shadow: 0 10px 30px rgba(0,0,0,.45), 0 0 24px rgba(var(--sy-rgb), .25); }
.syn-fab:hover { border-color: var(--sy); } .syn.open .syn-fab { opacity: 0; pointer-events: none; }
.syn.staff .syn-fab span { display: none; } .syn.staff .syn-fab { padding: 10px; }
.syn-panel { position: fixed; right: 22px; bottom: 22px; z-index: 901; width: min(400px, calc(100vw - 28px)); height: min(600px, calc(100vh - 110px)); display: flex; flex-direction: column;
  border-radius: 22px; border: 1px solid rgba(var(--sy-rgb), .4); background: linear-gradient(180deg, rgba(var(--sy-rgb), .08), transparent 30%), #08111e; color: #e8f2ff; box-shadow: 0 24px 70px rgba(0,0,0,.6); overflow: hidden; }
.syn-panel[hidden] { display: none; }
.syn-head { display: flex; align-items: center; gap: 10px; padding: 12px 12px 12px 14px; border-bottom: 1px solid rgba(255,255,255,.08); }
.syn-head b { display: block; font-size: 15px; } .syn-head small { color: #9fb2c6; font-size: 11.5px; letter-spacing: .04em; } .syn-sp { flex: 1; }
.syn-orb { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; background: radial-gradient(circle, rgba(var(--sy-rgb), .25), transparent 70%); } .syn-orb.big { width: 64px; height: 64px; } .syn-orb.big svg { width: 44px; height: 44px; }
.syn-x { width: 30px; height: 30px; border-radius: 9px; border: 1px solid rgba(255,255,255,.1); background: rgba(0,0,0,.25); color: #b9c8d8; cursor: pointer; font: 600 13px inherit; }
.syn-x:hover { color: #fff; border-color: rgba(var(--sy-rgb), .5); }
.syn-log { flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 10px; scrollbar-width: thin; scrollbar-color: rgba(var(--sy-rgb), .35) transparent; }
.syn-m { max-width: 88%; padding: 9px 12px; border-radius: 16px; font-size: 14px; line-height: 1.5; word-wrap: break-word; }
.syn-m.user { align-self: flex-end; background: rgba(92,225,255,.14); border: 1px solid rgba(92,225,255,.25); border-bottom-right-radius: 6px; white-space: pre-wrap; }
.syn-m.assistant { align-self: flex-start; background: rgba(var(--sy-rgb), .09); border: 1px solid rgba(var(--sy-rgb), .22); border-bottom-left-radius: 6px; }
.syn-m p { margin: 0 0 6px; } .syn-m p:last-child { margin: 0; } .syn-m ul, .syn-m ol { margin: 4px 0 6px; padding-left: 20px; } .syn-m h4 { margin: 6px 0 4px; font-size: 14px; color: #dccfff; }
.syn-m code { font-family: ui-monospace, monospace; font-size: 12.5px; background: rgba(0,0,0,.35); padding: 1px 5px; border-radius: 5px; } .syn-m a { color: #9ef0ff; }
.syn-err { margin-top: 6px; color: #ffb3b3; font-size: 12.5px; }
.syn-dots { display: inline-flex; gap: 4px; } .syn-dots i { width: 6px; height: 6px; border-radius: 50%; background: var(--sy); animation: synB 1s infinite ease-in-out; } .syn-dots i:nth-child(2) { animation-delay: .15s; } .syn-dots i:nth-child(3) { animation-delay: .3s; }
@keyframes synB { 0%, 80%, 100% { opacity: .25; transform: translateY(0); } 40% { opacity: 1; transform: translateY(-3px); } }
.syn-hi { margin: auto 0; text-align: center; color: #c9d6e4; font-size: 14px; } .syn-hi p { margin: 10px 8px 14px; line-height: 1.5; } .syn-hi .syn-orb { margin: 0 auto; }
.syn-sugg { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; } .syn-sugg button { font: 500 13px inherit; font-family: inherit; padding: 7px 11px; border-radius: 999px; border: 1px solid rgba(var(--sy-rgb), .35); background: rgba(var(--sy-rgb), .08); color: #e8ddff; cursor: pointer; }
.syn-sugg button:hover { border-color: var(--sy); }
.syn-in { display: flex; gap: 8px; align-items: flex-end; padding: 10px 12px; border-top: 1px solid rgba(255,255,255,.08); }
.syn-in textarea { flex: 1; resize: none; min-height: 40px; max-height: 140px; padding: 10px 12px; border-radius: 14px; border: 1px solid rgba(255,255,255,.12); background: rgba(0,0,0,.3); color: #fff; font: 14px/1.4 inherit; font-family: inherit; outline: none; }
.syn-in textarea:focus { border-color: rgba(var(--sy-rgb), .6); }
.syn-in button { width: 40px; height: 40px; border-radius: 12px; border: 0; background: linear-gradient(135deg, #c9b3ff, #8e6dff); color: #170e33; font-size: 16px; cursor: pointer; } .syn-in button:disabled { opacity: .5; }
.syn-foot { padding: 0 14px 10px; font-size: 11.5px; color: #8ea3b8; }
@media (max-width: 760px) { .syn-panel { right: 0; bottom: 0; width: 100vw; height: 100dvh; border-radius: 0; } .syn-fab { right: 14px; bottom: 14px; } }
`;
  function style() { if (document.getElementById('syn-css')) return; const st = document.createElement('style'); st.id = 'syn-css'; st.textContent = CSS; document.head.appendChild(st); }
  function mount(o) {
    if (document.getElementById('syn')) return window.Synthara;
    style();
    const KEY = `synthara:${o.mode}`, staff = o.mode === 'staff';
    let msgs = []; try { msgs = JSON.parse(sessionStorage.getItem(KEY) || '[]'); } catch { msgs = []; }
    let busy = false, left = null;
    const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(msgs.slice(-30))); } catch {} };
    const root = document.createElement('div'); root.id = 'syn'; root.className = `syn ${staff ? 'staff' : 'customer'}`;
    root.innerHTML = `<button class="syn-fab" id="synFab" aria-label="Ask Synthara">${ORB}<span>${staff ? 'Synthara' : 'Ask Synthara'}</span></button>
      <div class="syn-panel" id="synPanel" hidden role="dialog" aria-label="Synthara">
        <div class="syn-head"><span class="syn-orb">${ORB}</span><div><b>Synthara</b><small>v28 Jubilance${staff ? ' · for staff' : ''}</small></div><span class="syn-sp"></span>
          <button class="syn-x" id="synNew" title="New conversation">↺</button><button class="syn-x" id="synClose" title="Close" aria-label="Close">✕</button></div>
        <div class="syn-log" id="synLog"></div>
        <form class="syn-in" id="synForm"><textarea id="synQ" rows="1" maxlength="2000" placeholder="${staff ? 'Ask about sales, plans, codes, deals…' : 'Ask about plans, prices, deals…'}"></textarea><button id="synGo" aria-label="Send">➤</button></form>
        <div class="syn-foot" id="synFoot">${staff ? 'Sees totals and counts only, never names or order numbers.' : 'Synthara can make mistakes. For your own order, use Your order.'}</div>
      </div>`;
    document.body.appendChild(root);
    const $ = id => root.querySelector('#' + id), log = $('synLog'), q = $('synQ');
    const paint = () => {
      log.innerHTML = msgs.length ? msgs.map(m => `<div class="syn-m ${m.role}">${m.role === 'assistant' ? (m.content ? md(m.content) : '<span class="syn-dots"><i></i><i></i><i></i></span>') : esc(m.content)}${m.error ? `<div class="syn-err">${esc(m.error)}</div>` : ''}</div>`).join('')
        : `<div class="syn-hi"><span class="syn-orb big">${ORB}</span><p>${staff ? "Hello! I'm Synthara. Ask me how the store is doing, which plans are selling, or how to set something up." : "Hello, I'm Synthara! Tell me what you'd like to do with Nexus '28 and I'll help you find the right plan."}</p>
          <div class="syn-sugg">${(o.suggestions || []).map(s => `<button type="button">${esc(s)}</button>`).join('')}</div></div>`;
      log.querySelectorAll('.syn-sugg button').forEach(b => b.onclick = () => ask(b.textContent));
      log.scrollTop = log.scrollHeight;
      $('synFoot').textContent = left != null ? `${left} question${left === 1 ? '' : 's'} left today` : (staff ? 'Sees totals and counts only, never names or order numbers.' : 'Synthara can make mistakes. For your own order, use Your order.');
    };
    async function ask(text) {
      text = String(text || '').trim(); if (!text || busy) return;
      busy = true; $('synGo').disabled = true;
      msgs.push({ role: 'user', content: text }); const a = { role: 'assistant', content: '' }; msgs.push(a); paint(); q.value = ''; fit();
      try {
        const res = await o.send(msgs.filter(m => m !== a && !m.error).map(({ role, content }) => ({ role, content })));
        const l = res.headers.get('x-synthara-left'); if (l !== null && l !== '') left = Number(l);
        if (!res.ok || !/event-stream/.test(res.headers.get('content-type') || '')) {
          const j = await res.json().catch(() => ({}));
          throw new Error(j.error || j.message || `Synthara couldn't answer (${res.status}).`);
        }
        const rd = res.body.getReader(), dec = new TextDecoder(); let buf = '';
        for (;;) {
          const { value, done } = await rd.read(); if (done) break;
          buf += dec.decode(value, { stream: true });
          let i;
          while ((i = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
            if (!line.startsWith('data:')) continue;
            const d = line.slice(5).trim(); if (d === '[DONE]') continue;
            try { const j = JSON.parse(d); const t = j.choices?.[0]?.delta?.content || ''; if (t) { a.content += t; paintLast(); } } catch {}
          }
        }
        if (!a.content.trim()) a.content = "I'm sorry, I didn't get an answer that time. Could you ask again?";
      } catch (e) {
        msgs.pop(); msgs.at(-1).error = e.message || 'Something went wrong.';
      }
      busy = false; $('synGo').disabled = false; save(); paint(); q.focus();
    }
    const paintLast = () => { const el = log.lastElementChild; if (el) el.innerHTML = md(msgs.at(-1).content); log.scrollTop = log.scrollHeight; };
    const fit = () => { q.style.height = 'auto'; q.style.height = Math.min(140, q.scrollHeight) + 'px'; };
    const open = (v = true) => { $('synPanel').hidden = !v; root.classList.toggle('open', v); if (v) { paint(); setTimeout(() => q.focus(), 30); } };
    $('synFab').onclick = () => open($('synPanel').hidden);
    $('synClose').onclick = () => open(false);
    $('synNew').onclick = () => { if (busy) return; msgs = []; save(); paint(); };
    $('synForm').onsubmit = e => { e.preventDefault(); ask(q.value); };
    q.oninput = fit;
    q.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(q.value); } if (e.key === 'Escape') open(false); };
    window.Synthara = { mount, open, ask: t => { open(true); ask(t); }, md };
    return window.Synthara;
  }
  window.Synthara = { mount, md };
  // store pages: <script src="assets/synthara.js" data-mount="store"></script> adds "Ask Synthara" (customer mode, no sign-in)
  const me = document.currentScript;
  if (me?.dataset.mount === 'store') {
    const go = () => { const CFG = window.A3_CONFIG || {}; if (!CFG.functions) return;
      mount({ mode: 'customer', suggestions: ['Which plan fits a team of 6?', "What's the difference between Pro and Max?", 'Any deals right now?', 'When are the stores open?'],
        send: messages => fetch(`${CFG.functions}/checkout`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CFG.storeKey }, body: JSON.stringify({ action: 'synthara', messages }) }) }); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
  }
})();
