/* Photos waiting for Claude to file: uploaded to the inbox folder on GitHub, with a note when you want them sorted. */
(function (root) {
  'use strict';
  const { h, $, toast } = root.UI, github = root.GitHub;
  let main = null;
  const live = () => main && main.isConnected && root.App.view === 'inbox';

  async function waiting() {
    const answer = await github.call('contents/inbox?ref=' + github.branch());
    if (answer.status === 404) return [];
    if (!answer.ok) throw new Error('GitHub did not answer. Check the connection or the token');
    return (await answer.json()).filter(file => /\.(jpe?g|png|webp|gif)$/i.test(file.name));
  }
  async function show(where) {
    main = where;
    const head = h('h1', null, 'Inbox');
    if (!github.ready()) {
      main.replaceChildren(head, h('p.empty', null, 'Photos go up through GitHub, so this device needs setting up first.'),
        h('p.centre', null, h('button.btn.solid', { type: 'button', onclick: () => root.App.settings() }, 'Set up this device')));
      return;
    }
    const drop = h('button.drop', { type: 'button', onclick: () => $('photos').click() }, 'Add photos of clothes', h('span', null, 'Claude names, tags and files them'));
    drop.addEventListener('dragover', event => event.preventDefault());
    drop.addEventListener('drop', event => { event.preventDefault(); upload(event.dataTransfer.files); });
    const list = h('div', null, h('p.count', null, 'Looking...'));
    main.replaceChildren(head, drop, list);
    try {
      const files = await waiting();
      if (!live()) return;
      list.replaceChildren(h('p.count', null, files.length + (files.length === 1 ? ' photo' : ' photos') + ' waiting'), files.length ? ask() : '',
        h('div.grid', null, files.map(file => h('article.card', null, h('img.photo', { src: file.download_url, alt: '', loading: 'lazy' }),
          h('div.card-text', null, h('button.link', { type: 'button', onclick: event => remove(file, event.target) }, 'Remove'))))));
    } catch (problem) { if (live()) list.replaceChildren(h('p.empty', null, problem.message)); }
  }
  function ask() {
    const note = h('input', { type: 'text', placeholder: 'Anything Claude should know? (optional)', 'aria-label': 'Note for Claude' });
    return h('form.ask', { onsubmit: async event => { event.preventDefault(); await request(note.value.trim()); } }, note, h('button.btn.solid', { type: 'submit' }, 'Ask Claude to file these'));
  }
  async function request(note) {
    const path = 'inbox/_request.txt';
    try {
      const held = await github.call('contents/' + path + '?ref=' + github.branch());
      const answer = await github.put(path, 'Processing requested', root.Alabaster.encode('Requested ' + new Date().toISOString() + '\n' + note), held.ok ? (await held.json()).sha : null);
      toast(answer.ok ? 'Asked. Tell Claude in chat to have it done now' : 'The request did not go through');
    } catch { toast('The request did not go through'); }
  }
  /** Asks a second time on the button itself, because a photo taken out of the inbox cannot be put back from here. */
  async function remove(file, button) {
    if (button.dataset.sure !== 'yes') { button.dataset.sure = 'yes'; button.textContent = 'Remove for good?'; return; }
    try {
      const answer = await github.call('contents/inbox/' + encodeURIComponent(file.name), { method: 'DELETE',
        body: JSON.stringify({ message: 'Remove from inbox', sha: file.sha, branch: github.branch() }) });
      toast(answer.ok ? 'Removed' : 'It could not be removed');
    } catch { toast('It could not be removed'); }
    if (live()) show(main);
  }
  /** Shrunk before it goes up. Drawing it again also drops the location a phone writes into a photo. */
  async function shrink(file) {
    const picture = await createImageBitmap(file, { imageOrientation: 'from-image' }), scale = Math.min(1, 1400 / Math.max(picture.width, picture.height));
    const canvas = h('canvas', { width: Math.round(picture.width * scale), height: Math.round(picture.height * scale) });
    canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
  }
  async function upload(chosen) {
    const files = [...chosen].filter(file => file.type.startsWith('image/')), failed = [];
    if (!files.length) return;
    for (const [at, file] of files.entries()) {
      toast('Uploading ' + (at + 1) + ' of ' + files.length);
      try {
        const answer = await github.put('inbox/' + Date.now() + '-' + (at + 1) + '.jpg', 'Inbox photo', await shrink(file));
        if (!answer.ok) failed.push(file.name);
      } catch { failed.push(file.name); }
    }
    toast(failed.length ? 'Did not upload: ' + failed.join(', ') : files.length + ' uploaded');
    if (live()) show(main);
  }
  root.Inbox = { show, upload };
})(window);
