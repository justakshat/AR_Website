type CompileData = { matchingData?: { maximaPoints?: unknown[]; minimaPoints?: unknown[] }[] };
type Compiler = { compileImageTargets(images: HTMLImageElement[], progress: (value: number) => void): Promise<CompileData[]>; exportData(): ArrayBuffer };
export type DetectionController = {
  addImageTargetsFromBuffer(buffer: ArrayBuffer): unknown;
  dummyRun(input: HTMLVideoElement): void;
  detect(input: HTMLVideoElement): Promise<{ featurePoints: unknown[] }>;
  match(points: unknown[], index: number): Promise<{ modelViewTransform: unknown }>;
  dispose(): void;
  worker: Worker;
};
declare global { interface Window { MINDAR?: { IMAGE: { Compiler: new () => Compiler; Controller: new (options: { inputWidth: number; inputHeight: number }) => DetectionController } } } }
const scripts = new Map<string, Promise<void>>();
export function loadScript(src: string, module = false): Promise<void> {
  const found = scripts.get(src);
  if (found) return found;
  const promise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    if (module) script.type = 'module';
    script.onload = () => resolve();
    script.onerror = () => { scripts.delete(src); script.remove(); reject(new Error('Could not load the scanner. Check your connection and retry.')); };
    document.head.appendChild(script);
  });
  scripts.set(src, promise);
  return promise;
}
export async function prepareImage(file: File) {
  const objectUrl = URL.createObjectURL(file);
  try {
    const original = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(new Error('This photo could not be opened. Use a JPG, PNG, or WebP.')); image.src = objectUrl;
    });
    if (Math.min(original.naturalWidth, original.naturalHeight) < 160) throw new Error('Use a larger photo, at least 160 pixels on each side.');
    const scale = Math.min(1, 1200 / Math.max(original.naturalWidth, original.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(original.naturalWidth * scale); canvas.height = Math.round(original.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Photo processing is unavailable in this browser.');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(original, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('Could not prepare this photo.')), 'image/jpeg', 0.92));
    const image = await new Promise<HTMLImageElement>((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = reject; img.src = canvas.toDataURL('image/jpeg', 0.92); });
    return { image, file: new File([blob], 'photo.jpg', { type: 'image/jpeg' }) };
  } finally { URL.revokeObjectURL(objectUrl); }
}
export async function compileImage(image: HTMLImageElement, progress: (value: number) => void) {
  await loadScript('/vendor/mindar-image.prod.js', true);
  if (!window.MINDAR?.IMAGE.Compiler) throw new Error('Photo compiler is unavailable. Please reload and retry.');
  const compiler = new window.MINDAR.IMAGE.Compiler();
  const data = await compiler.compileImageTargets([image], progress);
  const featureCount = data[0]?.matchingData?.reduce((sum, level) => sum + (level.maximaPoints?.length || 0) + (level.minimaPoints?.length || 0), 0) || 0;
  if (featureCount < 40) throw new Error('This photo has too little detail to scan reliably. Choose a sharper photo with a detailed background.');
  return new File([compiler.exportData()], 'target.mind', { type: 'application/octet-stream' });
}
