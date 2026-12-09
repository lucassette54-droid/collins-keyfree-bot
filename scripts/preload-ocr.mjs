// Download and cache Tesseract language models during build instead of on
// the first Discord screenshot after a free Render service restart.
import {ocrLanguages,warmLocalOCR} from '../proof.mjs';
let worker;
try {
  worker=await warmLocalOCR();
  console.log('Modelos OCR preparados:',ocrLanguages().join(', '));
} finally {
  if(worker)await worker.terminate();
}
