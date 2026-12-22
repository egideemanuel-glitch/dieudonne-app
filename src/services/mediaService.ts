import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { storage } from '../lib/firebase';

export type MediaFolder = 'videos' | 'shorts' | 'posts' | 'chat' | 'avatars' | 'thumbnails';

export interface UploadResult {
  url: string;
  path: string;
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_VIDEO_BYTES = 120 * 1024 * 1024; // 120 MB
const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB

export function uploadMediaFile(
  file: File,
  folder: MediaFolder,
  userId: string,
  onProgress?: (percent: number) => void,
): Promise<UploadResult> {
  const isVideo = file.type.startsWith('video/');
  const isImage = file.type.startsWith('image/');
  const isAudio = file.type.startsWith('audio/');

  if (!isVideo && !isImage && !isAudio) {
    return Promise.reject(new Error('Please choose a valid image, video, or audio file.'));
  }
  if (isImage && file.size > MAX_IMAGE_BYTES) {
    return Promise.reject(new Error('Image files must be 10 MB or smaller.'));
  }
  if (isVideo && file.size > MAX_VIDEO_BYTES) {
    return Promise.reject(new Error('Video files must be 120 MB or smaller.'));
  }
  if (isAudio && file.size > MAX_AUDIO_BYTES) {
    return Promise.reject(new Error('Voice notes must be 10 MB or smaller.'));
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64);
  const path = `${folder}/${userId}/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, path);

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, {
      contentType: file.type,
    });

    task.on(
      'state_changed',
      (snapshot) => {
        const percent = snapshot.totalBytes
          ? Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
          : 0;
        onProgress?.(percent);
      },
      (err) => {
        const code = (err as { code?: string }).code || '';
        if (code === 'storage/unauthorized' || code === 'storage/bucket-not-found') {
          reject(
            new Error(
              'Firebase Storage is not yet open for uploads on this project. Paste a direct HTTPS media URL below, or enable Storage rules in Firebase Console.',
            ),
          );
          return;
        }
        reject(new Error(err.message || 'Upload failed. Try pasting a direct media URL instead.'));
      },
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve({ url, path });
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Could not retrieve uploaded file URL.'));
        }
      },
    );
  });
}
