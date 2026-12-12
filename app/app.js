(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const tauri = window.__TAURI__;
  const boards = byId('boardsDialog');
  const page = byId('boardPage');
  const pdf = byId('pdfDialog');
  const toolbar = document.querySelector('.toolbar');
  const library = document.createElement('button');
  library.id = 'boardsBtn';
  library.type = 'button';
  library.textContent = '牌庫';
  library.setAttribute('aria-haspopup', 'dialog');
  library.setAttribute('aria-controls', boards.id);
  toolbar.setAttribute('role', 'group');
  toolbar.setAttribute('aria-label', '牌桌工具列');
  toolbar.insertBefore(library, byId('systemBtn'));
  document.querySelector('footer').remove();

  async function save(name, bytes) {
    const ext = name.split('.').pop();
    const path = await tauri.dialog.save({
      defaultPath: name,
      filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
    });
    if (path === null) return false;
    await tauri.fs.writeFile(path, bytes);
    return true;
  }

  window.bridgeApp = {
    shareBase: 'https://havelightii.github.io/bridgeDealer/',
    copy: text => tauri.clipboardManager.writeText(text),
    async saveImage(name, canvas) {
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      return save(name, new Uint8Array(await blob.arrayBuffer()));
    },
  };

  async function download(button, url, status) {
    button.disabled = true;
    status.textContent = '';
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error();
      if (await save(url.split('/').pop(), new Uint8Array(await res.arrayBuffer()))) {
        status.textContent = '已儲存檔案';
      }
    } catch {
      status.textContent = '儲存失敗，請再試一次。';
    } finally {
      button.disabled = false;
    }
  }
  byId('saveBoards').onclick = event => download(event.target, 'boards.zip', byId('boardsStatus'));
  byId('savePdf').onclick = event => download(event.target, pdf.dataset.file, byId('pdfStatus'));

  // Keep the table and its private deal in place while browsing static hands.
  async function showBoards(url) {
    const status = byId('boardsStatus');
    status.textContent = '';
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error();
      const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
      for (const a of doc.links) a.href = new URL(a.getAttribute('href'), url);
      page.replaceChildren(...doc.body.children);
      page.scrollTop = 0;
    } catch {
      status.textContent = '無法讀取牌庫，請再試一次。';
    }
  }
  library.onclick = () => {
    boards.showModal();
    showBoards(new URL('boards/index.html', location.href));
  };
  page.onclick = event => {
    const link = event.target.closest('a');
    if (link) {
      event.preventDefault();
      showBoards(link.href);
    }
  };

  byId('systemDialog').addEventListener('click', async event => {
    const link = event.target.closest('a[href*=".pdf"]');
    if (!link) return;
    event.preventDefault();
    pdf.dataset.file = link.getAttribute('href').split('#')[0];
    byId('pdfTitle').textContent = pdf.dataset.file.endsWith('card-2026.pdf') ? '2026 制度卡' : '2020 講義';
    byId('pdfStatus').textContent = '載入中…';
    pdf.showModal();
    try {
      const viewer = await import('./pdf.js');
      if (pdf.open) await viewer.openPage(pdf.dataset.file, Number(link.hash.slice(6)));
    } catch {
      byId('pdfStatus').textContent = '無法顯示原文，請儲存 PDF 後開啟。';
    }
  });

  if (/Android/.test(navigator.userAgent)) {
    tauri.app.onBackButtonPress(() => {
      if (pdf.open) pdf.close();
      else if (boards.open) {
        const up = page.querySelector('p a');
        if (up) up.click();
        else boards.close();
      } else if (byId('systemDialog').open) byId('systemDialog').close();
      else if (!byId('settingsPanel').hidden) byId('settingsBtn').click();
      else if (document.body.classList.contains('table-fullscreen')) byId('fullscreenBtn').click();
      else tauri.app.exit();
    });
  } else {
    tauri.event.listen('table-action', ({ payload }) => {
      if (document.querySelector('dialog[open]')) return;
      const control = byId(payload);
      if (control && toolbar.contains(control) && !control.hidden) control.click();
    });
  }
})();
