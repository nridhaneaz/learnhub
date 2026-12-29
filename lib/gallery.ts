export const MAX_GALLERY_IMAGE_BYTES = 10 * 1024 * 1024

export type GalleryImage = {
  id: string
  fileName: string
  src: string
  caption: string | null
}
