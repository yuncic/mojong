import { isImage, type Attachment } from '@/shared/attachment';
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
    root.querySelector('.composer-attachment-surface[aria-label]') ||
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

export function pasteAttachment(site: Site, editor: HTMLElement, image: Attachment) {
  const bytes = Uint8Array.from(atob(image.base64), (char) => char.charCodeAt(0));
  const extension = isImage(image) ? image.type.split('/')[1] : image.name!.split('.').at(-1)!;
  const fileName = `mojong-${crypto.randomUUID()}.${extension}`;
  const file = new File([bytes], fileName, {
    type: image.type,
  });
  const transfer = new DataTransfer();
  transfer.items.add(file);
  if (site.model === 'claude' || !isImage(image)) {
    const candidates = composer(site, editor)?.querySelectorAll<HTMLInputElement>(
      'input[type=file]',
    );
    const input =
      site.model === 'claude'
        ? claudeUploadInput(editor)
        : candidates?.length === 1
          ? candidates[0]
          : undefined;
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

function documentPreview(site: Site, root: Element, fileName: string) {
  const selector =
    site.model === 'chatgpt'
      ? '.composer-attachment-surface[aria-label], [data-testid="file-thumbnail"]'
      : cards[site.model];
  const entries = Array.from(root.querySelectorAll(selector));
  const cardsWithoutParents = entries.filter(
    (entry) => !entries.some((parent) => parent !== entry && parent.contains(entry)),
  );
  if (cardsWithoutParents.length !== 1) return;
  const matches = cardsWithoutParents.filter((card) => {
    if (cardIdentifiesFile(card, fileName)) return true;
    // Gemini renders the extension separately and exposes the full filename in its tooltip.
    const tooltipMatches = Array.from(card.querySelectorAll('[aria-describedby]')).some((element) =>
      element
        .getAttribute('aria-describedby')
        ?.split(/\s+/)
        .some((id) => document.getElementById(id)?.textContent?.trim() === fileName),
    );
    if (tooltipMatches) return true;
    if (site.model !== 'gemini') return false;
    const extension = card
      .querySelector('.gem-attachment-extension-label')
      ?.textContent?.trim()
      .toLowerCase();
    const displayed = card.querySelector('.gem-attachment-text')?.textContent?.trim();
    const expectedExtension = fileName.split('.').at(-1)?.toLowerCase();
    if (!displayed || extension !== expectedExtension) return false;
    const stem = fileName.slice(0, fileName.lastIndexOf('.'));
    if (displayed === stem) return true;
    // Hidden Gemini tabs may expose only the abbreviated filename until the tooltip mounts.
    const parts = displayed.split(/\.{3}|…/);
    return (
      parts.length === 2 &&
      parts.every((part) => part.length >= 3) &&
      stem.startsWith(parts[0]!) &&
      stem.endsWith(parts[1]!)
    );
  });
  return matches.find(
    (element) => !matches.some((child) => child !== element && element.contains(child)),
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
  if (!/\.(png|jpe?g|webp)$/i.test(fileName)) {
    const card = documentPreview(site, root, fileName);
    if (card && sendButton(editor)) return card;
    return;
  }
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
