// Applies the saved theme before first paint (no inline script allowed by the CSP).
try { const v = localStorage.getItem('pdfos.theme'); if (v === 'light' || v === 'dark' || v === 'warm') document.documentElement.dataset.theme = v; } catch { /* storage blocked */ }
