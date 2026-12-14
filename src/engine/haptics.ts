/**
 * Feedback tátil (vibração curta) para dispositivos móveis / Android WebView.
 * Seguro e silencioso em navegadores desktop sem suporte.
 */

export type HapticPattern = 'build' | 'road' | 'demolish' | 'level_up' | 'meteor' | 'alert';

function canVibrate(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function triggerHaptic(pattern: HapticPattern): void {
  if (!canVibrate()) return;
  try {
    switch (pattern) {
      case 'build':
        navigator.vibrate(14);
        break;
      case 'road':
        navigator.vibrate(8);
        break;
      case 'demolish':
        navigator.vibrate([18, 25, 18]);
        break;
      case 'level_up':
        navigator.vibrate([20, 40, 20, 40, 35]);
        break;
      case 'meteor':
        navigator.vibrate([45, 30, 80, 35, 50]);
        break;
      case 'alert':
        navigator.vibrate([25, 45, 25]);
        break;
    }
  } catch {
    // Ignora caso o navegador/dispositivo bloqueie vibração
  }
}
