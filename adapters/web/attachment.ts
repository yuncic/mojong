import type { ImageAttachment } from '@/shared/image';
import { sendButton } from '../composer';
import type { Site } from './dom';

const composers = {
  chatgpt: 'form, [data-testid="composer"]',
  gemini: 'input-area-v2, form',
  claude: 'form, [data-testid="chat-input-container"], fieldset',
};

const cards = {
  gemini: 'uploader-file-preview',
  claude: '[data-testid="file-thumbnail"]',
};

const previews = [
  'img[src^="blob:"]',
  'img[src^="data:image/"]',
  'img[alt*="mojong-"]',
  '[data-testid*="attachment"] img',
  '[data-testid*="file-thumbnail"] img',
  'uploader-file-preview img',
  'file-preview img',
  'image-preview img',
].join(',');
const removal = [
  '[data-testid*="remove-file"]',
  '[data-testid*="remove-attachment"]',
  '[aria-label*="Remove file" i]',
  '[aria-label*="Remove image" i]',
  '[aria-label*="Remove attachment" i]',
  '[aria-label*="파일 삭제"]',
  '[aria-label*="첨부파일 삭제"]',
  '[aria-label*="이미지 삭제"]',
].join(',');
const busy =
  '[aria-busy=true], [role=progressbar], progress, mat-progress-spinner, [data-uploading=true]';

function composer(site: Site, editor: HTMLElement) {
  return editor.closest(composers[site.model]) ?? editor.parentElement?.parentElement;
}

export function hasAttachment(site: Site, editor: HTMLElement) {
  const root = composer(site, editor);
  if (!root) return false;
  return Boolean(
    (site.model !== 'chatgpt' && root.querySelector(cards[site.model])) ||
    root.querySelector(removal) ||
    root.querySelector(previews) ||
    Array.from(root.querySelectorAll<HTMLInputElement>('input[type=file]')).some(
      (input) => input.files?.length,
    ),
  );
}

function claudeUploadInput(editor: HTMLElement) {
  const form = editor.closest('form');
  const scope = form ?? editor.closest(composers.claude);
  if (!scope) return;

  const selector = 'input[type=file][data-testid="file-upload"]';
  const candidates = Array.from(scope.querySelectorAll<HTMLInputElement>(selector)).filter(
    (input) => input.form === form,
  );
  // Claude's new and existing chats mount the uploader beside the form.
  const parent = form?.parentElement;
  if (parent && parent.querySelectorAll(':scope > form').length === 1) {
    const siblings = parent.querySelectorAll<HTMLInputElement>(
      `:scope > [data-testid="notice-region-slot-shift"] ${selector}`,
    );
    for (const input of siblings) {
      if (input.form === form || (!input.closest('form') && !input.hasAttribute('form'))) {
        candidates.push(input);
      }
    }
  }
  if (candidates.length > 1) throw new Error('첨부 입력창을 구분할 수 없어요.');
  return candidates[0];
}

export function pasteImage(site: Site, editor: HTMLElement, image: ImageAttachment) {
  const bytes = Uint8Array.from(atob(image.base64), (char) => char.charCodeAt(0));
  const extension = image.type.split('/')[1];
  const file = new File([bytes], `mojong-${crypto.randomUUID()}.${extension}`, {
    type: image.type,
  });
  const transfer = new DataTransfer();
  transfer.items.add(file);
  if (site.model === 'claude') {
    const input = claudeUploadInput(editor);
    if (input) {
      if (input.disabled || input.files?.length) throw new Error('첨부 입력창을 사용할 수 없어요.');
      input.files = transfer.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return file.name;
    }
  }
  editor.dispatchEvent(
    new ClipboardEvent('paste', {
      clipboardData: transfer,
      bubbles: true,
      cancelable: true,
      composed: true,
    }),
  );
  return file.name;
}

// Only use the generated filename, never a generic image or an unrelated label.
function identifiesFile(element: Element, fileName: string) {
  const labels = ['alt', 'title', 'aria-label'];
  return labels.some((key) => element.getAttribute(key)?.includes(fileName));
}

function cardIdentifiesFile(card: Element, fileName: string) {
  return (
    identifiesFile(card, fileName) ||
    Array.from(card.querySelectorAll('[aria-label], [title], [alt]')).some((element) =>
      identifiesFile(element, fileName),
    ) ||
    card.textContent?.includes(fileName)
  );
}

// Background tabs may mount the attachment card long before painting its thumbnail.
export function attachedPreview(site: Site, editor: HTMLElement, fileName: string) {
  const root = composer(site, editor);
  if (
    !root ||
    root.matches(busy) ||
    root.querySelector(busy) ||
    root.querySelector('[role=alert]:not(:empty),[data-upload-error=true]')
  )
    return;
  const images = root.querySelectorAll<HTMLImageElement>(previews);
  const image = images[0];
  if (images.length > 1) return;

  if (site.model === 'chatgpt') {
    // ChatGPT may convert PNG to WebP after upload, retaining the generated UUID.
    const uploadId = fileName.split('.')[0]!;
    if (!image?.complete || !image.naturalWidth || !identifiesFile(image, uploadId)) return;
    return image;
  }

  const entries = root.querySelectorAll(cards[site.model]);
  const card = entries[0];
  if (!card || entries.length !== 1 || (image && !card.contains(image))) return;
  if (site.model === 'claude' && !cardIdentifiesFile(card, fileName)) return;
  if (site.model === 'gemini' && !card.querySelector('gem-media-attachment')) return;

  // Claude can keep complete=false even after decoding the image dimensions.
  if (image?.complete && image.naturalWidth) return card;
  if (!document.hidden || !sendButton(editor)) return;
  if (image && !image.naturalWidth) return;
  return card;
}
