// Configuración del worker de PDF.js
pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL("lib/pdf.worker.min.js");

const viewerEl = document.getElementById("viewer");
const pageNumEl = document.getElementById("pageNum");
const pageCountEl = document.getElementById("pageCount");
const zoomLabelEl = document.getElementById("zoomLabel");
const btnPrev = document.getElementById("prev");
const btnNext = document.getElementById("next");
const btnZoomIn = document.getElementById("zoomIn");
const btnZoomOut = document.getElementById("zoomOut");
const btnToggleBW = document.getElementById("toggleBW");
const intensitySlider = document.getElementById("intensitySlider");
const intensityLabel = document.getElementById("intensityLabel");
const linkOriginal = document.getElementById("openOriginal");

// Estado
let pdfDoc = null;
let currentPage = 1;
let scale = 1.0;
let bwEnabled = true; // por defecto B/N activado
let nightIntensity = 1.0; // intensidad del modo noche (0 = normal, 1 = completo)
let originalUrl = "";

// Extrae ?url=...
function getPdfUrl() {
    const params = new URLSearchParams(location.search);
    // Decode por si llega encoded
    const u = params.get("url") || "";
    try { return decodeURIComponent(u); } catch { return u; }
}

// Convierte URLs de Google Drive a enlace directo de descarga
function normalizeDriveUrl(u) {
    if (!u.includes("drive.google.com")) return u;

    // /file/d/ID/...
    let m = u.match(/\/file\/d\/([^/]+)/);
    if (m && m[1]) {
        return `https://drive.google.com/uc?export=download&id=${m[1]}`;
    }

    // ?id=ID
    m = u.match(/[?&]id=([^&]+)/);
    if (m && m[1]) {
        return `https://drive.google.com/uc?export=download&id=${m[1]}`;
    }

    // Si ya es uc?export=download, lo dejamos
    if (u.includes("/uc?") && u.includes("export=download")) return u;

    // Si es /view pero no matcheó arriba, lo dejamos tal cual
    return u;
}

// Aplica el filtro de modo noche con intensidad variable
function applyNightModeFilter(canvas) {
    if (!bwEnabled) {
        canvas.style.filter = 'none';
        return;
    }

    // Calculamos los valores del filtro basados en la intensidad
    const invertValue = nightIntensity;
    const grayscaleValue = nightIntensity;
    const brightnessValue = 1 - (nightIntensity * 0.3); // Reducir brillo gradualmente
    const contrastValue = 1 + (nightIntensity * 0.2); // Aumentar contraste gradualmente

    canvas.style.filter = `
        invert(${invertValue})
        grayscale(${grayscaleValue})
        brightness(${brightnessValue})
        contrast(${contrastValue})
    `.replace(/\s+/g, ' ').trim();
}

// Actualiza todos los canvas con el filtro actual
function updateAllCanvasFilters() {
    document.querySelectorAll("#viewer canvas").forEach(canvas => {
        applyNightModeFilter(canvas);
    });
}

// Renderiza una página específica
async function renderPage(num) {
    const page = await pdfDoc.getPage(num);
    const viewport = page.getViewport({ scale });

    let pageContainer = document.querySelector(`.page[data-num="${num}"]`);
    if (!pageContainer) {
        pageContainer = document.createElement("div");
        pageContainer.className = "page";
        pageContainer.dataset.num = String(num);
        const canvas = document.createElement("canvas");
        canvas.dataset.num = String(num);
        pageContainer.appendChild(canvas);
        viewerEl.appendChild(pageContainer);
    }

    const canvas = pageContainer.querySelector("canvas");
    const context = canvas.getContext("2d", { alpha: false });

    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);

    // Render PDF en canvas
    await page.render({
        canvasContext: context,
        viewport
    }).promise;

    // Aplica el filtro de modo noche
    applyNightModeFilter(canvas);

    // Actualiza UI
    pageNumEl.textContent = String(num);
}

// Renderiza todas las páginas (simple y efectivo)
async function renderAllPages() {
    viewerEl.innerHTML = "";
    for (let i = 1; i <= pdfDoc.numPages; i++) {
        await renderPage(i);
    }
    pageCountEl.textContent = String(pdfDoc.numPages);
}

// Controles
btnPrev.addEventListener("click", async () => {
    if (currentPage <= 1) return;
    currentPage--;
    await renderPage(currentPage);
    scrollIntoView(currentPage);
});

btnNext.addEventListener("click", async () => {
    if (currentPage >= pdfDoc.numPages) return;
    currentPage++;
    await renderPage(currentPage);
    scrollIntoView(currentPage);
});

btnZoomIn.addEventListener("click", async () => {
    scale = Math.min(5, scale * 1.2);
    zoomLabelEl.textContent = Math.round(scale * 100) + "%";
    await renderAllPages();
});

btnZoomOut.addEventListener("click", async () => {
    scale = Math.max(0.2, scale / 1.2);
    zoomLabelEl.textContent = Math.round(scale * 100) + "%";
    await renderAllPages();
});

btnToggleBW.addEventListener("click", () => {
    bwEnabled = !bwEnabled;
    btnToggleBW.textContent = bwEnabled ? "B/N ✓" : "B/N";
    updateAllCanvasFilters();
    
    // Mostrar/ocultar el slider basado en el estado del modo B/N
    const intensityControls = document.getElementById("intensityControls");
    if (intensityControls) {
        intensityControls.style.display = bwEnabled ? "flex" : "none";
    }
});

// Control de intensidad del modo noche
if (intensitySlider) {
    intensitySlider.addEventListener("input", (e) => {
        nightIntensity = parseFloat(e.target.value);
        intensityLabel.textContent = Math.round(nightIntensity * 100) + "%";
        updateAllCanvasFilters();
    });

    // Inicializar el slider
    intensitySlider.value = nightIntensity;
    intensityLabel.textContent = Math.round(nightIntensity * 100) + "%";
}

// Auto-scroll a la página actual
function scrollIntoView(num) {
    const el = document.querySelector(`.page[data-num="${num}"]`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}

// Carga/descarga del PDF con permisos de extensión
async function loadPdf(url) {
    originalUrl = url;
    linkOriginal.href = url;

    // En Drive privado necesitamos cookies -> include
    const res = await fetch(url, { credentials: "include", cache: "no-store" });
    if (!res.ok) throw new Error("No se pudo cargar el PDF: " + res.status);

    const buf = await res.arrayBuffer();
    pdfDoc = await pdfjsLib.getDocument({ data: buf }).promise;

    pageCountEl.textContent = String(pdfDoc.numPages);
    zoomLabelEl.textContent = Math.round(scale * 100) + "%";
    await renderAllPages();
}

// Init
(async function init() {
    try {
        let url = getPdfUrl();
        if (!url) {
            viewerEl.innerHTML = "<p style='color:#fff'>No se proporcionó URL del PDF. Abre un PDF y pulsa el botón de la extensión.</p>";
            return;
        }

        // Conversión especial para Google Drive
        if (url.includes("drive.google.com")) {
            const match = url.match(/\/file\/d\/([^/]+)\//);
            if (match && match[1]) {
                url = `https://drive.google.com/uc?export=download&id=${match[1]}`;
            }

            // Manejo extra para enlaces con confirm token
            const confirmMatch = url.match(/confirm=([^&]+)/);
            if (confirmMatch && confirmMatch[1]) {
                const fileIdMatch = url.match(/id=([^&]+)/);
                if (fileIdMatch && fileIdMatch[1]) {
                    url = `https://drive.google.com/uc?export=download&confirm=${confirmMatch[1]}&id=${fileIdMatch[1]}`;
                }
            }
        }

        await loadPdf(url);

        // Inicializar el estado del botón B/N
        btnToggleBW.textContent = bwEnabled ? "B/N ✓" : "B/N";
        
        // Mostrar/ocultar controles de intensidad según el estado inicial
        const intensityControls = document.getElementById("intensityControls");
        if (intensityControls) {
            intensityControls.style.display = bwEnabled ? "flex" : "none";
        }

    } catch (err) {
        console.error("viewer init error:", err);
        viewerEl.innerHTML = "<p style='color:#fff'>Error al cargar el PDF. Revisa que la URL sea accesible.</p>";
    }
})();