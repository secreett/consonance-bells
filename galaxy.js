// Cloud saves through the galaxy.click iframe API. Outside galaxy this does nothing.
(function () {
  'use strict';
  const ORIGIN = 'https://galaxy.click', SLOT = 0;
  const inFrame = window.top !== window.self;
  const G = { state: 'none', ready: false, onCloud: null, onChange: null };
  const send = m => { if (inFrame) try { window.top.postMessage(m, ORIGIN); } catch (e) { /* not on galaxy */ } };
  const change = st => { G.state = st; if (G.onChange) G.onChange(); };

  const failed = d => change(d.message === 'no_account' ? 'off' : 'bad');
  let loading = false;
  // Nothing is uploaded until the player's cloud save has been compared with this one.
  function compare(text) { change('ok'); if (text && G.onCloud) G.onCloud(text); else G.ready = true; }

  window.addEventListener('message', e => {
    if (e.origin !== ORIGIN || !e.data || typeof e.data !== 'object') return;
    const d = e.data;
    if (d.type === 'save_list') {
      if (d.error) return failed(d);
      const slot = d.list && d.list[SLOT];
      // The list leaves out the content of saves over 8,000 bytes: those have to be loaded separately.
      if (slot && !slot.content) { loading = true; send({ action: 'load', slot: SLOT }); }
      else compare(slot && slot.content);
    }
    if (d.type === 'save_content' && loading && d.slot === SLOT) {
      loading = false;
      if (d.error && d.message !== 'empty_slot') return failed(d); // uploads stay off, the cloud save is safe
      compare(d.content);
    }
    if (d.type === 'saved') { if (d.error) failed(d); else change('ok'); }
  });

  G.start = () => { send({ action: 'supports', saving: true, save_manager: false }); send({ action: 'save_list' }); };
  G.save = (data, summary) => { if (G.ready) send({ action: 'save', slot: SLOT, label: 'Consonance', summary, data }); };
  window.Galaxy = G;
})();
