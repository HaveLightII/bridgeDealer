import { getDocument, GlobalWorkerOptions } from './pdfjs/pdf.min.mjs';

const byId = id => document.getElementById(id);
const page = byId('pdfPage');
const status = byId('pdfStatus');
const zoom = byId('zoom');
let documentTask, current, number;

// WebKit cannot reliably start a module worker from the app's tauri: URL.
// Loading the handler alongside PDF.js uses its built-in same-thread transport.
if (location.protocol === 'tauri:') {
  await import('./pdfjs/pdf.worker.min.mjs');
} else {
  GlobalWorkerOptions.workerSrc = './pdfjs/pdf.worker.min.mjs';
}

async function render(n) {
  const doc = current;
  if (!doc || n < 1 || n > doc.numPages) return;
  number = n;
  byId('prevPage').disabled = n === 1;
  byId('nextPage').disabled = n === doc.numPages;
  byId('pageNumber').textContent = n + ' / ' + doc.numPages;
  status.textContent = '載入中…';
  try {
    const source = await doc.getPage(n);
    const viewport = source.getViewport({ scale: 1900 / source.getViewport({ scale: 1 }).width });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await source.render({ canvas, viewport }).promise;
    if (current !== doc || n !== number) return;
    page.replaceChildren(canvas);
    page.scrollTo(0, 0);
    status.textContent = '';
  } catch {
    if (doc === current) status.textContent = '無法顯示此頁，請儲存 PDF 後開啟。';
  }
}

byId('prevPage').onclick = () => render(number - 1);
byId('nextPage').onclick = () => render(number + 1);
zoom.onclick = () => {
  const enlarged = page.classList.toggle('enlarged');
  zoom.textContent = enlarged ? '縮小' : '放大';
  zoom.setAttribute('aria-pressed', String(enlarged));
};

byId('pdfDialog').addEventListener('close', () => {
  current = null;
  documentTask?.destroy();
  documentTask = null;
  page.replaceChildren();
  if (page.classList.contains('enlarged')) zoom.click();
});

export async function openPage(file, n) {
  byId('prevPage').disabled = byId('nextPage').disabled = true;
  byId('pageNumber').textContent = '';
  const response = await fetch(file);
  if (!response.ok) throw new Error();
  if (!byId('pdfDialog').open) return;
  const task = getDocument({
    data: new Uint8Array(await response.arrayBuffer()),
    cMapUrl: new URL('./pdfjs/cmaps/', location.href).href,
    cMapPacked: true,
    standardFontDataUrl: new URL('./pdfjs/standard_fonts/', location.href).href,
    isEvalSupported: false,
    useWasm: false,
  });
  documentTask = task;
  try {
    const doc = await task.promise;
    if (documentTask !== task) return;
    current = doc;
    await render(n);
  } catch (error) {
    if (documentTask === task) throw error;
  }
}
