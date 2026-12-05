/// <reference lib="webworker" />

import { AutoModel, AutoProcessor, env, RawImage } from '@huggingface/transformers';
import type { PreTrainedModel, Processor } from '@huggingface/transformers';

env.allowLocalModels = false;

let model: PreTrainedModel | undefined;
let processor: Processor | undefined;

addEventListener('message', async ({ data }: MessageEvent<{ bitmap: ImageBitmap }>) => {
  try {
    if (!model || !processor) {
      postMessage({ status: 'جارٍ تنزيل وتجهيز النموذج…' });
      if ('gpu' in navigator) {
        try {
          [model, processor] = await Promise.all([
            AutoModel.from_pretrained('studioludens/birefnet-lite-512', { dtype: 'fp16', device: 'webgpu' }),
            AutoProcessor.from_pretrained('studioludens/birefnet-lite-512')
          ]);
        } catch {
          model = undefined;
          processor = undefined;
        }
      }
      if (!model || !processor) {
        [model, processor] = await Promise.all([
          AutoModel.from_pretrained('studioludens/birefnet-lite-512', { dtype: 'fp32', device: 'wasm' }),
          AutoProcessor.from_pretrained('studioludens/birefnet-lite-512')
        ]);
      }
    }
    postMessage({ status: 'جارٍ تحليل الصورة…' });
    const inputCanvas = new OffscreenCanvas(data.bitmap.width, data.bitmap.height);
    const inputContext = inputCanvas.getContext('2d');
    if (!inputContext) throw new Error('Canvas context unavailable');
    inputContext.drawImage(data.bitmap, 0, 0);
    const input = RawImage.fromCanvas(inputCanvas);
    const { pixel_values } = await processor(input);
    const modelOutput = await model({ input_image: pixel_values });
    const mask = modelOutput.output_image || modelOutput.logits;
    if (!mask) throw new Error('The model did not return a segmentation mask');
    const maskWidth = mask.dims.at(-1);
    const maskHeight = mask.dims.at(-2);
    if (!maskWidth || !maskHeight || mask.data.length < maskWidth * maskHeight) {
      throw new Error('The model returned an invalid mask');
    }
    const maskCanvas = new OffscreenCanvas(maskWidth, maskHeight);
    const maskContext = maskCanvas.getContext('2d');
    if (!maskContext) throw new Error('Canvas context unavailable');
    const maskPixels = new Uint8ClampedArray(maskWidth * maskHeight * 4);
    const maskOffset = mask.data.length - maskWidth * maskHeight;
    for (let i = 0; i < maskWidth * maskHeight; i++) {
      const value = mask.data[maskOffset + i];
      const alpha = Math.round((1 / (1 + Math.exp(-value))) * 255);
      const offset = i * 4;
      maskPixels[offset] = maskPixels[offset + 1] = maskPixels[offset + 2] = alpha;
      maskPixels[offset + 3] = 255;
    }
    maskContext.putImageData(new ImageData(maskPixels, maskWidth, maskHeight), 0, 0);
    const output = new OffscreenCanvas(data.bitmap.width, data.bitmap.height);
    const context = output.getContext('2d');
    if (!context) throw new Error('Canvas context unavailable');
    context.drawImage(data.bitmap, 0, 0);
    const rgba = context.getImageData(0, 0, output.width, output.height);
    const scaledMask = new OffscreenCanvas(output.width, output.height);
    const scaledMaskContext = scaledMask.getContext('2d');
    if (!scaledMaskContext) throw new Error('Canvas context unavailable');
    scaledMaskContext.drawImage(maskCanvas, 0, 0, output.width, output.height);
    const alpha = scaledMaskContext.getImageData(0, 0, output.width, output.height).data;
    for (let i = 0; i < alpha.length; i += 4) rgba.data[i + 3] = alpha[i];
    const pixels = new Uint8ClampedArray(rgba.data);
    postMessage({ result: { data: pixels.buffer, width: output.width, height: output.height } }, [pixels.buffer]);
  } catch (error) {
    postMessage({ error: error instanceof Error ? error.message : 'Background removal failed' });
  } finally {
    data.bitmap.close();
  }
});
