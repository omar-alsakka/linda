/// <reference lib="webworker" />

import { env, pipeline, RawImage } from '@huggingface/transformers';
import type { BackgroundRemovalPipeline } from '@huggingface/transformers';

env.allowLocalModels = false;

let remover: BackgroundRemovalPipeline | undefined;

addEventListener('message', async ({ data }: MessageEvent<{ bitmap: ImageBitmap }>) => {
  try {
    if (!remover) {
      postMessage({ status: 'جارٍ تنزيل وتجهيز النموذج…' });
      const options = { dtype: 'q8' as const };
      if ('gpu' in navigator) {
        try {
          remover = await pipeline('background-removal', 'Xenova/modnet', { ...options, device: 'webgpu' }) as BackgroundRemovalPipeline;
        } catch {
          remover = undefined;
        }
      }
      remover ??= await pipeline('background-removal', 'Xenova/modnet', { ...options, device: 'wasm' }) as BackgroundRemovalPipeline;
    }
    postMessage({ status: 'جارٍ تحليل الصورة…' });
    const input = new OffscreenCanvas(data.bitmap.width, data.bitmap.height);
    const context = input.getContext('2d');
    if (!context) throw new Error('Canvas context unavailable');
    context.drawImage(data.bitmap, 0, 0);
    const output = await remover(input) as RawImage;
    const rgba = output.rgba();
    const pixels = new Uint8ClampedArray(rgba.data);
    postMessage({ result: { data: pixels.buffer, width: rgba.width, height: rgba.height } }, [pixels.buffer]);
  } catch (error) {
    postMessage({ error: error instanceof Error ? error.message : 'Background removal failed' });
  } finally {
    data.bitmap.close();
  }
});
