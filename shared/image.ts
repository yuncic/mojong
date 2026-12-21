import { z } from 'zod';

export const maxImageBytes = 5 * 1024 * 1024;
export const imageTypes = ['image/png', 'image/jpeg', 'image/webp'] as const;

// Chrome ports carry JSON. Keep only the MIME type and encoded bytes, never the file path.
export const imageAttachment = z.object({
  type: z.enum(imageTypes),
  base64: z
    .string()
    .min(4)
    .max(Math.ceil(maxImageBytes / 3) * 4)
    .refine((value) => {
      if (value.length > Math.ceil(maxImageBytes / 3) * 4 || value.length % 4) return false;
      const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
      return (
        (value.length / 4) * 3 - padding <= maxImageBytes && /^[A-Za-z0-9+/]+={0,2}$/.test(value)
      );
    }),
});
export type ImageAttachment = z.infer<typeof imageAttachment>;

export function previewUrl(image: ImageAttachment) {
  return `data:${image.type};base64,${image.base64}`;
}
