/** The subset of a multer memory-storage file this module relies on (multer's own types are not installed). */
export interface UploadedBinary {
  buffer: Buffer;
  mimetype: string;
  size: number;
  originalname: string;
}
