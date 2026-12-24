import { z } from 'zod';

export const maxAttachmentBytes = 5 * 1024 * 1024;
export const imageTypes = ['image/png', 'image/jpeg', 'image/webp'] as const;
export const documentTypes = {
  pdf: 'application/pdf',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
} as const;
export const attachmentAccept = '.png,.jpg,.jpeg,.webp,.pdf,.txt,.md,.csv';
export function attachmentType(file: Pick<File, 'name' | 'type'>) {
  if (imageTypes.some((type) => type === file.type)) return file.type;
  const extension = file.name.split('.').at(-1)?.toLowerCase();
  return extension && Object.hasOwn(documentTypes, extension)
    ? documentTypes[extension as keyof typeof documentTypes]
    : undefined;
}
export function isImage(attachment: { type: string }) {
  return attachment.type.startsWith('image/');
}

// Chrome ports carry JSON. Send the filename, MIME type and bytes, never the local path.
export const attachmentSchema = z
  .object({
    type: z.enum([...imageTypes, ...Object.values(documentTypes)]),
    name: z
      .string()
      .min(1)
      .max(255)
      .refine(
        (name) =>
          !name.includes('/') &&
          !name.includes('\\') &&
          !Array.from(name).some((character) => character.charCodeAt(0) < 32),
      )
      .optional(),
    base64: z
      .string()
      .min(4)
      .max(Math.ceil(maxAttachmentBytes / 3) * 4)
      .refine((value) => {
        if (value.length > Math.ceil(maxAttachmentBytes / 3) * 4 || value.length % 4) return false;
        const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
        return (
          (value.length / 4) * 3 - padding <= maxAttachmentBytes &&
          /^[A-Za-z0-9+/]+={0,2}$/.test(value)
        );
      }),
  })
  .refine(
    (file) =>
      isImage(file) ||
      (Boolean(file.name) && attachmentType({ name: file.name!, type: '' }) === file.type),
  );
export type Attachment = z.infer<typeof attachmentSchema>;

export function previewUrl(image: Attachment) {
  return `data:${image.type};base64,${image.base64}`;
}
