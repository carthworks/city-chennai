export interface PostcardMeta {
  simClock: string;
  phase: string;
  isMonsoon: boolean;
  subtitle?: string;
}

/**
 * Composites a clean editorial Singara Chennai postcard caption over a captured
 * WebGL canvas frame and triggers a PNG download.
 */
export async function exportChennaiPostcard(
  dataUrl: string,
  meta: PostcardMeta
): Promise<boolean> {
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = dataUrl;
    });

    const scale = Math.min(1, 1920 / Math.max(1, img.width));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    ctx.drawImage(img, 0, 0, w, h);

    // Subtle bottom gradient scrim for legible caption
    const scrimH = Math.round(h * 0.2);
    const grad = ctx.createLinearGradient(0, h - scrimH, 0, h);
    grad.addColorStop(0, 'rgba(8, 17, 34, 0)');
    grad.addColorStop(1, 'rgba(8, 17, 34, 0.72)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, h - scrimH, w, scrimH);

    // Clean inner frame border
    const inset = Math.max(10, Math.round(w * 0.014));
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = Math.max(1, Math.round(w * 0.0014));
    ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);

    const padX = Math.max(22, Math.round(w * 0.028));
    const bottomY = h - Math.max(20, Math.round(h * 0.032));
    const titleSize = Math.max(20, Math.round(w * 0.024));
    const metaSize = Math.max(11, Math.round(w * 0.011));

    // Bottom-left Singara Chennai signature
    ctx.textBaseline = 'bottom';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#faf7f0';
    ctx.font = `400 ${titleSize}px "Instrument Serif", Georgia, serif`;
    ctx.fillText('Singara Chennai', padX, bottomY - metaSize * 1.45);

    ctx.fillStyle = 'rgba(240, 246, 252, 0.84)';
    ctx.font = `500 ${metaSize}px "JetBrains Mono", monospace`;
    const sub = meta.subtitle
      ? `/ ${meta.subtitle.toUpperCase()}`
      : '/ CITY NON-SLEEPS 3D';
    ctx.fillText(sub, padX, bottomY);

    // Bottom-right timestamp & credit
    ctx.textAlign = 'right';
    ctx.fillStyle = '#faf7f0';
    ctx.font = `500 ${metaSize}px "JetBrains Mono", monospace`;
    const stamp = `${meta.simClock} IST · ${meta.phase.toUpperCase()}${
      meta.isMonsoon ? ' · MONSOON' : ''
    }`;
    ctx.fillText(stamp, w - padX, bottomY - metaSize * 1.45);

    ctx.fillStyle = 'rgba(240, 246, 252, 0.72)';
    ctx.font = `400 ${Math.max(10, Math.round(metaSize * 0.9))}px "JetBrains Mono", monospace`;
    ctx.fillText('github.com/carthworks', w - padX, bottomY);

    const outUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = outUrl;
    a.download = `singara-chennai-${meta.simClock.replace(':', '')}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  } catch {
    return false;
  }
}
