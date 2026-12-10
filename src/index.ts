declare global { interface Window { customCards?: Array<Record<string, unknown>> } }
window.customCards = window.customCards || [];
export {};
