import { AnnotationEditorType, GlobalWorkerOptions, getDocument } from "./vendor/pdfjs/pdf.min.mjs";
import { EventBus, PDFLinkService, PDFViewer } from "./vendor/pdfjs/web/pdf_viewer.mjs";

const vendor = path => new URL(`./vendor/pdfjs/${path}`, import.meta.url).href;
GlobalWorkerOptions.workerSrc = vendor("pdf.worker.min.mjs");

function item(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function button(symbol, label) {
  const control = item("button", "pdf-control", symbol);
  control.type = "button";
  control.title = label;
  control.setAttribute("aria-label", label);
  control.disabled = true;
  return control;
}

export async function mountPdf(host, file, title, signal, position) {
  const bar = item("div", "pdf-bar");
  const previous = button("‹", "Previous page");
  const next = button("›", "Next page");
  const pageInput = item("input", "pdf-page-number");
  pageInput.type = "number";
  pageInput.min = "1";
  pageInput.value = "1";
  pageInput.disabled = true;
  pageInput.setAttribute("aria-label", "Current page");
  const total = item("span", "pdf-page-total", "/ —");
  const smaller = button("−", "Zoom out");
  const larger = button("+", "Zoom in");
  const fitWidth = button("Fit width", "Fit width");
  const download = item("a", "pdf-download", "Download PDF");
  download.href = file;
  download.download = `${title}.pdf`;
  bar.append(previous, pageInput, total, next, smaller, larger, fitWidth, download);

  const area = item("div", "pdf-area");
  const container = item("div", "pdf-container");
  container.tabIndex = 0;
  container.setAttribute("aria-label", title);
  container.append(item("div", "pdfViewer"));
  const status = item("p", "pdf-status", "Loading PDF…");
  status.setAttribute("role", "status");
  area.append(container, status);
  host.replaceChildren(bar, area);

  const eventBus = new EventBus();
  const linkService = new PDFLinkService({ eventBus });
  const pdfViewer = new PDFViewer({
    container, eventBus, linkService, abortSignal: signal,
    annotationEditorMode: AnnotationEditorType.DISABLE,
    imageResourcesPath: vendor("web/images/"),
  });
  linkService.setViewer(pdfViewer);
  const loadingTask = getDocument({
    url: file,
    cMapUrl: vendor("cmaps/"), cMapPacked: true,
    standardFontDataUrl: vendor("standard_fonts/"),
    wasmUrl: vendor("wasm/"), iccUrl: vendor("iccs/"),
  });

  signal.addEventListener("abort", () => {
    pdfViewer.setDocument(null);
    linkService.setDocument(null);
    loadingTask.destroy().catch(() => {});
  }, { once: true });

  const refreshPage = () => {
    pageInput.value = String(pdfViewer.currentPageNumber);
    previous.disabled = pdfViewer.currentPageNumber <= 1;
    next.disabled = pdfViewer.currentPageNumber >= pdfViewer.pagesCount;
  };
  eventBus.on("pagesinit", () => {
    pdfViewer.currentScaleValue = "page-width";
    if (position.page) {
      pdfViewer.currentPageNumber = position.page;
      const view = pdfViewer.getPageView(position.page - 1);
      if (position.y > 80) {
        container.scrollTop = view.div.offsetTop + (position.y - 18) * view.viewport.scale;
      }
    }
    pageInput.max = String(pdfViewer.pagesCount);
    total.textContent = `/ ${pdfViewer.pagesCount}`;
    for (const control of [pageInput, smaller, larger, fitWidth]) control.disabled = false;
    refreshPage();
  }, { signal });
  eventBus.on("pagechanging", refreshPage, { signal });
  eventBus.on("pagerendered", event => {
    status.hidden = !event.error;
    if (event.error) status.textContent = "This page could not be displayed. Download the PDF to view it.";
  }, { signal });
  previous.addEventListener("click", () => pdfViewer.previousPage());
  next.addEventListener("click", () => pdfViewer.nextPage());
  smaller.addEventListener("click", () => pdfViewer.decreaseScale());
  larger.addEventListener("click", () => pdfViewer.increaseScale());
  fitWidth.addEventListener("click", () => { pdfViewer.currentScaleValue = "page-width"; });
  pageInput.addEventListener("change", () => {
    const requested = pageInput.valueAsNumber;
    if (Number.isInteger(requested) && requested >= 1 && requested <= pdfViewer.pagesCount) {
      pdfViewer.currentPageNumber = requested;
    }
    refreshPage();
  });
  pageInput.addEventListener("keydown", event => {
    if (event.key === "Enter") pageInput.blur();
  });

  try {
    const document = await loadingTask.promise;
    if (signal.aborted) return;
    linkService.setDocument(document);
    pdfViewer.setDocument(document);
  } catch (error) {
    if (!signal.aborted) {
      console.error(error);
      status.textContent = "The preview could not be loaded. Download the PDF to view it.";
    }
  }
}
