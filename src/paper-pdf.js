const cdn = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/';
let renderer;
let currentDocument;
let currentUrl;

async function documentFor(url) {
  renderer ??= import(`${cdn}legacy/build/pdf.min.mjs`).then((library) => {
    library.GlobalWorkerOptions.workerSrc = `${cdn}legacy/build/pdf.worker.min.mjs`;
    return library;
  }).catch((error) => {
    renderer = undefined;
    throw error;
  });
  const library = await renderer;
  if (currentUrl !== url) {
    currentUrl = url;
    currentDocument = library.getDocument({ url, isEvalSupported: false, wasmUrl: `${cdn}wasm/` });
  }
  return currentDocument.promise;
}

export async function renderPaperPdf(panel) {
  const { file, page } = panel.dataset;
  const canvases = [...panel.querySelectorAll('canvas[data-pdf-page]')];
  const status = panel.querySelector('.paper-status');
  if (!file || !canvases.length || panel.dataset.rendering) return;
  panel.dataset.rendering = page;

  try {
    const pdf = await documentFor(file);
    for (const canvas of canvases) {
      if (!canvas.isConnected) return;
      const original = await pdf.getPage(Number(canvas.dataset.pdfPage));
      if (!canvas.isConnected) return;
      const natural = original.getViewport({ scale: 1 });
      const viewport = original.getViewport({ scale: Math.min(1.9, 1400 / natural.width) });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await original.render({ canvas, viewport }).promise;
      canvas.hidden = false;
      status.hidden = true;
    }
  } catch {
    if (!panel.isConnected) return;
    const frame = panel.querySelector('iframe');
    frame.hidden = false;
    frame.src = frame.dataset.src;
    status.hidden = false;
    status.textContent = 'Nếu trang không hiển thị, chọn Mở PDF để đọc đề.';
  }
}
