(function() {
    function activarModoOscuro() {
        if (document.getElementById("pdf-dark-mode-style")) return;

        let css = `
            embed[type="application/pdf"],
            canvas {
                filter: invert(1) hue-rotate(180deg) !important;
            }
            body {
                background-color: black !important;
            }
        `;

        let style = document.createElement("style");
        style.id = "pdf-dark-mode-style";
        style.textContent = css;
        document.head.appendChild(style);
    }

    function desactivarModoOscuro() {
        let style = document.getElementById("pdf-dark-mode-style");
        if (style) style.remove();
    }

    chrome.runtime.onMessage.addListener((msg) => {
        if (msg.action === "toggleDarkMode") {
            if (document.getElementById("pdf-dark-mode-style")) {
                desactivarModoOscuro();
                chrome.storage.local.set({ pdfDarkMode: false });
            } else {
                activarModoOscuro();
                chrome.storage.local.set({ pdfDarkMode: true });
            }
        }
    });

    chrome.storage.local.get("pdfDarkMode", ({ pdfDarkMode }) => {
        if (pdfDarkMode) {
            activarModoOscuro();
        }
    });
})();
