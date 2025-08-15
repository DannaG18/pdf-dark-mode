// Al hacer clic en el icono: si la pestaña actual es un PDF (o sospechoso de serlo),
// abre nuestro visor con ?url=<URL actual>. Si no es PDF, también puedes forzarlo.

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab || !tab.id || !tab.url) return;

  // Heurística simple: si la URL termina en .pdf o tiene tipo embed/pdf del visor nativo,
  // igual lo intentamos. En la práctica, cuando abres un PDF, la URL suele ser https://... .pdf
  const isLikelyPDF = /\.pdf(\?|$)/i.test(tab.url) || tab.url.startsWith("http");

  const viewerUrl = chrome.runtime.getURL("viewer.html") + "?url=" + encodeURIComponent(tab.url);

  if (isLikelyPDF) {
    // Abre en la misma pestaña
    chrome.tabs.update(tab.id, { url: viewerUrl });
  } else {
    // Como fallback, abre nueva pestaña (útil si se copia/pega un link)
    chrome.tabs.create({ url: viewerUrl });
  }
});
